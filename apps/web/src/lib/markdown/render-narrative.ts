import { Marked } from 'marked';

/**
 * Markdown → HTML for AI-generated narrative prose (published chapters,
 * GM notes, baseline comparisons).
 *
 * Chapter text is real Markdown — `##` headings, `**bold**`, `>` blockquotes,
 * `-` lists, `* * *` scene breaks — and was previously shown raw, so all that
 * syntax rendered as literal characters. This renders it.
 *
 * Unlike `legal.ts`, which renders trusted checked-in files, the input here
 * comes from a language model. `marked` passes raw HTML in the source through
 * verbatim, so this renderer closes the vectors that matters for:
 *
 *   - inline / block HTML in the source is escaped to visible text, never
 *     emitted as live markup (so a model that writes `<script>` or an
 *     `onerror=` attribute cannot inject anything);
 *   - links are limited to http(s) and mailto, open in a new tab, and carry
 *     `rel="noopener nofollow"`; anything else renders as plain text;
 *   - images are dropped to their alt text — a chapter has no reason to embed
 *     a remote image, and it would be a tracking / SSRF vector.
 *
 * The output still goes through `dangerouslySetInnerHTML`, but every branch
 * that could put attacker-controlled markup there is closed here.
 */

const SAFE_LINK = /^(https?:|mailto:)/i;

function escapeHtml(text: string): string {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

const marked = new Marked({
  gfm: true,
  breaks: true, // single newline -> <br>, matching how narration is written
});

marked.use({
  renderer: {
    // Raw HTML in the source — escape to text rather than pass through.
    // Covers both the block `html` token and inline HTML spans.
    html({ text }) {
      return escapeHtml(text);
    },
    link({ href, title, tokens }) {
      const inner = this.parser.parseInline(tokens);
      if (typeof href !== 'string' || !SAFE_LINK.test(href.trim())) {
        return inner;
      }
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : '';
      return `<a href="${escapeHtml(href.trim())}"${titleAttr} target="_blank" rel="noopener nofollow">${inner}</a>`;
    },
    image({ text }) {
      return escapeHtml(text ?? '');
    },
  },
});

export function renderNarrativeMarkdown(source: string): string {
  return marked.parse(source.replace(/\r\n/g, '\n'), { async: false }) as string;
}
