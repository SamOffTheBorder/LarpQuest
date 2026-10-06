import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { SpendCapExceededError } from '@/lib/ai/budget';
import { allowAllBudget, denyingBudget } from '@/lib/ai/budget.test-helpers';

// gateway.ts reads serverEnv() for the Ollama base-url fallback, which
// eagerly parses process.env at import time — set the full env before the
// dynamic import below pulls env.ts in transitively, same as api-key.test.ts.
process.env.ENCRYPTION_MASTER_KEY ??= Buffer.alloc(32).toString('base64');
process.env.SUPABASE_SERVICE_ROLE_KEY ??= 'test-service-role-key';
process.env.OPENROUTER_API_KEY ??= 'platform-key';
process.env.NEXT_PUBLIC_SITE_URL ??= 'http://localhost:3000';
process.env.NEXT_PUBLIC_SUPABASE_URL ??= 'https://test.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ??= 'test-anon-key';
process.env.WORKER_SECRET ??= 'test-worker-secret-value';

const {
  callStructured,
  embedText,
  streamNarration,
  ModelUnavailableError,
  ProviderCreditError,
  ProviderRateLimitError,
  StructuredOutputError,
} = await import('./gateway');
type UsageRecorder = import('./gateway').UsageRecorder;

function recorder(): UsageRecorder & { calls: Parameters<UsageRecorder['record']>[0][] } {
  const calls: Parameters<UsageRecorder['record']>[0][] = [];
  return {
    calls,
    record: async (entry) => {
      calls.push(entry);
    },
  };
}

function jsonResponse(body: unknown, init: { ok?: boolean; status?: number } = {}) {
  return {
    ok: init.ok ?? true,
    status: init.status ?? 200,
    json: async () => body,
    text: async () => JSON.stringify(body),
  } as Response;
}

const diffSchema = z.object({ field: z.string(), to: z.string() });

describe('callStructured', () => {
  it('routes to the role-resolved model and validates the response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '{"field":"status","to":"injured"}' } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 },
      }),
    );

    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'extractor',
        modelConfig: { extractor: 'custom/extractor-model' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: 's1',
      },
    );

    expect(result.data).toEqual({ field: 'status', to: 'injured' });
    expect(result.resolvedModel).toBe('custom/extractor-model');
    expect(result.usedFallbackModel).toBe(false);

    const [requestUrl, requestInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(requestUrl).toContain('/chat/completions');
    const body = JSON.parse(requestInit.body as string);
    expect(body.model).toBe('custom/extractor-model');
    expect(body.reasoning).toEqual({ effort: 'none', exclude: true });
    expect(body.provider).toEqual({ require_parameters: true });

    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'extractor', succeeded: true, promptTokens: 10 });
  });

  it('always sends an explicit max_tokens, never leaving it to the provider default', async () => {
    // Regression: an omitted max_tokens lets OpenRouter default to the
    // resolved model's full output ceiling, which it then checks against the
    // account's remaining balance *before* generating anything — a call that
    // would use a handful of tokens can 402 with "requires more credits, or
    // fewer max_tokens" purely because nothing bounded the request.
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '{"field":"status","to":"injured"}' } }],
        usage: { prompt_tokens: 10, completion_tokens: 5, cost: 0.001 },
      }),
    );

    await callStructured(
      { apiKey: 'k', fetchImpl, usage: recorder(), budget: allowAllBudget },
      {
        role: 'extractor',
        modelConfig: { extractor: 'custom/extractor-model' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: 's1',
      },
    );

    const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(typeof body.max_tokens).toBe('number');
    expect(body.max_tokens).toBeGreaterThan(0);
  });

  it('falls back to the default model and reports the fallback in usage', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '{"field":"status","to":"injured"}' } }],
        usage: {},
      }),
    );
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'extractor',
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(result.usedFallbackModel).toBe(true);
    expect(usage.calls[0]?.usedFallbackModel).toBe(true);
  });

  it('retries once with the validation error appended, then succeeds', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: '{"field":"status"}' } }] }))
      .mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
      );
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'extractor',
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(result.data).toEqual({ field: 'status', to: 'injured' });

    // The retry prompt carries the validation error and the failed response.
    const secondCallBody = JSON.parse(
      (fetchImpl.mock.calls[1] as [string, RequestInit])[1].body as string,
    );
    const retryUserMessage = secondCallBody.messages[1].content as string;
    expect(retryUserMessage).toContain('failed validation');
    expect(retryUserMessage).toContain('"field":"status"');

    // The rejected response is fed back fenced: it is model output that may
    // itself have been steered by injected content in the original prompt.
    expect(retryUserMessage).toMatch(/<untrusted label="Previous response" id="[0-9a-f]+">/);

    // Both attempts are logged, the failed one included.
    expect(usage.calls).toHaveLength(2);
    expect(usage.calls[0]?.succeeded).toBe(false);
    expect(usage.calls[1]?.succeeded).toBe(true);
  });

  it('raises StructuredOutputError after exhausting retries, without a third attempt', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue(jsonResponse({ choices: [{ message: { content: 'not json at all' } }] }));
    const usage = recorder();

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
        {
          role: 'extractor',
          modelConfig: {},
          systemPrompt: 'sys',
          userPrompt: 'user',
          schema: diffSchema,
          storyId: null,
        },
      ),
    ).rejects.toBeInstanceOf(StructuredOutputError);

    expect(fetchImpl).toHaveBeenCalledTimes(2); // exactly one retry, not unlimited
    expect(usage.calls).toHaveLength(2);
    expect(usage.calls.every((c) => !c.succeeded)).toBe(true);
  });

  it('retries a local structured model without switching providers when its JSON is malformed', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ choices: [{ message: { content: 'not valid json' } }] }))
      .mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
      );
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'validator',
        modelConfig: { validator: 'ollama/dolphin3:latest' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(result.data).toEqual({ field: 'status', to: 'injured' });
    expect(result.usedFallbackModel).toBe(false);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    const secondBody = JSON.parse((fetchImpl.mock.calls[1] as [string, RequestInit])[1].body as string);
    expect(secondBody.model).toBe('dolphin3:latest');
  });

  it('treats prose where JSON was required as a validation failure, same retry path', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: 'Sure, here is my answer: it went well.' } }] }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
      );
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'extractor',
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(result.data).toEqual({ field: 'status', to: 'injured' });
    expect(fetchImpl).toHaveBeenCalledTimes(2);
  });

  it('extracts JSON embedded in a fenced code block', async () => {
    const fenced = '```json\n{"field":"status","to":"injured"}\n```';
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: fenced } }] }));
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'validator',
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(result.data).toEqual({ field: 'status', to: 'injured' });
  });

  it('strips a leading <think>...</think> reasoning block before parsing JSON', async () => {
    const withThinking = '起来，我需要生成 JSON。\n</think>\n\n{"field":"status","to":"injured"}';
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: withThinking } }] }));
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'validator',
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(result.data).toEqual({ field: 'status', to: 'injured' });
  });

  it('logs usage and throws on an HTTP-level failure without retrying', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: 'rate limited' }, { ok: false, status: 429 }));
    const usage = recorder();

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
        {
          role: 'extractor',
          modelConfig: {},
          systemPrompt: 'sys',
          userPrompt: 'user',
          schema: diffSchema,
          storyId: null,
        },
      ),
    ).rejects.toBeInstanceOf(ProviderRateLimitError);

    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]?.succeeded).toBe(false);
  });

  it('turns an OpenRouter credit rejection into safe, actionable guidance', async () => {
    const providerPayload = {
      error: {
        message: 'This request maximum cost exceeds your available credits.',
        metadata: { user_id: 'provider-account-id', remedy_hint: 'add credits' },
      },
    };
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(providerPayload, { ok: false, status: 402 }));

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl, usage: recorder(), budget: allowAllBudget },
        {
          role: 'premise',
          modelConfig: {},
          systemPrompt: 'sys',
          userPrompt: 'user',
          schema: diffSchema,
          storyId: null,
        },
      ),
    ).rejects.toMatchObject({ name: 'ProviderCreditError' });

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl, usage: recorder(), budget: allowAllBudget },
        {
          role: 'premise',
          modelConfig: {},
          systemPrompt: 'sys',
          userPrompt: 'user',
          schema: diffSchema,
          storyId: null,
        },
      ),
    ).rejects.toThrow('OpenRouter needs more credit to generate this.');

    const error = await callStructured(
      { apiKey: 'k', fetchImpl, usage: recorder(), budget: allowAllBudget },
      {
        role: 'premise',
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    ).catch((cause: unknown) => cause);
    expect(error).toBeInstanceOf(ProviderCreditError);
    expect((error as Error).message).not.toContain('provider-account-id');
  });

  it('identifies an OpenRouter model that is no longer available for free', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            message:
              'This model is unavailable for free. The paid version is available now - use this slug instead: provider/model',
          },
        },
        { ok: false, status: 404 },
      ),
    );
    const usage = recorder();

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
        {
          role: 'validator',
          modelConfig: { validator: 'provider/model:free' },
          systemPrompt: 'sys',
          userPrompt: 'user',
          schema: diffSchema,
          storyId: null,
        },
      ),
    ).rejects.toMatchObject({
      name: 'ModelUnavailableError',
      role: 'validator',
      model: 'provider/model:free',
      recommendedModel: 'openrouter/free',
    });

    expect(usage.calls[0]).toMatchObject({ role: 'validator', succeeded: false });
  });

  it('resolves independently-configured roles to their own models', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
    );
    const usage = recorder();
    const modelConfig = { narrator: 'model/a', extractor: 'model/b' };

    await callStructured(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      { role: 'extractor', modelConfig, systemPrompt: 's', userPrompt: 'u', schema: diffSchema, storyId: null },
    );

    const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.model).toBe('model/b');
  });

  it('routes an ollama/-prefixed model to the local server, stripping the prefix and requesting JSON mode', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { content: '{"field":"status","to":"injured"}' } }],
        usage: { prompt_eval_count: 42, eval_count: 8 },
      }),
    );
    const usage = recorder();

    const result = await callStructured(
      { apiKey: 'k', ollamaBaseUrl: 'http://localhost:11434', fetchImpl, usage, budget: allowAllBudget },
      {
        role: 'narrator',
        modelConfig: { narrator: 'ollama/qwen3.6:35b-a3b' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    expect(result.resolvedModel).toBe('ollama/qwen3.6:35b-a3b');

    const [requestUrl, requestInit] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(requestUrl).toBe('http://localhost:11434/v1/chat/completions');
    const body = JSON.parse(requestInit.body as string);
    // Ollama doesn't know the ollama/ routing prefix — only OpenRouter slugs
    // carry a namespace it understands.
    expect(body.model).toBe('qwen3.6:35b-a3b');
    expect(body.response_format).toMatchObject({
      type: 'json_schema',
      json_schema: {
        name: 'storyforge_response',
        strict: true,
        schema: {
          type: 'object',
          required: ['field', 'to'],
        },
      },
    });

    // Ollama's OpenAI-compat usage field names, normalized to the same shape
    // as OpenRouter's, with cost defaulted to 0 (local inference is free).
    expect(usage.calls[0]).toMatchObject({ promptTokens: 42, completionTokens: 8, costUsd: 0 });
  });

  it('sends keep_alive on an Ollama call but not on an OpenRouter call', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
    );

    await callStructured(
      { apiKey: 'k', ollamaBaseUrl: 'http://localhost:11434', fetchImpl, usage: recorder(), budget: allowAllBudget },
      {
        role: 'narrator',
        modelConfig: { narrator: 'ollama/qwen3.6:35b-a3b' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    const ollamaBody = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    // Keeps the model resident between turns instead of paying a full reload
    // once Ollama's own (much shorter) default keep-alive lapses.
    expect(ollamaBody.keep_alive).toBe('30m');

    fetchImpl.mockClear();

    await callStructured(
      { apiKey: 'k', fetchImpl, usage: recorder(), budget: allowAllBudget },
      {
        role: 'narrator',
        modelConfig: { narrator: 'model/a' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    const openRouterBody = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    // OpenRouter has no concept of keep_alive; sending it would be a stray
    // field with no effect, so it's omitted rather than sent unconditionally.
    expect(openRouterBody.keep_alive).toBeUndefined();
  });

  it('respects an injected ollamaKeepAlive over the serverEnv default', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
    );

    await callStructured(
      {
        apiKey: 'k',
        ollamaBaseUrl: 'http://localhost:11434',
        ollamaKeepAlive: '-1',
        fetchImpl,
        usage: recorder(),
        budget: allowAllBudget,
      },
      {
        role: 'narrator',
        modelConfig: { narrator: 'ollama/qwen3.6:35b-a3b' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.keep_alive).toBe('-1');
  });

  it('falls back to serverEnv OLLAMA_BASE_URL when none is injected', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }),
    );

    await callStructured(
      { apiKey: 'k', fetchImpl, usage: recorder(), budget: allowAllBudget },
      {
        role: 'narrator',
        modelConfig: { narrator: 'ollama/llama3.1:8b' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        schema: diffSchema,
        storyId: null,
      },
    );

    const [requestUrl] = fetchImpl.mock.calls[0] as [string, RequestInit];
    // No OLLAMA_BASE_URL was set above, so env.ts's schema default applies.
    expect(requestUrl).toBe('http://localhost:11434/v1/chat/completions');
  });

  it('does not switch to OpenRouter when a local model is unavailable', async () => {
    const fetchImpl = vi.fn().mockRejectedValueOnce(new TypeError('connect ECONNREFUSED'));
    const usage = recorder();

    await expect(
      callStructured(
        { apiKey: 'k', ollamaBaseUrl: 'http://localhost:11434', fetchImpl, usage, budget: allowAllBudget },
        {
          role: 'extractor',
          modelConfig: { extractor: 'ollama/qwen3:8b' },
          systemPrompt: 'sys',
          userPrompt: 'user',
          schema: diffSchema,
          storyId: null,
        },
      ),
    ).rejects.toThrow('connect ECONNREFUSED');

    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });
});

describe('streamNarration', () => {
  function sseStream(chunks: string[]) {
    const encoder = new TextEncoder();
    return new ReadableStream<Uint8Array>({
      start(controller) {
        for (const chunk of chunks) {
          controller.enqueue(encoder.encode(chunk));
        }
        controller.close();
      },
    });
  }

  it('accumulates streamed chunks and reports them via onChunk', async () => {
    const stream = sseStream([
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'The hall ' } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'was empty.' } }] })}\n\n`,
      `data: ${JSON.stringify({ usage: { prompt_tokens: 20, completion_tokens: 8, cost: 0.002 } })}\n\n`,
      'data: [DONE]\n\n',
    ]);

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();
    const chunks: string[] = [];

    const result = await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        onChunk: (accumulated) => {
          chunks.push(accumulated);
        },
      },
    );

    expect(result.prose).toBe('The hall was empty.');
    expect(result.completed).toBe(true);
    expect(chunks).toEqual(['The hall ', 'The hall was empty.']);
    expect(usage.calls[0]).toMatchObject({ succeeded: true, promptTokens: 20, completionTokens: 8 });

    const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(typeof body.max_tokens).toBe('number');
    expect(body.max_tokens).toBeGreaterThan(0);
  });

  it('strips a leading <think>...</think> reasoning block from the final prose', async () => {
    // A reasoning model's <think> open/close can arrive split across SSE
    // deltas — confirmed live with a local Ollama model during
    // fully-local-deployment verification, where the block leaked into a
    // published chapter. Stripping runs on the fully accumulated string, not
    // per-chunk, so a split tag is still caught.
    const stream = sseStream([
      `data: ${JSON.stringify({ choices: [{ delta: { content: '起来，我需要思考。\n</th' } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'ink>\n\nThe hall was empty.' } }] })}\n\n`,
      'data: [DONE]\n\n',
    ]);

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();

    const result = await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        modelConfig: {},
        systemPrompt: 'sys',
        userPrompt: 'user',
        onChunk: () => {},
      },
    );

    expect(result.prose).toBe('The hall was empty.');
  });

  it('returns partial prose with completed: false when the stream ends without [DONE]', async () => {
    // Simulates a timeout/abort mid-stream: the reader finishes without ever
    // seeing the terminal marker. Already-generated tokens must not be lost.
    const stream = sseStream([
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'Partial output' } }] })}\n\n`,
    ]);

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();

    const result = await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      { modelConfig: {}, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} },
    );

    expect(result.prose).toBe('Partial output');
    expect(result.completed).toBe(false);
    expect(usage.calls[0]?.succeeded).toBe(false); // billed tokens, still logged
  });

  it('accepts a terminal finish_reason when the provider omits [DONE] and the final newline', async () => {
    const stream = sseStream([
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'The complete chapter.' } }] })}\n\n`,
      `data: ${JSON.stringify({ choices: [{ finish_reason: 'stop' }] })}`,
    ]);

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();

    const result = await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      { modelConfig: {}, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} },
    );

    expect(result.prose).toBe('The complete chapter.');
    expect(result.completed).toBe(true);
    expect(usage.calls[0]?.succeeded).toBe(true);
  });

  it('accepts Ollama-style done true terminal JSON', async () => {
    const stream = sseStream([
      `data: ${JSON.stringify({ choices: [{ delta: { content: 'Done.' } }] })}\n\n`,
      `data: ${JSON.stringify({ done: true })}\n\n`,
    ]);

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();

    const result = await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      { modelConfig: {}, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} },
    );

    expect(result.prose).toBe('Done.');
    expect(result.completed).toBe(true);
  });

  it('stops and fails a narration stream that enters a repeated-text loop', async () => {
    const repeated = 'I will keep fighting, I will keep surviving, I will keep moving forward.';
    const stream = sseStream([
      `data: ${JSON.stringify({ choices: [{ delta: { content: `${repeated} ${repeated} ${repeated} ${repeated} The scene continues` } }] })}\n\n`,
    ]);

    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();

    const result = await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      { modelConfig: {}, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} },
    );

    expect(result.completed).toBe(false);
    expect(result.finishReason).toBe('repetition');
    expect(result.failureReason).toMatch(/repetitive output loop/);
    expect(usage.calls[0]?.succeeded).toBe(false);
  });

  it('always resolves the narrator role regardless of other role config', async () => {
    const stream = sseStream(['data: [DONE]\n\n']);
    const fetchImpl = vi.fn().mockResolvedValue({ ok: true, status: 200, body: stream } as unknown as Response);
    const usage = recorder();

    await streamNarration(
      { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
      {
        modelConfig: { narrator: 'custom/narrator', extractor: 'custom/extractor' },
        systemPrompt: 'sys',
        userPrompt: 'user',
        onChunk: () => {},
      },
    );

    const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
    expect(body.model).toBe('custom/narrator');
    expect(usage.calls[0]?.role).toBe('narrator');
  });

  it('logs failed usage and throws when the HTTP request itself fails', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValue({ ok: false, status: 500, body: null, text: async () => 'server error' } as unknown as Response);
    const usage = recorder();

    await expect(
      streamNarration(
        { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
        { modelConfig: {}, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} },
      ),
    ).rejects.toThrow(/500/);

    expect(usage.calls[0]?.succeeded).toBe(false);
  });

  it('identifies an unavailable free narrator model for the generation UI', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(
        {
          error: {
            message: 'This model is unavailable for free.',
          },
        },
        { ok: false, status: 404 },
      ),
    );
    const usage = recorder();

    await expect(
      streamNarration(
        { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget },
        {
          modelConfig: { narrator: 'provider/model:free' },
          systemPrompt: 'sys',
          userPrompt: 'user',
          onChunk: () => {},
        },
      ),
    ).rejects.toBeInstanceOf(ModelUnavailableError);
  });
});

/**
 * The hard stop's whole value is that it cannot be bypassed by a call site, so
 * what is asserted here is that no HTTP request goes out at all — not merely
 * that an error surfaced.
 */
describe('spend cap enforcement', () => {
  const capError = new SpendCapExceededError('story', 30, 25);

  it('refuses a structured call before contacting the provider', async () => {
    const fetchImpl = vi.fn();
    const usage = recorder();

    await expect(
      callStructured(
        { apiKey: 'k', fetchImpl, usage, budget: denyingBudget(capError) },
        {
          role: 'extractor',
          modelConfig: {},
          systemPrompt: 's',
          userPrompt: 'u',
          schema: diffSchema,
          storyId: 'story-1',
        },
      ),
    ).rejects.toThrow(SpendCapExceededError);

    expect(fetchImpl).not.toHaveBeenCalled();
    // No tokens were billed, so there is nothing to log.
    expect(usage.calls).toHaveLength(0);
  });

  it('refuses narration before contacting the provider', async () => {
    const fetchImpl = vi.fn();
    const usage = recorder();

    await expect(
      streamNarration(
        { apiKey: 'k', fetchImpl, usage, budget: denyingBudget(capError) },
        { modelConfig: {}, systemPrompt: 's', userPrompt: 'u', onChunk: () => {} },
      ),
    ).rejects.toThrow(SpendCapExceededError);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(usage.calls).toHaveLength(0);
  });

  it('refuses embedding before contacting the provider', async () => {
    const fetchImpl = vi.fn();
    const usage = recorder();

    await expect(
      embedText(
        { apiKey: 'k', fetchImpl, usage, budget: denyingBudget(capError) },
        { modelConfig: {}, text: 'hello', storyId: 'story-1' },
      ),
    ).rejects.toThrow(SpendCapExceededError);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(usage.calls).toHaveLength(0);
  });
});
