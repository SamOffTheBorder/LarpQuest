import { requireUserForApi } from '@/lib/auth';
import {
  buildSheetJson,
  formatSheetMarkdown,
  sheetFileName,
  type SheetFormat,
} from '@/lib/export/character-sheet';
import { getVisibleSheet } from '@/lib/export/visible-sheet';

const FORMATS: readonly string[] = ['markdown', 'json'];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ storyId: string; entityId: string }> },
) {
  const baseHeaders = { 'Cache-Control': 'private, no-store' };
  const user = await requireUserForApi();
  if (user === null) {
    return Response.json({ error: 'Sign in to export a sheet.' }, { status: 401, headers: baseHeaders });
  }

  const search = new URL(request.url).searchParams;
  const formatParam = search.get('format') ?? 'markdown';
  const privateMode = search.get('private') ?? 'exclude';
  if (!FORMATS.includes(formatParam) || (privateMode !== 'include' && privateMode !== 'exclude')) {
    return Response.json({ error: 'Unsupported export options.' }, { status: 400, headers: baseHeaders });
  }
  const format = formatParam as SheetFormat;

  const { storyId, entityId } = await params;
  if (!UUID.test(storyId) || !UUID.test(entityId)) {
    return Response.json({ error: 'Sheet not found.' }, { status: 404, headers: baseHeaders });
  }

  let sheet;
  try {
    sheet = await getVisibleSheet(storyId, entityId, user.id);
  } catch {
    return Response.json({ error: 'Export failed. Please try again.' }, { status: 500, headers: baseHeaders });
  }
  if (sheet === null) {
    return Response.json({ error: 'Sheet not found.' }, { status: 404, headers: baseHeaders });
  }

  // Private sections arrive in a later slice, inside getVisibleSheet. Until
  // then `privateFields` is empty, so "include" never changes the file. With
  // "exclude" they are dropped here regardless.
  const exported = privateMode === 'include' ? sheet : { ...sheet, privateFields: [] };
  const withPrivate = exported.privateFields.length > 0;
  const ext = format === 'json' ? 'json' : 'md';

  // Everything that builds the body or the headers is inside the handled path:
  // a failure here is a generic 500, never an unhandled exception.
  try {
    const body =
      format === 'json'
        ? `${JSON.stringify(buildSheetJson(exported), null, 2)}\n`
        : formatSheetMarkdown(exported);
    return new Response(body, {
      status: 200,
      headers: {
        ...baseHeaders,
        'Content-Type': format === 'json' ? 'application/json; charset=utf-8' : 'text/markdown; charset=utf-8',
        'Content-Disposition': dispositionFor(sheet.name, format, withPrivate, ext),
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch {
    return Response.json({ error: 'Export failed. Please try again.' }, { status: 500, headers: baseHeaders });
  }
}

/** Never throws: falls back to a fixed safe name if the real one cannot be encoded. */
function dispositionFor(name: string, format: SheetFormat, withPrivate: boolean, ext: string): string {
  try {
    const fileName = sheetFileName(name, format, withPrivate);
    const ascii = fileName.replace(/[^\x20-\x7e]/g, '_');
    return `attachment; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(fileName)}`;
  } catch {
    return `attachment; filename="character-sheet.${ext}"`;
  }
}
