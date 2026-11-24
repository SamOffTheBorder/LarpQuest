import { spawn as nodeSpawn } from 'node:child_process';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { mkdir, readdir, unlink, writeFile } from 'node:fs/promises';
import { lstatSync, mkdirSync, readFileSync, readdirSync, rmdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { StringDecoder } from 'node:string_decoder';
import { fileURLToPath } from 'node:url';

export const HOST_INSTRUCTION = 'The program hosting this conversation adds an environment description, a date, a model name and account details. They are not part of the task or the story. Never mention, use or reveal them.';
const MAX_BODY = 4 * 1024 * 1024;
const MAX_OUTPUT = 8 * 1024 * 1024;

export function parseModel(value) {
  if (typeof value !== 'string') return null;
  const match = /^([A-Za-z0-9][A-Za-z0-9._\[\]-]{0,63})(?:@(low|medium|high|xhigh|max))?$/.exec(value);
  return match ? { model: match[1], effort: match[2] } : null;
}

export function validateRequest(body) {
  const model = parseModel(body?.model);
  if (!model || !Array.isArray(body.messages) || typeof (body.stream ?? false) !== 'boolean') throw new Error('Invalid request.');
  const systems = [], turns = [];
  let hasUser = false;
  for (const message of body.messages) {
    if (!message || !['system', 'user', 'assistant'].includes(message.role)) throw new Error('Invalid message.');
    let content = message.content;
    if (Array.isArray(content)) {
      if (content.some(part => !part || part.type !== 'text' || typeof part.text !== 'string')) throw new Error('Only text content is supported.');
      content = content.map(part => part.text).join('');
    }
    if (typeof content !== 'string') throw new Error('Invalid message content.');
    if (message.role === 'system') systems.push(content);
    else {
      if (message.role === 'user') hasUser = true;
      turns.push(`${message.role === 'assistant' ? 'Assistant' : 'User'}: ${content}`);
    }
  }
  if (!hasUser) throw new Error('A user message is required.');
  if (body.response_format?.type === 'json_schema') {
    if (!body.response_format.json_schema?.schema || typeof body.response_format.json_schema.schema !== 'object') throw new Error('Invalid JSON schema.');
    systems.push(`Answer with JSON only matching this schema:\n${JSON.stringify(body.response_format.json_schema.schema)}`);
  } else if (body.response_format?.type === 'json_object') systems.push('Answer with JSON only.');
  systems.push(HOST_INSTRUCTION);
  return { ...model, wireModel: body.model, stream: body.stream ?? false, system: systems.join('\n\n'), input: turns.join('\n\n') };
}

export function buildArguments(request, promptPath) {
  return ['-p', '--model', request.model, ...(request.effort ? ['--effort', request.effort] : []), '--system-prompt-file', promptPath, '--output-format', request.stream ? 'stream-json' : 'json', ...(request.stream ? ['--include-partial-messages', '--verbose'] : []), '--no-session-persistence', '--safe-mode', '--strict-mcp-config', '--tools', '', '--permission-prompts', 'none', '--disable-slash-commands', '--setting-sources', '', '--restricted'];
}

export function buildChildEnvironment(env, platform = process.platform) {
  const allowed = platform === 'win32' ? ['PATH', 'PATHEXT', 'SYSTEMROOT', 'COMSPEC', 'USERPROFILE', 'HOME', 'HOMEDRIVE', 'HOMEPATH', 'APPDATA', 'LOCALAPPDATA', 'TEMP', 'TMP', 'USERNAME'] : ['PATH', 'HOME', 'TMPDIR', 'LANG'];
  return Object.fromEntries(Object.entries(env).filter(([key, value]) => value !== undefined && allowed.includes(platform === 'win32' ? key.toUpperCase() : key)));
}

export function convertUsage(usage = {}) {
  const prompt_tokens = (usage.input_tokens ?? 0) + (usage.cache_creation_input_tokens ?? 0) + (usage.cache_read_input_tokens ?? 0);
  const completion_tokens = usage.output_tokens ?? 0;
  return { prompt_tokens, completion_tokens, total_tokens: prompt_tokens + completion_tokens };
}

export function convertResult(result, model) {
  return { id: result.uuid ?? randomUUID(), object: 'chat.completion', model, choices: [{ index: 0, message: { role: 'assistant', content: result.result }, finish_reason: 'stop' }], usage: convertUsage(result.usage) };
}

export function convertStreamLine(line) {
  let item;
  try { item = JSON.parse(line); } catch { return {}; }
  if (!item || typeof item !== 'object' || typeof item.type !== 'string') return {};
  if (item.type === 'result') return { result: item };
  const event = item.type === 'stream_event' ? item.event : null;
  if (event?.type === 'message_delta') return { usage: event.usage };
  if (event?.type === 'content_block_delta' && event.delta?.type === 'text_delta' && typeof event.delta.text === 'string') return { sse: `data: ${JSON.stringify({ choices: [{ index: 0, delta: { content: event.delta.text } }] })}\n\n` };
  return {};
}

export function mapFailure(result, stderr = '', timedOut = false, cwd = '') {
  if (timedOut) return { status: 504, message: 'Claude Code timed out.' };
  const reason = typeof result?.result === 'string' ? result.result : (typeof result?.terminal_reason === 'string' ? result.terminal_reason : '');
  const limit = result?.api_error_status === 429 || /rate[_ -]?limit|usage[_ -]?limit|spend[_ -]?limit/i.test(`${result?.terminal_reason ?? ''} ${reason} ${stderr}`);
  // Program output can echo the prompt; only fixed, known terminal reasons are safe to return.
  const safeReason = ['api_error', 'rate_limit', 'usage_limit', 'spend_limit'].includes(result?.terminal_reason) ? ` (${result.terminal_reason})` : '';
  return { status: limit ? 429 : 502, message: `Claude Code ${limit ? 'limit reached' : 'failed'}${safeReason}.` };
}

function sendJson(res, status, payload) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(payload));
}

function tokenMatches(header, token) {
  const digest = value => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(header ?? ''), digest(`Bearer ${token}`));
}

export function startupPolicy(env) {
  if (env.CLAUDE_BRIDGE_TOKEN) return { ok: true, message: '' };
  if (env.CLAUDE_BRIDGE_ALLOW_NO_TOKEN === '1') return { ok: true, message: 'Warning: any program on this computer can use the subscription through this bridge.' };
  return { ok: false, message: 'Claude bridge requires a session token.' };
}

export const SHUTDOWN_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGBREAK', 'SIGHUP'];
export function createLifecycle({ tempRoot = tmpdir(), treeKill = defaultTreeKill, unlink: removePrompt = unlink, timeoutMs = 600000, now = Date.now, processCheck = process.kill } = {}) {
  const root = join(tempRoot, 'storyforge-claude-bridge');
  const cwd = join(root, 'cwd'), promptsRoot = join(root, 'prompts'), prompts = join(promptsRoot, randomUUID());
  const children = new Set(), files = new Set();
  const exited = new WeakSet();
  let initialized = false, shutDown = false;
  const uuidFile = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\.txt$/i;
  const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  function directory(path) {
    try { const stat = lstatSync(path); if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Unsafe bridge directory.'); }
    catch (error) { if (error.code !== 'ENOENT') throw error; mkdirSync(path); const stat = lstatSync(path); if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error('Unsafe bridge directory.'); }
  }
  function recover() {
    if (initialized) return;
    directory(root); directory(cwd); directory(promptsRoot);
    directory(prompts);
    writeFileSync(join(prompts, 'owner'), String(process.pid), { flag: 'wx', mode: 0o600 });
    initialized = true;
    const oldEnough = path => now() - lstatSync(path).mtimeMs > timeoutMs + 60000;
    for (const name of readdirSync(promptsRoot)) {
      const path = join(promptsRoot, name);
      if (path === prompts) continue;
      let stat;
      try { stat = lstatSync(path); } catch (error) { if (error.code === 'ENOENT') continue; throw error; }
      if (uuidFile.test(name) && !stat.isDirectory()) {
        if (oldEnough(path)) unlinkSync(path);
      } else if (uuid.test(name) && stat.isDirectory() && !stat.isSymbolicLink()) {
        const owner = join(path, 'owner'); let stale = false;
        try {
          const ownerStat = lstatSync(owner);
          if (!ownerStat.isFile() || ownerStat.isSymbolicLink()) throw new Error('Invalid owner.');
          const value = readFileSync(owner, 'utf8').trim();
          if (!/^[1-9]\d*$/.test(value) || !Number.isSafeInteger(Number(value))) throw new Error('Invalid owner.');
          try { processCheck(Number(value), 0); } catch (error) { if (error.code === 'ESRCH') stale = true; }
        } catch { stale = oldEnough(path); }
        if (!stale) continue;
        for (const item of readdirSync(path)) if (uuidFile.test(item) || item === 'owner') {
          const leaf = join(path, item);
          if (!lstatSync(leaf).isDirectory()) unlinkSync(leaf);
        }
        try { rmdirSync(path); } catch (error) { if (error.code !== 'ENOTEMPTY' && error.code !== 'EEXIST') throw error; }
      }
    }
  }
  function track(child) {
    children.add(child);
    const mark = () => { exited.add(child); children.delete(child); };
    child.once('exit', mark); child.once('close', mark);
    child.once('error', () => { if (!child.pid) mark(); });
  }
  const alive = child => children.has(child) && !exited.has(child);
  function shutdown() {
    if (shutDown) return; shutDown = true;
    for (const child of children) { try { if (alive(child)) treeKill(child, true); } catch {} }
    for (const file of files) { try { unlinkSync(file); } catch {} }
  }
  return { cwd, prompts, promptsRoot, children, files, recover, shutdown, track, alive, removePrompt };
}

function defaultTreeKill(child, synchronous = false) {
  if (process.platform === 'win32') {
    if (!child.pid) return;
    if (synchronous) spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore', timeout: 1000 });
    else {
      const killer = nodeSpawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
      killer.on('error', () => {});
    }
  } else child.kill('SIGKILL');
}

export function createRequestHandler({ spawn = nodeSpawn, env = process.env, tempRoot = tmpdir(), log = console.log, treeKill = defaultTreeKill, graceMs = 5000, clock = { setTimeout, clearTimeout, now: Date.now }, lifecycle = createLifecycle({ tempRoot, treeKill, timeoutMs: Math.max(1, Number.parseInt(env.CLAUDE_BRIDGE_TIMEOUT_MS, 10) || 600000) }) } = {}) {
  const { cwd, prompts, children, files } = lifecycle;
  const limit = Math.max(1, Number.parseInt(env.CLAUDE_BRIDGE_MAX_CONCURRENT, 10) || 2);
  const timeout = Math.max(1, Number.parseInt(env.CLAUDE_BRIDGE_TIMEOUT_MS, 10) || 600000);
  const bin = env.CLAUDE_BIN || 'claude';
  let active = 0, quarantined = 0, starting = false, healthCache, healthUntil = 0, healthPending, healthChild;
  const queue = [];
  function dispatch() {
    if (!starting && active < limit && queue.length) {
      const waiter = queue.shift();
      active++; starting = true;
      waiter.resolve(() => { starting = false; dispatch(); });
    }
  }
  function cancelWaiter(waiter) {
    const index = queue.indexOf(waiter);
    if (index !== -1) { queue.splice(index, 1); waiter.resolve(null); }
  }
  function release() { active--; dispatch(); }
  async function prepare() {
    lifecycle.recover();
    await mkdir(cwd, { recursive: true });
    await mkdir(prompts, { recursive: true });
    if ((await readdir(cwd)).length) throw new Error('Bridge working directory is not empty.');
  }
  async function health() {
    if (healthChild && lifecycle.alive(healthChild) && !healthPending) return null;
    if (healthCache !== undefined && clock.now() < healthUntil) return healthCache;
    if (healthPending) return healthPending;
    healthPending = (async () => {
      try {
        await prepare();
        return await new Promise(done => {
          let output = '', settled = false, timer, forceTimer, settleTimer, proc;
          const finish = value => {
            if (settled) return; settled = true;
            clock.clearTimeout(timer); clock.clearTimeout(forceTimer); clock.clearTimeout(settleTimer);
            done(value);
          };
          try {
            proc = spawn(bin, ['--version'], { cwd, env: buildChildEnvironment(env), shell: false });
            healthChild = proc; lifecycle.track(proc);
            timer = clock.setTimeout(() => {
              forceTimer = clock.setTimeout(() => {
                try { if (lifecycle.alive(proc)) treeKill(proc); } catch {}
                if (!settled) settleTimer = clock.setTimeout(() => finish(null), graceMs);
              }, graceMs);
              try { proc.kill(); } catch {}
            }, Math.min(timeout, 10000));
            proc.stdout.on('data', chunk => { try { output = (output + chunk).slice(0, 1024); } catch { finish(null); } });
            proc.on('error', () => finish(null));
            proc.on('close', code => finish(code === 0 && output.trim() ? output.trim() : null));
          } catch { finish(null); }
        });
      } catch { return null; }
    })();
    try {
      healthCache = await healthPending;
      healthUntil = clock.now() + 30000;
      return healthCache;
    } finally { healthPending = undefined; }
  }
  return async (req, res) => {
    const started = clock.now();
    let info, status = 500, usage = convertUsage(), child, disconnected = false, waiter, cancelProcess, timedOut = false, deadline, bodyReading = false, bodyExpired = false;
    const cancel = () => {
      if (waiter) cancelWaiter(waiter);
      if (cancelProcess) cancelProcess();
    };
    res.on('close', () => { if (!res.writableFinished) { disconnected = true; cancel(); } });
    try {
      if (req.headers.origin !== undefined) { status = 403; sendJson(res, status, { error: { message: 'Origin is not allowed.' } }); return; }
      if (req.method === 'GET' && req.url === '/health') {
        const version = await health();
        status = version ? 200 : 503;
        if (!disconnected) sendJson(res, status, version ? { ok: true, version } : { error: { message: 'Claude Code is unavailable.' } });
        return;
      }
      if (req.method !== 'POST' || req.url !== '/v1/chat/completions') { status = 404; sendJson(res, status, { error: { message: 'Not found.' } }); return; }
      if (env.CLAUDE_BRIDGE_TOKEN && !tokenMatches(req.headers.authorization, env.CLAUDE_BRIDGE_TOKEN)) { status = 401; sendJson(res, status, { error: { message: 'Unauthorized.' } }); return; }
      deadline = clock.setTimeout(() => { timedOut = true; if (bodyReading) { bodyExpired = true; req.destroy(); } cancel(); }, timeout);
      const chunks = []; let size = 0;
      bodyReading = true;
      try { for await (const chunk of req) { size += chunk.length; if (size > MAX_BODY) { status = 413; sendJson(res, status, { error: { message: 'Request too large.' } }); return; } chunks.push(chunk); } }
      finally { bodyReading = false; }
      try { info = validateRequest(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch { status = 400; sendJson(res, status, { error: { message: 'Invalid request.' } }); return; }
      if (disconnected) return;
      if (timedOut) { status = 504; sendJson(res, status, { error: { message: 'Claude Code timed out.' } }); return; }
      if ((active >= limit && quarantined === active) || queue.length >= 8 + Math.max(0, limit - active)) { status = 503; sendJson(res, status, { error: { message: 'Claude bridge is busy. Try again.' } }); return; }
      const startNext = await new Promise(resolveSlot => { waiter = { resolve: resolveSlot }; queue.push(waiter); dispatch(); });
      waiter = undefined;
      if (!startNext) {
        if (!disconnected) { status = 504; sendJson(res, status, { error: { message: 'Claude Code timed out.' } }); }
        return;
      }
      let startedProcess = false;
      try {
        if (disconnected || timedOut) {
          if (!disconnected) { status = 504; sendJson(res, status, { error: { message: 'Claude Code timed out.' } }); }
          return;
        }
        await prepare();
        const promptPath = join(prompts, `${randomUUID()}.txt`);
        files.add(promptPath);
        try {
          await writeFile(promptPath, info.system, { mode: 0o600, flag: 'wx' });
          if (disconnected || timedOut) {
            if (!disconnected) { status = 504; sendJson(res, status, { error: { message: 'Claude Code timed out.' } }); }
            return;
          }
          const outcome = await new Promise(done => {
            let stdout = '', stdoutBytes = 0, stderr = '', pending = '', result, failedResult, fallbackUsage, emitted = false, stopped = false, settled = false, forceTimer, settleTimer, failureMessage;
            const decoder = new StringDecoder('utf8');
            const finish = code => {
              if (settled) return;
              try {
                if (info.stream && !stopped) {
                  pending += decoder.end();
                  if (pending) processLine(pending);
                }
                if (!info.stream) { try { result = JSON.parse(stdout); } catch {} }
              } catch { failureMessage = 'Claude bridge could not read program output.'; }
              settled = true;
              clock.clearTimeout(forceTimer); clock.clearTimeout(settleTimer);
              cancelProcess = undefined;
              done({ code, result, failedResult, stderr, fallbackUsage, emitted, failureMessage });
            };
            const stop = message => {
              if (stopped || settled) return;
              stopped = true;
              if (message) failureMessage = message;
              forceTimer = clock.setTimeout(() => {
                try { if (child && lifecycle.alive(child)) treeKill(child); } catch {}
                if (!settled) settleTimer = clock.setTimeout(() => finish(-1), graceMs);
              }, graceMs);
              try { child?.kill(); } catch {}
            };
            cancelProcess = () => stop();
            const processLine = line => {
              const converted = convertStreamLine(line);
              if (converted.result) {
                result = converted.result;
                if (result.is_error) failedResult = result;
              }
              if (converted.usage) fallbackUsage = converted.usage;
              if (converted.sse && !disconnected) {
                if (!res.headersSent) res.writeHead(200, { 'Content-Type': 'text/event-stream' });
                emitted = true;
                if (!res.write(converted.sse)) {
                  child.stdout.pause();
                  res.once('drain', () => { if (!settled && !stopped) child.stdout.resume(); });
                }
              }
            };
            try {
              child = spawn(bin, buildArguments(info, promptPath), { cwd, env: buildChildEnvironment(env), shell: false });
              lifecycle.track(child);
              startedProcess = true; startNext();
              child.stdout.on('data', chunk => {
                try {
                  if (stopped) return;
                  if (!info.stream) {
                    stdoutBytes += chunk.length;
                    if (stdoutBytes > MAX_OUTPUT) { stop('Claude Code output exceeded the limit.'); return; }
                    stdout += chunk;
                  } else {
                    pending += decoder.write(chunk);
                    const lines = pending.split('\n'); pending = lines.pop();
                    for (const line of lines) {
                      if (Buffer.byteLength(line) > MAX_OUTPUT) { stop('Claude Code output exceeded the limit.'); return; }
                      processLine(line);
                    }
                    if (Buffer.byteLength(pending) > MAX_OUTPUT) stop('Claude Code output exceeded the limit.');
                  }
                } catch { stop('Claude bridge could not read program output.'); }
              });
              child.stderr.on('data', chunk => { try { stderr = (stderr + chunk).slice(0, 300); } catch { stop('Claude bridge could not read program output.'); } });
              child.on('error', () => finish(-1));
              child.on('close', finish);
              child.stdin.on('error', () => {});
              child.stdin.end(info.input);
              if (disconnected || timedOut) stop();
            } catch { if (child) stop('Claude bridge could not start the program.'); else finish(-1); }
          });
          const result = outcome.failedResult ?? outcome.result;
          const reportedUsage = result?.usage ?? outcome.result?.usage ?? outcome.fallbackUsage;
          if (reportedUsage) usage = convertUsage(reportedUsage);
          if (disconnected) return;
          if (timedOut || outcome.failureMessage || outcome.code !== 0 || !result || result.is_error || typeof result.result !== 'string' || !result.result.trim()) {
            const failure = mapFailure(result, outcome.stderr, timedOut, cwd);
            status = outcome.failureMessage && !timedOut ? 502 : failure.status;
            const message = outcome.failureMessage && !timedOut ? outcome.failureMessage : failure.message;
            if (outcome.emitted) {
              if (reportedUsage) res.write(`data: ${JSON.stringify({ choices: [], usage })}\n\n`);
              res.write(`data: ${JSON.stringify({ error: { message } })}\n\n`); res.end();
            } else sendJson(res, status, { error: { message }, ...(reportedUsage ? { usage } : {}) });
            return;
          }
          status = 200;
          if (info.stream) {
            if (!res.headersSent) res.writeHead(status, { 'Content-Type': 'text/event-stream' });
            res.end(`data: ${JSON.stringify({ choices: [], usage })}\n\ndata: [DONE]\n\n`);
          } else sendJson(res, status, convertResult(result, info.wireModel));
        } finally {
          try { await lifecycle.removePrompt(promptPath); files.delete(promptPath); }
          catch (error) { if (error.code === 'ENOENT') files.delete(promptPath); else log('Claude bridge could not remove a temporary prompt file.'); }
        }
      } finally {
        if (!startedProcess) startNext();
        if (child && lifecycle.alive(child)) {
          quarantined++;
          let released = false;
          const releaseChild = () => { if (!released) { released = true; quarantined--; release(); } };
          child.once('exit', releaseChild); child.once('close', releaseChild);
        } else release();
      }
    } catch {
      status = timedOut ? 504 : req.method === 'GET' && req.url === '/health' ? 503 : 502;
      if (!res.headersSent && !disconnected && !bodyExpired) sendJson(res, status, { error: { message: 'Claude bridge failed.' } });
      else if (!disconnected && !res.writableFinished && !bodyExpired) res.end();
    } finally {
      clock.clearTimeout(deadline);
      log(`${new Date().toISOString()} model=${info?.model ?? '-'} effort=${info?.effort ?? '-'} stream=${info?.stream ?? false} status=${disconnected ? 'disconnected' : status} duration_ms=${clock.now() - started} prompt_tokens=${usage.prompt_tokens} completion_tokens=${usage.completion_tokens}`);
    }
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const policy = startupPolicy(process.env);
  if (!policy.ok) { console.error(policy.message); process.exitCode = 1; }
  else {
    if (policy.message) console.error(policy.message);
    const timeoutMs = Math.max(1, Number.parseInt(process.env.CLAUDE_BRIDGE_TIMEOUT_MS, 10) || 600000);
    const lifecycle = createLifecycle({ timeoutMs });
    for (const signal of SHUTDOWN_SIGNALS) process.on(signal, () => { lifecycle.shutdown(); process.exit(0); });
    process.on('beforeExit', lifecycle.shutdown);
    process.on('exit', lifecycle.shutdown);
    const server = createServer(createRequestHandler({ lifecycle }));
    server.on('error', () => { console.error('Claude bridge could not bind its port.'); process.exitCode = 1; });
    server.listen(Number.parseInt(process.env.CLAUDE_BRIDGE_PORT, 10) || 8791, '127.0.0.1', () => {
      try { lifecycle.recover(); }
      catch { console.error('Claude bridge could not prepare its working directories.'); process.exitCode = 1; server.close(); }
    });
  }
}
