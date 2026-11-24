'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';

import { AssignControl, type AssignableMember } from '@/app/stories/[storyId]/entities/assign-control';
import { filterEntities } from '@/app/stories/[storyId]/entities/entity-filter';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { entitySectionLabel, groupEntitiesByType } from '@/lib/entity-groups';

export interface BrowsableEntity {
  id: string;
  type: string;
  name: string;
  status: string;
  controlledBy: string | null;
}

/**
 * The Cast list with a name search, a type filter and a Mine/All toggle. The
 * type options and labels are passed in (from the universe entity schema, or
 * the types present in the data); nothing here names a specific type.
 */
export function EntityBrowser({
  storyId,
  entities,
  typeOptions,
  currentUserId,
  members,
  canAssign,
}: {
  storyId: string;
  entities: BrowsableEntity[];
  typeOptions: { value: string; label: string }[];
  currentUserId: string;
  members: AssignableMember[];
  canAssign: boolean;
}) {
  const [query, setQuery] = useState('');
  const [type, setType] = useState('');
  const [mine, setMine] = useState(false);

  const visible = useMemo(
    () => filterEntities(entities, { query, type, mine, userId: currentUserId }),
    [entities, query, type, mine, currentUserId],
  );
  const labelFor = (value: string) => typeOptions.find((option) => option.value === value)?.label;

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
        <Input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Search by name"
          aria-label="Search cast by name"
          className="sm:max-w-xs"
        />
        <select
          value={type}
          onChange={(event) => setType(event.target.value)}
          aria-label="Filter by type"
          className="h-9 rounded-md border border-input bg-transparent px-3 text-sm"
        >
          <option value="">All types</option>
          {typeOptions.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        <div className="flex gap-1" role="group" aria-label="Whose entities">
          <Button type="button" size="sm" variant={mine ? 'outline' : 'secondary'} aria-pressed={!mine} onClick={() => setMine(false)}>
            All
          </Button>
          <Button type="button" size="sm" variant={mine ? 'secondary' : 'outline'} aria-pressed={mine} onClick={() => setMine(true)}>
            Mine
          </Button>
        </div>
      </div>

      {entities.length === 0 ? (
        <p className="text-muted-foreground">No entities yet.</p>
      ) : visible.length === 0 ? (
        <p className="text-muted-foreground">No entities match.</p>
      ) : (
        groupEntitiesByType(visible).map((group) => (
          <section key={group.type} className="flex flex-col gap-3">
            <h2 className="text-lg font-semibold">
              {entitySectionLabel(group.type, labelFor(group.type))}{' '}
              <span className="text-sm font-normal text-muted-foreground">({group.entities.length})</span>
            </h2>
            <div className="grid gap-4 md:grid-cols-2">
              {group.entities.map((entity) => (
                <Link key={entity.id} href={`/stories/${storyId}/entities/${entity.id}`} className="h-full">
                  <Card className="transition-colors hover:bg-muted/50">
                    <CardHeader className="flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                      <div>
                        <CardTitle>{entity.name}</CardTitle>
                        <p className="text-sm text-muted-foreground">{entity.type}</p>
                      </div>
                      <div className="flex items-center gap-2">
                        {entity.status !== 'active' && <Badge variant="secondary">{entity.status}</Badge>}
                        <AssignControl
                          storyId={storyId}
                          entityId={entity.id}
                          controlledBy={entity.controlledBy}
                          currentUserId={currentUserId}
                          members={members}
                          canAssign={canAssign}
                        />
                      </div>
                    </CardHeader>
                  </Card>
                </Link>
              ))}
            </div>
          </section>
        ))
      )}
    </div>
  );
}
