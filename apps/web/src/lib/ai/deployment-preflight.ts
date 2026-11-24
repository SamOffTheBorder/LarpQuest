import 'server-only';

import { CONFIGURABLE_TEXT_ROLES, MODEL_ROLES, localRouteFor, isClaudeCodeModel, previewModel, type ModelConfig, type ModelRole } from '@/lib/ai/roles';
import { serverEnv, clientEnv } from '@/lib/env';

/**
 * Deployment privacy preflight (fully-local-deployment spec, "Deployment
 * privacy preflight").
 *
 * Answers, for a given story: which roles would leave this machine, and is
 * the database/access origin local? This is a report, not a gate — it never
 * blocks generation (see `PreflightReport.fullyLocal` — informational only).
 */

export type RoleLocality = 'local' | 'self-hosted-remote' | 'remote';

export interface RolePreflight {
  role: ModelRole;
  model: string;
  locality: RoleLocality;
  usedFallback: boolean;
  refusal?: string;
}

export interface PreflightReport {
  roles: RolePreflight[];
  /** `embedder` always calls OpenRouter in this change — see design D2/D5. */
  embedderIsRemote: true;
  databaseIsLocal: boolean;
  siteOriginIsLocal: boolean;
  /**
   * True only when every configurable text role is local AND the database
   * and site origin are both local. Still does not imply zero outbound
   * traffic — `embedder` is the known, called-out exception.
   */
  fullyLocal: boolean;
}

function isLoopbackUrl(url: string): boolean {
  try {
    const { hostname } = new URL(url);
    return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
  } catch {
    return false;
  }
}

/**
 * Classifies a single resolved model string. Mirrors `gateway.ts`'s
 * `resolveEndpoint` routing decision without duplicating its transport
 * logic — this only inspects the model id and the configured Ollama base
 * URL, it makes no network call.
 */
function classifyModel(model: string, ollamaBaseUrl: string, claudeBridgeUrl: string): RoleLocality {
  const route = localRouteFor(model);
  if (!route) return 'remote';
  return isLoopbackUrl(route.label === 'Ollama' ? ollamaBaseUrl : claudeBridgeUrl) ? 'local' : 'self-hosted-remote';
}

export interface DeploymentPreflightDeps {
  /** Defaults to `serverEnv().OLLAMA_BASE_URL`. Overridable for tests. */
  ollamaBaseUrl?: string;
  claudeBridgeUrl?: string;
  /** Defaults to `clientEnv.NEXT_PUBLIC_SUPABASE_URL`. Overridable for tests. */
  supabaseUrl?: string;
  /** Defaults to `clientEnv.NEXT_PUBLIC_SITE_URL`. Overridable for tests. */
  siteUrl?: string;
}

/**
 * Builds the per-role + deployment-level privacy report for a story.
 *
 * Report-only: this performs no reachability check against Ollama itself
 * (a role classified `local` is local by model-id shape, not confirmed
 * reachable — see design D5's failure-behavior table) and never blocks the
 * caller from generating regardless of what it reports.
 */
export function buildDeploymentPreflight(
  modelConfig: ModelConfig | null | undefined,
  deps: DeploymentPreflightDeps = {},
): PreflightReport {
  const ollamaBaseUrl = deps.ollamaBaseUrl ?? serverEnv().OLLAMA_BASE_URL;
  const claudeBridgeUrl = deps.claudeBridgeUrl ?? serverEnv().CLAUDE_BRIDGE_URL;
  const supabaseUrl = deps.supabaseUrl ?? clientEnv.NEXT_PUBLIC_SUPABASE_URL;
  const siteUrl = deps.siteUrl ?? clientEnv.NEXT_PUBLIC_SITE_URL;

  const roles = MODEL_ROLES.map((role) => {
    const resolved = previewModel(role, modelConfig);
    return {
      role,
      model: resolved.model,
      locality: classifyModel(resolved.model, ollamaBaseUrl, claudeBridgeUrl),
      usedFallback: resolved.usedFallback,
      ...(resolved.message ? { refusal: resolved.message } : {}),
    };
  });

  const databaseIsLocal = isLoopbackUrl(supabaseUrl);
  const siteOriginIsLocal = isLoopbackUrl(siteUrl);

  const fullyLocal =
    roles.filter((r) => (CONFIGURABLE_TEXT_ROLES as readonly string[]).includes(r.role)).every((r) => r.locality === 'local') && databaseIsLocal && siteOriginIsLocal;

  return {
    roles,
    embedderIsRemote: true,
    databaseIsLocal,
    siteOriginIsLocal,
    fullyLocal,
  };
}

export async function checkClaudeBridgeHealth(report: PreflightReport, deps: { claudeBridgeUrl?: string; fetchImpl?: typeof fetch } = {}): Promise<{ available: true; version: string } | { available: false; step: string } | undefined> {
  if (!report.roles.some(({ role, model }) => (role === 'premise' || (CONFIGURABLE_TEXT_ROLES as readonly string[]).includes(role)) && isClaudeCodeModel(model))) return undefined;
  try {
    const response = await (deps.fetchImpl ?? fetch)(`${deps.claudeBridgeUrl ?? serverEnv().CLAUDE_BRIDGE_URL}/health`, { signal: AbortSignal.timeout(2000) });
    const body: unknown = await response.json();
    if (response.ok && typeof body === 'object' && body !== null && 'ok' in body && body.ok === true && 'version' in body && typeof body.version === 'string') return { available: true, version: body.version };
  } catch { /* A health failure is informational. */ }
  return { available: false, step: 'Start StoryForge with storyforge-local.bat, or run node scripts/claude-bridge.mjs in apps/web' };
}

/** Whether the local Antigravity image bridge answers. Informational; a failure never blocks anything. */
export async function checkAgyBridgeHealth(deps: { agyBridgeUrl?: string; fetchImpl?: typeof fetch } = {}): Promise<{ available: true } | { available: false; step: string }> {
  try {
    const response = await (deps.fetchImpl ?? fetch)(`${deps.agyBridgeUrl ?? serverEnv().AGY_IMAGE_BRIDGE_URL}/health`, { signal: AbortSignal.timeout(2000) });
    const body: unknown = await response.json();
    if (response.ok && typeof body === 'object' && body !== null && 'ok' in body && body.ok === true) return { available: true };
  } catch { /* A health failure is informational. */ }
  return { available: false, step: 'The image bridge is not running. Start StoryForge with storyforge-play.bat, or run node scripts/agy-image-bridge.mjs in apps/web with AGY_IMAGE_BRIDGE_TOKEN set.' };
}
