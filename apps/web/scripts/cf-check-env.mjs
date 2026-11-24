import { readdirSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";

export function checkEnvFiles(directories, mode, override) {
  const found = directories.flatMap((dir) => readdirSync(dir).filter((name) => name.toLowerCase().startsWith(".env") && name.toLowerCase() !== ".env.example").map((name) => `${dir}: ${name}`));
  if (!found.length) return { ok: true, message: "No disallowed .env files found." };
  const names = found.join("\n");
  if (mode === "preview" && override === "1") return { ok: true, message: `Preview override: ${names}\nThe bundle will contain those values and must not be uploaded.` };
  return { ok: false, message: `Disallowed environment files:\n${names}\nUse a clean checkout. CF_ALLOW_ENV_FILES=1 is allowed for preview only; the bundle will contain those values and must not be uploaded.` };
}

export function main(args = process.argv.slice(2), env = process.env, log = console) {
  const app = resolve(args[1] ?? resolve(dirname(fileURLToPath(import.meta.url)), ".."));
  const result = checkEnvFiles([app, resolve(app, "../..")], args[0], env.CF_ALLOW_ENV_FILES);
  (result.ok ? log.log : log.error)(result.message);
  return result.ok ? 0 : 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main();
