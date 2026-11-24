import 'server-only';

import type { ModelConfig } from '@/lib/ai/roles';
import { AGY_PREFIX, parseAgyModel, resolveModel } from '@/lib/ai/roles';
import type { BudgetGuard, UsageRecorder } from '@/lib/ai/gateway';

/**
 * The media gateway: image and video generation.
 *
 * `gateway.ts`'s `callStructured`/`embedText` are built around OpenRouter's
 * chat-completions/embeddings contract — token-priced, JSON-or-text output.
 * Image and video generation return binary/URL output priced per-asset
 * (image) or per-second (video), and video generation is an async job rather
 * than a single request/response. That different shape is why this is a
 * separate module rather than a branch inside `gateway.ts`.
 *
 * `illustrator` still resolves through OpenRouter's image-output support.
 * `videographer` does not — no current-generation video model is served by
 * OpenRouter, so `generateVideo` calls a direct provider API. Both still
 * resolve their model via `resolveModel(role, config)` and both still write
 * a `usage_log` row through the injected `UsageRecorder` on every attempt,
 * success or failure — the role-resolution and cost-recording contract is
 * unchanged, only the transport differs.
 */

const OPENROUTER_BASE_URL = 'https://openrouter.ai/api/v1';

export interface MediaGatewayDeps {
  /** OpenRouter key, used for the illustrator (image-output) call. */
  openRouterApiKey: string;
  /** Direct video-provider key, used for the videographer call. */
  videoProviderApiKey: string;
  videoProviderBaseUrl?: string;
  /** Antigravity image bridge (agy/ models). Default to serverEnv(). */
  agyBridgeUrl?: string;
  agyBridgeToken?: string;
  fetchImpl?: typeof fetch;
  usage: UsageRecorder;
  /**
   * Same hard stop as the text gateway. Image and video calls are among the
   * most expensive per call in the system, so exempting them would leave the
   * largest hole in the cap.
   */
  budget: BudgetGuard;
}

export class MediaGenerationError extends Error {
  constructor(
    readonly role: 'illustrator' | 'videographer',
    message: string,
    cause?: unknown,
  ) {
    super(message, { cause });
    this.name = 'MediaGenerationError';
  }
}

interface GenerateImageArgs {
  modelConfig: ModelConfig | null | undefined;
  prompt: string;
  storyId: string | null;
}

interface GenerateImageResult {
  /** Raw image bytes, ready to upload to Storage. */
  imageBytes: Uint8Array;
  contentType: string;
  resolvedModel: string;
  usedFallbackModel: boolean;
}

interface OpenRouterImageResponse {
  choices?: {
    message?: {
      images?: { image_url?: { url?: string } }[];
    };
  }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
}

function decodeDataUrl(url: string): { bytes: Uint8Array; contentType: string } {
  const match = /^data:([^;]+);base64,(.+)$/.exec(url);
  const contentType = match?.[1];
  const base64 = match?.[2];
  if (contentType === undefined || base64 === undefined) {
    throw new Error('Image provider returned a URL, not inline data — remote fetch not implemented.');
  }
  return { bytes: Uint8Array.from(Buffer.from(base64, 'base64')), contentType };
}

interface ImageEndpoint { url: string; headers: Record<string, string>; model: string; prompt: string; body: Record<string, unknown> }

/**
 * Image routes, matched by model-id prefix (same convention as the text
 * gateway's LOCAL_ROUTES). No branching on universe, genre or media type.
 */
const IMAGE_ROUTES: readonly { prefix: string; endpoint: (deps: MediaGatewayDeps, model: string, prompt: string) => Promise<ImageEndpoint> }[] = [
  {
    prefix: AGY_PREFIX,
    endpoint: async (deps, model, prompt) => {
      parseAgyModel(model);
      // Lazy: reading server env at import time would break pure unit tests.
      const env = deps.agyBridgeToken !== undefined && deps.agyBridgeUrl !== undefined ? null : (await import('@/lib/env')).serverEnv();
      const token = deps.agyBridgeToken ?? env?.AGY_IMAGE_BRIDGE_TOKEN;
      return {
        url: `${deps.agyBridgeUrl ?? env?.AGY_IMAGE_BRIDGE_URL}/v1/chat/completions`,
        headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), 'Content-Type': 'application/json' },
        model, prompt,
        body: { model, messages: [{ role: 'user', content: prompt }], modalities: ['image', 'text'] },
      };
    },
  },
];

async function imageEndpointFor(deps: MediaGatewayDeps, model: string, prompt: string): Promise<ImageEndpoint> {
  const route = IMAGE_ROUTES.find((entry) => model.startsWith(entry.prefix));
  if (route) return route.endpoint(deps, model, prompt);
  return {
    url: `${OPENROUTER_BASE_URL}/chat/completions`,
    headers: { Authorization: `Bearer ${deps.openRouterApiKey}`, 'Content-Type': 'application/json' },
    model, prompt,
    body: { model, messages: [{ role: 'user', content: `Manga-style panel illustration. ${prompt}` }], modalities: ['image', 'text'], usage: { include: true } },
  };
}

/**
 * Render one manga-style panel image from an illustrator-role prompt.
 *
 * Failure — a non-2xx response, or a response with no image payload — always
 * records a `usage_log` row before throwing `MediaGenerationError`, since a
 * provider may have already billed the attempt.
 */
export async function generateImage(
  deps: MediaGatewayDeps,
  args: GenerateImageArgs,
): Promise<GenerateImageResult> {
  await deps.budget.assertWithinBudget();

  const resolved = resolveModel('illustrator', args.modelConfig);
  const doFetch = deps.fetchImpl ?? fetch;
  const startedAt = Date.now();

  let promptTokens = 0;
  let completionTokens = 0;
  let costUsd = 0;
  let image: ReturnType<typeof decodeDataUrl>;
  try {
    const endpoint = await imageEndpointFor(deps, resolved.model, args.prompt);
    const response = await doFetch(endpoint.url, {
      method: 'POST',
      headers: endpoint.headers,
      body: JSON.stringify(endpoint.body),
    });

    // Read billing before validating the image: a missing/remote/invalid asset
    // can still have been billed. Non-2xx JSON bodies may carry usage too.
    const body = await response.text();
    let payload: OpenRouterImageResponse = {};
    try {
      payload = JSON.parse(body) as OpenRouterImageResponse;
    } catch (cause) {
      throw new MediaGenerationError('illustrator', 'Image provider returned invalid JSON.', cause);
    }
    promptTokens = payload.usage?.prompt_tokens ?? 0;
    completionTokens = payload.usage?.completion_tokens ?? 0;
    costUsd = payload.usage?.cost ?? 0;
    if (!response.ok) {
      throw new MediaGenerationError('illustrator', `Image generation failed (${response.status}).`);
    }
    const imageUrl = payload.choices?.[0]?.message?.images?.[0]?.image_url?.url;
    if (imageUrl === undefined) {
      throw new MediaGenerationError('illustrator', 'Image generation response contained no image.');
    }
    image = decodeDataUrl(imageUrl);
  } catch (cause) {
    console.info(`illustrator ${resolved.model} failed after ${Date.now() - startedAt} ms`);
    await deps.usage.record({
      role: 'illustrator', model: resolved.model, promptTokens, completionTokens, costUsd,
      succeeded: false, usedFallbackModel: resolved.usedFallback,
    });
    if (cause instanceof MediaGenerationError) throw cause;
    throw new MediaGenerationError('illustrator', 'Image generation returned no usable inline image.', cause);
  }

  console.info(`illustrator ${resolved.model} ok in ${Date.now() - startedAt} ms`);
  await deps.usage.record({
    role: 'illustrator', model: resolved.model, promptTokens, completionTokens, costUsd,
    succeeded: true, usedFallbackModel: resolved.usedFallback,
  });
  return {
    imageBytes: image.bytes, contentType: image.contentType,
    resolvedModel: resolved.model, usedFallbackModel: resolved.usedFallback,
  };
}

interface GenerateVideoArgs {
  modelConfig: ModelConfig | null | undefined;
  /** The chapter's manga-panel image, used to seed an image-to-video call. */
  sourceImageBytes: Uint8Array;
  sourceImageContentType: string;
  prompt: string;
  storyId: string | null;
}

interface GenerateVideoResult {
  videoBytes: Uint8Array;
  contentType: string;
  resolvedModel: string;
  usedFallbackModel: boolean;
}

interface VideoProviderResponse {
  usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  status?: string;
  video_url?: string;
  error?: string;
}

/**
 * Render one anime-style video clip, seeded by a chapter's completed image.
 *
 * Unlike `generateImage`, this hits a direct provider API rather than
 * OpenRouter — see the module comment. The caller (the Inngest job in
 * `chapter-video.ts`) is responsible for polling if the provider's API is
 * itself asynchronous; this function represents one such poll/submit
 * round-trip and reports `usage_log` on every call, including a failure
 * after the provider has already billed for partial generation.
 */
export async function generateVideo(
  deps: MediaGatewayDeps,
  args: GenerateVideoArgs,
): Promise<GenerateVideoResult> {
  await deps.budget.assertWithinBudget();

  const resolved = resolveModel('videographer', args.modelConfig);
  const doFetch = deps.fetchImpl ?? fetch;
  const baseUrl = deps.videoProviderBaseUrl ?? 'https://api.video-provider.example/v1';

  let promptTokens = 0;
  let completionTokens = 0;
  let costUsd = 0;
  let videoBytes: Uint8Array;
  let contentType: string;
  try {
    const response = await doFetch(`${baseUrl}/generate`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${deps.videoProviderApiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: resolved.model,
        prompt: `Anime-style animation. ${args.prompt}`,
        image: Buffer.from(args.sourceImageBytes).toString('base64'),
        image_content_type: args.sourceImageContentType,
      }),
    });
    const payload = JSON.parse(await response.text()) as VideoProviderResponse;
    promptTokens = payload?.usage?.prompt_tokens ?? 0;
    completionTokens = payload?.usage?.completion_tokens ?? 0;
    costUsd = payload?.usage?.cost ?? 0;
    if (!response.ok) throw new MediaGenerationError('videographer', `Video generation failed (${response.status}).`);
    if (payload?.status !== 'complete' || payload.video_url === undefined) {
      throw new MediaGenerationError('videographer', payload?.error ?? 'Video generation did not complete successfully.');
    }
    // This is an asset download, not another generation attempt/charge.
    const videoResponse = await doFetch(payload.video_url);
    if (!videoResponse.ok) {
      throw new MediaGenerationError('videographer', 'Video generation succeeded but the result could not be fetched.');
    }
    contentType = videoResponse.headers.get('content-type') ?? 'video/mp4';
    videoBytes = new Uint8Array(await videoResponse.arrayBuffer());
  } catch (cause) {
    await deps.usage.record({
      role: 'videographer', model: resolved.model, promptTokens, completionTokens, costUsd,
      succeeded: false, usedFallbackModel: resolved.usedFallback,
    });
    if (cause instanceof MediaGenerationError) throw cause;
    throw new MediaGenerationError('videographer', 'Video generation returned no usable video.', cause);
  }
  await deps.usage.record({
    role: 'videographer', model: resolved.model, promptTokens, completionTokens, costUsd,
    succeeded: true, usedFallbackModel: resolved.usedFallback,
  });
  return { videoBytes, contentType, resolvedModel: resolved.model, usedFallbackModel: resolved.usedFallback };
}
