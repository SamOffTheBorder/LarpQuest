import 'server-only';

import { readFileSync, readdirSync } from 'node:fs';
import { join, relative } from 'node:path';

export interface CampaignImageAsset {
  /** Portable path relative to the campaign root, retained in the source ledger. */
  sourcePath: string;
  bytes: Uint8Array;
  contentType: 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif';
}

export interface CampaignFolderImportContents {
  transcript: string;
  characterSheets: Record<string, string>;
  entitySources: Record<string, string>;
  rulesFiles: Record<string, string>;
  canonExceptions?: string;
  /** Every Markdown source, including GM notes and audit/state documents. */
  sourceDocuments: Record<string, string>;
  /** Every supported image anywhere in the campaign directory. */
  imageAssets: CampaignImageAsset[];
}

const IMAGE_CONTENT_TYPES = {
  '.gif': 'image/gif',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
} as const;

function normalizedRelativePath(root: string, path: string): string {
  const result = relative(root, path).replaceAll('\\', '/');
  if (result === '' || result.startsWith('../') || result.includes('/../')) {
    throw new Error(`Campaign source path escapes its root: ${path}`);
  }
  return result;
}

/** Recursively reads every portable campaign source, not merely the files that
 * have a specialized parser today. */
export function readCampaignFolder(campaignFolder: string): CampaignFolderImportContents {
  const sourceDocuments: Record<string, string> = {};
  const imageAssets: CampaignImageAsset[] = [];

  function visit(directory: string): void {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(path);
        continue;
      }
      if (!entry.isFile()) continue;

      const sourcePath = normalizedRelativePath(campaignFolder, path);
      const extension = entry.name.slice(entry.name.lastIndexOf('.')).toLowerCase();
      if (extension === '.md') {
        sourceDocuments[sourcePath] = readFileSync(path, 'utf8');
      } else if (extension in IMAGE_CONTENT_TYPES) {
        imageAssets.push({
          sourcePath,
          bytes: readFileSync(path),
          contentType: IMAGE_CONTENT_TYPES[extension as keyof typeof IMAGE_CONTENT_TYPES],
        });
      }
    }
  }

  visit(campaignFolder);

  const transcript = sourceDocuments['OGFile.md'];
  if (transcript === undefined) {
    throw new Error('Campaign import requires OGFile.md at the campaign root.');
  }

  const characterSheets = Object.fromEntries(
    Object.entries(sourceDocuments)
      .filter(([path]) => path.startsWith('entities/characters/') && !path.endsWith('/_TEMPLATE.md'))
      .map(([path, content]) => [path.slice('entities/characters/'.length), content]),
  );

  const entitySources = Object.fromEntries(
    Object.entries(sourceDocuments).filter(([path]) =>
      (path.startsWith('entities/npcs/') && path.endsWith('.md')) ||
      path === 'entities/factions.md' ||
      path === 'entities/locations.md',
    ),
  );

  // Preserve the required rules directory check while reusing the bytes
  // already collected above, rather than reading the same files twice.
  readdirSync(join(campaignFolder, 'rules'));
  const rulesFiles = Object.fromEntries(Object.entries(sourceDocuments)
    .filter(([path]) => path.startsWith('rules/'))
    .map(([path, content]) => [path.slice('rules/'.length), content]));

  return {
    transcript,
    characterSheets,
    entitySources,
    rulesFiles,
    ...(sourceDocuments['canon-exceptions.md'] === undefined ? {} : { canonExceptions: sourceDocuments['canon-exceptions.md'] }),
    sourceDocuments,
    imageAssets,
  };
}

/** Read every Markdown rule source recursively, preserving portable paths.
 * A missing rules directory is an import error: silently continuing would
 * create a partial universe with its rules absent from canon and validation. */
export function readCampaignRuleFiles(campaignFolder: string): Record<string, string> {
  const rulesDirectory = join(campaignFolder, 'rules');
  const rulesFiles: Record<string, string> = {};

  function visit(directory: string): void {
    const entries = readdirSync(directory, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const path = join(directory, entry.name);
      if (entry.isDirectory()) {
        visit(path);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) {
        rulesFiles[normalizedRelativePath(rulesDirectory, path)] = readFileSync(path, 'utf8');
      }
    }
  }

  visit(rulesDirectory);
  return rulesFiles;
}
