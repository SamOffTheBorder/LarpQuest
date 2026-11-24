import { checkClaudeBridgeHealth, type PreflightReport } from '@/lib/ai/deployment-preflight';
import { Badge } from '@/components/ui/badge';
import { resolveStoryApiKey } from '@/lib/ai/api-key';
import { shouldSkipRetrieval } from '@/lib/memory/retrieval-policy';

const LOCALITY_LABELS: Record<PreflightReport['roles'][number]['locality'], string> = {
  local: 'local',
  'self-hosted-remote': 'self-hosted',
  remote: 'remote',
};

/**
 * Report-only privacy summary for this story — never blocks generation, see
 * fully-local-deployment spec "Deployment privacy preflight". Shown beside
 * `ModelSettings` so a GM can see at a glance which roles leave the machine
 * without reading `model_config` and env vars separately.
 */
export async function DeploymentPreflightBadge({ report, storyId }: { report: PreflightReport; storyId: string }) {
  const remoteRoles = report.roles.filter((r) => r.locality !== 'local' || r.refusal);
  const bridge = await checkClaudeBridgeHealth(report);
  const embedder = report.roles.find((role) => role.role === 'embedder');
  let memorySearchOff = false;
  if (embedder) {
    try {
      const { key } = await resolveStoryApiKey(storyId);
      memorySearchOff = shouldSkipRetrieval(embedder.model, Boolean(key));
    } catch { /* A lookup failure is not evidence that the key is absent. */ }
  }

  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={report.fullyLocal ? 'success' : 'outline'}>
          {report.fullyLocal ? 'Fully local' : 'Not fully local'}
        </Badge>
        {!report.databaseIsLocal && <span>database is hosted</span>}
        {!report.siteOriginIsLocal && <span>site origin is not localhost</span>}
      </div>
      {bridge && <p>{bridge.available ? `Claude bridge available (${bridge.version})` : `Claude bridge unavailable. ${bridge.step}`}</p>}

      {remoteRoles.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {remoteRoles.map((r) => (
            <li key={r.role}>
              {r.role}: {LOCALITY_LABELS[r.locality]}
              {r.usedFallback ? ' (default, not explicitly set)' : ''}
              {r.refusal && <span role="alert"> ? {r.refusal}</span>}
            </li>
          ))}
        </ul>
      )}

      <p>
        Embedding (chapter memory) always calls OpenRouter in this deployment mode, regardless of
        the above.
      </p>
      {memorySearchOff && <p>Memory search is off for this story: no OpenRouter key is saved, and the memory search model needs one. Turns still run.</p>}
    </div>
  );
}
