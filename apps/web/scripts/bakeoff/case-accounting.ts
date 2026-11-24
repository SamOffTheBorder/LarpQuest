export const CASE_STATES = [
  'sent-fully-agreed', 'sent-text-review', 'sent-wrong',
  'not-sent-reservation-refused', 'not-sent-run-stopped',
] as const;
export type CaseState = typeof CASE_STATES[number];
export function countCases(rows: {caseKey:string;caseState:CaseState}[], planned: number) {
  const counts = {
    sentFullyAgreed: rows.filter((r)=>r.caseState==='sent-fully-agreed').length,
    sentNeedsTextReview: rows.filter((r)=>r.caseState==='sent-text-review').length,
    sentWrong: rows.filter((r)=>r.caseState==='sent-wrong').length,
    notSentReservationRefused: rows.filter((r)=>r.caseState==='not-sent-reservation-refused').length,
    notSentRunStopped: rows.filter((r)=>r.caseState==='not-sent-run-stopped').length,
  };
  const total=Object.values(counts).reduce((sum,n)=>sum+n,0);
  if(total!==planned||rows.length!==planned||new Set(rows.map((r)=>r.caseKey)).size!==planned)
    throw new Error(`Case accounting invariant failed: ${total} terminal states for ${planned} planned cases`);
  return {planned,...counts};
}
