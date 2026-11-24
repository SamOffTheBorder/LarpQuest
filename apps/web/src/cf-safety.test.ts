// @ts-nocheck
import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { main as envMain, checkEnvFiles } from "../scripts/cf-check-env.mjs";
import { main as bundleMain, verifyBundle } from "../scripts/cf-verify-bundle.mjs";

const temp = () => mkdtempSync(join(tmpdir(), "cf-safety-"));
const moduleText = (data) => ["production", "development", "test"].map((mode) => `export const ${mode} = ${JSON.stringify(data)};`).join("\n") + "\n";
function missingKeys(schema, docs) {
  const blocks = [...schema.matchAll(/const (?:clientSchema|serverSchema) = z\.object\(\{([\s\S]*?)\n\}\);/g)];
  if (blocks.length !== 2) throw new Error("Cannot find both environment schemas");
  const keys = blocks.flatMap((m) => [...m[1].matchAll(/^  ([A-Z][A-Z0-9_]+):/gm)].map((key) => key[1]));
  if (!keys.length) throw new Error("No environment keys found");
  return keys.filter((key) => !new RegExp(`\\b${key}\\b`).test(docs));
}
function wiring(command, mode) {
  const steps = command.split(" && ");
  const expected = [`node scripts/cf-check-env.mjs ${mode}`, "opennextjs-cloudflare build", "node scripts/cf-verify-bundle.mjs", "node scripts/cf-copy-legal.mjs"];
  if (mode !== "build") expected.push(`opennextjs-cloudflare ${mode}`);
  return JSON.stringify(steps) === JSON.stringify(expected);
}
function run(script, args, env = {}) {
  const child = spawnSync(process.execPath, [resolve(`scripts/${script}.mjs`), ...args], { encoding: "utf8", env: { ...process.env, CF_ALLOW_ENV_FILES: "", ...env } });
  if (child.error && child.error.code !== "EPERM") throw child.error;
  if (!child.error) return { code: child.status, output: child.stdout + child.stderr };
  const lines = [];
  const log = { log: (s) => lines.push(s), error: (s) => lines.push(s) };
  const code = script === "cf-check-env" ? envMain(args, { CF_ALLOW_ENV_FILES: "", ...env }, log) : bundleMain(args, log);
  return { code, output: lines.join("\n") };
}
describe("Cloudflare build safety", () => {
  it("protects every command sequence and detects guard and verifier removal", () => {
    const scripts = JSON.parse(readFileSync("package.json", "utf8")).scripts;
    for (const mode of ["build", "preview", "deploy"]) {
      const command = scripts[`cf:${mode}`];
      expect(wiring(command, mode)).toBe(true);
      expect(() => expect(wiring(command.replace(`node scripts/cf-check-env.mjs ${mode} && `, ""), mode)).toBe(true)).toThrow();
      expect(() => expect(wiring(command.replace("node scripts/cf-verify-bundle.mjs && ", ""), mode)).toBe(true)).toThrow();
    }
  });
  it("runs the guard with app and repository root paths and rejects env entries", () => {
    for (const name of [".env", ".env.local", ".env.production", ".env.development.local", ".ENV.local"]) {
      const root = temp(); const app = join(root, "apps", "web"); mkdirSync(app, { recursive: true });
      expect(run("cf-check-env", ["build", app]).code).toBe(0);
      writeFileSync(join(root, name), "private sentinel");
      for (const mode of ["build", "deploy"]) {
        const result = run("cf-check-env", [mode, app], { CF_ALLOW_ENV_FILES: "1" });
        expect(result.code).not.toBe(0); expect(result.output).toContain(name); expect(result.output).not.toContain("private sentinel");
      }
      expect(run("cf-check-env", ["preview", app], { CF_ALLOW_ENV_FILES: "1" }).code).toBe(0);
    }
    const root = temp(); const app = join(root, "apps", "web"); mkdirSync(app, { recursive: true });
    mkdirSync(join(app, ".env.directory"));
    expect(run("cf-check-env", ["build", app]).output).toContain(".env.directory");
  });
  it("runs the bundle verifier and fails closed for bad or missing modules", () => {
    const file = join(temp(), "next-env.mjs");
    expect(run("cf-verify-bundle", [file]).code).not.toBe(0);
    writeFileSync(file, moduleText({})); expect(run("cf-verify-bundle", [file]).code).toBe(0);
    writeFileSync(file, moduleText({ SECRET_KEY: "private sentinel" }));
    const denied = run("cf-verify-bundle", [file]);
    expect(denied.code).not.toBe(0); expect(denied.output).toContain("SECRET_KEY"); expect(denied.output).not.toContain("private sentinel");
    for (const invalid of ["invalid", 'export const production = {};', moduleText({}) + 'export const test = {};\n']) {
      writeFileSync(file, invalid); expect(run("cf-verify-bundle", [file]).code).not.toBe(0);
    }
  });

  it("rejects env file names without reading contents and restricts override", () => {
    const dir = temp();
    writeFileSync(join(dir, ".env.example"), "example");
    expect(checkEnvFiles([dir], "build", undefined).ok).toBe(true);
    writeFileSync(join(dir, ".env.local"), "private sentinel");
    const result = checkEnvFiles([dir], "build", undefined);
    expect(result.ok).toBe(false);
    expect(result.message).toContain(".env.local");
    expect(result.message).not.toContain("private sentinel");
    expect(checkEnvFiles([dir], "preview", "1").ok).toBe(true);
    expect(checkEnvFiles([dir], "deploy", "1").ok).toBe(false);
  });
  it("checks the generated module and reports only non-public key names", () => {
    const file = join(temp(), "next-env.mjs");
    writeFileSync(file, moduleText({ NEXT_PUBLIC_SITE_URL: "public sentinel" }));
    expect(verifyBundle(file)).toEqual([]);
    writeFileSync(file, moduleText({ SECRET_KEY: "private sentinel" }));
    expect(verifyBundle(file)).toEqual(["SECRET_KEY"]);
    expect(JSON.stringify(verifyBundle(file))).not.toContain("private sentinel");
    writeFileSync(file, "export const production = invalid;");
    expect(() => verifyBundle(file)).toThrow();
  });
  it("documents every schema key and detects a removed key", () => {
    const schema = readFileSync("src/lib/env.ts", "utf8");
    const docs = readFileSync("../../docs/docs/architecture/cloudflare-deployment.md", "utf8");
    expect(missingKeys(schema, docs)).toEqual([]);
    expect(missingKeys(schema, docs.replaceAll("VIDEO_PROVIDER_API_KEY", "REMOVED_KEY"))).toContain("VIDEO_PROVIDER_API_KEY");
  });
});

