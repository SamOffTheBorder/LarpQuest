import PDFDocument from 'pdfkit';
import JSZip from 'jszip';
import { beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * Story export against a fake database + fake storage. Invariants under
 * test: markdown export produces the expected structure; all three formats
 * complete and upload; a non-member is rejected before any job is created;
 * a rendering failure marks the job failed and is retryable; export only
 * ever reads chapters that are not rolled back.
 */

const state = vi.hoisted(() => ({
  members: new Map<string, string>(),
  profiles: new Map<string, string>(),
  stories: new Map<string, Record<string, unknown>>(),
  chapters: [] as Record<string, unknown>[],
  exportJobs: new Map<string, Record<string, unknown>>(),
  uploads: [] as { bucket: string; path: string; contentType: string; bytes: Buffer }[],
  rolls: [] as Record<string, unknown>[],
  overrides: [] as Record<string, unknown>[],
  events: [] as Record<string, unknown>[],
  renderBehavior: 'succeed' as 'succeed' | 'throw',
}));

vi.mock('server-only', () => ({}));

vi.mock('@/lib/supabase/server', () => {
  function from(table: string) {
    const filters: Record<string, unknown> = {};
    let first = 0, last = Infinity;

    const builder = {
      select() {
        return builder;
      },
      eq(column: string, value: unknown) {
        filters[column] = value;
        return builder;
      },
      in(column: string, values: unknown[]) { filters[column] = values; return builder; },
      is(column: string, value: unknown) { filters[column] = value; return builder; },
      range(start: number, end: number) { first = start; last = end + 1; return builder; },
      order() {
        return builder;
      },
      async maybeSingle() {
        if (table === 'story_members') {
          const role = state.members.get(`${filters.story_id}:${filters.user_id}`);
          return { data: role !== undefined ? { role } : null, error: null };
        }
        return { data: null, error: null };
      },
      async single() {
        if (table === 'export_jobs') {
          const job = state.exportJobs.get(filters.id as string);
          return { data: job ?? null, error: job === undefined ? { message: 'not found' } : null };
        }
        if (table === 'stories') {
          const story = state.stories.get(filters.id as string);
          return { data: story ?? null, error: story === undefined ? { message: 'not found' } : null };
        }
        return { data: null, error: null };
      },
      then(resolve: (v: { data: unknown[]; error: null }) => void) {
        if (table === 'story_members') {
          const rows = [...state.members.entries()].filter(([key]) => key.startsWith(`${filters.story_id}:`)).map(([key, role]) => ({ user_id: key.slice(String(filters.story_id).length + 1), role })).slice(first, last);
          resolve({ data: rows, error: null }); return;
        }
        if (table === 'profiles') {
          resolve({ data: [...state.profiles.entries()].filter(([id]) => (filters.id as string[]).includes(id)).map(([id, username]) => ({ id, username })), error: null }); return;
        }
        if (table.startsWith('dice_roll')) {
          const rows = (table === 'dice_rolls' ? state.rolls : table === 'dice_roll_overrides' ? state.overrides : state.events).filter(row => Object.entries(filters).every(([key, value]) => Array.isArray(value) ? value.includes(row[key]) : row[key] === value));
          resolve({ data: rows.slice(first, last), error: null }); return;
        }
        if (table === 'chapters') {
          if (state.renderBehavior === 'throw') {
            throw new Error('chapter read failed');
          }
          const rows = state.chapters.filter(
            (c) => Object.entries(filters).every(([key, value]) => (c[key] ?? null) === value),
          );
          resolve({ data: rows, error: null });
          return;
        }
        if (table === 'export_jobs') {
          const rows = [...state.exportJobs.values()].filter((row) => row.story_id === filters.story_id && (filters.requested_by === undefined || row.requested_by === filters.requested_by));
          resolve({ data: rows, error: null });
          return;
        }
        resolve({ data: [], error: null });
      },
      update(values: Record<string, unknown>) {
        return {
          eq(_column: string, value: unknown) {
            return {
              select() {
                return {
                  async single() {
                    const existing = state.exportJobs.get(value as string);
                    const updated = { ...existing, ...values };
                    state.exportJobs.set(value as string, updated);
                    return { data: updated, error: null };
                  },
                };
              },
            };
          },
        };
      },
      insert(values: Record<string, unknown>) {
        return {
          select() {
            return {
              async single() {
                if (table === 'export_jobs') {
                  const id = `job-${state.exportJobs.size + 1}`;
                  const row = { id, storage_path: null, error: null, ...values };
                  state.exportJobs.set(id, row);
                  return { data: row, error: null };
                }
                return { data: null, error: null };
              },
            };
          },
        };
      },
    };

    return builder;
  }

  return {
    createServiceRoleClient: () => ({
      from,
      storage: {
        from: (bucket: string) => ({
          async upload(path: string, bytes: unknown, opts: { contentType: string }) {
            state.uploads.push({ bucket, path, contentType: opts.contentType, bytes: bytes as Buffer });
            return { data: { path }, error: null };
          },
        }),
      },
    }),
  };
});

const { renderStoryMarkdown, requestExport, listExportJobs, getExportDownloadUrl } = await import('@/lib/engine/export');

const STORY = 'story-1';
const MEMBER = 'member-1';
const OUTSIDER = 'outsider-1';

beforeEach(() => {
  state.members.clear();
  state.profiles.clear();
  state.stories.clear();
  state.chapters.length = 0;
  state.exportJobs.clear();
  state.uploads.length = 0;
  state.rolls = []; state.overrides = []; state.events = [];
  state.renderBehavior = 'succeed';

  state.members.set(`${STORY}:${MEMBER}`, 'player');
  state.stories.set(STORY, { id: STORY, title: 'The Long Road' });
  state.chapters.push(
    { story_id: STORY, turn_id: '22222222-2222-4222-8222-222222222222', turn_number: 1, prose: 'It began at dawn.', rolled_back_at: null },
    { story_id: STORY, turn_number: 2, prose: 'They reached the harbor.', rolled_back_at: null },
    { story_id: STORY, turn_number: 3, prose: 'A chapter that was undone.', rolled_back_at: '2026-08-01T00:00:00Z' },
  );
});

function seedDice() {
  const turn_id = '22222222-2222-4222-8222-222222222222';
  const base = { story_id: STORY, turn_id, hidden: false, hidden_audience: 'gm_only', created_at: '2026-11-22T12:00:00-06:00', notation: '1d20', faces: [4], modifiers: [], total: 4, success_count: null, target: 12, difficulty: null, outcome: 'failure' };
  state.members.set(`${STORY}:gm`, 'gm');
  state.members.set(`${STORY}:unnamed`, 'player');
  state.profiles.set('gm', 'Alice');
  state.rolls.push({ ...base, id: 'plain' }, { ...base, id: 'overridden' }, { ...base, id: 'secret', hidden: true, faces: [987], total: 986, target: 985, outcome: 'secret_grade', objective: 'secret_objective' }, { ...base, id: 'hidden-override', hidden: true, faces: [984], total: 983, target: 982, outcome: 'hidden_grade', objective: 'hidden_objective' }, { ...base, id: 'public-hidden', hidden: true, hidden_audience: 'all_members', notation: '2d6', faces: [2, 3], total: 5 });
  state.overrides.push({ id: 'override', story_id: STORY, roll_id: 'overridden', prior_override_id: null, replacement_outcome: 'success', public_reason: 'Public reason', created_by: 'gm', created_at: '2026-11-22T12:01:00-06:00' }, { id: 'hidden-o', story_id: STORY, roll_id: 'hidden-override', replacement_outcome: 'secret_override', public_reason: 'Hidden ruling', created_by: 'gm', created_at: '2026-11-22T12:02:00-06:00' });
  state.events.push({ id: 'event', story_id: STORY, roll_id: 'secret', public_reason: 'Hidden reason', actor_id: 'unnamed', created_at: '2026-11-22T12:03:00-06:00' }, { id: 'hidden-event', story_id: STORY, roll_id: 'hidden-override', public_reason: 'Hidden ruling', actor_id: 'gm', created_at: '2026-11-22T12:04:00-06:00' });
}
function expectSafeContent(output: string) {
  expect(output).toContain('1d20. Faces: 4. Total: 4. Target: 12. Original grade: failure');
  expect(output).toContain('Effective grade: success. Override to success: Public reason');
  expect(output).toContain('Hidden roll. Override: Hidden reason');
  expect(output).toContain('Hidden roll. Override: Hidden ruling');
  expect(output).toContain('2d6. Faces: 2, 3. Total: 5');
  expect(output).toContain('Alice: 2026-11-22T18:01:00.000Z: success: Public reason');
  expect(output).toContain('player: 2026-11-22T18:03:00.000Z: Hidden reason');
  expect(output).toContain('2026-11-22T18:00:00.000Z');
  expect(output).toContain('2026-11-22T18:04:00.000Z');
  expect(output).not.toMatch(/\bnow\b|minutes ago|unnamed/);
  for (const secret of ['987', '986', '985', 'secret_grade', 'secret grade', 'secret_objective', '984', '983', '982', 'hidden_grade', 'hidden grade', 'hidden_objective', 'secret_override']) expect(output).not.toContain(secret);
}

describe('renderStoryMarkdown', () => {
  it('renders the same safe receipts for owner and player exports', async () => {
    seedDice();
    state.members.set(`${STORY}:owner`, 'owner');
    await requestExport(STORY, 'owner', 'markdown');
    await requestExport(STORY, MEMBER, 'markdown');
    const output = state.uploads[0]!.bytes.toString();
    expect(state.uploads[1]!.bytes.toString()).toBe(output);
    expectSafeContent(output);
  });
  it('preserves exact output with no rolls', async () => {
    expect(await renderStoryMarkdown(STORY)).toBe('# The Long Road\n\n## Chapter 1\n\nIt began at dawn.\n\n## Chapter 2\n\nThey reached the harbor.');
  });
  it('produces a title heading and one section per non-rolled-back chapter in order', async () => {
    const markdown = await renderStoryMarkdown(STORY);

    expect(markdown).toContain('# The Long Road');
    expect(markdown).toContain('## Chapter 1');
    expect(markdown).toContain('It began at dawn.');
    expect(markdown).toContain('## Chapter 2');
    expect(markdown).not.toContain('A chapter that was undone.');
  });
});

describe('requestExport', () => {
  it('completes a markdown export and uploads it', async () => {
    const job = await requestExport(STORY, MEMBER, 'markdown');

    expect(job.status).toBe('complete');
    expect(job.storagePath).toContain('.md');
    expect(state.uploads).toHaveLength(1);
    expect(state.uploads[0]?.contentType).toBe('text/markdown');
  });

  it('completes a pdf export and uploads it', async () => {
    const job = await requestExport(STORY, MEMBER, 'pdf');

    expect(job.status).toBe('complete');
    expect(job.storagePath).toContain('.pdf');
    expect(state.uploads[0]?.contentType).toBe('application/pdf');
  });

  it('completes an epub export and uploads it', async () => {
    const job = await requestExport(STORY, MEMBER, 'epub');

    expect(job.status).toBe('complete');
    expect(job.storagePath).toContain('.epub');
    expect(state.uploads[0]?.contentType).toBe('application/epub+zip');
  });

  it('renders safe dice content in PDF writer text', async () => {
    seedDice();
    const texts: string[] = [];
    const original = PDFDocument.prototype.text;
    const spy = vi.spyOn(PDFDocument.prototype, 'text').mockImplementation(function (this: InstanceType<typeof PDFDocument>, ...args: Parameters<typeof original>) {
      texts.push(String(args[0]));
      return original.apply(this, args);
    });
    try { expect((await requestExport(STORY, MEMBER, 'pdf')).status).toBe('complete'); } finally { spy.mockRestore(); }
    expectSafeContent(texts.join('\n'));
  });
  it('renders safe dice content in EPUB chapter XHTML', async () => {
    seedDice();
    expect((await requestExport(STORY, MEMBER, 'epub')).status).toBe('complete');
    const zip = await JSZip.loadAsync(state.uploads[0]!.bytes);
    expectSafeContent(await zip.file('OEBPS/chapter-1.xhtml')!.async('string'));
  });
  it('excludes dice from rolled-back, hidden and archived chapters', async () => {
    for (const [index, field] of ['rolled_back_at', 'hidden_at', 'archived_at'].entries()) {
      const turn_id = `33333333-3333-4333-8333-33333333333${index}`;
      state.chapters.push({ story_id: STORY, turn_id, turn_number: 10 + index, prose: `excluded prose ${index}`, [field]: '2026-01-01' });
      state.rolls.push({ story_id: STORY, turn_id, id: `excluded-${index}`, notation: `excluded dice ${index}` });
    }
    const output = await renderStoryMarkdown(STORY);
    expect(output).not.toMatch(/excluded prose|excluded dice|Dice rolls/);
  });
  it('rejects a non-member before creating any job', async () => {
    await expect(requestExport(STORY, OUTSIDER, 'markdown')).rejects.toThrow();

    expect(state.exportJobs.size).toBe(0);
    expect(state.uploads).toHaveLength(0);
  });

  it('marks the job failed and does not throw when rendering fails', async () => {
    state.renderBehavior = 'throw';

    const job = await requestExport(STORY, MEMBER, 'markdown');

    expect(job.status).toBe('failed');
    expect(job.error).toContain('chapter read failed');
  });
});

describe('listExportJobs', () => {
  it('returns jobs for the story, readable by any member', async () => {
    await requestExport(STORY, MEMBER, 'markdown');

    const jobs = await listExportJobs(STORY, MEMBER);

    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.format).toBe('markdown');
  });
});

describe('GM notes and hidden chapters in exports', () => {
  const NOTE = 'TRAITOR-IS-THE-HARBORMASTER';
  const HIDDEN = 'HIDDEN-CHAPTER-PROSE';

  function seedGmContent() {
    state.members.set(`${STORY}:owner`, 'owner');
    state.members.set(`${STORY}:gm`, 'gm');
    state.chapters.push(
      { story_id: STORY, turn_number: 4, prose: `**GM note on this chapter's shape:** ${NOTE}.\n\nThe fog lifted.`, rolled_back_at: null },
      { story_id: STORY, turn_number: 5, prose: HIDDEN, rolled_back_at: null, hidden_at: '2026-11-01' },
      { story_id: STORY, turn_number: 6, prose: 'ARCHIVED-PROSE', rolled_back_at: null, archived_at: '2026-11-01' },
    );
  }

  async function pdfText(userId: string) {
    const texts: string[] = [];
    const original = PDFDocument.prototype.text;
    const spy = vi.spyOn(PDFDocument.prototype, 'text').mockImplementation(function (this: InstanceType<typeof PDFDocument>, ...args: Parameters<typeof original>) {
      texts.push(String(args[0]));
      return original.apply(this, args);
    });
    try { await requestExport(STORY, userId, 'pdf'); } finally { spy.mockRestore(); }
    return texts.join('\n');
  }

  async function epubText(userId: string) {
    await requestExport(STORY, userId, 'epub');
    const zip = await JSZip.loadAsync(state.uploads[state.uploads.length - 1]!.bytes);
    const parts = await Promise.all(Object.keys(zip.files).filter((name) => name.endsWith('.xhtml')).map((name) => zip.file(name)!.async('string')));
    return parts.join('\n');
  }

  it('gives a player no GM-note text and no hidden chapter in markdown, PDF and EPUB', async () => {
    seedGmContent();
    await requestExport(STORY, MEMBER, 'markdown');
    const markdown = state.uploads[0]!.bytes.toString();
    for (const output of [markdown, await pdfText(MEMBER), await epubText(MEMBER)]) {
      expect(output).toContain('The fog lifted.');
      expect(output).not.toContain(NOTE);
      expect(output).not.toContain('GM note');
      expect(output).not.toContain(HIDDEN);
      expect(output).not.toContain('ARCHIVED-PROSE');
    }
    expect(await renderStoryMarkdown(STORY)).not.toContain(NOTE);
  });

  it('gives owner and GM the notes and hidden chapters in every format, but never archived ones', async () => {
    seedGmContent();
    for (const userId of ['owner', 'gm']) {
      state.uploads.length = 0;
      await requestExport(STORY, userId, 'markdown');
      const markdown = state.uploads[0]!.bytes.toString();
      for (const output of [markdown, await pdfText(userId), await epubText(userId)]) {
        expect(output).toContain(NOTE);
        expect(output).toContain(HIDDEN);
        expect(output).not.toContain('ARCHIVED-PROSE');
      }
    }
  });

  it('keeps a manager export away from players in the job list and download', async () => {
    seedGmContent();
    const gmJob = await requestExport(STORY, 'gm', 'markdown');
    const playerJob = await requestExport(STORY, MEMBER, 'markdown');
    expect((await listExportJobs(STORY, MEMBER)).map((job) => job.id)).toEqual([playerJob.id]);
    expect((await listExportJobs(STORY, 'owner')).map((job) => job.id).sort()).toEqual([gmJob.id, playerJob.id].sort());
    await expect(getExportDownloadUrl(gmJob.id, MEMBER)).rejects.toThrow('Export not found.');
  });
});
