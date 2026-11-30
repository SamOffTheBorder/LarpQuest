/**
 * Turn the per-image failure strings (`<id>: <reason>`) into one sentence that names the reason,
 * so the user sees why an image was left out and not just how many. Pure; safe for client code.
 */
export function describeImageFailures(failed: readonly string[]): string {
  if (failed.length === 0) return '';
  const reasons: string[] = [];
  for (const entry of failed) {
    const reason = entry.replace(/^[^:\s]+:\s+/, '').trim();
    if (reason !== '' && !reasons.includes(reason)) reasons.push(reason);
  }
  const noun = failed.length === 1 ? 'image' : 'images';
  const tail = reasons.length > 0 ? `: ${reasons.join('; ')}` : '';
  return `${failed.length} ${noun} could not be copied${tail}.`;
}
