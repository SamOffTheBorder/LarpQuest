import type { CampaignImportConfig, ExtraRuleSource } from './campaign-import-config';
import type { CampaignFolderImportContents } from './campaign-folder';
import type { ChapterParseResult } from './chapter-parser';
import type { Rule } from '../engine/rules/types';
import type { ConfiguredEntityBlock } from './entity-block-parser';
import type { ConfiguredCharacterSheet } from './character-sheet-sections';

/** Raw selected sources are sensitive; only audience composition may turn them into sink payloads. */
export interface SourcePartition {
  readonly publicSources: Readonly<Record<string, string>>;
  readonly privateDocuments: readonly { readonly sourcePath: string; readonly section: string; readonly ordinal: number; readonly markdown: string }[];
}
export interface ConfiguredSinkPlan {
  readonly partition: SourcePartition;
  readonly publicRuleFiles: Readonly<Record<string, string>>;
  readonly publicCanonSources: Readonly<Record<string, string>>;
  readonly rules: readonly Rule[];
  readonly campaignRuleCount: number;
  readonly extraRuleCount: number;
  readonly entities: readonly ConfiguredEntityBlock[];
  readonly sheetEntities: readonly ConfiguredCharacterSheet[];
  readonly unmappedSheets: readonly { readonly sourcePath: string; readonly heading: string }[];
  readonly archiveSources: Readonly<Record<string, string>>;
  readonly assets: readonly { readonly sourcePath: string; readonly size: number }[];
  readonly omittedPrivateAssets: readonly string[];
  readonly characterSheets: readonly string[];
  readonly approvals: readonly { readonly name: string; readonly sourcePath: string; readonly reason: string }[];
  readonly skipped: readonly { readonly name: string; readonly sourcePath: string; readonly reason: string }[];
}
export interface PreparedCampaignImport {
  readonly mode: 'legacy' | 'configured';
  readonly config: CampaignImportConfig | null;
  readonly universeOptions: CampaignImportConfig['universe'] | null;
  readonly configDigest: string | null;
  readonly sourceDigests: Readonly<Record<string, string>>;
  readonly contents: CampaignFolderImportContents;
  readonly extraRules: readonly ExtraRuleSource[];
  readonly chapters: ChapterParseResult;
  readonly audienceReady: boolean;
  readonly intendedCounts: Readonly<Record<string, number | 'unknown'>>;
  readonly diagnostics: readonly string[];
  readonly configuredSinks?: ConfiguredSinkPlan;
}
