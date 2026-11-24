'use client';

import { useEffect, useState, useTransition, type FormEvent } from 'react';
import { useRouter } from 'next/navigation';
import { DiceRollLog } from '@/components/dice-roll-log';
import type { RollView } from '@/components/dice-roll-view';
import { configuredCheckAction, freeRollAction, overrideRollAction, reconcileRollAction } from './dice-actions';
import { intentForm, intentKey, intentResolved, readIntent, saveIntent, type DiceIntent } from './dice-intent';
import type { DicePanelData } from './dice-panel-data';

function RollForm({ data, check, disabled, onSend }: { data: DicePanelData; check: boolean; disabled: boolean; onSend: (intent: DiceIntent) => void }) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const entries = new FormData(event.currentTarget);
    const values: Record<string, string> = {};
    entries.forEach((value, key) => { if (typeof value === 'string') values[key] = value; });
    onSend({ form: check ? 'check' : 'free', requestId: crypto.randomUUID(), values });
  }
  return <form onSubmit={submit} className="flex flex-col gap-2 rounded border p-3"><fieldset disabled={disabled}>
    <h4>{check ? 'Configured check' : 'Free roll'}</h4>
    {!check && <p>Free rolls do not decide an action.</p>}
    <input type="hidden" name="storyId" value={data.storyId}/><input type="hidden" name="turnId" value={data.turnId}/>
    <label>Target entity <select name="entityId" required={check} defaultValue=""><option value="">{check ? 'Choose an entity' : 'None'}</option>{data.entities.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
    {check ? <>
      <label>Check <select name="checkKey">{data.checks.map(c => <option key={c.value} value={c.value}>{c.label}</option>)}</select></label>
      <label>Difficulty <select name="difficulty">{data.difficulties.map(t => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}</select></label>
      <label>Objective <input name="objective" required maxLength={200}/></label>
      <label>Attach submission <select name="submissionId"><option value="">None</option>{data.submissions.map(s => <option key={s.id} value={s.id}>{data.entities.find(e => e.id === s.entityId)?.name ?? 'Story action'} ({s.id})</option>)}</select></label>
      <label>Hidden <select name="hidden"><option value="no">No</option><option value="yes">Yes</option></select></label>
    </> : <label>Notation <input name="notation" required maxLength={32} placeholder="1d20"/></label>}
    <button type="submit">Roll</button></fieldset>
  </form>;
}
export function OverrideForm({ data, roll }: { data: DicePanelData; roll: Extract<RollView, {kind: 'receipt'}> }) {
  const router = useRouter();
  const [message, setMessage] = useState(''); const [pending, start] = useTransition();
  function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); start(async () => {
    try { const result = await overrideRollAction(form); setMessage(result.status === 'ok' ? 'Override saved.' : result.message); if (result.status === 'ok' || result.status === 'conflict') router.refresh(); }
    catch { setMessage('The result is unknown. Reload the log before retrying.'); router.refresh(); }
  }); }
  return <form onSubmit={submit} className="flex flex-col gap-2 rounded border p-3"><h4>Override grade</h4>
    <p>The reason is visible to every member{roll.hidden ? ', including for this hidden roll' : ''}.</p>
    <input type="hidden" name="storyId" value={data.storyId}/><input type="hidden" name="rollId" value={roll.id}/><input type="hidden" name="expectedHead" value={roll.head ?? ''}/>
    <label>New grade <select name="replacement">{data.outcomes.map(o => <option key={o} value={o}>{o.replaceAll('_', ' ')}</option>)}</select></label>
    <label>Public reason <input name="reason" required maxLength={500}/></label><button disabled={pending}>Save override</button><p role="status">{message}</p>
  </form>;
}
export function PendingIntentView({ intent, pending, missing, retry, check, discard }: { intent: DiceIntent; pending: boolean; missing: boolean; retry: () => void; check: () => void; discard: () => void }) {
  return <section aria-label="Pending dice request"><h4>Pending {intent.form} roll</h4><p>These inputs are frozen until the request is resolved.</p>
    <dl>{Object.entries(intent.values).filter(([key]) => key !== 'storyId' && key !== 'turnId').map(([key, value]) => <div key={key}><dt>{key}</dt><dd>{value || 'None'}</dd></div>)}</dl>
    <button disabled={pending} type="button" onClick={retry}>Retry</button><button disabled={pending} type="button" onClick={check}>Check</button>
    {missing && <button disabled={pending} type="button" onClick={discard}>Discard this request and start over</button>}
  </section>;
}
export function DiceControls({ data }: { data: DicePanelData }) {
  const router = useRouter();
  const [revealId, setRevealId] = useState<string | null>(null);
  const [intent, setIntent] = useState<DiceIntent | null>(null);
  const [ready, setReady] = useState(false);
  const [missing, setMissing] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, start] = useTransition();
  const keyFor = (form: DiceIntent['form']) => intentKey(data.userId, data.storyId, data.turnId, form);
  function clear(current: DiceIntent) { saveIntent(keyFor(current.form), null); setIntent(null); setMissing(false); }
  async function reconcile(current: DiceIntent) {
    try {
      const result = await reconcileRollAction(data.storyId, current.requestId);
      if (result.status === 'found') { clear(current); setMessage('Recorded roll found.'); router.refresh(); }
      else if (result.status === 'missing') { setMissing(true); setMessage('No recorded roll was found. Retry or discard this request.'); }
      else { setMissing(false); setMessage('Could not check the request. Retry the check.'); }
    } catch { setMissing(false); setMessage('Could not check the request. Retry the check.'); }
  }
  useEffect(() => {
    const current = readIntent(keyFor('free')) ?? readIntent(keyFor('check'));
    setReady(true);
    if (current) { setIntent(current); start(async () => { await reconcile(current); }); }
    // The component is keyed by turn; session and turn identify this storage scope.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data.userId, data.storyId, data.turnId]);
  function send(current: DiceIntent) {
    saveIntent(keyFor(current.form), current); setIntent(current); setMissing(false);
    start(async () => {
      try {
        const result = await (current.form === 'free' ? freeRollAction : configuredCheckAction)(intentForm(current));
        if (intentResolved(result.status)) clear(current);
        if (result.status === 'ok') { setRevealId(result.rollId); setMessage('Roll saved.'); router.refresh(); }
        else setMessage(result.message);
      } catch { setMessage('The result is unknown. Retry or check this request.'); }
    });
  }
  return <section className="flex flex-col gap-3 rounded-md border p-3"><h3>Dice</h3>
    {intent ? <PendingIntentView intent={intent} pending={pending} missing={missing} retry={() => send(intent)} check={() => start(async () => { await reconcile(intent); })} discard={() => { clear(intent); setMessage('Request discarded.'); }}/> : <>{data.canCheck && <RollForm data={data} check disabled={!ready || pending} onSend={send}/>} {data.canFree && <RollForm data={data} check={false} disabled={!ready || pending} onSend={send}/>}</>}
    <p role="status">{message}</p>
    <DiceRollLog rolls={data.rolls} revealId={revealId} renderOverride={roll => data.canOverride && roll.outcome !== null ? <OverrideForm data={data} roll={roll}/> : null}/>
  </section>;
}
