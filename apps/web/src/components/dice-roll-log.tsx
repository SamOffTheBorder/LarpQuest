import { rollText, type RollView } from './dice-roll-view';

export function DiceRollLog({ rolls, revealId, renderOverride }: { rolls: RollView[]; revealId?: string | null; renderOverride?: (roll: Extract<RollView, {kind: 'receipt'}>) => React.ReactNode }) {
  return <section aria-label="Roll log"><h3>Roll log</h3>{rolls.length === 0 && <p>No rolls yet.</p>}
    <style>{`@keyframes dice-reveal { from { opacity: .25; transform: scale(.96) } to { opacity: 1; transform: scale(1) } } .dice-reveal { animation: dice-reveal 500ms ease-out } @media (prefers-reduced-motion: reduce) { .dice-reveal { animation: none } }`}</style>
    <ul>{rolls.map(roll => <li key={roll.id}>
      <span className="sr-only" aria-live="polite">{rollText(roll)}</span>
      {roll.kind === 'hidden' ? <div aria-hidden="true"><p>Hidden roll</p></div> : <div aria-hidden="true"><p>{roll.notation}</p><p>Created: <time dateTime={roll.createdAt}>{roll.createdAt}</time></p><p className={roll.id === revealId ? 'dice-reveal' : undefined}>Faces: {roll.faces.join(', ')}</p>{roll.details.map((detail, i) => <p key={i}>{detail}</p>)}{roll.overrides.map((entry, i) => <p key={i}>Override to {entry.grade}: {entry.reason} — {entry.actor} <time dateTime={entry.time}>{entry.time}</time></p>)}</div>}
      <div aria-hidden="true">{roll.events.map((event, i) => <p key={i}>Event: {event.actor} <time dateTime={event.time}>{event.time}</time>{event.reason && ` — ${event.reason}`}</p>)}</div>
      {roll.kind === 'receipt' && renderOverride?.(roll)}
    </li>)}</ul>
  </section>;
}
