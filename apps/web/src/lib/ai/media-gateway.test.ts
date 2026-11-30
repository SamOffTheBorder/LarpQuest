import { describe, expect, it, vi } from 'vitest';

import { generateImage, generateVideo, MediaGenerationError, type MediaGatewayDeps } from './media-gateway';
import type { UsageRecorder } from './gateway';
import { allowAllBudget } from '@/lib/ai/budget.test-helpers';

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
    headers: new Headers({ 'content-type': 'video/mp4' }),
    json: async () => body,
    text: async () => JSON.stringify(body),
    arrayBuffer: async () => new Uint8Array([1, 2, 3]).buffer,
  } as unknown as Response;
}

const ONE_PIXEL_PNG_DATA_URL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';

function baseDeps(overrides: Partial<MediaGatewayDeps> = {}): MediaGatewayDeps {
  return {
    openRouterApiKey: 'or-key',
    videoProviderApiKey: 'video-key',
    usage: recorder(),
    budget: allowAllBudget,
    ...overrides,
  };
}

describe('generateImage reference images', () => {
  const okResponse = () => jsonResponse({ choices: [{ message: { images: [{ image_url: { url: ONE_PIXEL_PNG_DATA_URL } }] } }] });
  const refs = [{ bytes: new Uint8Array([1, 2, 3]), contentType: 'image/png' }, { bytes: new Uint8Array([4, 5]), contentType: 'image/jpeg' }];
  const sentBody = (fetchImpl: ReturnType<typeof vi.fn>) => JSON.parse(fetchImpl.mock.calls[0]![1].body as string) as { messages: { content: unknown }[] };

  it('sends references as image parts on the OpenRouter route', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    await generateImage({ ...baseDeps(), fetchImpl }, { modelConfig: { illustrator: 'custom/m' }, prompt: 'scene', storyId: 's1', referenceImages: refs });
    expect(sentBody(fetchImpl).messages[0]!.content).toEqual([
      { type: 'text', text: 'scene' },
      { type: 'image_url', image_url: { url: 'data:image/png;base64,AQID' } },
      { type: 'image_url', image_url: { url: 'data:image/jpeg;base64,BAU=' } },
    ]);
  });

  it('sends the story style exactly once and no hard-coded style on the OpenRouter route', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    const prompt = 'Art style: Soft watercolor.\n\nscene';
    await generateImage({ ...baseDeps(), fetchImpl }, { modelConfig: { illustrator: 'custom/m' }, prompt, storyId: 's1' });
    const text = sentBody(fetchImpl).messages[0]!.content as string;
    expect(text).toBe(prompt);
    expect(text.split('Art style:')).toHaveLength(2);
    expect(text).not.toMatch(/manga/i);
  });

  it('sends references as image parts on the agy route', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(okResponse());
    await generateImage({ ...baseDeps({ agyBridgeUrl: 'http://127.0.0.1:8792', agyBridgeToken: 't' }), fetchImpl }, { modelConfig: { illustrator: 'agy/gemini-3.8-flash-medium' }, prompt: 'scene', storyId: 's1', referenceImages: refs });
    const content = sentBody(fetchImpl).messages[0]!.content as { type: string }[];
    expect(content[0]).toEqual({ type: 'text', text: 'scene' });
    expect(content.slice(1).map((part) => part.type)).toEqual(['image_url', 'image_url']);
  });

  it('leaves the request unchanged with no references', async () => {
    for (const referenceImages of [undefined, []]) {
      const fetchImpl = vi.fn().mockResolvedValue(okResponse());
      await generateImage({ ...baseDeps(), fetchImpl }, { modelConfig: { illustrator: 'custom/m' }, prompt: 'scene', storyId: 's1', ...(referenceImages ? { referenceImages } : {}) });
      expect(sentBody(fetchImpl).messages[0]!.content).toBe('scene');
    }
    const agy = vi.fn().mockResolvedValue(okResponse());
    await generateImage({ ...baseDeps({ agyBridgeUrl: 'http://127.0.0.1:8792', agyBridgeToken: 't' }), fetchImpl: agy }, { modelConfig: { illustrator: 'agy/x' }, prompt: 'scene', storyId: 's1', referenceImages: [] });
    expect(sentBody(agy).messages[0]!.content).toBe('scene');
  });
});

describe('generateImage', () => {
  it('resolves the illustrator role, decodes the image, and records usage', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { images: [{ image_url: { url: ONE_PIXEL_PNG_DATA_URL } }] } }],
        usage: { prompt_tokens: 20, completion_tokens: 0, cost: 0.01 },
      }),
    );
    const usage = recorder();

    const result = await generateImage(
      { ...baseDeps(), fetchImpl, usage },
      { modelConfig: { illustrator: 'custom/illustrator-model' }, prompt: 'a hero at dawn', storyId: 's1' },
    );

    expect(result.resolvedModel).toBe('custom/illustrator-model');
    expect(result.usedFallbackModel).toBe(false);
    expect(result.contentType).toBe('image/png');
    expect(result.imageBytes.length).toBeGreaterThan(0);

    const [requestUrl] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(requestUrl).toContain('/chat/completions');

    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'illustrator', succeeded: true, promptTokens: 20 });
  });

  it('falls back to the default model when unconfigured', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { images: [{ image_url: { url: ONE_PIXEL_PNG_DATA_URL } }] } }],
        usage: {},
      }),
    );

    const result = await generateImage(
      { ...baseDeps(), fetchImpl },
      { modelConfig: {}, prompt: 'a hero at dawn', storyId: null },
    );

    expect(result.usedFallbackModel).toBe(true);
  });

  it('records failed usage and throws when the provider errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: 'bad request' }, { ok: false, status: 400 }));
    const usage = recorder();

    await expect(
      generateImage({ ...baseDeps(), fetchImpl, usage }, { modelConfig: {}, prompt: 'x', storyId: null }),
    ).rejects.toThrow(MediaGenerationError);

    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'illustrator', succeeded: false });
  });

  it('records failed usage and throws when the response has no image', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: {} }], usage: {} }));
    const usage = recorder();

    await expect(
      generateImage({ ...baseDeps(), fetchImpl, usage }, { modelConfig: {}, prompt: 'x', storyId: null }),
    ).rejects.toThrow(MediaGenerationError);

    expect(usage.calls[0]).toMatchObject({ role: 'illustrator', succeeded: false });
  });
});

describe('generateImage through the agy bridge', () => {
  const agyDeps = { agyBridgeUrl: 'http://127.0.0.1:8792', agyBridgeToken: 'tok' };
  const config = { illustrator: 'agy/gemini-3.8-flash-medium' };

  it('resolves the model from model_config, calls the bridge with the token and records cost 0', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse({
        choices: [{ message: { images: [{ image_url: { url: ONE_PIXEL_PNG_DATA_URL } }] } }],
        usage: { prompt_tokens: 0, completion_tokens: 0, cost: 0 },
      }),
    );
    const usage = recorder();
    const result = await generateImage(
      { ...baseDeps(), ...agyDeps, fetchImpl, usage },
      { modelConfig: config, prompt: 'a lantern', storyId: 's1' },
    );
    expect(result.resolvedModel).toBe('agy/gemini-3.8-flash-medium');
    const [url, init] = fetchImpl.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('http://127.0.0.1:8792/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer tok');
    expect(usage.calls[0]).toMatchObject({ role: 'illustrator', succeeded: true });
    expect(usage.calls[0]?.costUsd ?? 0).toBe(0);
  });

  it('records failed usage when the bridge is down', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNREFUSED'));
    const usage = recorder();
    await expect(
      generateImage({ ...baseDeps(), ...agyDeps, fetchImpl, usage }, { modelConfig: config, prompt: 'x', storyId: null }),
    ).rejects.toThrow(MediaGenerationError);
    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'illustrator', succeeded: false });
  });
});

describe('billed image failures', () => {
  it.each([
    ['remote URL', { choices: [{ message: { images: [{ image_url: { url: 'https://provider.example/image.png' } }] } }] }, {}],
    ['missing image', { choices: [{ message: {} }] }, {}],
    ['provider error', { error: 'billed refusal' }, { ok: false, status: 400 }],
  ])('records actual failed usage before typed failure for %s', async (_name, body, init) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ ...body,
      usage: { prompt_tokens: 23, completion_tokens: 7, cost: 0.04 } }, init));
    const usage = recorder();
    await expect(generateImage({ ...baseDeps(), fetchImpl, usage },
      { modelConfig: { illustrator: 'custom/image' }, prompt: 'scene', storyId: 's1' }))
      .rejects.toThrow(MediaGenerationError);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
    expect(usage.calls).toEqual([{
      role: 'illustrator', model: 'custom/image', promptTokens: 23, completionTokens: 7,
      costUsd: 0.04, succeeded: false, usedFallbackModel: false,
    }]);
  });
});

describe('generateVideo', () => {
  const sourceImageBytes = new Uint8Array([9, 9, 9]);

  it('resolves the videographer role, fetches the result, and records usage', async () => {
    const fetchImpl = vi
      .fn()
      .mockResolvedValueOnce(jsonResponse({ status: 'complete', video_url: 'https://provider.example/out.mp4' }))
      .mockResolvedValueOnce(jsonResponse({}));
    const usage = recorder();

    const result = await generateVideo(
      { ...baseDeps(), fetchImpl, usage },
      {
        modelConfig: { videographer: 'custom/video-model' },
        sourceImageBytes,
        sourceImageContentType: 'image/png',
        prompt: 'the hero leaps',
        storyId: 's1',
      },
    );

    expect(result.resolvedModel).toBe('custom/video-model');
    expect(result.usedFallbackModel).toBe(false);
    expect(result.videoBytes.length).toBeGreaterThan(0);
    expect(fetchImpl).toHaveBeenCalledTimes(2);
    expect(fetchImpl.mock.calls[1]?.[0]).toBe('https://provider.example/out.mp4');

    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'videographer', succeeded: true });
  });

  it('records failed usage and throws when the provider request errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: 'quota exceeded' }, { ok: false, status: 429 }));
    const usage = recorder();

    await expect(
      generateVideo(
        { ...baseDeps(), fetchImpl, usage },
        { modelConfig: {}, sourceImageBytes, sourceImageContentType: 'image/png', prompt: 'x', storyId: null },
      ),
    ).rejects.toThrow(MediaGenerationError);

    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'videographer', succeeded: false });
  });

  it('records failed usage when the provider bills for a job that fails to complete', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ status: 'failed', error: 'generation error' }));
    const usage = recorder();

    await expect(
      generateVideo(
        { ...baseDeps(), fetchImpl, usage },
        { modelConfig: {}, sourceImageBytes, sourceImageContentType: 'image/png', prompt: 'x', storyId: null },
      ),
    ).rejects.toThrow('generation error');

    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'videographer', succeeded: false });
  });
});


describe('video attempt accounting regressions', () => {
  it.each(['submit transport', 'invalid JSON', 'billed HTTP', 'billed incomplete', 'result transport', 'result HTTP', 'result bytes'])
  ('records exactly one usage entry for %s', async (kind) => {
    const usage = recorder();
    const budget = { assertWithinBudget: vi.fn(async () => {}) };
    const fetchImpl = vi.fn(async () => {
      if (kind === 'submit transport') throw new Error('submit failed');
      if (kind === 'invalid JSON') return new Response('not JSON');
      return new Response(JSON.stringify({ status: kind === 'billed incomplete' ? 'failed' : 'complete',
        video_url: 'https://synthetic.example/video', usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 } }),
        { status: kind === 'billed HTTP' ? 400 : 200 });
    });
    if (kind.startsWith('result')) fetchImpl.mockImplementationOnce(async () => new Response(JSON.stringify({
      status: 'complete', video_url: 'https://synthetic.example/video', usage: { prompt_tokens: 9, completion_tokens: 2, cost: 0.04 },
    }))).mockImplementationOnce(async () => {
      if (kind === 'result transport') throw new Error('download failed');
      if (kind === 'result bytes') return { ok: true, headers: new Headers(), arrayBuffer: async () => { throw new Error('body failed'); } } as unknown as Response;
      return new Response('unavailable', { status: 500 });
    });
    await expect(generateVideo({ ...baseDeps(), usage, budget, fetchImpl }, { modelConfig: { videographer: 'custom/video' },
      sourceImageBytes: new Uint8Array([1]), sourceImageContentType: 'image/png', prompt: 'public', storyId: 's1' }))
      .rejects.toThrow(MediaGenerationError);
    expect(fetchImpl).toHaveBeenCalledTimes(kind.startsWith('result') ? 2 : 1);
    expect(budget.assertWithinBudget).toHaveBeenCalledTimes(1);
    expect(usage.calls).toHaveLength(1);
    expect(usage.calls[0]).toMatchObject({ role: 'videographer', succeeded: false,
      promptTokens: ['submit transport', 'invalid JSON'].includes(kind) ? 0 : 9,
      completionTokens: ['submit transport', 'invalid JSON'].includes(kind) ? 0 : 2,
      costUsd: ['submit transport', 'invalid JSON'].includes(kind) ? 0 : 0.04 });
  });
});


it('refuses video budget admission without submitting or recording a request', async () => {
  const usage = recorder();
  const fetchImpl = vi.fn();
  await expect(generateVideo({ ...baseDeps(), usage, fetchImpl,
    budget: { assertWithinBudget: async () => { throw new Error('cap reached'); } } },
    { modelConfig: {}, sourceImageBytes: new Uint8Array([1]), sourceImageContentType: 'image/png', prompt: 'public', storyId: 's1' }))
    .rejects.toThrow('cap reached');
  expect(fetchImpl).not.toHaveBeenCalled();
  expect(usage.calls).toHaveLength(0);
});

it.each(['transport', 'invalid JSON'])('records one failed image request for %s', async (kind) => {
  const usage = recorder();
  const fetchImpl = vi.fn(async () => { if (kind === 'transport') throw new Error('synthetic'); return new Response('not JSON'); });
  await expect(generateImage({ ...baseDeps(), usage, fetchImpl }, { modelConfig: {}, prompt: 'public', storyId: 's1' }))
    .rejects.toThrow(MediaGenerationError);
  expect(fetchImpl).toHaveBeenCalledTimes(1);
  expect(usage.calls).toHaveLength(1);
  expect(usage.calls[0]).toMatchObject({ succeeded: false });
});

async function failure(p: Promise<unknown>): Promise<Error> {
  try { await p; } catch (e) { return e as Error; }
  throw new Error('expected a failure');
}

describe('image failure messages a GM can act on', () => {
  it.each([401, 402, 403])('says the image model needs OpenRouter credit or a key for %s, without the provider body', async (status) => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ error: { message: 'secret-provider-detail' } }, { ok: false, status }));
    const err = await failure(generateImage({ ...baseDeps(), fetchImpl }, { modelConfig: {}, prompt: 'x', storyId: null }));
    expect(err).toBeInstanceOf(MediaGenerationError);
    expect(err.message).toContain('OpenRouter credit or a key');
    expect(err.message).toContain('Settings, Models, set illustrator to Antigravity');
    expect(err.message).toContain(String(status));
    expect(err.message).not.toContain('secret-provider-detail');
    expect(err.message).not.toContain('or-key');
  });

  it('keeps the plain status text for other OpenRouter errors', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status: 500 }));
    await expect(generateImage({ ...baseDeps(), fetchImpl }, { modelConfig: {}, prompt: 'x', storyId: null })).rejects.toThrow('Image generation failed (500).');
  });

  it('gives an unreachable bridge its own plain message', async () => {
    const fetchImpl = vi.fn().mockRejectedValue(new Error('ECONNREFUSED 127.0.0.1:8792'));
    const err = await failure(generateImage(
      { ...baseDeps(), agyBridgeUrl: 'http://127.0.0.1:8792', agyBridgeToken: 'tok', fetchImpl },
      { modelConfig: { illustrator: 'agy/gemini-3.8-flash-medium' }, prompt: 'x', storyId: null },
    ));
    expect(err.message).toBe('The Antigravity image bridge is not reachable. Start it on this computer, then press Retry.');
    expect(err.message).not.toContain('ECONNREFUSED');
  });

  it('does not tell a bridge 403 to buy OpenRouter credit', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({}, { ok: false, status: 403 }));
    const err = await failure(generateImage(
      { ...baseDeps(), agyBridgeUrl: 'http://127.0.0.1:8792', agyBridgeToken: 'tok', fetchImpl },
      { modelConfig: { illustrator: 'agy/gemini-3.8-flash-medium' }, prompt: 'x', storyId: null },
    ));
    expect(err.message).toContain('bridge refused');
    expect(err.message).not.toContain('OpenRouter');
  });
});

it('sends chapter aspect ratio to the image provider', async () => {
  const fetchImpl = vi.fn().mockResolvedValue(jsonResponse({ choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,AQID' } }] } }] }));
  await generateImage({ ...baseDeps(), fetchImpl }, { modelConfig: {}, prompt: 'scene', storyId: 's1', aspectRatio: '3:2' });
  expect(JSON.parse(fetchImpl.mock.calls[0]![1].body).image_config).toEqual({ aspect_ratio: '3:2' });
});

it('preserves 429 status for null JSON and records one failed usage row', async () => {
  const usage = recorder(); const fetchImpl = vi.fn(async () => new Response('null', { status: 429 })); let caught: unknown;
  try { await generateImage({ ...baseDeps(), fetchImpl, usage }, { modelConfig: {}, prompt: 'scene', storyId: 's1' }); } catch (error) { caught = error; }
  expect(caught).toMatchObject({ status: 429 }); expect(usage.calls).toHaveLength(1); expect(usage.calls[0]).toMatchObject({ succeeded: false });
});
