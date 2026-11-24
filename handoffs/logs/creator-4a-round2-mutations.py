from pathlib import Path
import subprocess, hashlib, re
root = Path(__file__).resolve().parents[2]
web = root / 'apps/web'
logs = root / 'handoffs/logs'
cases = []
def add(name, path, old, new, test, pattern=None):
    cases.append((name, path, old, new, test, pattern))
add('F1-scrub', 'src/lib/sentry-scrub.ts', "value.replace(TOKEN_PATH, '$1[redacted]')", 'value', 'src/lib/sentry-scrub.test.ts')
for file in ['instrumentation-client.ts', 'sentry.server.config.ts', 'sentry.edge.config.ts']:
    add('F1-hook-' + file, file, '  ...sentryScrubHooks,', '', 'src/lib/sentry-scrub.test.ts', 'attaches every hook')
add('F1-request-error', 'instrumentation.ts', '    scope.addEventProcessor(scrubSentry);', '', 'src/lib/sentry-scrub.test.ts', 'request-error capture')
add('F2-overlay-key', 'src/app/api/creator/overlay/[token]/route.ts', "createHash('sha256').update(token, 'utf8').digest('hex')", 'await callerIp()', 'src/lib/creator/overlay.test.ts')
add('F2-snapshot-key', 'src/app/api/creator/polls/[pollId]/route.ts', '`${session.storyId}:${session.creatorId}:${session.browserId}`', 'session.browserId', 'src/lib/creator/poll-routes.test.ts', 'returns only the public')
add('F2-policy', 'src/lib/rate-limit.ts', 'creator_public_read: { limit: 120,', 'creator_public_read: { limit: 60,', 'src/lib/rate-limit.test.ts')
add('F3-content-length', 'src/lib/creator/public-http.ts', 'if (length !== null && Number(length) > maxBytes) return null;', '', 'src/lib/creator/poll-routes.test.ts', 'rejects oversized Content-Length')
add('F3-stream-cap', 'src/lib/creator/public-http.ts', 'if (size > maxBytes)', 'if (false)', 'src/lib/creator/poll-routes.test.ts', 'caps oversized valid JSON')
add('F4-proxy', 'src/app/api/creator/polls/[pollId]/vote/route.ts', "!isSameOrigin(request.headers.get('origin'), request.headers.get('host'), request.headers.get('x-forwarded-host'))", "request.headers.get('origin') !== new URL(request.url).origin", 'src/lib/creator/poll-routes.test.ts', 'accepts the public forwarded host')
add('F4-origin-removed', 'src/app/api/creator/polls/[pollId]/vote/route.ts', "!isSameOrigin(request.headers.get('origin'), request.headers.get('host'), request.headers.get('x-forwarded-host'))", 'false', 'src/lib/creator/poll-routes.test.ts', 'refuses a missing or different Origin')
# Moving a pre-limit to just after verification proves the DB-work ordering assertion.
for label, path, line, pattern in [
 ('F5-snapshot-IP', 'src/app/api/creator/polls/[pollId]/route.ts', "    await assertWithinRateLimit('creator_public_ip', await callerIp());", 'snapshot IP limit'),
 ('F5-vote-public-IP', 'src/app/api/creator/polls/[pollId]/vote/route.ts', "    await assertWithinRateLimit('creator_public_ip', ip);", 'vote creator_public_ip stops'),
 ('F5-vote-IP', 'src/app/api/creator/polls/[pollId]/vote/route.ts', "    await assertWithinRateLimit('viewer_vote_ip', ip);", 'vote viewer_vote_ip stops'),
]:
    source = (web / path).read_text()
    changed = source.replace(line + chr(10), '').replace('    const session = await verifyViewerRequest(request);', '    const session = await verifyViewerRequest(request);' + chr(10) + line)
    add(label, path, source, changed, 'src/lib/creator/poll-routes.test.ts', pattern)
add('F5-IP-policy', 'src/lib/rate-limit.ts', 'creator_public_ip: { limit: 1200,', 'creator_public_ip: { limit: 12,', 'src/lib/rate-limit.test.ts')
path = 'src/app/viewers/[token]/route.ts'
source = (web / path).read_text()
line = "    await assertWithinRateLimit('viewer_join', await callerIp());"
changed = source.replace(line + chr(10), '').replace("    const resolved = await resolveLinkToken(token, 'viewer');", "    const resolved = await resolveLinkToken(token, 'viewer');" + chr(10) + line)
add('F6-join-order', path, source, changed, 'src/lib/creator/viewer-routes.test.ts', 'limits join before token lookup')
add('F6-invalid-cookie', path, "parseBrowserId(readCookie(request.headers.get('cookie'), BROWSER_COOKIE_NAME))", "readCookie(request.headers.get('cookie'), BROWSER_COOKIE_NAME) ?? null", 'src/lib/creator/viewer-routes.test.ts', 'replaces an invalid browser identity')
add('F6-valid-cookie', path, "parseBrowserId(readCookie(request.headers.get('cookie'), BROWSER_COOKIE_NAME))", 'null', 'src/lib/creator/viewer-routes.test.ts', 'keeps a valid existing browser cookie')
add('F6-cookie-attributes', path, 'const options = audienceCookieOptions(url.hostname);', "const options = { ...audienceCookieOptions(url.hostname), httpOnly: false, secure: false, sameSite: 'strict' as const, path: '/bad', maxAge: 1 };", 'src/lib/creator/viewer-routes.test.ts', 'sets both cookies with the required attributes')
add('F8-link-key', 'src/lib/creator/links.ts', '`${actorId}:${storyId}`', 'actorId', 'src/lib/creator/links.test.ts', 'keyed by actor and story')
summary = []
for name, path, old, new, test, pattern in cases:
    file = web / path
    original = file.read_bytes()
    source = original.decode().replace(chr(13) + chr(10), chr(10))
    assert source.count(old) == 1, (name, source.count(old))
    try:
        file.write_text(source.replace(old, new))
        command = ['node', 'node_modules/vitest/vitest.mjs', 'run', test, '--configLoader', 'native', '--pool', 'threads']
        if pattern: command += ['-t', pattern]
        run = subprocess.run(command, cwd=web, capture_output=True, text=True, encoding="utf-8", errors="replace", timeout=40)
        output = run.stdout + run.stderr
        (logs / ('creator-4a-round2-mutant-' + name + '.log')).write_text(output, encoding='utf-8')
    finally:
        file.write_bytes(original)
    restored = hashlib.sha256(file.read_bytes()).digest() == hashlib.sha256(original).digest()
    totals = ' | '.join(re.findall(r'(?:Test Files|Tests)  [^\n]+', output))
    result = f'{name}: exit={run.returncode}; {totals}; restored={restored}'
    print(result, flush=True)
    summary.append(result)
    assert run.returncode == 1 and 'AssertionError' in output and restored, result
(logs / 'creator-4a-round2-mutations-summary.log').write_text('\n'.join(summary) + '\n')


