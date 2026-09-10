import 'server-only';

import { CONFIGURABLE_TEXT_ROLES, isOllamaModel, resolveModel, type ModelConfig } from '@/lib/ai/roles';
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
  role: (typeof CONFIGURABLE_TEXT_ROLES)[number];
  model: string;
  locality: RoleLocality;
  usedFallback: boolean;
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
function classifyModel(model: string, ollamaBaseUrl: string): RoleLocality {
  if (!isOllamaModel(model)) {
    return 'remote';
  }

  return isLoopbackUrl(ollamaBaseUrl) ? 'local' : 'self-hosted-remote';
}

export interface DeploymentPreflightDeps {
  /** Defaults to `serverEnv().OLLAMA_BASE_URL`. Overridable for tests. */
  ollamaBaseUrl?: string;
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
  const supabaseUrl = deps.supabaseUrl ?? clientEnv.NEXT_PUBLIC_SUPABASE_URL;
  const siteUrl = deps.siteUrl ?? clientEnv.NEXT_PUBLIC_SITE_URL;

  const roles = CONFIGURABLE_TEXT_ROLES.map((role) => {
    const resolved = resolveModel(role, modelConfig);
    return {
      role,
      model: resolved.model,
      locality: classifyModel(resolved.model, ollamaBaseUrl),
      usedFallback: resolved.usedFallback,
    };
  });

  const databaseIsLocal = isLoopbackUrl(supabaseUrl);
  const siteOriginIsLocal = isLoopbackUrl(siteUrl);

  const fullyLocal =
    roles.every((r) => r.locality === 'local') && databaseIsLocal && siteOriginIsLocal;

  return {
    roles,
    embedderIsRemote: true,
    databaseIsLocal,
    siteOriginIsLocal,
    fullyLocal,
  };
}
