export type DiceIntent = { form: 'free' | 'check'; values: Record<string, string>; requestId: string };
export type IntentResult = 'ok' | 'refused' | 'pre_refused' | 'unknown' | 'conflict';
export function intentResolved(status: IntentResult): boolean { return status === 'ok' || status === 'refused' || status === 'conflict'; }
export function intentKey(userId: string, storyId: string, turnId: string, form: DiceIntent['form']): string { return `dice:${userId}:${storyId}:${turnId}:${form}`; }
export function intentForm(intent: DiceIntent): FormData { const form = new FormData(); for (const [key, value] of Object.entries(intent.values)) form.set(key, value); form.set('requestId', intent.requestId); return form; }
export function readIntent(key: string): DiceIntent | null {
  try { const raw = sessionStorage.getItem(key); if (!raw) return null; const value = JSON.parse(raw); if ((value.form !== 'free' && value.form !== 'check') || typeof value.requestId !== 'string' || !value.values || typeof value.values !== 'object' || Object.values(value.values).some(v => typeof v !== 'string')) return null; return value as DiceIntent; } catch { return null; }
}
export function saveIntent(key: string, intent: DiceIntent | null): void { try { if (intent) sessionStorage.setItem(key, JSON.stringify(intent)); else sessionStorage.removeItem(key); } catch { /* storage is optional */ } }
