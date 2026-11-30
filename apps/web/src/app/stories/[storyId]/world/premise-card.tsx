import Link from 'next/link';

import type { PublicPremise } from '@/lib/engine/public-premise';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

const SECTIONS: { key: 'tldr' | 'setting' | 'openingSituation' | 'toneGuidance'; label: string }[] = [
  { key: 'tldr', label: 'In short' },
  { key: 'setting', label: 'Setting' },
  { key: 'openingSituation', label: 'Opening situation' },
  { key: 'toneGuidance', label: 'Tone' },
];

/**
 * Member-visible premise. Takes the allowlisted `PublicPremise` only, so a
 * cast trigger or any other ledger field cannot reach this component.
 */
export function PremiseCard({
  premise,
  storyTitle,
  isGM,
}: {
  premise: PublicPremise | null;
  storyTitle: string;
  isGM: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Premise: {premise?.title ?? storyTitle}</CardTitle>
      </CardHeader>
      <CardContent className="flex flex-col gap-3 text-sm">
        {premise === null ? (
          <>
            <p className="text-muted-foreground">No premise has been written for this story yet.</p>
            {isGM && (
              <Link href="#author" className="underline">
                Write the premise in the Author section
              </Link>
            )}
          </>
        ) : (
          <>
            {SECTIONS.map(({ key, label }) =>
              premise[key] === null ? null : (
                <div key={key}>
                  <h3 className="font-medium">{label}</h3>
                  <p className="whitespace-pre-wrap text-muted-foreground">{premise[key]}</p>
                </div>
              ),
            )}
            {premise.cast.length > 0 && (
              <div>
                <h3 className="font-medium">Cast</h3>
                <ul className="list-disc pl-5 text-muted-foreground">
                  {premise.cast.map((member, index) => (
                    <li key={`${index}-${member.name}`}>
                      <span className="font-medium text-foreground">{member.name}</span>: {member.description}
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </>
        )}
      </CardContent>
    </Card>
  );
}
