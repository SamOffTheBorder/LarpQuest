export function nextRequestId(current: string, result: 'ok' | 'refused' | 'unknown', create: () => string): string {
  return result === 'unknown' ? current : create();
}
