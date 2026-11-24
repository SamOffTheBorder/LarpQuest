import 'server-only';

import { z } from 'zod';

import type { ModelConfig, ModelRole } from '@/lib/ai/roles';
import {
  contextualizeSystemPrompt,
  isOllamaModel,
  isClaudeCodeModel,
  localRouteFor,
  needsNoOpenRouterKey,
  parseClaudeCodeModel,
  RECOMMENDED_FREE_MODEL,
  resolveModel,
} from '@/lib/ai/roles';
import { untrustedSections } from '@/lib/ai/untrusted';
import { serverEnv } from '@/lib/env';

/**
 * The model gateway: OpenRouter, plus a local Ollama server for any role
 * whose resolved model carries the `ollama/` prefix (see `roles.ts`).
 *
 * Every call goes through `callStructured`, `embedText`, or
 * `streamNarration`. All three resolve their model from a role, check the
 * injected `BudgetGuard` before spending, and report usage through the
 * injected `UsageRecorder` — including on failure, since a provider may have
 * already billed tokens by the time an error surfaces. Ollama calls cost
 * $0, so they always pass the budget check and record `costUsd: 0` — no
 * special-casing needed in `budget.ts` or `spend.ts`.
 *
 * Both providers are reached through the same OpenAI-compatible
 * chat-completions shape — Ollama serves one at `/v1` — so one request/parse
 * path covers both; `deps.baseUrl`/`deps.apiKey` are what actually differ per
 * call, resolved by the caller (see `lib/ai/api-key.ts`) from the model's
 * prefix.
 *
 * The HTTP client is injected as `fetchImpl` so tests never hit the network.
 */

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';
export interface UsageRecorder {
  record(entry: {
    role: ModelRole;
    model: string;
    promptTokens: number;
    completionTokens: number;
    costUsd: number;
    succeeded: boolean;
    usedFallbackModel: boolean;
  }): Promise<void>;
}

/**
 * Pre-call spend enforcement. Throws `SpendCapExceededError` when the story or
 * user has reached its cap.
 *
 * Injected alongside the UsageRecorder rather than called at the call sites,
 * for the same reason model resolution lives here: a check a call site can
 * forget is not a hard stop. See `lib/ai/budget.ts` for the policy and
 * `lib/ai/spend.ts` for the implementation.
 */
export interface BudgetGuard {
  assertWithinBudget(): Promise<void>;
}

export interface GatewayDeps {
  /** Evaluation only: reserve each physical request, including structured retries. */
  beforeAttempt?: (model: string) => Promise<void>;
  /** Evaluation only: forbid implicit provider substitution. */
  strictRouting?: boolean;
  /** OpenRouter key. Unused for a call whose resolved model is `ollama/...`. */
  apiKey: string;
  /**
   * Base URL for a local Ollama server, e.g. `http://localhost:11434`.
   * Only used when a role resolves to an `ollama/...` model. Optional at
   * every call site — defaults to `serverEnv().OLLAMA_BASE_URL`, which
   * itself defaults to Ollama's standard local port, so no caller needs to
   * thread this through just to support local models.
   */
  ollamaBaseUrl?: string;
  claudeBridgeUrl?: string;
  claudeBridgeToken?: string;
  /** Optional override for tests. Defaults to `serverEnv().OLLAMA_KEEP_ALIVE`. Unused for OpenRouter calls. */
  ollamaKeepAlive?: string;
  /** Optional override for tests or a deployment with a different latency budget. */
  timeoutMs?: number;
  fetchImpl?: typeof fetch;
  usage: UsageRecorder;
  budget: BudgetGuard;
}

interface OpenRouterUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  // OpenRouter reports cost directly when usage.include is requested, rather
  // than requiring the caller to price tokens against a rate table that goes
  // stale the moment a provider changes pricing. Ollama has no such field —
  // local inference costs $0, so callers default this to 0 rather than
  // reading it from the response.
  cost?: number;
  // Ollama's OpenAI-compat endpoint reports token counts under these names
  // instead of prompt_tokens/completion_tokens on at least some versions;
  // both are read defensively so a future Ollama update that adds the
  // OpenAI-standard names does not silently zero out usage logging.
  prompt_eval_count?: number;
  eval_count?: number;
}

interface OpenRouterChoice {
  message?: { content?: string | null };
  delta?: { content?: string | null };
  finish_reason?: string | null;
}

interface OpenRouterResponse {
  choices?: OpenRouterChoice[];
  usage?: OpenRouterUsage;
  done?: boolean;
}

/**
 * Normalize usage across both providers: OpenRouter's `prompt_tokens` /
 * `completion_tokens` / `cost`, or Ollama's `prompt_eval_count` /
 * `eval_count` with no cost field at all (local inference is free).
 */
function normalizeUsage(usage: OpenRouterUsage | undefined): {
  promptTokens: number;
  completionTokens: number;
  costUsd: number;
} {
  const tokens = (value: unknown): number =>
    typeof value === 'number' && Number.isFinite(value) && value >= 0 ? Math.floor(value) : 0;
  const rawCost: unknown = usage?.cost;
  const cost = typeof rawCost === 'string'
    ? (/^\d+(?:\.\d+)?(?:[eE][+-]?\d+)?$/.test(rawCost.trim()) ? Number(rawCost.trim()) : 0)
    : rawCost;
  return {
    promptTokens: tokens(usage?.prompt_tokens ?? usage?.prompt_eval_count),
    completionTokens: tokens(usage?.completion_tokens ?? usage?.eval_count),
    costUsd: typeof cost === 'number' && Number.isFinite(cost) && cost >= 0 ? cost : 0,
  };
}

const FAILED_USAGE_WAIT_MS = 2_000;

async function recordFailedUsage(usage: UsageRecorder, entry: Parameters<UsageRecorder['record']>[0]): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      Promise.resolve().then(() => usage.record(entry)).catch(() => {}),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, FAILED_USAGE_WAIT_MS); }),
    ]);
  } finally {
    if (timer !== undefined) clearTimeout(timer);
  }
}

const MAX_STRUCTURED_ATTEMPTS = 2; // one shot, one retry, per Part 5.1 / ai-gateway spec

/**
 * Output-token ceilings sent as `max_tokens` on every chat-completion request.
 * Never omitted (see `postChatCompletionOnce`'s comment on why) — sized well
 * above what any real response from this app needs, so nothing is truncated,
 * while staying far below the tens-of-thousands-of-tokens ceiling OpenRouter
 * defaults to for many models when the field is left unset.
 *
 * `STRUCTURED_MAX_TOKENS` covers the largest JSON document any structured
 * role produces (a full six-section premise with a full cast comfortably
 * fits well under this). `NARRATION_MAX_TOKENS` is higher because a chapter
 * is prose, not a compact JSON shape.
 */
const STRUCTURED_MAX_TOKENS = 8_000;
const NARRATION_MAX_TOKENS = 8_000;

export class StructuredOutputError extends Error {
  constructor(
    readonly role: ModelRole,
    readonly attempts: number,
    readonly lastRawResponse: string,
    cause: unknown,
  ) {
    super(
      `Structured output for role "${role}" failed validation after ${attempts} attempt(s).`,
      { cause },
    );
    this.name = 'StructuredOutputError';
  }
}

/**
 * A configured OpenRouter free model can disappear or stop being free without
 * the story configuration changing. Keep this distinct so the UI can offer a
 * one-click, cataloged replacement instead of making the user copy an error.
 */
export class ModelUnavailableError extends Error {
  constructor(
    readonly role: ModelRole,
    readonly model: string,
    readonly recommendedModel: string = RECOMMENDED_FREE_MODEL,
    providerMessage?: string,
  ) {
    super(
      `The configured ${role} model "${model}" is unavailable for free. ` +
        `Use the recommended fallback "${recommendedModel}" in Model settings, then retry generation.`,
    );
    this.name = 'ModelUnavailableError';
    // Retain the provider detail for server-side inspection without putting
    // it into the user-facing message or SSE payload.
    if (providerMessage !== undefined) this.cause = providerMessage;
  }
}

/**
 * OpenRouter rejects a request before generation when the account cannot
 * cover its maximum possible cost. Keep the provider payload as the cause for
 * server-side diagnostics, but never send its JSON (which can contain account
 * metadata) to the browser.
 */
export class ProviderCreditError extends Error {
  constructor(providerMessage: string) {
    super(
      'OpenRouter needs more credit to generate this. Add credit to OpenRouter, or use the local Ollama model preset, then try again.',
      { cause: providerMessage },
    );
    this.name = 'ProviderCreditError';
  }
}

/** A free hosted model can be temporarily saturated without charging anything. */
export class ProviderRateLimitError extends Error {
  constructor(providerMessage: string, claude = false) {
    super(
      claude ? 'Claude subscription limit reached. Try again after it resets, or switch this role to another model in settings.' : 'OpenRouter\'s free-model capacity is temporarily rate-limited. Wait a minute and retry, choose another free OpenRouter model, or use the local Ollama preset.',
      { cause: providerMessage },
    );
    this.name = 'ProviderRateLimitError';
  }
}

function providerErrorMessage(body: string): string {
  try {
    const parsed = JSON.parse(body) as { error?: { message?: unknown } };
    const message = parsed.error?.message;
    return typeof message === 'string' ? message : body;
  } catch {
    return body;
  }
}

function errorForProviderResponse(
  response: Response,
  model: string,
  role: ModelRole,
  body: string,
  streaming: boolean,
): Error {
  const message = providerErrorMessage(body);
  if (
    response.status === 404 && !isClaudeCodeModel(model) &&
    model !== RECOMMENDED_FREE_MODEL &&
    /(?:unavailable|not available)\s+for\s+free/i.test(message)
  ) {
    return new ModelUnavailableError(role, model, RECOMMENDED_FREE_MODEL, message);
  }

  if (
    response.status === 402 &&
    !needsNoOpenRouterKey(model) &&
    /(?:credit|balance|budget|fund)/i.test(message)
  ) {
    return new ProviderCreditError(message);
  }

  if (response.status === 429 && !isOllamaModel(model)) {
    return new ProviderRateLimitError(message, isClaudeCodeModel(model));
  }

  const providerLabel = localRouteFor(model)?.label ?? 'OpenRouter';
  // Provider bodies can include internal metadata and echoed request details.
  // They are useful in logs, but are not a safe or helpful UI message.
  return new Error(`${providerLabel}${streaming ? ' streaming' : ''} request failed (${response.status}).`, {
    cause: body,
  });
}

interface CallStructuredArgs<T> {
  role: ModelRole;
  modelConfig: ModelConfig | null | undefined;
  systemPrompt: string;
  userPrompt: string;
  schema: z.ZodType<T>;
  storyId: string | null;
  /** Optional signed image URLs for vision-capable OpenRouter/Ollama models. */
  referenceImageUrls?: readonly string[];
}

/**
 * Resolve which server a model actually calls, and the id to send it as.
 * OpenRouter never sees the `ollama/` prefix — Ollama doesn't know it either,
 * it's purely this app's routing convention (see `roles.ts`).
 */
function resolveEndpoint(
  deps: GatewayDeps,
  model: string,
): { baseUrl: string; apiKey: string; wireModel: string; keepAlive?: string } {
  const route = localRouteFor(model);
  if (route) {
    const providers = {
      'Ollama': () => ({ baseUrl: `${deps.ollamaBaseUrl ?? serverEnv().OLLAMA_BASE_URL}/v1`, apiKey: 'ollama-local', keepAlive: deps.ollamaKeepAlive ?? serverEnv().OLLAMA_KEEP_ALIVE }),
      'Claude bridge': () => {
        parseClaudeCodeModel(model);
        return { baseUrl: `${deps.claudeBridgeUrl ?? serverEnv().CLAUDE_BRIDGE_URL}/v1`, apiKey: deps.claudeBridgeToken ?? serverEnv().CLAUDE_BRIDGE_TOKEN ?? 'claude-bridge-local' };
      },
    };
    return { ...providers[route.label](), wireModel: route.strip(model) };
  }

  return { baseUrl: OPENROUTER_BASE_URL, apiKey: deps.apiKey, wireModel: model };
}

interface ChatCompletionResult {
  response: Response;
  model: string;
  usedProviderFallback: boolean;
}

async function postChatCompletionOnce(
  deps: GatewayDeps,
  args: {
    model: string;
    messages: { role: 'system' | 'user'; content: unknown }[];
    stream?: boolean;
    /**
     * Request the model constrain its output to valid JSON. Only meaningful
     * for `callStructured`, not `streamNarration`. OpenRouter forwards this
     * to providers that support it; Ollama honors it directly and it
     * measurably cuts JSON-validation retries on smaller local models.
     */
    jsonMode?: boolean;
    /** Exact JSON Schema used by structured calls when available. */
    jsonSchema?: Record<string, unknown>;
    temperature?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
    maxTokens: number;
  },
): Promise<Response> {
  const doFetch = deps.fetchImpl ?? fetch;
  const endpoint = resolveEndpoint(deps, args.model);
  const timeoutMs = deps.timeoutMs ?? serverEnv().AI_REQUEST_TIMEOUT_MS;

  await deps.beforeAttempt?.(args.model);
  try {
    return await doFetch(`${endpoint.baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${endpoint.apiKey}`,
        'Content-Type': 'application/json',
      },
      signal: AbortSignal.timeout(timeoutMs),
      body: JSON.stringify({
        model: endpoint.wireModel,
        messages: args.messages,
        stream: args.stream ?? false,
        usage: { include: true },
        // Always explicit, never left to the provider's default. OpenRouter
        // defaults an omitted max_tokens to the resolved model's full output
        // ceiling (tens of thousands of tokens for many models) and then
        // checks that ceiling against the account's remaining balance
        // *before* generation starts — so a perfectly affordable call can
        // 402 with "requires more credits, or fewer max_tokens" purely
        // because nothing here bounded the request. See gateway.test.ts.
        max_tokens: args.maxTokens,
        ...(args.jsonSchema !== undefined
          ? {
              response_format: {
                type: 'json_schema',
                json_schema: {
                  name: 'storyforge_response',
                  strict: true,
                  schema: args.jsonSchema,
                },
              },
            }
          : args.jsonMode === true
            ? { response_format: { type: 'json_object' } }
            : {}),
        // Free-router candidates can otherwise spend most or all of the
        // completion budget on hidden reasoning before producing the JSON.
        // Requiring parameters also prevents OpenRouter from selecting an
        // endpoint that silently ignores the schema contract.
        ...(args.jsonSchema !== undefined && endpoint.keepAlive === undefined
          ? {
              reasoning: { effort: 'none', exclude: true },
              provider: { require_parameters: true, ...(deps.strictRouting ? { allow_fallbacks: false } : {}) },
            }
          : {}),
        ...(deps.strictRouting && args.jsonSchema === undefined ? { provider: { allow_fallbacks: false } } : {}),
        ...(args.temperature === undefined ? {} : { temperature: args.temperature }),
        ...(args.frequencyPenalty === undefined ? {} : { frequency_penalty: args.frequencyPenalty }),
        ...(args.presencePenalty === undefined ? {} : { presence_penalty: args.presencePenalty }),
        ...(endpoint.keepAlive === undefined ? {} : { keep_alive: endpoint.keepAlive }),
      }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'TimeoutError') {
      throw new Error(`AI provider request timed out after ${Math.ceil(timeoutMs / 1000)} seconds.`, {
        cause: error,
      });
    }
    if (isClaudeCodeModel(args.model)) throw new Error('The Claude bridge is not running. Start StoryForge with storyforge-local.bat, or run node scripts/claude-bridge.mjs in apps/web.', { cause: error });
    throw error;
  }
}

/**
 * Send each request to the provider the GM selected.
 *
 * An explicit `ollama/` model must never silently fall back to OpenRouter:
 * doing so turns a local/no-cost preset into an unexpected paid request. A
 * local outage or model error is surfaced to the GM instead.
 */
async function postChatCompletion(
  deps: GatewayDeps,
  args: {
    model: string;
    messages: { role: 'system' | 'user'; content: unknown }[];
    stream?: boolean;
    jsonMode?: boolean;
    jsonSchema?: Record<string, unknown>;
    temperature?: number;
    frequencyPenalty?: number;
    presencePenalty?: number;
    maxTokens: number;
  },
): Promise<ChatCompletionResult> {
  const response = await postChatCompletionOnce(deps, args);
  return { response, model: args.model, usedProviderFallback: false };
}

/**
 * Strips a leading `<think>...</think>` reasoning block some models (e.g.
 * Qwen3's reasoning mode via Ollama) emit before their real answer, even
 * when not asked to. Confirmed live during fully-local-deployment
 * verification: an unstripped block leaked raw model reasoning (in Chinese)
 * into a published chapter's prose. Only a single leading block is
 * stripped — a `</think>` with no matching `<think>` (also observed) is
 * treated as the boundary and everything before/including it is dropped,
 * since that pattern only ever precedes the model's real answer in
 * practice. This is deliberately generic (string-based, not tied to any
 * specific model name) so it costs nothing for a model that never emits the
 * tag and helps any reasoning model that does.
 */
function stripThinkingBlock(raw: string): string {
  const closeIndex = raw.indexOf('</think>');
  if (closeIndex === -1) {
    return raw;
  }

  return raw.slice(closeIndex + '</think>'.length).replace(/^\s+/, '');
}

function extractJson(rawInput: string): unknown {
  // Strip a leading reasoning block first — see stripThinkingBlock. Confirmed
  // during fully-local-deployment verification that an unstripped block can
  // leave nothing but `{}` for the brace-matching fallback below to find,
  // which parses successfully but is not the model's real answer.
  const raw = stripThinkingBlock(rawInput);

  // Models occasionally wrap JSON in prose or a fenced code block despite
  // instructions. Try a direct parse first, then the largest {...} or [...]
  // span, before giving up — this is a convenience, not a validation bypass;
  // the Zod schema still gates everything that follows.
  try {
    return JSON.parse(raw);
  } catch {
    // fall through
  }

  const fenced = raw.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced?.[1] !== undefined) {
    try {
      return JSON.parse(fenced[1]);
    } catch {
      // fall through
    }
  }

  const braceStart = raw.indexOf('{');
  const bracketStart = raw.indexOf('[');
  const start =
    braceStart === -1 ? bracketStart : bracketStart === -1 ? braceStart : Math.min(braceStart, bracketStart);

  if (start !== -1) {
    const end = Math.max(raw.lastIndexOf('}'), raw.lastIndexOf(']'));
    if (end > start) {
      try {
        return JSON.parse(raw.slice(start, end + 1));
      } catch {
        // fall through
      }
    }
  }

  throw new SyntaxError('Response did not contain parseable JSON.');
}

/**
 * Call a role expecting structured output, validated through the given Zod
 * schema. Malformed output — including prose where JSON was required — retries
 * once with the validation error appended to the prompt, then raises
 * StructuredOutputError. Unvalidated output never reaches the caller.
 */
export async function callStructured<T>(
  deps: GatewayDeps,
  args: CallStructuredArgs<T>,
): Promise<{ data: T; resolvedModel: string; usedFallbackModel: boolean }> {
  const resolved = resolveModel(args.role, args.modelConfig);
  const systemPrompt = contextualizeSystemPrompt(args.role, resolved.model, args.systemPrompt);
  const jsonSchema = z.toJSONSchema(args.schema, { target: 'draft-07' }) as Record<string, unknown>;

  let userPrompt = args.userPrompt;
  let activeModel = resolved.model;
  let providerFallbackUsed = false;
  let lastRaw = '';
  let lastError: unknown;

  for (let attempt = 1; attempt <= MAX_STRUCTURED_ATTEMPTS; attempt += 1) {
    await deps.budget.assertWithinBudget();
    let submitted = false;
    let payload: OpenRouterResponse;
    let billed = normalizeUsage(undefined);
    try {
      const request = await postChatCompletion({ ...deps, fetchImpl: async (...fetchArgs) => {
        submitted = true;
        return (deps.fetchImpl ?? fetch)(...fetchArgs);
      } }, {
        model: activeModel,
        messages: [
          { role: 'system', content: systemPrompt },
          {
            role: 'user',
            content: args.referenceImageUrls !== undefined && args.referenceImageUrls.length > 0
              ? [
                  { type: 'text', text: userPrompt },
                  ...args.referenceImageUrls.map((url) => ({ type: 'image_url', image_url: { url } })),
                ]
              : userPrompt,
          },
        ],
        jsonMode: true,
        jsonSchema,
        // Structured roles should be deterministic; creativity belongs in the
        // streamed narrator call, not in validator/gatekeeper JSON.
        temperature: 0.1,
        maxTokens: STRUCTURED_MAX_TOKENS,
      });
      activeModel = request.model;
      providerFallbackUsed ||= request.usedProviderFallback;
      const { response } = request;

      if (!response.ok) {
        const body = await response.text();
        try {
          billed = normalizeUsage((JSON.parse(body) as OpenRouterResponse)?.usage);
        } catch {
          // Preserve the typed HTTP error even when its body is not JSON.
        }
        throw errorForProviderResponse(response, activeModel, args.role, body, false);
      }

      payload = (await response.json()) as OpenRouterResponse;
      billed = normalizeUsage(payload?.usage);
    } catch (cause) {
      // Admission hooks can refuse before fetch; only submitted requests count.
      if (submitted) await recordFailedUsage(deps.usage, {
        role: args.role, model: activeModel, ...billed, succeeded: false,
        usedFallbackModel: resolved.usedFallback || providerFallbackUsed,
      });
      throw cause;
    }
    const content = payload?.choices?.[0]?.message?.content ?? '';
    lastRaw = content;
    const { promptTokens, completionTokens, costUsd } = billed;

    let parsed: T;
    try {
      const json = extractJson(content);
      parsed = args.schema.parse(json);
    } catch (error) {
      lastError = error;

      // Tokens were billed for this attempt regardless of whether the shape
      // was usable — log it even though we are about to retry or fail.
      await deps.usage.record({
        role: args.role,
        model: activeModel,
        promptTokens,
        completionTokens,
        costUsd,
        succeeded: false,
        usedFallbackModel: resolved.usedFallback || providerFallbackUsed,
      });

      if (attempt < MAX_STRUCTURED_ATTEMPTS) {
        const errorMessage = error instanceof z.ZodError ? error.message : String(error);
        // The rejected response is fenced like any other untrusted text: it is
        // model output that may itself have been steered by injected content in
        // the original prompt, and it is being fed back in for the model to
        // correct — as data, not as a fresh instruction.
        userPrompt = [
          args.userPrompt,
          'Your previous response failed validation:',
          errorMessage,
          untrustedSections([{ heading: 'Previous response', untrusted: content }]),
          'Respond again with valid JSON matching the required shape.',
        ].join('\n\n');

        continue;
      }

      throw new StructuredOutputError(args.role, attempt, lastRaw, lastError);
    }

    await deps.usage.record({
      role: args.role,
      model: activeModel,
      promptTokens,
      completionTokens,
      costUsd,
      succeeded: true,
      usedFallbackModel: resolved.usedFallback || providerFallbackUsed,
    });

    return {
      data: parsed,
      resolvedModel: activeModel,
      usedFallbackModel: resolved.usedFallback || providerFallbackUsed,
    };
  }

  // Unreachable: the loop always returns or throws. Satisfies the type
  // checker without a non-null assertion.
  throw new StructuredOutputError(args.role, MAX_STRUCTURED_ATTEMPTS, lastRaw, lastError);
}

interface OpenRouterEmbeddingResponse {
  data?: { embedding?: number[] }[];
  usage?: OpenRouterUsage;
}

export class EmbeddingError extends Error {
  constructor(message: string, cause?: unknown) {
    super(message, { cause });
    this.name = 'EmbeddingError';
  }
}

interface EmbedTextArgs {
  modelConfig: ModelConfig | null | undefined;
  text: string;
  storyId: string | null;
}

/**
 * Embed text through the `embedder` role. Unlike `callStructured`, there is no
 * retry-with-error-appended loop — a malformed embedding response is not a
 * validation failure a model can correct by trying again, it is a transport or
 * provider problem, so this fails once and lets the caller (the memory
 * worker) mark the job failed and retry the whole job later.
 */
export async function embedText(
  deps: GatewayDeps,
  args: EmbedTextArgs,
): Promise<{ embedding: number[]; resolvedModel: string; usedFallbackModel: boolean }> {
  await deps.budget.assertWithinBudget();

  const resolved = resolveModel('embedder', args.modelConfig);
  if (isClaudeCodeModel(resolved.model)) throw new EmbeddingError('Claude subscription models do not support embeddings.');
  const doFetch = deps.fetchImpl ?? fetch;

  let billed = normalizeUsage(undefined);
  let embedding: number[];
  try {
    const response = await doFetch(`${OPENROUTER_BASE_URL}/embeddings`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${deps.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ model: resolved.model, input: args.text, usage: { include: true } }),
    });
    if (!response.ok) {
      const body = await response.text();
      try { billed = normalizeUsage((JSON.parse(body) as OpenRouterEmbeddingResponse)?.usage); } catch { /* Keep the provider error. */ }
      throw new EmbeddingError(`OpenRouter embedding request failed (${response.status}): ${body}`);
    }
    const payload = (await response.json()) as OpenRouterEmbeddingResponse;
    billed = normalizeUsage(payload?.usage);
    const vector = payload.data?.[0]?.embedding;
    if (vector === undefined || vector.length === 0) {
      throw new EmbeddingError('OpenRouter embedding response contained no vector.');
    }
    embedding = vector;
  } catch (error) {
    await recordFailedUsage(deps.usage, { role: 'embedder', model: resolved.model, ...billed, succeeded: false, usedFallbackModel: resolved.usedFallback });
    throw error;
  }

  await deps.usage.record({ role: 'embedder', model: resolved.model, ...billed, succeeded: true, usedFallbackModel: resolved.usedFallback });

  return { embedding, resolvedModel: resolved.model, usedFallbackModel: resolved.usedFallback };
}

export interface StreamNarrationArgs {
  modelConfig: ModelConfig | null | undefined;
  systemPrompt: string;
  userPrompt: string;
  /** Called with the full accumulated text so far, as each chunk arrives. */
  onChunk: (accumulatedText: string) => void | Promise<void>;
}

export interface StreamNarrationResult {
  prose: string;
  resolvedModel: string;
  usedFallbackModel: boolean;
  /** False when the stream ended without a clean finish (e.g. aborted). */
  completed: boolean;
  /** Provider finish reason, when one was supplied (for example `length`). */
  finishReason: string | null;
  /** Transport-level reason when the stream was interrupted locally. */
  failureReason: string | null;
}

function parseSseLine(line: string): { done: true } | { done: false; payload: OpenRouterResponse } | null {
  if (!line.startsWith('data:')) {
    return null;
  }

  const data = line.slice(5).trim();

  if (data === '[DONE]') {
    return { done: true };
  }

  try {
    return { done: false, payload: JSON.parse(data) as OpenRouterResponse };
  } catch {
    return null;
  }
}

/**
 * Detect the characteristic degeneration where a model repeats the same
 * sentence or paragraph indefinitely. This is intentionally conservative:
 * the same eight-or-more-word block must occur three times in the recent
 * output, so ordinary repeated dialogue or a short dramatic refrain is not
 * treated as a failure.
 */
function hasNarrationRepetition(text: string): boolean {
  const words = text.replace(/\s+/g, ' ').trim().split(' ').filter(Boolean);
  if (words.length < 24) {
    return false;
  }

  const maxBlockWords = Math.min(80, Math.floor(words.length / 3));
  const recentEnd = words.length;
  const recentStart = Math.max(0, recentEnd - 320);

  for (let blockWords = 8; blockWords <= maxBlockWords; blockWords += 1) {
    // The model may be partway through the next repetition when the stream
    // is cut, so inspect completed blocks anywhere in the recent tail rather
    // than requiring the repetition to end at the current buffer boundary.
    const earliestEnd = Math.max(recentStart + blockWords * 3, blockWords * 3);
    const latestEnd = recentEnd;
    for (let end = latestEnd; end >= earliestEnd; end -= 1) {
      const start = end - blockWords;
      const block = words.slice(start, end).join(' ');
      if (block.length < 40) {
        continue;
      }

      let repeats = 1;
      while (start - repeats * blockWords >= 0) {
        const previous = words.slice(start - repeats * blockWords, start - (repeats - 1) * blockWords).join(' ');
        if (previous !== block) {
          break;
        }
        repeats += 1;
      }

      if (repeats >= 3) {
        return true;
      }
    }
  }

  return false;
}

/**
 * Stream a narration call, flushing accumulated prose to `onChunk` as it
 * arrives. A timeout or abort after partial output still returns what was
 * generated with `completed: false`, so the caller can persist it rather than
 * discarding tokens the provider already billed.
 */
export async function streamNarration(
  deps: GatewayDeps,
  args: StreamNarrationArgs,
): Promise<StreamNarrationResult> {
  await deps.budget.assertWithinBudget();

  const resolved = resolveModel('narrator', args.modelConfig);
  const systemPrompt = contextualizeSystemPrompt('narrator', resolved.model, args.systemPrompt);

  let submitted = false;
  let request: ChatCompletionResult;
  try {
    request = await postChatCompletion({ ...deps, fetchImpl: async (...fetchArgs) => {
      submitted = true;
      return (deps.fetchImpl ?? fetch)(...fetchArgs);
    } }, {
    model: resolved.model,
    messages: [
      { role: 'system', content: systemPrompt },
      { role: 'user', content: args.userPrompt },
    ],
    stream: true,
    // Creative sampling plus a modest repetition penalty prevents common
    // free/local models from locking onto one sentence and echoing it.
    temperature: 0.8,
    frequencyPenalty: 0.35,
    presencePenalty: 0.1,
    maxTokens: NARRATION_MAX_TOKENS,
    });
  } catch (error) {
    if (submitted) {
      await recordFailedUsage(deps.usage, { role: 'narrator', model: resolved.model, ...normalizeUsage(undefined), succeeded: false, usedFallbackModel: resolved.usedFallback });
    }
    throw error;
  }
  const { response, model: activeModel, usedProviderFallback } = request;

  if (!response.ok || response.body === null) {
    let billed = normalizeUsage(undefined);
    try {
      const body = response.body === null ? '' : await response.text();
      try { billed = normalizeUsage((JSON.parse(body) as OpenRouterResponse)?.usage); } catch { /* Keep the provider error. */ }
      throw errorForProviderResponse(response, activeModel, 'narrator', body, true);
    } catch (error) {
      await recordFailedUsage(deps.usage, { role: 'narrator', model: activeModel, ...billed, succeeded: false, usedFallbackModel: resolved.usedFallback || usedProviderFallback });
      throw error;
    }
  }

  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  const timeoutMs = deps.timeoutMs ?? serverEnv().AI_REQUEST_TIMEOUT_MS;
  const streamStartedAt = Date.now();

  let accumulated = '';
  let buffer = '';
  let usage: OpenRouterUsage | undefined;
  let completed = false;
  let finishReason: string | null = null;
  let failureReason: string | null = null;
  let lastRepetitionCheckAt = 0;
  let repetitionDetected = false;

  const processLine = async (line: string): Promise<boolean> => {
    const parsed = parseSseLine(line);
    if (parsed === null) {
      return false;
    }
    if (parsed.done) {
      completed = true;
      return false;
    }

    const choice = parsed.payload.choices?.[0];
    if (choice?.finish_reason !== undefined && choice.finish_reason !== null) {
      finishReason = choice.finish_reason;
    }
    if (parsed.payload.usage !== undefined) {
      usage = parsed.payload.usage;
    }

    const delta = choice?.delta?.content ?? '';
    if (delta.length > 0) {
      accumulated += delta;
      await args.onChunk(accumulated);
    }

    if (!repetitionDetected && accumulated.length - lastRepetitionCheckAt >= 256) {
      lastRepetitionCheckAt = accumulated.length;
      if (hasNarrationRepetition(accumulated)) {
        repetitionDetected = true;
        completed = false;
        finishReason = 'repetition';
        failureReason = 'The narrator entered a repetitive output loop before completing the chapter.';
        return true;
      }
    }

    // Several OpenAI-compatible providers close the response immediately
    // after the terminal JSON chunk and omit the separate [DONE] marker.
    // Treat an explicit stop (or Ollama's done flag) as a clean completion.
    if (parsed.payload.done === true || choice?.finish_reason === 'stop') {
      completed = true;
    }
    return false;
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      let stopReading = false;
      for (const line of lines) {
        stopReading = await processLine(line);
        if (stopReading) {
          break;
        }
      }
      if (stopReading) {
        await reader.cancel('narration repetition detected');
        break;
      }
    }

    // A provider may close the body without a trailing newline. Do not lose
    // the final SSE event in the buffer.
    if (buffer.length > 0) {
      const stopReading = await processLine(buffer);
      if (stopReading) {
        await reader.cancel('narration repetition detected');
      }
    }
  } catch (error) {
    // A timeout after partial output is treated like any other interrupted
    // stream: keep the partial text, log the attempt, and let the turn loop
    // mark the turn failed with a useful retryable state.
    if (!(error instanceof DOMException && (error.name === 'TimeoutError' || error.name === 'AbortError'))) {
      await recordFailedUsage(deps.usage, { role: 'narrator', model: activeModel, ...normalizeUsage(usage), succeeded: false, usedFallbackModel: resolved.usedFallback || usedProviderFallback });
      throw error;
    }
    const timedOut =
      error.name === 'TimeoutError' ||
      (error.name === 'AbortError' && Date.now() - streamStartedAt >= timeoutMs - 1_000);
    failureReason = timedOut
      ? `The narrator request timed out after ${Math.ceil(timeoutMs / 1000)} seconds.`
      : 'The narrator request was interrupted before completion.';
  } finally {
    reader.releaseLock();
  }

  const normalizedUsage = normalizeUsage(usage);

  const entry = {
    role: 'narrator' as const,
    model: activeModel,
    promptTokens: normalizedUsage.promptTokens,
    completionTokens: normalizedUsage.completionTokens,
    costUsd: normalizedUsage.costUsd,
    succeeded: completed,
    usedFallbackModel: resolved.usedFallback || usedProviderFallback,
  };
  if (completed) await deps.usage.record(entry);
  else await recordFailedUsage(deps.usage, entry);

  return {
    prose: stripThinkingBlock(accumulated),
    resolvedModel: activeModel,
    usedFallbackModel: resolved.usedFallback || usedProviderFallback,
    completed,
    finishReason,
    failureReason,
  };
}
