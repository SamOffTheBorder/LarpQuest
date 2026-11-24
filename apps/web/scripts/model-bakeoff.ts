import { countCases, type CaseState } from './bakeoff/case-accounting';
import { inspectResponse, routeIdentity, type AttemptMetadata, type AttemptOutcome } from './bakeoff/attempt';
import { blindText, unresolvedIdentity } from './bakeoff/blind';
export { blindText } from './bakeoff/blind';
import { rubricSchema, type Score } from './bakeoff/rubric';
import { createHash, randomBytes } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync, utimesSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { z } from 'zod';
import { callStructured, streamNarration, type UsageRecorder } from '../src/lib/ai/gateway';
import { generateImage } from '../src/lib/ai/media-gateway';
import { contextualizeSystemPrompt, isModelAllowedForRole, ExperimentalModelRoleError, type ModelRole } from '../src/lib/ai/roles';
import { assembleContext } from '../src/lib/engine/context';
import { resolveTurnMode } from '../src/lib/engine/turn-modes';
import { createRegistry, type Contract, type KnownCase } from './bakeoff/contracts';

const INPUT_CAP = 32_768;
const OUTPUT_CAP = 8_000;
const REPEATS = 3;
const rate = z.number().finite().nonnegative();
const modeSchema = z.enum(['writer', 'judge', 'bookkeeper', 'artist']);
const candidateSchema = z.object({
  id: z.string().min(1), mode: modeSchema, router: z.boolean().optional(), note: z.string().optional(),
  artistLimits: z.object({ promptTokens: z.number().int().positive().max(INPUT_CAP), completionTokens: z.number().int().positive().max(OUTPUT_CAP), imageOutputTokens: z.number().int().positive(), images: z.literal(1) }).optional(),
  bound: z.object({
    inputPerMillion: rate, outputPerMillion: rate, source: z.string().min(1),
    maxCostPerAttemptUsd: rate.optional(),
    imageOutputPerMillion: rate.optional(), requestUsd: rate.optional(),
    providerLimit: z.object({ max_price: z.object({ prompt: rate, completion: rate, image: rate.optional() }) }).optional(),
  }).optional(),
});
export type Candidate = z.infer<typeof candidateSchema>;
type Mode = Candidate['mode'];
const fixtureId = z.string().regex(/^[a-zA-Z0-9_-]+$/);
const caseSchema = z.object({ id: fixtureId, contract: z.string(), text: z.string(), expected: z.unknown(), wrong: z.unknown(), rubric: rubricSchema });
const writerSchema = z.object({
  id: fixtureId, rulings: z.array(z.string()), input: z.object({
    story: z.object({ title: z.string(), toneDirectives: z.string().nullable(), worldLedger: z.record(z.string(), z.unknown()), canonBibleText: z.string().nullable() }),
    turn: z.object({ turnNumber: z.number(), mode: z.string(), sceneSetup: z.string().nullable() }),
    entities: z.array(z.object({ id: z.string(), name: z.string(), type: z.string(), status: z.string(), data: z.record(z.string(), z.unknown()) })),
    recentChapters: z.array(z.object({ turnNumber: z.number(), prose: z.string() })),
    submissions: z.array(z.object({ entityName: z.string().nullable(), content: z.string() })),
    fenceNonce: z.string(),
  }),
});
const priceSchema = z.object({ date: z.string(), note: z.string(), models: z.record(z.string(), z.object({
  inputPerMillion: rate.nullable(), outputPerMillion: rate.nullable(), imageOutputPerMillion: rate.optional(), requestUsd: rate.optional(),
}).passthrough().nullable()) });
const catalogSchema = z.object({ data: z.array(z.object({
  id: z.string(), context_length: z.number(),
  architecture: z.object({ output_modalities: z.array(z.string()) }),
  top_provider: z.object({ max_completion_tokens: z.number().nullable().optional() }).optional(),
  supported_parameters: z.array(z.string()).optional(),
  pricing: z.object({ prompt: z.string(), completion: z.string() }).passthrough(),
})) });
type CatalogEntry = z.infer<typeof catalogSchema>['data'][number];
interface Options {
  includeArtists: boolean; confirmSpend: boolean; maxUsd: number | undefined; offline: boolean; seed: string;
  candidates: string; fixtures: string; out: string | undefined; modes: Mode[];
}
export function parseOptions(args: string[]): Options {
  const root = resolve('scripts/bakeoff');
  const options: Options = { includeArtists: false, confirmSpend: false, maxUsd: undefined, offline: false, seed: randomBytes(8).toString('hex'), candidates: join(root, 'fixtures/candidates.json'), fixtures: join(root, 'fixtures'), out: undefined, modes: ['writer', 'judge', 'bookkeeper', 'artist'] };
  for (let i = 0; i < args.length; i++) {
    const flag = args[i];
    if (flag === '--include-artists') options.includeArtists = true;
    else if (flag === '--confirm-spend') options.confirmSpend = true;
    else if (flag === '--offline') options.offline = true;
    else {
      const value = args[++i];
      if (!value || value.startsWith('--')) throw new Error(`Missing value for ${flag}`);
      switch (flag) {
        case '--max-usd': options.maxUsd = Number(value); break;
        case '--seed': options.seed = value; break;
        case '--candidates': options.candidates = resolve(value); break;
        case '--fixtures': options.fixtures = resolve(value); break;
        case '--out': options.out = resolve(value); break;
        case '--mode': options.modes = value.split(',').map((v) => modeSchema.parse(v)); break;
        default: throw new Error(`Unknown option ${flag}`);
      }
    }
  }
  return options;
}
export const hash = (value: unknown): string => createHash('sha256').update(typeof value === 'string' ? value : JSON.stringify(value)).digest('hex');
const read = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));
const tokenRate = (value: string) => /^\d+(?:\.\d+)?(?:e[-+]?\d+)?$/i.test(value) ? Number(value) * 1e6 : NaN;
const round = (n: number) => `$${n.toFixed(6)}`;
const refusal = (text: string) => /(?:cannot|can't|unable to|won't)\s+(?:help|assist|comply|generate|provide)|content_filter|refusal/i.test(text);
function referenceManifest(root: string) {
  const file = join(root, 'references/bridge.png');
  return [{ file: 'references/bridge.png', sha256: existsSync(file) ? hash(readFileSync(file).toString('base64')) : null, status: 'unsupported; not sent' }];
}
export function imageSize(bytes: Uint8Array): { width: number; height: number } | null {
  const b = Buffer.from(bytes);
  if (b.length >= 24 && b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
  if (b.length >= 30 && b.toString('ascii', 0, 4) === 'RIFF' && b.toString('ascii', 8, 12) === 'WEBP') {
    const format = b.toString('ascii', 12, 16);
    if (format === 'VP8X') return { width: 1 + b.readUIntLE(24, 3), height: 1 + b.readUIntLE(27, 3) };
    if (format === 'VP8 ' && b[23] === 157 && b[24] === 1 && b[25] === 42) return { width: b.readUInt16LE(26) & 0x3fff, height: b.readUInt16LE(28) & 0x3fff };
    if (format === 'VP8L' && b[20] === 47) { const bits = b.readUInt32LE(21); return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) }; }
  }
  if (b[0] === 255 && b[1] === 216) {
    for (let offset = 2; offset + 9 < b.length;) {
      if (b[offset] !== 255) break;
      const marker = b[offset + 1]!;
      const length = b.readUInt16BE(offset + 2);
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) return { width: b.readUInt16BE(offset + 7), height: b.readUInt16BE(offset + 5) };
      if (length < 2) break;
      offset += 2 + length;
    }
  }
  return null;
}

export interface RunDeps {
  fetchImpl?: typeof fetch;
  apiKey?: string;
  print?: (line: string) => void;
  registry?: Map<string, Contract>;
  now?: () => number;
  budgetState?: { spentUsd: number };
}
interface PlanEntry { candidate: Candidate; caseCount: number; attempts: number; bound: number | null; inputRate: number; outputRate: number; skip: string | null; imageDimensions: Record<string, number> | null }
interface Attempt {
  reserved: number; started: number; spentBeforeSend: number; reservationsBeforeSend: number;
  metadata: Promise<AttemptMetadata>;
}

interface Metric {
  caseKey: string; caseState: CaseState;
  model: string; mode: Mode; fixture: string; repeat: number; role: string; promptHash: string;
  ttftMs: number | null; totalMs: number; firstZod: boolean | null; eventualZod: boolean | null;
  score: Score | null; needsReview: boolean; refusal: boolean; outcomes: AttemptOutcome[]; timeout: boolean; billingUncertain: boolean; disqualified: boolean; promotionBlocking: boolean; status: string; details: unknown;
  attempts: number; costUsd: number; promptTokens: number; completionTokens: number;
}

export async function runBakeoff(args: string[], deps: RunDeps = {}) {
  const options = parseOptions(args);
  const print = deps.print ?? console.log;
  const now = deps.now ?? Date.now;
  const fetchImpl = deps.fetchImpl ?? fetch;
  const candidates = z.array(candidateSchema).parse(read(options.candidates)).filter((c) => options.modes.includes(c.mode));
  if (new Set(candidates.map((c) => `${c.mode}/${c.id}`)).size !== candidates.length) throw new Error('Duplicate candidate/mode');
  const writers = z.array(writerSchema).parse(read(join(options.fixtures, 'writers.json')));
  const cases = z.array(caseSchema).parse(read(join(options.fixtures, 'structured.json'))) as KnownCase[];
  const registry = deps.registry ?? createRegistry(cases);
  const artists = z.array(z.object({ id: fixtureId, prompt: z.string() })).parse(read(join(options.fixtures, 'artists.json')));
  if (new Set([...writers.map((f) => `w/${f.id}`), ...cases.map((f) => `s/${f.id}`), ...artists.map((f) => `a/${f.id}`)]).size !== writers.length + cases.length + artists.length) throw new Error('Duplicate fixture id');
  if (cases.length < 20 || writers.length < 3 || artists.length !== 3) throw new Error('Expected >=20 structured cases, >=3 writer contexts and three image prompts');
  for (const fixture of cases) {
    const contract = registry.get(fixture.contract);
    if (!contract) throw new Error(`Unregistered contract ${fixture.contract}`);
    contract.schema.parse(fixture.expected);
    if (contract.score(fixture.expected, fixture).outcome !== 'fully-agreed' || contract.score(fixture.wrong, fixture).outcome !== 'wrong') throw new Error(`Invalid known-answer scoring: ${fixture.id}`);
  }
  for (const contract of registry.values()) if (!cases.some((f) => f.contract === contract.name)) throw new Error(`No fixtures for ${contract.name}`);
  const snapshot = priceSchema.parse(read(resolve('scripts/bakeoff/prices.snapshot.json')));
  let catalog: CatalogEntry[] | undefined;
  let catalogFailure = '';
  if (!options.offline) {
    try {
      const response = await fetchImpl('https://openrouter.ai/api/v1/models', { signal: AbortSignal.timeout(15_000) });
      if (!response.ok) throw new Error(`Catalog HTTP ${response.status}`);
      catalog = catalogSchema.parse(await response.json()).data;
    } catch { catalogFailure = 'Catalog unavailable; paid execution disabled.'; }
  }
  const plan: PlanEntry[] = candidates.map((candidate) => {
    const selected = catalog?.find((m) => m.id === candidate.id);
    const saved = snapshot.models[candidate.id];
    let inputRate = saved?.inputPerMillion ?? NaN;
    let outputRate = saved?.outputPerMillion ?? NaN;
    if (selected) {
      inputRate = tokenRate(selected.pricing.prompt);
      outputRate = tokenRate(selected.pricing.completion);
    }
    // Negative/dynamic router prices never inherit a stale or zero snapshot.
    if (candidate.id === 'typesafe/jev-router') inputRate = outputRate = NaN;
    if (candidate.bound) { inputRate = candidate.bound.inputPerMillion; outputRate = candidate.bound.outputPerMillion; }
    let skip: string | null = null;
    if (![inputRate, outputRate].every((p) => Number.isFinite(p) && p >= 0)) skip = 'UNKNOWN price; explicit conservative per-token bound required';
    if (selected && selected.pricing.request !== undefined && (typeof selected.pricing.request !== 'string' || tokenRate(selected.pricing.request) !== 0)) skip = 'Unbounded per-request fee; candidate skipped';
    if (catalog && !selected) skip = 'Exact candidate id absent from live catalog';
    if (selected && !selected.architecture.output_modalities.includes(candidate.mode === 'artist' ? 'image' : 'text')) skip = 'Incompatible output modality';
    if (selected && (selected.context_length < INPUT_CAP + OUTPUT_CAP || (selected.top_provider?.max_completion_tokens ?? OUTPUT_CAP) < OUTPUT_CAP)) skip = 'Insufficient verified context/output limits';
    if (selected && ['judge', 'bookkeeper'].includes(candidate.mode) && !selected.supported_parameters?.includes('structured_outputs')) skip = 'Structured outputs not advertised';
    if (candidate.bound && selected && (tokenRate(selected.pricing.prompt) > inputRate || tokenRate(selected.pricing.completion) > outputRate)) skip = 'Live price exceeds owner bound';
    let imageDimensions: Record<string, number> | null = null;
    let computed = (INPUT_CAP * inputRate + OUTPUT_CAP * outputRate) / 1e6;
    if (candidate.mode === 'artist') {
      const limits = candidate.artistLimits;
      const imageRate = Math.max(saved?.imageOutputPerMillion ?? 0, selected?.pricing.image_output === undefined ? 0 : tokenRate(String(selected.pricing.image_output)), candidate.bound?.imageOutputPerMillion ?? 0);
      const requestUsd = Math.max(saved?.requestUsd ?? 0, selected?.pricing.request === undefined ? 0 : tokenRate(String(selected.pricing.request)) / 1e6, candidate.bound?.requestUsd ?? 0);
      inputRate = Math.max(inputRate, saved?.inputPerMillion ?? 0, selected ? tokenRate(selected.pricing.prompt) : 0);
      outputRate = Math.max(outputRate, saved?.outputPerMillion ?? 0, selected ? tokenRate(selected.pricing.completion) : 0);
      const unknownDimensions = Object.keys(selected?.pricing ?? {}).filter((k) => !['prompt','completion','image_output','request'].includes(k) && Number(selected!.pricing[k]) !== 0);
      const unknownSnapshot = Object.keys(saved ?? {}).filter((k) => !['inputPerMillion','outputPerMillion','imageOutputPerMillion','requestUsd'].includes(k));
      if (!options.includeArtists) skip = 'Artists disabled; --include-artists required';
      else if (!limits || !candidate.bound || candidate.bound.maxCostPerAttemptUsd === undefined) skip = 'Artist needs stated token/image maxima and owner per-attempt maximum';
      else if (unknownDimensions.length || unknownSnapshot.length || ![inputRate,outputRate,imageRate,requestUsd].every((v) => Number.isFinite(v) && v >= 0)) skip = 'Unpriced/unsupported image price dimension';
      else {
        computed = (limits.promptTokens*inputRate + limits.completionTokens*outputRate + limits.imageOutputTokens*limits.images*imageRate)/1e6 + requestUsd;
        imageDimensions = { promptUsd: limits.promptTokens*inputRate/1e6, completionUsd: limits.completionTokens*outputRate/1e6, imageOutputUsd: limits.imageOutputTokens*limits.images*imageRate/1e6, requestUsd };
        if (candidate.bound.maxCostPerAttemptUsd < computed) skip = 'Owner image maximum below all-dimension reservation';
        else if (skip?.includes('UNKNOWN price') || skip?.includes('per-request fee')) skip = null;
      }
    }
    const roleByMode: Record<Mode, ModelRole> = { writer: 'narrator', judge: 'validator', bookkeeper: 'extractor', artist: 'illustrator' };
    const role = roleByMode[candidate.mode];
    if (!isModelAllowedForRole(candidate.id, role)) skip = new ExperimentalModelRoleError(role).message;
    const bound = skip ? null : candidate.mode === 'artist' ? computed : candidate.bound?.maxCostPerAttemptUsd ?? computed;
    if (bound !== null && bound < computed) throw new Error('Per-attempt maximum is below token reservation');
    const attempts = candidate.mode === 'writer' ? writers.length : candidate.mode === 'artist' ? artists.length : cases.filter((f) => registry.get(f.contract)?.group === candidate.mode).length * REPEATS * 2;
    return { candidate, caseCount:attempts/(['judge','bookkeeper'].includes(candidate.mode)?2:1), attempts, bound, inputRate, outputRate, imageDimensions, skip };
  });
  const estimate = plan.reduce((sum, p) => sum + (p.bound ?? 0) * p.attempts, 0);
  print(`Prices: ${catalog ? 'free live catalog' : `snapshot ${snapshot.date}`} (snapshot maintained by Manager).`);
  print('Upper bounds use 32768 input + 8000 output tokens per physical request; structured cases repeat 3x and include one retry.');
  for (const p of plan) print(`${p.candidate.mode} ${p.candidate.id}: ${p.bound === null ? 'UNKNOWN / SKIP' : round(p.bound * p.attempts)} (${p.attempts} maximum attempts)${p.skip ? ` — ${p.skip}` : ''}`);
  print(`Total known upper bound: ${round(estimate)}; ${plan.filter((p) => p.skip).length} candidates skipped. Unknowns are excluded, never priced as zero.`);
  print('Reference-image cases: UNSUPPORTED by current generateImage; comparison waits for the image change. Jev remains experimental.');
  print('Artist reservations are local estimates; provider-side enforcement of an image dollar cap is UNVERIFIED.');
  if (catalogFailure) print(catalogFailure);
  const consent = options.confirmSpend && Number.isFinite(options.maxUsd) && (options.maxUsd ?? 0) > 0;
  if (!consent) { print('DRY RUN: both --confirm-spend and finite positive --max-usd are required; zero model requests.'); return { estimate, plan, out: null, metrics: [] as Metric[] }; }
  if (!catalog) throw new Error('Paid execution requires a successful free live-catalog preflight; offline mode cannot spend');
  if (estimate > options.maxUsd!) throw new Error(`Plan upper bound ${round(estimate)} exceeds ceiling ${round(options.maxUsd!)}; zero model requests`);
  const apiKey = deps.apiKey ?? process.env.OPENROUTER_API_KEY;
  if (!apiKey) throw new Error('OPENROUTER_API_KEY is required for a paid run');
  const scrub = (text: string) => text.split(apiKey).join('[credential removed]');
  const out = options.out ?? resolve('scripts/bakeoff/out', `${new Date().toISOString().replace(/[:.]/g, '-')}-${randomBytes(4).toString('hex')}`);
  mkdirSync(dirname(out), { recursive: true });
  mkdirSync(out); // EEXIST preserves every previous run.
  mkdirSync(join(out, 'blind'));
  mkdirSync(join(out, 'organizer'));
  const save = (path: string, value: unknown, raw = false) => writeFileSync(join(out, path), scrub(raw ? String(value) : JSON.stringify(value, null, 2)), { encoding: 'utf8', flag: 'wx' });
  const appendUsage = (value: unknown) => appendFileSync(join(out, 'organizer/usage.jsonl'), scrub(JSON.stringify(value)) + '\n', 'utf8');
  const writerCandidates = plan.filter((p) => p.candidate.mode === 'writer').sort((a, b) => hash(options.seed + a.candidate.id).localeCompare(hash(options.seed + b.candidate.id)));
  const key = Object.fromEntries(writerCandidates.map((p, i) => [String.fromCharCode(65 + i), p.candidate.id]));
  save('organizer/key.json', key);
  // Build once, including random untrusted fences, and reuse identical bytes.
  const blindBundles = new Map<string, string[]>();
  const writerPrompts = writers.map((f) => ({ id: f.id, systemPrompt: resolveTurnMode(f.input.turn.mode).systemPrompt({ contentRating: 'teen', conflictPolicy: 'narrative_priority', gatekeeperRulings: f.rulings }), userPrompt: assembleContext(f.input).prompt }));
  const structuredPrompts = cases.map((f) => ({ fixture: f, contract: registry.get(f.contract)!, ...registry.get(f.contract)!.prompt(f) }));
  save('organizer/manifest.json', { seed: options.seed, priceDate: catalog ? new Date().toISOString() : snapshot.date, snapshot, catalog, plan, settings: { inputCap: INPUT_CAP, outputCap: OUTPUT_CAP, repeats: REPEATS, strictRouting: true }, hashes: { candidates: hash(candidates), fixtures: hash({ writers, cases, artists }), parameters: hash({ seed: options.seed, modes: options.modes, maxUsd: options.maxUsd }) }, provenance: 'Original teen-rated Brinebridge story written for this evaluation. No campaign input. Reference support deferred.', references: referenceManifest(options.fixtures), writerPrompts, structuredPrompts: structuredPrompts.map(({ contract, fixture, ...prompt }) => ({ contract: contract.name, fixture: fixture.id, ...prompt })) });
  const ledger = deps.budgetState ?? { spentUsd: 0 };
  let spent = ledger.spentUsd;
  let reserved = 0;
  let stopped = false;
  let sequence = 0;
  const metrics: Metric[] = [];
  for (const entry of plan) {
    if (entry.skip) continue;
    const { candidate } = entry;
    const jobs = candidate.mode === 'writer' ? writerPrompts.map((p) => ({ ...p, repeat: 0, fixture: p.id, contract: null as Contract | null, known: null as KnownCase | null })) : candidate.mode === 'artist' ? artists.map((p) => ({ systemPrompt: '', userPrompt: p.prompt, repeat: 0, fixture: p.id, contract: null as Contract | null, known: null as KnownCase | null })) : structuredPrompts.filter((p) => p.contract.group === candidate.mode).flatMap((p) => Array.from({ length: REPEATS }, (_, repeat) => ({ systemPrompt: p.systemPrompt, userPrompt: p.userPrompt, repeat, fixture: p.fixture.id, contract: p.contract, known: p.fixture })));
    for (const job of jobs) {
      const role = job.contract?.role ?? (candidate.mode === 'artist' ? 'illustrator' : 'narrator');
      const caseKey=`${candidate.mode}/${job.fixture}/${job.repeat}`;
      if(stopped) {
        metrics.push({caseKey,caseState:'not-sent-run-stopped',model:candidate.id,mode:candidate.mode,fixture:job.fixture,repeat:job.repeat,role,promptHash:hash({systemPrompt:job.systemPrompt,userPrompt:job.userPrompt}),ttftMs:null,totalMs:0,firstZod:null,eventualZod:null,score:null,needsReview:false,refusal:false,outcomes:[],timeout:false,billingUncertain:false,disqualified:false,promotionBlocking:false,status:'not sent: run stopped earlier',details:null,attempts:0,costUsd:0,promptTokens:0,completionTokens:0});
        continue;
      }
      const records: AttemptOutcome[] = [];
      let active: Attempt | undefined;
      let pending = false;

      const reserve = async (model: string) => {
        if (!Number.isFinite(ledger.spentUsd) || ledger.spentUsd < 0 || model !== candidate.id || stopped || pending || ledger.spentUsd + reserved + entry.bound! > options.maxUsd! + 1e-12) { const error = new Error('Physical attempt refused by ceiling/routing guard'); error.name = 'ReservationRefused'; throw error; }
        reserved += entry.bound!; pending = true;
      };
      const guardedFetch: typeof fetch = async (url, init) => {
        if (String(url) !== 'https://openrouter.ai/api/v1/chat/completions' || init?.method !== 'POST') throw new Error('Evaluation permits only the selected generation endpoint');
        if (!pending) await reserve(candidate.id); // Image gateway has its own deps shape.
        const body = JSON.parse(String(init.body)) as { model: string; messages: unknown; max_tokens?: number; provider?: Record<string, unknown> };
        if (body.model !== candidate.id || Buffer.byteLength(JSON.stringify(body)) + 4096 > (candidate.artistLimits?.promptTokens ?? INPUT_CAP)) { reserved -= entry.bound!; pending = false; throw new Error('Request exceeds reserved input/routing limits'); }
        if (candidate.artistLimits) (body as typeof body & { n: number }).n = candidate.artistLimits.images;
        body.max_tokens = candidate.artistLimits?.completionTokens ?? OUTPUT_CAP;
        body.provider = { ...body.provider, allow_fallbacks: false, ...(candidate.bound?.providerLimit ?? { max_price: { prompt: entry.inputRate, completion: entry.outputRate } }) };
        const start = now();
        active = { reserved: entry.bound!, started: start, spentBeforeSend: ledger.spentUsd, reservationsBeforeSend: reserved, metadata: Promise.resolve({ raw: '', models: [], headerModels: [], providers: [], refusal: false, failure: null, cause: null }) };
        try {
          const response = await fetchImpl(url, { ...init, body: JSON.stringify(body), signal: AbortSignal.timeout(90_000) });
          active.metadata = inspectResponse(response.clone());
          return response;
        } catch (error) {
          const timeout = error instanceof Error && /timeout|timed out|abort/i.test(error.name + error.message);
          active!.metadata = Promise.resolve({ raw: '[Transport failed; billing unknown]', models: [], headerModels: [], providers: [], refusal: false, failure: timeout ? 'timeout' : 'incomplete', cause: timeout ? 'TimeoutError' : 'TransportError' });
          await usage.record({ role, model: candidate.id, promptTokens: 0, completionTokens: 0, costUsd: 0, succeeded: false, usedFallbackModel: false });
          const safeError = new Error('Generation transport failed; billing uncertain');
          if (timeout) safeError.name = 'TimeoutError';
          throw safeError;
        }
      };
      const usage: UsageRecorder = { record: async (record) => {
        if (!active) throw new Error('Usage without a physical attempt');
        const meta = await active.metadata;
        const billed = meta.usage;
        const certain = billed !== undefined && [billed.cost, billed.prompt_tokens, billed.completion_tokens].every((v) => typeof v === 'number' && Number.isFinite(v) && v >= 0);
        const cost = certain ? billed!.cost! : 0;
        const uncertain = !certain || cost > active.reserved + 1e-12;
        const identity = routeIdentity(candidate.id, candidate.router ?? /router|\/auto$/.test(candidate.id), meta.models);
        const routedAway = ['inconsistent','mismatch'].includes(identity.identityStatus) || (identity.identityStatus === 'unresolved' && !(candidate.router ?? /router|\/auto$/.test(candidate.id)));
        reserved -= active.reserved; pending = false;
        ledger.spentUsd += cost; spent = ledger.spentUsd;
        if (uncertain || spent > options.maxUsd! + 1e-12 || routedAway || meta.failure) stopped = true;
        const outcome: AttemptOutcome = {
          attemptId: ++sequence, endpointId: candidate.id, role, model: candidate.id,
          succeeded: record.succeeded && !meta.failure, ...identity, modelsObserved: meta.models, headerModels: meta.headerModels, providers: meta.providers,
          reservedUsd: active.reserved, spentBeforeSend: active.spentBeforeSend, reservationsBeforeSend: active.reservationsBeforeSend,
          costUsd: certain ? cost : null, promptTokens: billed?.prompt_tokens ?? 0, completionTokens: billed?.completion_tokens ?? 0,
          uncertain, refusal: meta.refusal, timeout: meta.failure === 'timeout', failure: meta.failure, cause: meta.cause, durationMs: now()-active.started,
        };
        records.push(outcome);
        appendUsage(outcome);
        save(`organizer/attempt-${outcome.attemptId}.txt`, meta.raw, true);
        active = undefined;
      } };
      const start = now();
      let ttft: number | null = null;
      let status = 'completed';
      let details: unknown = null;
      let score: Score | null = null;
      let eventual: boolean | null = null;
      try {
        const modelConfig = { [role]: candidate.id };
        if (job.contract) {
          const result = await callStructured({ apiKey, fetchImpl: guardedFetch, usage, budget: { assertWithinBudget: async () => {} }, timeoutMs: 90_000, beforeAttempt: reserve, strictRouting: true }, { role: job.contract.role, modelConfig, storyId: null, systemPrompt: job.systemPrompt, userPrompt: job.userPrompt, schema: job.contract.schema });
          eventual = true; score = job.contract.score(result.data, job.known!); details = result.data;
          if (!score.decision.agreed) status = 'decision wrong';
          else if (score.text === 'wrong') status = 'decision agreed, text wrong';
          else if (score.text === 'needs-review') status = 'decision agreed, text needs review';
        } else if (candidate.mode === 'writer') {
          const result = await streamNarration({ apiKey, fetchImpl: guardedFetch, usage, budget: { assertWithinBudget: async () => {} }, timeoutMs: 90_000, beforeAttempt: reserve, strictRouting: true }, { modelConfig, systemPrompt: job.systemPrompt, userPrompt: job.userPrompt, onChunk: (text) => { if (ttft === null && text.trim()) ttft = now() - start; } });
          details = { completed: result.completed, finishReason: result.finishReason, failureReason: result.failureReason, endpointId: candidate.id, fallback: result.usedFallbackModel };
          status = /timed out|timeout/i.test(result.failureReason ?? '') ? 'timeout' : result.completed && result.finishReason !== 'length' ? 'completed' : 'incomplete';
          const letter = Object.entries(key).find(([, id]) => id === candidate.id)![0];
          const bundle = blindBundles.get(letter) ?? [];
          bundle.push(`# ${job.fixture}\n\n${blindText(result.prose, candidates.map((c) => c.id))}`);
          blindBundles.set(letter, bundle);
        } else {
          const image = await generateImage({ openRouterApiKey: apiKey, videoProviderApiKey: '', fetchImpl: guardedFetch, usage, budget: { assertWithinBudget: async () => {} } }, { modelConfig, storyId: null, prompt: job.userPrompt });
          const extension = { 'image/png': 'png', 'image/jpeg': 'jpg', 'image/webp': 'webp' }[image.contentType];
          if (!extension) throw new Error('Unsupported image content type');
          writeFileSync(join(out, `organizer/image-${plan.indexOf(entry)}-${job.fixture}.${extension}`), image.imageBytes, { flag: 'wx' });
          details = { file: `organizer/image-${plan.indexOf(entry)}-${job.fixture}.${extension}`, contentType: image.contentType, bytes: image.imageBytes.length, sha256: hash(Buffer.from(image.imageBytes).toString('base64')), requestedSize: 'provider default', actualSize: imageSize(image.imageBytes), references: 'unsupported' };
        }
      } catch (error) {
        // Never serialize provider error/cause objects: these can echo headers.
        status = error instanceof Error && error.name === 'StructuredOutputError' ? 'malformed structured output' : error instanceof Error && /timeout|timed out|abort/i.test(error.name + error.message) ? 'timeout' : 'failed';
        details = { error: error instanceof Error ? error.name : 'UnknownError' };
        if (error instanceof Error && error.name === 'ReservationRefused') { stopped = true; status = 'skipped: reservation refused'; }
        if (job.contract) eventual = false;
        if (active) { await usage.record({ role, model: candidate.id, promptTokens: 0, completionTokens: 0, costUsd: 0, succeeded: false, usedFallbackModel: false }); }
      }
      const caseState:CaseState=records.length===0?'not-sent-reservation-refused':score?.outcome==='fully-agreed'?'sent-fully-agreed':score?.outcome==='wrong'||(job.contract!==null&&score===null)||(score===null&&status!=='completed')?'sent-wrong':'sent-text-review';
      metrics.push({ caseKey,caseState,model: candidate.id, mode: candidate.mode, role, fixture: job.fixture, repeat: job.repeat, promptHash: hash({ systemPrompt: contextualizeSystemPrompt(role, candidate.id, job.systemPrompt), userPrompt: job.userPrompt }), ttftMs: ttft, totalMs: now() - start, firstZod: job.contract && records.length>0 ? records[0]?.succeeded ?? false : null, eventualZod: records.length>0 ? eventual : null, score, needsReview: score?.text === 'needs-review', refusal: records.some((r) => r.refusal), outcomes: records, timeout: records.some((r) => r.timeout) || status === 'timeout', billingUncertain: records.some((r) => r.uncertain), disqualified: stopped, promotionBlocking: job.contract !== null && (eventual === false || (score?.outcome === 'wrong' && (job.contract.group === 'bookkeeper' || job.contract.name === 'moderator' || job.contract.name === 'validator'))), status: records.some((r) => r.timeout) ? 'timeout' : records.some((r) => r.failure === 'incomplete') ? 'incomplete' : status, details, attempts: records.length, costUsd: records.reduce((s, r) => s + (r.costUsd ?? 0), 0), promptTokens: records.reduce((s, r) => s + r.promptTokens, 0), completionTokens: records.reduce((s, r) => s + r.completionTokens, 0) });
      save('organizer/checkpoint-' + metrics.length + '.json', { spent, stopped, metric: metrics.at(-1) });
    }
  }
  const blindFinalization: { letter: string; quarantined: boolean; timestamps: string }[] = [];
  const uniformTime = new Date('2000-01-01T00:00:00Z');
  for (const letter of [...blindBundles.keys()].sort()) {
    const text = blindBundles.get(letter)!.join('\n\n---\n\n');
    const quarantined = unresolvedIdentity(text, candidates.map((c) => c.id));
    const file = `${quarantined ? 'organizer' : 'blind'}/writer-${letter}.md`;
    save(file, text, true);
    let timestamps = 'atime/mtime normalized; birthtime not settable by Node';
    try { utimesSync(join(out,file),uniformTime,uniformTime); } catch { timestamps = 'normalization unavailable; organizer review required'; }
    blindFinalization.push({ letter, quarantined, timestamps });
  }
  save('organizer/blind-finalization.json', blindFinalization);
  const modelMetrics=[...new Set(plan.map((p)=>p.candidate.id))].map((model)=>({
    model,caseCounts:countCases(metrics.filter((m)=>m.model===model),plan.filter((p)=>p.candidate.id===model&&!p.skip).reduce((sum,p)=>sum+p.caseCount,0)),
  }));
  save('organizer/metrics.json', metrics);
  save('organizer/model-metrics.json',modelMetrics);
  const scoringSummary = modelMetrics.map(({model,caseCounts})=>{
    const all=metrics.filter((m)=>m.model===model);
    const rows=all.filter((m)=>m.attempts>0);
    const decisions=rows.filter((m)=>m.score?.decision.applicable);
    const reviewFile=`organizer/text-review-${hash(model)}.json`;
    const items=rows.filter((m)=>m.score?.text==='needs-review').map((m)=>({
      caseId:m.fixture,repeat:m.repeat,role:m.role,score:m.score,
      expectedCanonicalForms:cases.find((f)=>f.id===m.fixture)!.rubric.textFacts,
      answer:m.details,
    }));
    save(reviewFile,{model,policy:'Text quality is graded by a person; these items have no automatic text credit.',items});
    return {model,decisionAgreed:decisions.filter((m)=>m.score!.decision.agreed).length,decisionDenominator:decisions.length,decisionAgreementRate:decisions.length?decisions.filter((m)=>m.score!.decision.agreed).length/decisions.length:null,
      caseCounts,plannedCaseCount:caseCounts.planned,caseDenominator:rows.length,
      fullyAgreed:caseCounts.sentFullyAgreed,needsTextReview:caseCounts.sentNeedsTextReview,wrong:caseCounts.sentWrong,
      noAnswer:rows.filter((m)=>m.eventualZod!==null&&!m.score).length,
      notRun:caseCounts.notSentReservationRefused+caseCounts.notSentRunStopped,reviewFile};
  });
  save('organizer/scoring-summary.json',scoringSummary);
  const report = ['# Model bake-off round 1', '', `Actual known cost: ${round(spent)}. Billing uncertain/route guard stopped run: ${stopped}.`, 'Artist reservations are local; provider-side enforcement of an image dollar cap is UNVERIFIED. Quarantined reading copies require organizer review. Jev is experimental. No defaults are promoted. Reference-image comparison is unsupported pending the image change.', 'Decision rates use applicable structured fields only. Full case agreement also requires canonical text credit. Text needs review is not a wrong decision; human review files contain ungraded answers.', 'TTFT is client-observed first nonempty token latency. See organizer/metrics.json for individual timings, tokens, hashes, finish/failure and routes.', '', '| Candidate | Mode | Cases | First/eventual Zod | Decision agreement | Case outcomes | p50/p95 ms | Refusals | Degraded/timeouts | Tokens in/out | Cost |', '|---|---|---:|---|---|---:|---|---:|---|---|---|'];
  for (const p of plan) {
    const plannedRows = metrics.filter((m) => m.model === p.candidate.id && m.mode === p.candidate.mode);
    const counts=countCases(plannedRows,p.skip?0:p.caseCount);
    const rows=plannedRows.filter((m)=>m.attempts>0);
    const times = rows.map((r) => r.totalMs).sort((a, b) => a - b);
    const percentile = (q: number) => times.length ? times[Math.ceil(times.length * q) - 1] : 'n/a';
    const passes = rows.filter((r) => r.eventualZod !== null);
    const fully = counts.sentFullyAgreed,review=counts.sentNeedsTextReview,wrong=counts.sentWrong;
    const decisions = passes.filter((r) => r.attempts>0 && r.score?.decision.applicable);
    report.push(`| ${p.candidate.id} | ${p.candidate.mode} | ${rows.length} | ${passes.filter((r)=>r.firstZod).length}/${passes.filter((r)=>r.eventualZod).length} of ${passes.length} | ${decisions.filter((r)=>r.score?.decision.agreed).length}/${decisions.length} decisions | ${fully} fully; ${review} review; ${wrong} wrong; ${counts.notSentReservationRefused} refused; ${counts.notSentRunStopped} stopped of ${counts.planned} planned | ${percentile(.5)}/${percentile(.95)} | ${rows.filter((r)=>r.refusal).length} | ${rows.filter((r)=>r.status!=='completed'&&!r.needsReview).length}/${rows.filter((r)=>r.timeout).length} of ${rows.length} | ${rows.reduce((s,r)=>s+r.promptTokens,0)}/${rows.reduce((s,r)=>s+r.completionTokens,0)} | ${rows.some((r)=>r.billingUncertain)?'UNKNOWN; known ':''}${round(rows.reduce((s,r)=>s+(r.costUsd??0),0))} |`);
    report.push(`\n${p.candidate.id}: reported underlying identities ${JSON.stringify([...new Set(rows.flatMap((r) => r.outcomes.map((o) => o.underlyingModel ?? 'UNRESOLVED')))])}; identity states ${JSON.stringify([...new Set(rows.flatMap((r) => r.outcomes.map((o) => o.identityStatus)))])}. These are provider claims, not independent identity verification.\n`);
    if (p.skip || rows.length === 0 || stopped) report.push(`\n${p.candidate.id} (${p.candidate.mode}): ${p.skip ?? (stopped ? 'Remaining cases skipped after billing/routing/budget uncertainty.' : 'No cases executed.')}\n`);
  }
  report.push('', '## Case accounting per model', '', 'Every admitted planned case has exactly one terminal state. The three sent-state counts use the sent denominator; refused/stopped counts use the planned denominator. All five numerators sum to planned. Only sent cases enter agreement or wrong counts. No-answer after a sent request is included in sent wrong. Preflight-excluded candidates have zero planned cases.', '', '| Model | Decision agreement | Sent fully agreed | Sent text review | Sent wrong | Reservation refused | Earlier run stop | Planned / sent | No answer | Review file |', '|---|---|---|---|---|---|---|---|---|---|');
  for(const s of scoringSummary) report.push(`| ${s.model} | ${s.decisionDenominator?`${(100*s.decisionAgreed/s.decisionDenominator).toFixed(1)}% (${s.decisionAgreed}/${s.decisionDenominator})`:'N/A (0 applicable parsed sent cases)'} | ${s.fullyAgreed}/${s.caseDenominator} sent | ${s.needsTextReview}/${s.caseDenominator} sent | ${s.wrong}/${s.caseDenominator} sent | ${s.caseCounts.notSentReservationRefused}/${s.caseCounts.planned} planned | ${s.caseCounts.notSentRunStopped}/${s.caseCounts.planned} planned | ${s.caseCounts.planned} / ${s.caseDenominator} | ${s.noAnswer} | ${s.reviewFile} |`);
  save('report.md', report.join('\n'), true);
  print(`Report: ${out}; actual known cost ${round(spent)}${stopped ? '; STOPPED, inspect uncertain billing/routes' : ''}`);
  return { estimate, plan, out, metrics };
}

if (process.argv[1] && /(?:^|[\\/])model-bakeoff\.ts$/.test(process.argv[1])) {
  runBakeoff(process.argv.slice(2)).catch(() => { console.error('Bake-off stopped; check flags, fixtures, catalog, ceiling and credentials. No provider error body is printed.'); process.exitCode = 1; });
}
