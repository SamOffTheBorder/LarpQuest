import type { PreflightReport } from '@/lib/ai/deployment-preflight';
import { Badge } from '@/components/ui/badge';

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
export function DeploymentPreflightBadge({ report }: { report: PreflightReport }) {
  const remoteRoles = report.roles.filter((r) => r.locality !== 'local');

  return (
    <div className="flex flex-col gap-1.5 text-xs text-muted-foreground">
      <div className="flex flex-wrap items-center gap-1.5">
        <Badge variant={report.fullyLocal ? 'success' : 'outline'}>
          {report.fullyLocal ? 'Fully local' : 'Not fully local'}
        </Badge>
        {!report.databaseIsLocal && <span>database is hosted</span>}
        {!report.siteOriginIsLocal && <span>site origin is not localhost</span>}
      </div>

      {remoteRoles.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {remoteRoles.map((r) => (
            <li key={r.role}>
              {r.role}: {LOCALITY_LABELS[r.locality]}
              {r.usedFallback ? ' (default, not explicitly set)' : ''}
            </li>
          ))}
        </ul>
      )}

      <p>
        Embedding (chapter memory) always calls OpenRouter in this deployment mode, regardless of
        the above.
      </p>
    </div>
  );
}
