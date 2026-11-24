import { notFound } from 'next/navigation';

import { requireUser } from '@/lib/auth';
import { listCanonExceptions, type CanonExceptionRecord } from '@/lib/engine/canon-exceptions';
import { listEntities } from '@/lib/engine/entities';
import {
  DEFAULT_PROGRESSION_MODEL,
  resolveProgressionModel,
  type ProgressionModelDescription,
} from '@/lib/engine/progression-models';
import { applicableRules } from '@/lib/engine/rule-engine';
import { type Rule } from '@/lib/engine/rules/types';
import { holdsRole } from '@/lib/engine/membership';
import { loadPrivateUniverseForViewer } from '@/lib/engine/private-universe';
import { buildRulesReference } from '@/lib/engine/rule-visibility';
import { StoryNotFoundError, getStory } from '@/lib/engine/stories';
import { getUniverseVersion } from '@/lib/engine/universes';
import { renderNarrativeMarkdown } from '@/lib/markdown/render-narrative';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { OpenDetailsOnHash } from '@/app/stories/[storyId]/open-details-on-hash';
import { RuleMarkdown } from '@/components/rule-markdown';
import { Lexer } from 'marked';

/**
 * Per-story Rules tab (progression-view capability). Read-only, visible to
 * every member. Three sections: the effective hard rule set (the same set the
 * validator loop evaluates), the progression model's ladder, and the story's
 * ratified canon exceptions. The Consistency tab is where a GM creates an
 * override; this tab only displays the result.
 */
export default async function RulesPage({
  params,
}: {
  params: Promise<{ storyId: string }>;
}) {
  const { storyId } = await params;
  const user = await requireUser();

  let story;
  try {
    story = await getStory(storyId, user.id);
  } catch (error) {
    if (error instanceof StoryNotFoundError) {
      notFound();
    }
    throw error;
  }

  let modelSlug = DEFAULT_PROGRESSION_MODEL;
  let progressionConfig: Record<string, unknown> = {};
  let researchRules: Rule[] = [];
  let canonBibleRulesOnly: Record<string, unknown> | null = null;
  const hasUniverse = story.universeId !== null && story.universeVersion !== null;

  if (hasUniverse) {
    const version = await getUniverseVersion(story.universeId!, story.universeVersion!);
    modelSlug = version.progressionModel;
    progressionConfig = version.progressionConfig;
    const canSeePrivate = await holdsRole(storyId, user.id, ['owner', 'gm']);
    const privateContent = canSeePrivate
      ? await loadPrivateUniverseForViewer(story.universeId!, story.universeVersion!, storyId) : null;
    const reference = buildRulesReference(version.validationRules, version.canonBibleRulesOnly, privateContent, canSeePrivate);
    canonBibleRulesOnly = reference.canon;
    researchRules = reference.rules;
  }

  const [description, exceptions, entities] = await Promise.all([
    Promise.resolve(resolveProgressionModel(modelSlug).describe?.(progressionConfig) ?? null),
    listCanonExceptions(storyId, user.id),
    listEntities(storyId, user.id),
  ]);

  const rules = applicableRules(researchRules, modelSlug);
  const disabledStoryWide = new Set(
    exceptions
      .filter((e) => e.entityId === null && e.capabilityId === null)
      .map((e) => e.ruleId),
  );
  const entityNames = new Map(entities.map((e) => [e.id, e.name]));

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col gap-6 p-4 sm:p-6">
      <OpenDetailsOnHash />
      <div className="flex flex-col">
        <div>
          <h1 className="text-xl font-semibold sm:text-2xl">Rules</h1>
          <p className="text-sm text-muted-foreground">
            Progression model: <span className="font-mono">{modelSlug}</span>
          </p>
        </div>
        <nav aria-label="On this page" className="mt-2 flex flex-wrap gap-4 text-sm">
          <a href="#hard-rules" className="underline underline-offset-4">Hard rules</a>
          <a href="#progression" className="underline underline-offset-4">Progression</a>
          <a href="#canon-exceptions" className="underline underline-offset-4">Canon exceptions</a>
        </nav>
      </div>

      <HardRulesSection
        rules={rules}
        disabledStoryWide={disabledStoryWide}
        canonBibleRulesOnly={canonBibleRulesOnly}
        hasUniverse={hasUniverse}
      />

      <details id="progression" open className="flex scroll-mt-4 flex-col gap-4">
        <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Progression</h2></summary>
        <div className="mt-4 flex flex-col gap-4">
        {description === null ? (
          <Card>
            <CardContent className="py-6 text-sm text-muted-foreground">
              Progression is unconstrained for this story. Capabilities and other entity
              fields change freely within their schema types — there is no status lifecycle
              and no cause-tag requirement. This is the case when the story has no pinned
              universe, or its universe uses the <span className="font-mono">none</span>{' '}
              progression model.
            </CardContent>
          </Card>
        ) : (
          <LadderView description={description} />
        )}
        </div>
      </details>

      <CanonExceptionsSection exceptions={exceptions} entityNames={entityNames} />
    </main>
  );
}

const SEVERITY_VARIANT = {
  block: 'destructive',
  warn: 'warning',
  log: 'outline',
} as const;

function HardRulesSection({
  rules,
  disabledStoryWide,
  canonBibleRulesOnly,
  hasUniverse,
}: {
  rules: Rule[];
  disabledStoryWide: Set<string>;
  canonBibleRulesOnly: Record<string, unknown> | null;
  hasUniverse: boolean;
}) {
  return (
    <details id="hard-rules" open className="flex scroll-mt-4 flex-col gap-4">
      <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Hard rules</h2></summary>
      <div className="mt-4 flex flex-col gap-4">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            Enforced this story {hasUniverse ? '' : '(Standard Rule Pack only — no pinned universe)'}
          </CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Every chapter is checked against these. A rule disabled by a story-wide canon
            exception is still listed, marked disabled.
          </p>
          <ul className="flex flex-col divide-y">
            {rules.map((rule) => {
              const disabled = disabledStoryWide.has(rule.id);
              const heading = Lexer.lex(rule.check).find((token) => token.type === 'heading');
              const title = heading?.type === 'heading' ? heading.text.replace(/\*\*|`/gu, '') : rule.id;
              return (
                <li key={rule.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base font-semibold">{title}</h3>
                    <Badge variant="outline" className="font-normal">
                      {rule.source}
                    </Badge>
                    <Badge variant={SEVERITY_VARIANT[rule.severity]} className="font-normal">
                      {rule.severity}
                    </Badge>
                    {rule.visibility === 'gm' && <Badge variant="secondary">GM only</Badge>}
                    {disabled && (
                      <Badge variant="secondary" className="font-normal">
                        disabled
                      </Badge>
                    )}
                  </div>
                  {title !== rule.id && <p className="break-all font-mono text-xs text-muted-foreground">{rule.id}</p>}
                  <details className={disabled ? 'text-muted-foreground' : ''}>
                    <summary className="cursor-pointer text-sm underline underline-offset-4">Read rule</summary>
                    <RuleMarkdown>{rule.check}</RuleMarkdown>
                  </details>
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {canonBibleRulesOnly !== null && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Canon rules (universe reference)</CardTitle>
          </CardHeader>
          <CardContent>
            <CanonBibleRules value={canonBibleRulesOnly} />
          </CardContent>
        </Card>
      )}
      </div>
    </details>
  );
}

/**
 * `canon_bible_rules_only` is opaque jsonb. Render a `{text}` / markdown
 * string through the narrative renderer, an object as a definition list of
 * its top-level keys, and anything else as a JSON block — never dropping
 * content.
 */
function CanonBibleRules({ value }: { value: Record<string, unknown> }) {
  if (typeof value === 'string') {
    return (
      <div
        className="max-w-[68ch] font-serif text-sm leading-7 [&_h2]:mt-4 [&_h2]:font-semibold [&_p]:my-3"
        dangerouslySetInnerHTML={{ __html: renderNarrativeMarkdown(value) }}
      />
    );
  }

  if (typeof value.text === 'string') {
    return (
      <div
        className="max-w-[68ch] font-serif text-sm leading-7 [&_h2]:mt-4 [&_h2]:font-semibold [&_p]:my-3"
        dangerouslySetInnerHTML={{ __html: renderNarrativeMarkdown(value.text) }}
      />
    );
  }

  const entries = Object.entries(value);
  if (entries.length > 0 && entries.every(([, v]) => typeof v === 'string' || typeof v === 'number')) {
    return (
      <dl className="flex flex-col gap-2 text-sm">
        {entries.map(([key, v]) => (
          <div key={key} className="flex flex-col gap-0.5">
            <dt className="font-medium">{key}</dt>
            <dd className="text-muted-foreground">{String(v)}</dd>
          </div>
        ))}
      </dl>
    );
  }

  return (
    <pre className="max-w-full overflow-x-auto rounded bg-muted p-3 font-mono text-xs">
      {JSON.stringify(value, null, 2)}
    </pre>
  );
}

function CanonExceptionsSection({
  exceptions,
  entityNames,
}: {
  exceptions: CanonExceptionRecord[];
  entityNames: Map<string, string>;
}) {
  return (
    <details id="canon-exceptions" open className="flex scroll-mt-4 flex-col gap-4">
      <summary className="cursor-pointer"><h2 className="inline text-lg font-medium">Canon exceptions</h2></summary>
      <div className="mt-4">
      <Card>
        <CardContent className="flex flex-col gap-3 py-6">
          {exceptions.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              No canon exceptions. A GM creates one from the Consistency tab by overriding a
              validation flag or a Gatekeeper verdict.
            </p>
          ) : (
            <ul className="flex flex-col divide-y">
              {exceptions.map((exception) => {
                const scope =
                  exception.entityId === null && exception.capabilityId === null
                    ? 'story-wide'
                    : [
                        exception.entityId
                          ? (entityNames.get(exception.entityId) ?? exception.entityId)
                          : null,
                        exception.capabilityId,
                      ]
                        .filter(Boolean)
                        .join(' · ');
                return (
                  <li key={exception.id} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0">
                    <span className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-mono font-medium">{exception.ruleId}</span>
                      <Badge variant="outline" className="font-normal">
                        {scope}
                      </Badge>
                    </span>
                    <span className="text-sm">{exception.exceptionNote}</span>
                    <span className="text-xs text-muted-foreground">
                      {exception.createdBy ?? 'unknown'} ·{' '}
                      {new Date(exception.createdAt).toLocaleDateString()}
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </CardContent>
      </Card>
      </div>
    </details>
  );
}

function LadderView({ description }: { description: ProgressionModelDescription }) {
  const terminal = new Set(description.terminalStatuses);

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Capability status ladder</CardTitle>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            A capability&rsquo;s status may only change along these paths. A status with no
            outgoing path is terminal — once a capability reaches it, it does not move
            again.
          </p>
          <ul className="flex flex-col gap-2">
            {description.statuses.map((status) => {
              const next = description.transitions[status] ?? [];
              return (
                <li key={status} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="font-mono font-medium">{status}</span>
                  {terminal.has(status) && (
                    <Badge variant="secondary" className="font-normal">
                      terminal
                    </Badge>
                  )}
                  {next.length > 0 && (
                    <>
                      <span className="text-muted-foreground">→</span>
                      <span className="flex flex-wrap gap-1.5">
                        {next.map((target) => (
                          <Badge key={target} variant="outline" className="font-mono font-normal">
                            {target}
                          </Badge>
                        ))}
                      </span>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </CardContent>
      </Card>

      {description.causeTags.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Cause tags</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">
              A capability change must cite one of these narrative causes — the reason it
              happened in the story. A change with no recognized cause is rejected.
            </p>
            <span className="flex flex-wrap gap-1.5">
              {description.causeTags.map((tag) => (
                <Badge key={tag} variant="outline" className="font-normal">
                  {tag}
                </Badge>
              ))}
            </span>
          </CardContent>
        </Card>
      )}
    </>
  );
}
