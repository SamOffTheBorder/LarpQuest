import { EventEmitter } from 'node:events';
import { readFile, readdir, mkdtemp, mkdir, writeFile, symlink, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { PassThrough, Readable } from 'node:stream';
import { describe, expect, it, vi } from 'vitest';
import { HOST_INSTRUCTION, buildArguments, buildChildEnvironment, convertResult, convertStreamLine, createRequestHandler, mapFailure, validateRequest } from '../../../scripts/claude-bridge.mjs';
import * as bridge from '../../../scripts/claude-bridge.mjs';

const evidence = resolve(process.cwd(), '../../handoffs/evidence/claude-cli-samples');
const readFixture = (name: string) => readFile(join(evidence, name), 'utf8');
const requestBody = { model: 'opus@high', messages: [{ role: 'system', content: 'System' }, { role: 'user', content: 'Hello' }], stream: false };

class Response extends EventEmitter {
  status = 0; headersSent = false; writableFinished = false; body = '';
  writeHead(status: number) { this.status = status; this.headersSent = true; return this; }
  write(text: string) { this.body += text; return true; }
  end(text = '') { this.body += text; this.writableFinished = true; this.emit('finish'); }
}
function request(body: unknown = requestBody, options: { method?: string; url?: string; headers?: Record<string, string>; raw?: string } = {}) {
  return Object.assign(Readable.from([Buffer.from(options.raw ?? JSON.stringify(body))]), { method: options.method ?? 'POST', url: options.url ?? '/v1/chat/completions', headers: options.headers ?? {} });
}
function fakeSpawn() {
  const calls: { args: string[]; options: any; child: any }[] = [];
  const waiters: { count: number; resolve: () => void }[] = [];
  const spawn = vi.fn((_bin: string, args: string[], options: any) => {
    const child = Object.assign(new EventEmitter(), { stdout: new PassThrough(), stderr: new PassThrough(), stdin: new PassThrough(), kill: vi.fn() });
    child.kill.mockImplementation(() => { queueMicrotask(() => child.emit('close', null)); return true; });
    calls.push({ args, options, child });
    for (const waiter of waiters.splice(0)) {
      if (calls.length >= waiter.count) waiter.resolve(); else waiters.push(waiter);
    }
    return child;
  });
  const waitForCall = (count: number) => calls.length >= count ? Promise.resolve() : new Promise<void>(resolve => waiters.push({ count, resolve }));
  return { spawn, calls, waitForCall };
}
async function setup(extra: Record<string, string> = {}) {
  const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-test-'));
  const fake = fakeSpawn();
  const lifecycle = bridge.createLifecycle({ tempRoot }); lifecycle.recover();
  const clock = controlledClock();
  const handler = createRequestHandler({ spawn: fake.spawn, lifecycle, clock, env: { PATH: 'path', ...extra }, log: vi.fn() });
  const promptDir = lifecycle.prompts;
  return { ...fake, handler, promptDir, clock };
}
async function promptFiles(path: string) { return (await readdir(path)).filter(name => name !== 'owner'); }
function complete(child: any, output: string, code = 0) { child.stdout.write(output); child.emit('close', code); }
function controlledClock() {
  let now = 0, sequence = 0; const timers = new Map<number, { at: number; callback: () => void }>();
  return {
    now: () => now,
    setTimeout: (callback: () => void, delay: number) => { const id = ++sequence; timers.set(id, { at: now + delay, callback }); return id; },
    clearTimeout: (id: number) => { timers.delete(id); },
    advance: (delta: number) => { const end = now + delta; for (;;) { const next = [...timers.entries()].filter(([, timer]) => timer.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; now = next[1].at; timers.delete(next[0]); next[1].callback(); } now = end; },
  };
}

describe('Claude bridge conversions and isolation', () => {
  it('builds exact arguments and an allow-listed environment', () => {
    const input = validateRequest(requestBody);
    const common = ['--no-session-persistence', '--safe-mode', '--strict-mcp-config', '--tools', '', '--permission-prompts', 'none', '--disable-slash-commands', '--setting-sources', '', '--restricted'];
    expect(buildArguments(input, 'prompt')).toEqual(['-p', '--model', 'opus', '--effort', 'high', '--system-prompt-file', 'prompt', '--output-format', 'json', ...common]);
    expect(buildArguments({ ...input, effort: undefined, stream: true }, 'prompt')).toEqual(['-p', '--model', 'opus', '--system-prompt-file', 'prompt', '--output-format', 'stream-json', '--include-partial-messages', '--verbose', ...common]);
    expect(buildChildEnvironment({ Path: 'path', ANTHROPIC_API_KEY: 'x', ANTHROPIC_AUTH_TOKEN: 'x', CLAUDE_CODE_ENTRYPOINT: 'x', CLAUDE_BRIDGE_TOKEN: 'x', OPENROUTER_API_KEY: 'x' }, 'win32')).toEqual({ Path: 'path' });
    expect(input.system.endsWith(`\n\n${HOST_INSTRUCTION}`)).toBe(true);
    const structured = validateRequest({ ...requestBody, response_format: { type: 'json_schema', json_schema: { schema: { type: 'object' } } } });
    expect(structured.system).toContain('"type":"object"');
    expect(structured.system.endsWith(`\n\n${HOST_INSTRUCTION}`)).toBe(true);
  });
  it('maps the real result, stream and error fixtures', async () => {
    const result = JSON.parse(await readFixture('v2-json-sample.json'));
    const mapped = convertResult(result, 'haiku@low');
    expect(mapped.choices[0].message.content).toBe(result.result);
    expect(mapped.usage.prompt_tokens).toBe(result.usage.input_tokens + result.usage.cache_creation_input_tokens + result.usage.cache_read_input_tokens);
    expect(mapped.usage.completion_tokens).toBe(result.usage.output_tokens);
    const lines = (await readFixture('v2-stream-json-sample.jsonl')).trim().split('\n').map(convertStreamLine);
    const final = lines.find(line => line.result)?.result;
    const text = lines.filter(line => line.sse).map(line => JSON.parse(line.sse.slice(6)).choices[0].delta.content).join('');
    expect(text).toBe(final.result);
    const failure = mapFailure(JSON.parse(await readFixture('json-error-bad-model.json')));
    expect(failure.status).toBe(502); expect(failure.message.length).toBeLessThan(300);
    expect(mapFailure({ result: 'usage limit reached' }).status).toBe(429);
  });
});

describe('Round 4 lifetime regressions', () => {
  it('recovers dead instances without touching a live instance', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-owner-'));
    const root = join(tempRoot, 'storyforge-claude-bridge', 'prompts');
    const live = '12345678-1234-4123-8123-123456789abc', dead = '22345678-1234-4123-8123-123456789abc';
    for (const [name, pid] of [[live, process.pid], [dead, 2147483647]] as const) {
      const folder = join(root, name); await mkdir(folder, { recursive: true });
      await writeFile(join(folder, 'owner'), String(pid));
      await writeFile(join(folder, '12345678-1234-4123-8123-123456789abc.txt'), 'prompt');
    }
    bridge.createLifecycle({ tempRoot, processCheck: (pid: number) => { if (pid !== process.pid) throw Object.assign(new Error(), { code: 'ESRCH' }); } }).recover();
    expect(await readdir(root)).toContain(live); expect(await readdir(root)).not.toContain(dead);
    expect(await readdir(join(root, live))).toContain('12345678-1234-4123-8123-123456789abc.txt');
  });
  it('refuses a linked prompts directory', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-link-')); const root = join(tempRoot, 'storyforge-claude-bridge');
    await mkdir(root); const target = join(tempRoot, 'target'); await mkdir(target);
    await symlink(target, join(root, 'prompts'), 'junction');
    expect(() => bridge.createLifecycle({ tempRoot }).recover()).toThrow();
  });
  it('preserves fresh ownerless folders and loose prompt files until the age limit', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-age-'));
    const root = join(tempRoot, 'storyforge-claude-bridge', 'prompts'); const folder = '32345678-1234-4123-8123-123456789abc';
    await mkdir(join(root, folder), { recursive: true });
    const file = '42345678-1234-4123-8123-123456789abc.txt'; await writeFile(join(root, file), 'fresh');
    const timestamp = Math.max((await stat(join(root, folder))).mtimeMs, (await stat(join(root, file))).mtimeMs);
    bridge.createLifecycle({ tempRoot, now: () => timestamp }).recover();
    expect(await readdir(root)).toContain(folder); expect(await readdir(root)).toContain(file);
    bridge.createLifecycle({ tempRoot, now: () => timestamp + 700000 }).recover();
    expect(await readdir(root)).not.toContain(folder); expect(await readdir(root)).not.toContain(file);
  });
  it('registers SIGHUP and only shuts down once', () => {
    const children = new Set<any>(); const treeKill = vi.fn();
    const lifecycle = bridge.createLifecycle({ children, treeKill });
    const child = new EventEmitter(); lifecycle.children.add(child);
    lifecycle.shutdown(); lifecycle.shutdown(); expect(treeKill).toHaveBeenCalledTimes(1);
    expect((bridge as any).SHUTDOWN_SIGNALS).toContain('SIGHUP');
  });
  it('never tree-kills a child after exit', () => {
    const treeKill = vi.fn(); const lifecycle = bridge.createLifecycle({ treeKill });
    const child = new EventEmitter(); (lifecycle as any).track(child); child.emit('exit', 0, null); lifecycle.shutdown();
    expect(treeKill).not.toHaveBeenCalled();
  });
  it('does not escalate an exited child whose output pipes remain open', async () => {
    const clock = controlledClock(), fake = fakeSpawn(), treeKill = vi.fn();
    const normal = fake.spawn.getMockImplementation()!;
    fake.spawn.mockImplementation((...args) => { const child = normal(...args); child.kill.mockImplementation(() => true); return child; });
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-exited-'));
    const handler = createRequestHandler({ spawn: fake.spawn, tempRoot, env: { CLAUDE_BRIDGE_TIMEOUT_MS: '10' }, graceMs: 5, clock, treeKill, log: vi.fn() });
    const res = new Response(); const job = handler(request(), res); await fake.waitForCall(1);
    clock.advance(10); fake.calls[0]!.child.emit('exit', 0, null); clock.advance(10); await job;
    expect(treeKill).not.toHaveBeenCalled(); expect(res.status).toBe(504);
  });
  it('refuses a new health probe while a previous probe has not exited', async () => {
    const clock = controlledClock(), fake = fakeSpawn(); const normal = fake.spawn.getMockImplementation()!;
    fake.spawn.mockImplementation((...args) => { const child = normal(...args); child.kill.mockImplementation(() => true); return child; });
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-probe-'));
    const handler = createRequestHandler({ spawn: fake.spawn, tempRoot, env: { CLAUDE_BRIDGE_TIMEOUT_MS: '10' }, graceMs: 5, clock, treeKill: vi.fn(), log: vi.fn() });
    const first = new Response(); const job = handler(request(null, { method: 'GET', url: '/health' }), first);
    await fake.waitForCall(1); clock.advance(20); await job; expect(first.status).toBe(503);
    clock.advance(30001); const second = new Response(); await handler(request(null, { method: 'GET', url: '/health' }), second);
    expect(second.status).toBe(503); expect(fake.calls).toHaveLength(1);
  });
  it('retains a slot for an unconfirmed child and rejects replacement work', async () => {
    const clock = controlledClock(), fake = fakeSpawn(), treeKill = vi.fn();
    const normal = fake.spawn.getMockImplementation()!;
    fake.spawn.mockImplementation((...args) => { const child = normal(...args); child.kill.mockImplementation(() => true); return child; });
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-cap-'));
    const handler = createRequestHandler({ spawn: fake.spawn, tempRoot, env: { CLAUDE_BRIDGE_MAX_CONCURRENT: '1', CLAUDE_BRIDGE_TIMEOUT_MS: '10' }, graceMs: 5, clock, treeKill, log: vi.fn() });
    const first = new Response(); const firstJob = handler(request(), first); await fake.waitForCall(1);
    clock.advance(20); await firstJob;
    const second = new Response(); const secondJob = handler(request(), second);
    await Promise.race([secondJob, fake.waitForCall(2)]);
    expect(second.status).toBe(503); expect(fake.calls).toHaveLength(1);
    fake.calls[0]!.child.emit('exit', 0, null); fake.calls[0]!.child.emit('close', 0); await secondJob;
  });
  it('does not end a successful response again when prompt unlink fails', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-unlink-')); const fake = fakeSpawn(); const log = vi.fn();
    const lifecycle = bridge.createLifecycle({ tempRoot, unlink: async () => { throw new Error('failed'); } });
    const handler = createRequestHandler({ spawn: fake.spawn, lifecycle, clock: controlledClock(), env: {}, log });
    const res = new Response(); const end = vi.spyOn(res, 'end'); const pending = handler(request(), res);
    await fake.waitForCall(1); complete(fake.calls[0]!.child, JSON.stringify({ result: 'ok' })); await pending;
    expect(end).toHaveBeenCalledTimes(1); expect(log.mock.calls.some(call => String(call[0]).includes('status=200'))).toBe(true);
    expect(lifecycle.files.size).toBe(1);
  });
  it('destroys a body stalled past its deadline after authenticating headers first', async () => {
      const clock = controlledClock();
      const handler = createRequestHandler({ env: { CLAUDE_BRIDGE_TOKEN: 'secret', CLAUDE_BRIDGE_TIMEOUT_MS: '10' }, clock, log: vi.fn() });
      const req = Object.assign(new PassThrough(), { method: 'POST', url: '/v1/chat/completions', headers: { authorization: 'Bearer secret' } });
      const res = new Response(); const pending = handler(req, res);
      clock.advance(10); await pending; expect(req.destroyed).toBe(true);
  });
  it('rejects an unauthorized request without reading its body', async () => {
    const handler = createRequestHandler({ env: { CLAUDE_BRIDGE_TOKEN: 'secret' }, log: vi.fn() });
    const req = Object.assign(new PassThrough(), { method: 'POST', url: '/v1/chat/completions', headers: {} });
    const read = vi.spyOn(req, Symbol.asyncIterator); const res = new Response(); await handler(req, res);
    expect(res.status).toBe(401); expect(read).not.toHaveBeenCalled();
  });
});

describe('Claude bridge handler', () => {
  it('rejects invalid requests without spawning', async () => {
    const { handler, spawn } = await setup({ CLAUDE_BRIDGE_TOKEN: 'secret' });
    for (const headers of [{}, { authorization: 'Bearer wrong' }]) { const res = new Response(); await handler(request(requestBody, { headers }), res); expect(res.status).toBe(401); }
    const auth = { authorization: 'Bearer secret' };
    for (const model of ['x y', 'x"', 'x&y', 'x|y', 'x;y', '--tools']) { const res = new Response(); await handler(request({ ...requestBody, model }, { headers: auth }), res); expect(res.status).toBe(400); }
    for (const messages of [[{ role: 'user', content: [{ type: 'image_url', image_url: {} }] }], [{ role: 'system', content: 'x' }]]) { const res = new Response(); await handler(request({ ...requestBody, messages }, { headers: auth }), res); expect(res.status).toBe(400); }
    let res = new Response(); await handler(request(requestBody, { headers: { origin: 'https://example.com' } }), res); expect(res.status).toBe(403);
    res = new Response(); await handler(request(requestBody, { headers: auth, raw: 'x'.repeat(4 * 1024 * 1024 + 1) }), res); expect(res.status).toBe(413);
    res = new Response(); await handler(request(requestBody, { url: '/unknown' }), res); expect(res.status).toBe(404);
    expect(spawn).not.toHaveBeenCalled();
  });
  it('health works without a token', async () => {
    const { handler, calls, waitForCall } = await setup({ CLAUDE_BRIDGE_TOKEN: 'secret' });
    const res = new Response(); const pending = handler(request(null, { method: 'GET', url: '/health' }), res);
    await waitForCall(1); complete(calls[0]!.child, '2.1.316\n'); await pending;
    expect(res.status).toBe(200); expect(JSON.parse(res.body)).toEqual({ ok: true, version: '2.1.316' });
  });
  it('sends fixture responses and removes prompt files on success and failure', async () => {
    const { handler, calls, promptDir, waitForCall } = await setup();
    for (const stream of [false, true]) {
      const res = new Response(); const pending = handler(request({ ...requestBody, stream }), res);
      await waitForCall(stream ? 2 : 1);
      const call = calls.at(-1)!; expect(call.options.shell).toBe(false);
      expect(call.options.env).toEqual({ PATH: 'path' });
      expect(await readFile(call.args[call.args.indexOf('--system-prompt-file') + 1]!, 'utf8')).toContain(HOST_INSTRUCTION);
      complete(call.child, await readFixture(stream ? 'v2-stream-json-sample.jsonl' : 'v2-json-sample.json')); await pending;
      expect(res.status).toBe(200); expect(await promptFiles(promptDir)).toEqual([]);
      if (stream) {
        const events = res.body.trim().split('\n\n').map(event => event.slice(6));
        const fixture = (await readFixture('v2-stream-json-sample.jsonl')).trim().split('\n').map(convertStreamLine);
        const final = fixture.find(line => line.result).result;
        expect(events.slice(0, -2).map(event => JSON.parse(event).choices[0].delta.content).join('')).toBe(final.result);
        expect(JSON.parse(events.at(-2)!).usage.completion_tokens).toBe(final.usage.output_tokens);
        expect(events.at(-1)).toBe('[DONE]');
      }
      else expect(JSON.parse(res.body).choices[0].message.content).toBeTruthy();
    }
    const res = new Response(); const pending = handler(request(), res); await waitForCall(3);
    complete(calls[2]!.child, await readFixture('json-error-bad-model.json'), 1); await pending;
    expect(res.status).toBe(502); expect(await promptFiles(promptDir)).toEqual([]);
  });
  it('reports limits and ends a failed stream without a success marker', async () => {
    const { handler, calls, waitForCall } = await setup();
    const res = new Response(); const pending = handler(request(), res); await waitForCall(1);
    complete(calls[0]!.child, JSON.stringify({ is_error: true, result: 'usage limit reached' }), 1); await pending;
    expect(res.status).toBe(429);
    const stream = new Response(); const pendingStream = handler(request({ ...requestBody, stream: true }), stream); await waitForCall(2);
    calls[1]!.child.stdout.write(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'partial' } } }) + '\n');
    complete(calls[1]!.child, JSON.stringify({ type: 'result', is_error: true, result: 'failed' }) + '\n', 1); await pendingStream;
    expect(stream.body).toContain('"error"'); expect(stream.body).not.toContain('[DONE]');
  });
  it('kills on timeout and disconnect and removes the prompt', async () => {
    const { handler, calls, promptDir, waitForCall, clock } = await setup({ CLAUDE_BRIDGE_TIMEOUT_MS: '30' });
    const res = new Response(); const pending = handler(request(), res); await waitForCall(1); clock.advance(30); await pending;
    expect(calls[0]!.child.kill).toHaveBeenCalled(); expect(res.status).toBe(504); expect(await promptFiles(promptDir)).toEqual([]);
    const res2 = new Response(); const pending2 = handler(request(), res2); await waitForCall(2); res2.emit('close'); await pending2;
    expect(calls[1]!.child.kill).toHaveBeenCalled(); expect(await promptFiles(promptDir)).toEqual([]);
  });
  it('limits concurrency to two in arrival order', async () => {
    const { handler, calls, waitForCall } = await setup();
    const promises = Array.from({ length: 5 }, (_, i) => handler(request({ ...requestBody, model: `model${i}` }), new Response()));
    await waitForCall(2);
    const output = await readFixture('v2-json-sample.json');
    for (let i = 0; i < 5; i++) { await waitForCall(i + 1); expect(calls[i]!.args[2]).toBe(`model${i}`); complete(calls[i]!.child, output); }
    await Promise.all(promises);
  });
});

describe('Round 3 review regressions', () => {
  it('clears the launcher token, uses cmd-compatible quoting, and checks generation', async () => {
    const launcher = await readFile(resolve(process.cwd(), '../../storyforge-local.bat'), 'utf8');
    expect(launcher).toContain('set "CLAUDE_BRIDGE_TOKEN="');
    expect(launcher).toContain("require('crypto').randomBytes(32).toString('hex')");
    expect(launcher).toContain('if not defined CLAUDE_BRIDGE_TOKEN (');
    expect(launcher).not.toContain("require(''crypto'')");
  });
  it('requires a token unless tokenless use is explicitly allowed', () => {
    expect((bridge as any).startupPolicy({})).toEqual({ ok: false, message: expect.any(String) });
    expect((bridge as any).startupPolicy({ CLAUDE_BRIDGE_ALLOW_NO_TOKEN: '1' }).ok).toBe(true);
    expect((bridge as any).startupPolicy({ CLAUDE_BRIDGE_TOKEN: 'secret' }).message).toBe('');
  });
  it('settles and cleans up even if a child never closes', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-stuck-')); const fake = fakeSpawn(); const treeKill = vi.fn(); const clock = controlledClock();
    const normal = fake.spawn.getMockImplementation()!;
    fake.spawn.mockImplementation((...args) => { const child = normal(...args); child.kill.mockImplementation(() => true); return child; });
    const lifecycle = bridge.createLifecycle({ tempRoot, treeKill });
    const handler = createRequestHandler({ spawn: fake.spawn, lifecycle, env: { PATH: 'path', CLAUDE_BRIDGE_TIMEOUT_MS: '10' }, graceMs: 10, clock, treeKill, log: vi.fn() });
    const res = new Response(); const pending = handler(request(), res); await fake.waitForCall(1);
    clock.advance(30); await pending;
    expect(res.status).toBe(504); expect(treeKill).toHaveBeenCalled();
    expect(await promptFiles(lifecycle.prompts)).toEqual([]);
  });
  it('pauses the child on backpressure until drain', async () => {
    const { handler, calls, waitForCall } = await setup(); const res = new Response();
    res.write = vi.fn(() => false); const pending = handler(request({ ...requestBody, stream: true }), res);
    await waitForCall(1); const child = calls[0]!.child;
    const pause = vi.spyOn(child.stdout, 'pause'); const resume = vi.spyOn(child.stdout, 'resume');
    child.stdout.write(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hello' } } }) + '\n');
    expect(pause).toHaveBeenCalled(); res.emit('drain'); expect(resume).toHaveBeenCalled();
    complete(child, JSON.stringify({ type: 'result', result: 'hello' }) + '\n'); await pending;
  });
  it('ignores null and scalar stream records', () => {
    for (const line of ['null', '42', '"x"', '{}']) expect(convertStreamLine(line)).toEqual({});
  });
  it('contains exceptions in output callbacks', async () => {
    const { handler, calls, waitForCall } = await setup(); const res = new Response();
    res.write = () => { throw new Error('write error'); };
    const pending = handler(request({ ...requestBody, stream: true }), res); await waitForCall(1);
    calls[0]!.child.stdout.write(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'hi' } } }) + '\n');
    await pending; expect(calls[0]!.child.kill).toHaveBeenCalled();
  });
  it('retains failed result usage', async () => {
    const { handler, calls, waitForCall } = await setup(); const res = new Response(); const pending = handler(request(), res);
    await waitForCall(1);
    complete(calls[0]!.child, JSON.stringify({ is_error: true, result: 'failed', usage: { input_tokens: 7, output_tokens: 3 } }), 1); await pending;
    expect(JSON.parse(res.body).usage).toEqual({ prompt_tokens: 7, completion_tokens: 3, total_tokens: 10 });
  });
  it('fails when an earlier stream result is an error', async () => {
    const { handler, calls, waitForCall } = await setup(); const res = new Response(); const pending = handler(request({ ...requestBody, stream: true }), res);
    await waitForCall(1);
    complete(calls[0]!.child, JSON.stringify({ type: 'result', is_error: true, result: 'error' }) + '\n' + JSON.stringify({ type: 'result', result: 'success' }) + '\n'); await pending;
    expect(res.status).toBe(502);
  });
  it('limits waiters, removes disconnected waiters and preserves FIFO', async () => {
    const { handler, calls, waitForCall } = await setup();
    const responses = Array.from({ length: 11 }, () => new Response());
    const pending = responses.map((res, i) => handler(request({ ...requestBody, model: `m${i}` }), res));
    await pending[10];
    expect(responses[10]!.status).toBe(503);
    expect(JSON.parse(responses[10]!.body).error.message).toBe('Claude bridge is busy. Try again.');
    responses[2]!.emit('close'); await pending[2];
    const extra = new Response(); const extraPending = handler(request({ ...requestBody, model: 'extra' }), extra);
    const output = JSON.stringify({ result: 'ok' });
    let i = 0;
    while (i < 10) { await waitForCall(i + 1); complete(calls[i]!.child, output); i++; }
    await Promise.all([...pending, extraPending]);
    expect(extra.status).toBe(200);
    expect(calls.map(call => call.args[2])).toEqual(['m0', 'm1', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8', 'm9', 'extra']);
  });
  it('includes queue residence in the request deadline', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-wait-')); const fake = fakeSpawn(); const clock = controlledClock();
    const normal = fake.spawn.getMockImplementation()!;
    fake.spawn.mockImplementation((...args) => { const child = normal(...args); child.kill.mockImplementation(() => true); return child; });
    const handler = createRequestHandler({ spawn: fake.spawn, tempRoot, env: { CLAUDE_BRIDGE_MAX_CONCURRENT: '1', CLAUDE_BRIDGE_TIMEOUT_MS: '60' }, graceMs: 100, clock, treeKill: vi.fn(), log: vi.fn() });
    const first = new Response(); const firstJob = handler(request(), first); await fake.waitForCall(1);
    const waiting = Array.from({ length: 8 }, () => new Response());
    const jobs = waiting.map(res => handler(request(), res));
    const rejected = new Response(); await handler(request(), rejected); expect(rejected.status).toBe(503);
    clock.advance(60); await Promise.all(jobs);
    expect(waiting.every(res => res.status === 504)).toBe(true); expect(fake.calls).toHaveLength(1);
    fake.calls[0]!.child.emit('close', null); await firstJob;
  });
  it('coalesces and caches health probes and reports directory errors as unavailable', async () => {
    const { handler, calls, waitForCall } = await setup();
    const first = new Response(), second = new Response();
    const jobs = [handler(request(null, { method: 'GET', url: '/health' }), first), handler(request(null, { method: 'GET', url: '/health' }), second)];
    await waitForCall(1); complete(calls[0]!.child, 'version'); await Promise.all(jobs);
    const third = new Response(); await handler(request(null, { method: 'GET', url: '/health' }), third);
    expect(calls).toHaveLength(1); expect(third.status).toBe(200);
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-health-'));
    await writeFile(join(tempRoot, 'storyforge-claude-bridge'), 'occupied');
    const broken = createRequestHandler({ tempRoot, env: {}, clock: controlledClock(), log: vi.fn() }); const response = new Response();
    await broken(request(null, { method: 'GET', url: '/health' }), response); expect(response.status).toBe(503);
  });
  it('recovers only its UUID prompt files and synchronously cleans registered resources', async () => {
    const tempRoot = await mkdtemp(join(tmpdir(), 'bridge-recover-'));
    const lifecycle = bridge.createLifecycle({ tempRoot, treeKill: vi.fn(), now: () => timestamp + 1000000 });
    await mkdir(lifecycle.promptsRoot, { recursive: true });
    const stale = '12345678-1234-4123-8123-123456789abc.txt';
    await writeFile(join(lifecycle.promptsRoot, stale), 'old'); await writeFile(join(lifecycle.promptsRoot, 'keep.txt'), 'keep');
    const timestamp = (await stat(join(lifecycle.promptsRoot, stale))).mtimeMs;
    lifecycle.recover(); expect(await readdir(lifecycle.promptsRoot)).not.toContain(stale);
    await writeFile(join(lifecycle.prompts, 'keep.txt'), 'keep');
    lifecycle.files.add(join(lifecycle.prompts, 'keep.txt')); lifecycle.shutdown();
    expect(await promptFiles(lifecycle.prompts)).toEqual([]);
  });
  it('bounds a non-stream response and an oversized stream line', async () => {
    const { handler, calls, waitForCall } = await setup();
    for (const stream of [false, true]) {
      const res = new Response(); const pending = handler(request({ ...requestBody, stream }), res);
      await waitForCall(stream ? 2 : 1);
      calls.at(-1)!.child.stdout.write(Buffer.alloc(8 * 1024 * 1024 + 1, 120)); await pending;
      expect(res.status).toBe(502); expect(JSON.parse(res.body).error.message).toBe('Claude Code output exceeded the limit.');
    }
  });
  it('emits billed usage before the failed stream closes', async () => {
    const { handler, calls, waitForCall } = await setup(); const res = new Response();
    const pending = handler(request({ ...requestBody, stream: true }), res); await waitForCall(1);
    calls[0]!.child.stdout.write(JSON.stringify({ type: 'stream_event', event: { type: 'content_block_delta', delta: { type: 'text_delta', text: 'part' } } }) + '\n');
    complete(calls[0]!.child, JSON.stringify({ type: 'result', is_error: true, result: 'failed', usage: { input_tokens: 4, output_tokens: 2 } }) + '\n', 1); await pending;
    expect(res.body).toContain('"prompt_tokens":4'); expect(res.body).toContain('"completion_tokens":2'); expect(res.body).not.toContain('[DONE]');
  });
});
