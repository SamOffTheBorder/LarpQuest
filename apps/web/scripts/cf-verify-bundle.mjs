import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export function verifyBundle(file) {
  const source = readFileSync(file, "utf8");
  const lines = source.trim().split(/\r?\n/);
  const modes = new Set();
  const bad = new Set();
  for (const line of lines) {
    const match = /^export const (production|development|test) = (\{.*\});$/.exec(line);
    if (!match || modes.has(match[1])) throw new Error("Unexpected generated environment module format.");
    modes.add(match[1]);
    let object;
    try { object = JSON.parse(match[2]); } catch { throw new Error("Unexpected generated environment module format."); }
    if (!object || Array.isArray(object) || typeof object !== "object") throw new Error("Unexpected generated environment module format.");
    for (const key of Object.keys(object)) if (!key.startsWith("NEXT_PUBLIC_")) bad.add(key);
  }
  if (modes.size !== 3) throw new Error("Unexpected generated environment module format.");
  return [...bad].sort();
}

export function main(args = process.argv.slice(2), log = console) {
  try {
    const file = resolve(args[0] ?? resolve(dirname(fileURLToPath(import.meta.url)), "../.open-next/cloudflare/next-env.mjs"));
    const bad = verifyBundle(file);
    if (bad.length) { log.error(`Disallowed bundle environment keys:\n${bad.join("\n")}`); return 1; }
    log.log("Generated environment module contains only public keys.");
    return 0;
  } catch { log.error("Cannot verify generated environment module; build stopped."); return 1; }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
