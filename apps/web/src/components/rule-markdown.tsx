import { renderNarrativeMarkdown } from '@/lib/markdown/render-narrative';

export function RuleMarkdown({ children }: { children: string }) {
  return <div className={[
    'min-w-0 max-w-full overflow-x-auto text-sm leading-7',
    '[&_p]:my-3 [&_strong]:font-semibold [&_em]:italic',
    '[&_h1]:my-4 [&_h1]:text-xl [&_h1]:font-semibold',
    '[&_h2]:my-4 [&_h2]:text-lg [&_h2]:font-semibold',
    '[&_h3]:my-3 [&_h3]:text-base [&_h3]:font-semibold [&_h4]:my-2 [&_h4]:font-semibold',
    '[&_ul]:my-3 [&_ul]:list-disc [&_ul]:pl-6 [&_ol]:my-3 [&_ol]:list-decimal [&_ol]:pl-6 [&_li]:my-1',
    '[&_table]:my-4 [&_table]:w-full [&_table]:border-collapse [&_table]:text-left [&_table]:text-sm',
    '[&_th]:border [&_th]:border-border [&_th]:bg-muted [&_th]:px-3 [&_th]:py-2 [&_th]:font-semibold',
    '[&_td]:border [&_td]:border-border [&_td]:px-3 [&_td]:py-2 [&_td]:align-top',
    '[&_blockquote]:my-3 [&_blockquote]:border-l-2 [&_blockquote]:pl-4',
    '[&_pre]:overflow-x-auto [&_pre]:rounded [&_pre]:bg-muted [&_pre]:p-3 [&_code]:font-mono [&_code]:text-xs',
    '[&_a]:underline [&_hr]:my-4',
  ].join(' ')} dangerouslySetInnerHTML={{ __html: renderNarrativeMarkdown(children) }} />;
}
