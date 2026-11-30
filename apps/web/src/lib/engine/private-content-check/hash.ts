/** Non-cryptographic 64-bit-ish fingerprint (two 32-bit FNV-style lanes). Not a threshold file: the literals are hash constants. */
export function hash(s: string): string {
  let a = 0x811c9dc5;
  let b = 0x01000193 ^ s.length;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    a = Math.imul(a ^ c, 0x01000193) >>> 0;
    b = Math.imul(b ^ c, 0x85ebca6b) >>> 0;
    b = (b ^ (b >>> 13)) >>> 0;
  }
  return a.toString(16).padStart(8, '0') + b.toString(16).padStart(8, '0');
}

/** Fingerprint of a structured value; JSON framing keeps field boundaries unambiguous. */
export function fingerprint(parts: unknown[]): string {
  return hash(JSON.stringify(parts));
}
