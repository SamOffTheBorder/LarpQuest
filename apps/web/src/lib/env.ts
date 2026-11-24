import { z } from 'zod';

/**
 * Environment validation.
 *
 * Split into two schemas because the client bundle only ever sees
 * NEXT_PUBLIC_* vars. Importing `serverEnv` from a client component is a
 * build-time error by way of `server-only` in the modules that use it.
 *
 * The app refuses to start when anything here is missing. That is deliberate:
 * the failure mode we are avoiding is provider keys being written unencrypted
 * because ENCRYPTION_MASTER_KEY silently defaulted to undefined.
 */

/** AES-256-GCM requires exactly 32 bytes of key material. */
const MASTER_KEY_BYTES = 32;

const base64Key = z
  .string()
  .min(1, 'must not be empty')
  .refine(
    (value) => {
      try {
        return Buffer.from(value, 'base64').length === MASTER_KEY_BYTES;
      } catch {
        return false;
      }
    },
    `must be ${MASTER_KEY_BYTES} bytes, base64-encoded — generate with: node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"`,
  );

const clientSchema = z.object({
  NEXT_PUBLIC_SITE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_URL: z.string().url(),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z.string().min(1),
});

const serverSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z.string().min(1),
  /**
   * The platform OpenRouter key. The fallback billed when a story's GM (and
   * owner) have no personal key saved, and the only key used for story-less
   * calls like universe research. See `lib/ai/api-key.ts` for the GM →
   * owner → platform resolution order.
   *
   * Optional: a fully-local deployment (every role routed to Ollama, see
   * OLLAMA_BASE_URL below) never needs one. `resolvePlatformApiKey` and
   * friends throw a clear error at call time if a role actually resolves to
   * an OpenRouter model with no key configured, rather than sending
   * `Bearer undefined`.
   */
  OPENROUTER_API_KEY: z.string().min(1).optional(),
  /**
   * Base URL for a local Ollama server, used by any role whose model string
   * is prefixed `ollama/` (e.g. `ollama/qwen3.6:35b-a3b`) — see
   * `lib/ai/roles.ts` and `lib/ai/gateway.ts`. Ollama serves an
   * OpenAI-compatible API at `/v1` on this host. Defaults to Ollama's
   * standard local port; only override for a remote or non-default Ollama
   * install.
   */
  OLLAMA_BASE_URL: z.string().url().default('http://localhost:11434'),
  CLAUDE_BRIDGE_URL: z.string().url().default('http://127.0.0.1:8791'),
  CLAUDE_BRIDGE_TOKEN: z.string().optional(),
  AGY_IMAGE_BRIDGE_URL: z.string().url().default('http://127.0.0.1:8792'),
  AGY_IMAGE_BRIDGE_TOKEN: z.string().optional(),
  /**
   * How long Ollama keeps a model loaded in memory after a call, in Ollama's
   * own duration syntax (e.g. `30m`, `1h`) — forwarded as `keep_alive` on
   * every Ollama request (see `lib/ai/gateway.ts`). Without this, Ollama's
   * own default (5m) unloads the model between turns on a typical story
   * cadence, so the next turn pays a full model load — often several
   * seconds to tens of seconds depending on model size — before the first
   * token. `-1` keeps it loaded indefinitely; only worth it on a box
   * dedicated to running StoryForge's local model.
   */
  OLLAMA_KEEP_ALIVE: z.string().min(1).default('30m'),
  /** Maximum time a provider request may remain open before the turn fails cleanly. */
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().positive().max(900_000).default(900_000),
  ENCRYPTION_MASTER_KEY: base64Key,
  /** Bearer token required to trigger the scheduled worker routes. */
  WORKER_SECRET: z.string().min(16, 'must be at least 16 characters'),
  /**
   * Vercel Cron's own bearer token. Optional: only deployments scheduled by
   * Vercel Cron set it, since Vercel injects this fixed name and offers no way
   * to rename it to WORKER_SECRET. Deployments driven by any other scheduler
   * leave it unset and authenticate with WORKER_SECRET alone.
   */
  CRON_SECRET: z.string().min(16, 'must be at least 16 characters').optional(),
  /**
   * Inngest deploy keys. Optional: absent in local dev, where the Inngest SDK
   * auto-discovers the local Dev Server (`npm run dev:inngest`) without them.
   * Required in production — Inngest Cloud rejects unsigned requests there.
   */
  INNGEST_EVENT_KEY: z.string().min(1).optional(),
  INNGEST_SIGNING_KEY: z.string().min(1).optional(),
  /**
   * Direct video-generation provider key (Phase 8). Optional: video
   * generation is opt-in per story and off by default, so most deployments
   * never call it. `media-gateway.ts`'s `generateVideo` is the only consumer.
   */
  VIDEO_PROVIDER_API_KEY: z.string().min(1).optional(),
  VIDEO_PROVIDER_BASE_URL: z.string().url().optional(),
  /**
   * Creator-mode audience secret (viewer links and polls). Optional: absent
   * means the audience features report themselves unavailable, never a startup
   * failure. `creator/audience.ts` applies its own 32-character minimum.
   */
  CREATOR_SESSION_SECRET: z.string().optional(),
});

function parse<T extends z.ZodTypeAny>(schema: T, source: unknown, label: string): z.infer<T> {
  const result = schema.safeParse(source);

  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  ${issue.path.join('.')}: ${issue.message}`)
      .join('\n');

    throw new Error(
      `Invalid ${label} environment configuration:\n${details}\n\nSee apps/web/.env.example.`,
    );
  }

  return result.data;
}

/**
 * Client-safe environment. Referenced explicitly rather than via a loop,
 * because Next.js inlines NEXT_PUBLIC_* vars only on literal member access.
 */
export const clientEnv = parse(
  clientSchema,
  {
    NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  },
  'client',
);

let cachedServerEnv: z.infer<typeof serverSchema> | undefined;

/**
 * Server-only environment. Lazily parsed so that importing this module from a
 * client component does not throw on vars the client can never see.
 */
export function serverEnv(): z.infer<typeof serverSchema> {
  if (cachedServerEnv === undefined) {
    cachedServerEnv = parse(serverSchema, process.env, 'server');
  }

  return cachedServerEnv;
}
