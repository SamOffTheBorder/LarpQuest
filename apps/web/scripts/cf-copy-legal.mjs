// Cloudflare build step: copy the legal drafts (../../legal/*.md) into the
// Worker's static assets so src/lib/legal.ts can read them without a
// filesystem. Run after `opennextjs-cloudflare build`; see
// docs/architecture/cloudflare-deployment.md.
import { cpSync, existsSync, mkdirSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const source = path.resolve(here, '..', '..', '..', 'legal');
const target = path.resolve(here, '..', '.open-next', 'assets', 'legal');

if (!existsSync(source)) {
  console.error(`legal directory not found: ${source}`);
  process.exit(1);
}

mkdirSync(target, { recursive: true });
for (const name of readdirSync(source).filter((file) => file.endsWith('.md'))) {
  cpSync(path.join(source, name), path.join(target, name));
  console.log(`copied legal/${name}`);
}
