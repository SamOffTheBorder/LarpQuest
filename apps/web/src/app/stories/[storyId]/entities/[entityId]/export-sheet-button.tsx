import { buttonVariants } from '@/components/ui/button';

/**
 * Two plain download links. The server route decides what the file contains;
 * nothing here carries visibility information.
 */
export function ExportSheetButton({ storyId, entityId }: { storyId: string; entityId: string }) {
  const base = `/api/stories/${storyId}/entities/${entityId}/sheet-export`;
  return (
    <div className="flex items-center gap-2" aria-label="Export sheet">
      <a href={`${base}?format=markdown`} download className={buttonVariants({ variant: 'outline' })}>
        Export sheet (Markdown)
      </a>
      <a href={`${base}?format=json`} download className={buttonVariants({ variant: 'outline' })}>
        JSON
      </a>
    </div>
  );
}
