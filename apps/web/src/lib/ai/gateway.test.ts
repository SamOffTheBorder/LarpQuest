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
  EmbeddingError,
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

describe('provider request compatibility', () => {
  it('isolates all route credentials for structured and streamed calls', async () => {
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      return body.stream ? new Response('data: [DONE]\n\n') : new Response(JSON.stringify({ choices: [{ message: { content: '{"field":"x","to":"y"}' } }] }));
    });
    const deps = { apiKey: 'openrouter-invented', ollamaBaseUrl: 'http://ollama', ollamaKeepAlive: '30m', claudeBridgeUrl: 'http://bridge', claudeBridgeToken: 'bridge-invented', timeoutMs: 1000, fetchImpl: fetchImpl as unknown as typeof fetch, usage: recorder(), budget: allowAllBudget };
    for (const [model, credential] of [['custom/model', 'openrouter-invented'], ['ollama/example', 'ollama-local'], ['claude-code/sonnet', 'bridge-invented']]) {
      await callStructured(deps, { role: 'extractor', modelConfig: { extractor: model }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: 's' });
      await streamNarration(deps, { modelConfig: { narrator: model }, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} });
      for (const [, init] of fetchImpl.mock.calls.slice(-2)) expect(init.headers).toMatchObject({ Authorization: `Bearer ${credential}` });
    }
  });
  it.each(['custom/model', 'ollama/example'])('pins structured and stream requests for %s', async (model) => {
    const fetchImpl = vi.fn(async (_url: string, init: RequestInit) => {
      const body = JSON.parse(init.body as string);
      return body.stream ? new Response('data: [DONE]\n\n') : new Response(JSON.stringify({ choices: [{ message: { content: '{"field":"x","to":"y"}' } }] }));
    });
    const deps = { apiKey: 'test-key', ollamaBaseUrl: 'http://localhost:11434', ollamaKeepAlive: '30m', timeoutMs: 1000, fetchImpl: fetchImpl as unknown as typeof fetch, usage: recorder(), budget: allowAllBudget };
    await callStructured(deps, { role: 'extractor', modelConfig: { extractor: model }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: 's' });
    await streamNarration(deps, { modelConfig: { narrator: model }, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} });
    const requests = fetchImpl.mock.calls.map(([url, init]) => ({ url, method: init.method, headers: init.headers, body: JSON.parse(init.body as string) }));
    expect(requests).toMatchSnapshot();
  });
});

describe('Claude subscription route', () => {
  it('sends a structured request to the bridge and records the full model at zero cost', async () => {
    const usage = recorder();
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify({ choices: [{ message: { content: '{"field":"x","to":"y"}' } }], usage: { prompt_tokens: 3 } })));
    await callStructured({ apiKey: '', claudeBridgeUrl: 'http://bridge:8791', claudeBridgeToken: 'token', timeoutMs: 1000, fetchImpl: fetchImpl as unknown as typeof fetch, usage, budget: allowAllBudget }, { role: 'extractor', modelConfig: { extractor: 'claude-code/opus@high' }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: 's' });
    expect(fetchImpl.mock.calls[0]![0]).toBe('http://bridge:8791/v1/chat/completions');
    expect(fetchImpl.mock.calls[0]![1].headers).toEqual({ Authorization: 'Bearer token', 'Content-Type': 'application/json' });
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body as string).model).toBe('opus@high');
    expect(usage.calls).toMatchObject([{ model: 'claude-code/opus@high', costUsd: 0, succeeded: true }]);
  });
  it('streams through the bridge', async () => {
    const fetchImpl = vi.fn(async (_url: string, _init: RequestInit) => new Response('data: [DONE]\n\n'));
    const usage = recorder();
    await streamNarration({ apiKey: '', claudeBridgeUrl: 'http://bridge', claudeBridgeToken: 'token', timeoutMs: 1000, fetchImpl: fetchImpl as unknown as typeof fetch, usage, budget: allowAllBudget }, { modelConfig: { narrator: 'claude-code/sonnet@medium' }, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} });
    expect(fetchImpl.mock.calls[0]![0]).toBe('http://bridge/v1/chat/completions');
    expect(fetchImpl.mock.calls[0]![1].headers).toEqual({ Authorization: 'Bearer token', 'Content-Type': 'application/json' });
    expect(JSON.parse(fetchImpl.mock.calls[0]![1].body as string)).toMatchObject({ model: 'sonnet@medium', stream: true });
  });
  it.each(['429', 'connection'])('records failure and maps %s', async (kind) => {
    const usage = recorder();
    const fetchImpl = vi.fn(async () => { if (kind === 'connection') throw new Error('down'); return new Response('{}', { status: 429 }); });
    const promise = callStructured({ apiKey: '', claudeBridgeUrl: 'http://bridge', claudeBridgeToken: 'token', timeoutMs: 1000, fetchImpl, usage, budget: allowAllBudget }, { role: 'extractor', modelConfig: { extractor: 'claude-code/opus@high' }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: 's' });
    await expect(promise).rejects.toThrow(kind === '429' ? 'Claude subscription limit reached.' : 'The Claude bridge is not running.');
    expect(usage.calls).toMatchObject([{ model: 'claude-code/opus@high', costUsd: 0, succeeded: false }]);
    expect(usage.calls).toHaveLength(1);
  });
  it('rejects malformed models and embedding without sending a request', async () => {
    const fetchImpl = vi.fn();
    const deps = { apiKey: '', claudeBridgeUrl: 'http://bridge', claudeBridgeToken: 'token', timeoutMs: 1000, fetchImpl, usage: recorder(), budget: allowAllBudget };
    await expect(callStructured(deps, { role: 'extractor', modelConfig: { extractor: 'claude-code/bad model' }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: 's' })).rejects.toThrow('Invalid Claude subscription model');
    await expect(embedText(deps, { modelConfig: { embedder: 'claude-code/sonnet' }, text: 'text', storyId: 's' })).rejects.toThrow(EmbeddingError);
    expect(fetchImpl).not.toHaveBeenCalled();
  });
});

describe('structured attempt accounting regressions', () => {
  const args = { role: 'summarizer' as const, modelConfig: { summarizer: 'custom/text' },
    systemPrompt: 'sys', userPrompt: 'public scene', schema: diffSchema, storyId: 's1' };

  it.each(['transport', 'invalid JSON', 'billed HTTP error'])('records exactly one failed request for %s', async (kind) => {
    const usage = recorder();
    const fetchImpl = vi.fn(async () => {
      if (kind === 'transport') throw new Error('synthetic transport failure');
      if (kind === 'invalid JSON') return new Response('not JSON');
      return new Response(JSON.stringify({ usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 } }), { status: 400 });
    });
    await expect(callStructured({ apiKey: 'k', fetchImpl, usage, budget: allowAllBudget }, args)).rejects.toThrow();
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ succeeded: false, promptTokens: kind === 'billed HTTP error' ? 9 : 0,
      completionTokens: kind === 'billed HTTP error' ? 2 : 0, costUsd: kind === 'billed HTTP error' ? 0.04 : 0 });
  });

  it('checks the budget again and refuses a retry after billed malformed output exhausts the cap', async () => {
    const usage = recorder();
    const assertWithinBudget = vi.fn(async () => { if (usage.calls.length) throw new Error('cap reached'); });
    const fetchImpl = vi.fn(async () => new Response(JSON.stringify({
      choices: [{ message: { content: '{}' } }], usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 },
    })));
    await expect(callStructured({ apiKey: 'k', fetchImpl, usage, budget: { assertWithinBudget } }, args)).rejects.toThrow('cap reached');
    expect(assertWithinBudget).toHaveBeenCalledTimes(2);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ costUsd: 0.04, succeeded: false });
  });

  it('does not record a request refused by the evaluation admission hook', async () => {
    const usage = recorder();
    const fetchImpl = vi.fn();
    await expect(callStructured({ apiKey: 'k', fetchImpl, usage, budget: allowAllBudget,
      beforeAttempt: async () => { throw new Error('evaluation cap'); }, strictRouting: true }, args)).rejects.toThrow('evaluation cap');
    expect(fetchImpl).not.toHaveBeenCalled();
    expect(usage.calls).toHaveLength(0);
  });
});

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
      { apiKey: 'k', ollamaBaseUrl: 'http://localhost:11434', ollamaKeepAlive: '30m', fetchImpl, usage: recorder(), budget: allowAllBudget },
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

  it('reads OLLAMA_KEEP_ALIVE from the environment when not injected', async () => {
    vi.resetModules();
    vi.stubEnv('OLLAMA_KEEP_ALIVE', '17m');
    try {
      const { callStructured: isolatedCall } = await import('./gateway');
      const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { content: '{"field":"status","to":"injured"}' } }] }));
      await isolatedCall(
        { apiKey: 'k', ollamaBaseUrl: 'http://localhost:11434', fetchImpl, usage: recorder(), budget: allowAllBudget },
        { role: 'narrator', modelConfig: { narrator: 'ollama/qwen3.6:35b-a3b' }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: null },
      );
      const body = JSON.parse((fetchImpl.mock.calls[0] as [string, RequestInit])[1].body as string);
      expect(body.keep_alive).toBe('17m');
    } finally {
      vi.unstubAllEnvs();
    }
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

describe('failure usage accounting regressions', () => {
  const embedArgs = { modelConfig: { embedder: 'custom/embed' }, text: 'text', storyId: 's1' };
  const streamArgs = { modelConfig: { narrator: 'custom/narrator' }, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} };
  const billed = { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 };
  it.each(['transport', 'invalid JSON', 'HTTP'])('records embedding %s failure', async (kind) => {
    const usage = recorder(); const original = new Error('transport failed'); const body = JSON.stringify({ usage: billed });
    const fetchImpl = vi.fn(async () => { if (kind === 'transport') throw original; return new Response(kind === 'HTTP' ? body : 'invalid JSON', { status: kind === 'HTTP' ? 400 : 200 }); });
    const result = embedText({ apiKey: 'k', fetchImpl, usage, budget: allowAllBudget }, embedArgs);
    if (kind === 'transport') await expect(result).rejects.toBe(original);
    else if (kind === 'invalid JSON') await expect(result).rejects.toBeInstanceOf(SyntaxError);
    else await expect(result).rejects.toThrow(`OpenRouter embedding request failed (400): ${body}`);
    expect(usage.calls).toEqual([{ role: 'embedder', model: 'custom/embed', promptTokens: kind === 'HTTP' ? 9 : 0, completionTokens: kind === 'HTTP' ? 2 : 0, costUsd: kind === 'HTTP' ? 0.04 : 0, succeeded: false, usedFallbackModel: false }]);
  });
  it.each(['transport', 'HTTP'])('records narration %s failure', async (kind) => {
    const usage = recorder(); const original = new Error('transport failed');
    const fetchImpl = vi.fn(async () => { if (kind === 'transport') throw original; return new Response(JSON.stringify({ usage: billed }), { status: 400 }); });
    const result = streamNarration({ apiKey: 'k', fetchImpl, usage, budget: allowAllBudget }, streamArgs);
    if (kind === 'transport') await expect(result).rejects.toBe(original); else await expect(result).rejects.toThrow('OpenRouter streaming request failed (400).');
    expect(usage.calls).toEqual([{ role: 'narrator', model: 'custom/narrator', promptTokens: kind === 'HTTP' ? 9 : 0, completionTokens: kind === 'HTTP' ? 2 : 0, costUsd: kind === 'HTTP' ? 0.04 : 0, succeeded: false, usedFallbackModel: false }]);
  });
  it('preserves the original error when recording fails', async () => {
    const original = new Error('transport failed'); const record = vi.fn(async () => { throw new Error('record failed'); });
    await expect(embedText({ apiKey: 'k', fetchImpl: vi.fn(async () => { throw original; }), usage: { record }, budget: allowAllBudget }, embedArgs)).rejects.toBe(original);
    expect(record).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ role: 'embedder', model: 'custom/embed', promptTokens: 0, completionTokens: 0, costUsd: 0, succeeded: false }));
  });
  it('records known usage when a stream fails midway and preserves its error', async () => {
    const usage = recorder(); const original = new Error('stream failed');
    let sent = false; const stream = new ReadableStream({ pull(controller) { if (!sent) { sent = true; controller.enqueue(new TextEncoder().encode(`data: ${JSON.stringify({ usage: billed })}\n\n`)); } else controller.error(original); } });
    await expect(streamNarration({ apiKey: 'k', fetchImpl: vi.fn(async () => new Response(stream)), usage, budget: allowAllBudget }, streamArgs)).rejects.toBe(original);
    expect(usage.calls).toEqual([{ role: 'narrator', model: 'custom/narrator', promptTokens: 9, completionTokens: 2, costUsd: 0.04, succeeded: false, usedFallbackModel: false }]);
  });
});

describe('round 2 failure accounting', () => {
  const embedArgs = { modelConfig: { embedder: 'custom/embed' }, text: 'text', storyId: 's1' };
  const streamArgs = { modelConfig: { narrator: 'custom/narrator' }, systemPrompt: 'sys', userPrompt: 'user', onChunk: () => {} };
  const structuredArgs = { role: 'summarizer' as const, modelConfig: { summarizer: 'custom/text' }, systemPrompt: 'sys', userPrompt: 'user', schema: diffSchema, storyId: 's1' };
  const billed = { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 };
  const streamResponse = (event: unknown) => new Response(`data: ${JSON.stringify(event)}\n\ndata: [DONE]\n\n`);
  it.each([null, 1, 'text', []])('accounts for decoded embedding body %j', async (body) => {
    const usage = recorder(); const fetchImpl = vi.fn(async () => jsonResponse(body));
    const result = embedText({ apiKey: 'k', fetchImpl, usage, budget: allowAllBudget }, embedArgs);
    if (body === null) await expect(result).rejects.toThrow(new TypeError("Cannot read properties of null (reading 'data')"));
    else await expect(result).rejects.toThrow('OpenRouter embedding response contained no vector.');
    expect(fetchImpl).toHaveBeenCalledOnce(); expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'embedder', model: 'custom/embed', promptTokens: 0, completionTokens: 0, costUsd: 0, succeeded: false });
  });
  it.each(['embedding', 'narration', 'midstream', 'structured'])('bounds a pending recorder for %s and handles its later rejection', async (kind) => {
    vi.useFakeTimers();
    try {
      const original = new Error('original'); let rejectWrite!: (error: Error) => void;
      const record = vi.fn(() => new Promise<void>((_resolve, reject) => { rejectWrite = reject; }));
      const fetchImpl = vi.fn(async () => {
        if (kind === 'midstream') return streamResponse({ choices: [{ delta: { content: 'hi' } }], usage: billed });
        if (kind === 'structured') return new Response('bad', { status: 400 });
        throw original;
      });
      const deps = { apiKey: 'k', fetchImpl, usage: { record }, budget: allowAllBudget };
      const result = kind === 'embedding' ? embedText(deps, embedArgs) : kind === 'structured' ? callStructured(deps, structuredArgs) : streamNarration(deps, { ...streamArgs, onChunk: () => { throw original; } });
      let error: unknown; void result.catch((e) => { error = e; });
      await vi.advanceTimersByTimeAsync(1999); expect(error).toBeUndefined();
      await vi.advanceTimersByTimeAsync(1);
      if (kind === 'structured') expect(error).toMatchObject({ message: 'OpenRouter request failed (400).' }); else expect(error).toBe(original);
      expect(fetchImpl).toHaveBeenCalledOnce(); expect(record).toHaveBeenCalledOnce();
      expect(record).toHaveBeenCalledWith(expect.objectContaining({ role: kind === 'embedding' ? 'embedder' : kind === 'structured' ? 'summarizer' : 'narrator', model: kind === 'embedding' ? 'custom/embed' : kind === 'structured' ? 'custom/text' : 'custom/narrator', promptTokens: kind === 'midstream' ? 9 : 0, completionTokens: kind === 'midstream' ? 2 : 0, costUsd: kind === 'midstream' ? 0.04 : 0, succeeded: false }));
      rejectWrite(new Error('late rejection')); await Promise.resolve();
    } finally { vi.useRealTimers(); }
  });
  it.each(['structured', 'narration transport', 'narration HTTP', 'midstream'])('preserves the original error on recorder rejection: %s', async (kind) => {
    const original = new Error('original'); const record = vi.fn(async () => { throw new Error('record failed'); });
    const fetchImpl = vi.fn(async () => {
      if (kind === 'narration transport') throw original;
      if (kind === 'midstream') return streamResponse({ choices: [{ delta: { content: 'hi' } }], usage: billed });
      return new Response('bad', { status: 400 });
    });
    const deps = { apiKey: 'k', fetchImpl, usage: { record }, budget: allowAllBudget };
    const result = kind === 'structured' ? callStructured(deps, structuredArgs) : streamNarration(deps, { ...streamArgs, onChunk: () => { throw original; } });
    if (kind === 'structured') await expect(result).rejects.toThrow('OpenRouter request failed (400).');
    else if (kind === 'narration HTTP') await expect(result).rejects.toThrow('OpenRouter streaming request failed (400).');
    else await expect(result).rejects.toBe(original);
    expect(fetchImpl).toHaveBeenCalledOnce(); expect(record).toHaveBeenCalledOnce();
    expect(record).toHaveBeenCalledWith(expect.objectContaining({ role: kind === 'structured' ? 'summarizer' : 'narrator', model: kind === 'structured' ? 'custom/text' : 'custom/narrator', promptTokens: kind === 'midstream' ? 9 : 0, completionTokens: kind === 'midstream' ? 2 : 0, costUsd: kind === 'midstream' ? 0.04 : 0, succeeded: false }));
  });
  it('captures usage before invoking the callback for the same event', async () => {
    const usage = recorder(); const original = new Error('callback failed');
    const fetchImpl = vi.fn(async () => streamResponse({ choices: [{ delta: { content: 'hi' } }], usage: billed }));
    await expect(streamNarration({ apiKey: 'k', fetchImpl, usage, budget: allowAllBudget }, { ...streamArgs, onChunk: () => { throw original; } })).rejects.toBe(original);
    expect(fetchImpl).toHaveBeenCalledOnce(); expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'narrator', model: 'custom/narrator', promptTokens: 9, completionTokens: 2, costUsd: 0.04, succeeded: false });
  });
  const samples: [string, unknown, number, number][] = [
    ['hexadecimal', '0x10', 0, 0], ['binary', '0b11', 0, 0], ['octal', '0o7', 0, 0],
    ['trimmed', ' 0.04 ', 0, 0.04], ['exponent', '1e-3', 0, 0.001], ['suffix', '0.04abc', 0, 0],
    ['negative string', '-1', 0, 0], ['positive string', '+1', 0, 0], ['Infinity string', 'Infinity', 0, 0],
    ['NaN string', 'NaN', 0, 0], ['blank', '   ', 0, 0], ['null', null, 0, 0], ['boolean', true, 0, 0],
    ['negative', -1, 0, 0], ['NaN', NaN, 0, 0], ['infinity', Infinity, 0, 0], ['non-numeric string', 'bad', 0, 0],
    ['numeric string', '0.04', 0, 0.04], ['fraction', 3.7, 3, 3.7], ['object', {}, 0, 0], ['missing', undefined, 0, 0], ['empty string', '', 0, 0],
  ];
  it.each(samples)('sanitizes %s usage on embedding and narration success and error', async (_name, value, token, cost) => {
    for (const role of ['embedder', 'narrator'] as const) for (const success of [true, false]) {
      const usage = recorder(); const raw = { prompt_tokens: value, completion_tokens: value, cost: value };
      const payload = role === 'embedder' ? { data: [{ embedding: [1] }], usage: raw } : { choices: [{ finish_reason: 'stop' }], usage: raw };
      const fetchImpl = vi.fn(async () => success && role === 'embedder' ? jsonResponse(payload) : success ? streamResponse(payload) : new Response(JSON.stringify(payload), { status: 400 }));
      const deps = { apiKey: 'k', fetchImpl, usage, budget: allowAllBudget };
      const result = role === 'embedder' ? embedText(deps, embedArgs) : streamNarration(deps, streamArgs);
      if (success) await result; else {
        const error = await result.catch((e: unknown) => e);
        expect(error).toBeInstanceOf(role === 'embedder' ? EmbeddingError : Error);
        expect((error as Error).message).toBe(role === 'embedder' ? `OpenRouter embedding request failed (400): ${JSON.stringify(payload)}` : 'OpenRouter streaming request failed (400).');
      }
      expect(fetchImpl).toHaveBeenCalledOnce(); expect(usage.calls).toHaveLength(1);
      expect(usage.calls[0]).toMatchObject({ role, model: role === 'embedder' ? 'custom/embed' : 'custom/narrator', promptTokens: token, completionTokens: token, costUsd: cost, succeeded: success });
    }
  });
  it.each(['embedding', 'narration', 'structured'] as const)('directly awaits and propagates recorder results on %s success', async kind => {
    for (const reject of [false, true]) {
      let finish!: () => void; let fail!: (error: Error) => void;
      const record = vi.fn(() => new Promise<void>((resolve, rejectPromise) => { finish = resolve; fail = rejectPromise; }));
      const payload = kind === 'embedding' ? { data: [{ embedding: [1] }], usage: billed } : kind === 'structured' ? { choices: [{ message: { content: '{"field":"x","to":"y"}' } }], usage: billed } : { choices: [{ finish_reason: 'stop' }], usage: billed };
      const deps = { apiKey: 'k', fetchImpl: vi.fn(async () => kind === 'narration' ? streamResponse(payload) : jsonResponse(payload)), usage: { record }, budget: allowAllBudget };
      const result = kind === 'embedding' ? embedText(deps, embedArgs) : kind === 'structured' ? callStructured(deps, structuredArgs) : streamNarration(deps, streamArgs);
      let settled = false; void result.then(() => { settled = true; }, () => { settled = true; });
      await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
      expect(settled).toBe(false);
      const failure = new Error('record failed');
      if (reject) { fail(failure); await expect(result).rejects.toBe(failure); }
      else { finish(); await expect(result).resolves.toBeDefined(); }
    }
  });
  it('directly awaits the invalid structured schema record', async () => {
    let fail!: (error: Error) => void;
    const record = vi.fn(() => new Promise<void>((_resolve, reject) => { fail = reject; }));
    const fetchImpl = vi.fn(async () => jsonResponse({ choices: [{ message: { content: '{}' } }], usage: billed }));
    const result = callStructured({ apiKey: 'k', fetchImpl, usage: { record }, budget: allowAllBudget }, structuredArgs);
    let settled = false; void result.catch(() => { settled = true; });
    await vi.waitFor(() => expect(record).toHaveBeenCalledOnce());
    await new Promise(resolve => setTimeout(resolve, 2100));
    expect(settled).toBe(false);
    const failure = new Error('schema record failed'); fail(failure);
    await expect(result).rejects.toBe(failure);
    expect(fetchImpl).toHaveBeenCalledOnce();
  });
});
