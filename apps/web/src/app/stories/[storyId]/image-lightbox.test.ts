import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/app/stories/[storyId]/chapter-image-buttons', () => ({ GenerateImagesButton: () => null }));

import { ImageLightbox } from './image-lightbox';
import { ChapterImages } from './chapter-images';

const image = (id: string, status: 'complete' | 'queued' | 'failed' = 'complete') => ({
  id,
  status,
  url: status === 'complete' ? `https://x.test/${id}.png` : null,
  error: status === 'failed' ? 'boom' : null,
});

describe('ImageLightbox markup', () => {
  it('renders each image as a labelled button and no dialog until opened', () => {
    const html = renderToStaticMarkup(
      createElement(ImageLightbox, { images: [{ id: 'a', url: 'https://x.test/a.png' }, { id: 'b', url: 'https://x.test/b.png' }] }),
    );
    expect(html.match(/<button/g)).toHaveLength(2);
    expect(html).toContain('View image 1 of 2 full screen');
    expect(html).not.toContain('role="dialog"');
  });
});

describe('ChapterImages', () => {
  it('keeps queued and failed notes and wires complete images through the viewer', () => {
    const html = renderToStaticMarkup(
      createElement(ChapterImages, { storyId: 's', chapterId: 'c', images: [image('a'), image('b', 'queued'), image('c', 'failed')] as never, startOpen: true, isGM: false }),
    );
    expect(html).toContain('View image 1 of 1 full screen');
    expect(html).toContain('Image queued');
    expect(html).toContain('Image failed: boom');
  });
  it('shows a non-manager neither the model name nor the settings link (review fix 2)', () => {
    const note = { model: 'secret/model-x', text: 'Image model: secret/model-x (paid).', paid: true };
    const player = renderToStaticMarkup(
      createElement(ChapterImages, { storyId: 's', chapterId: 'c', images: [image('a')] as never, startOpen: true, isGM: false, imageNote: note }),
    );
    expect(player).not.toContain('secret/model-x');
    expect(player).not.toContain('Change in Settings, Models');
    const empty = renderToStaticMarkup(
      createElement(ChapterImages, { storyId: 's', chapterId: 'c', images: [], startOpen: true, isGM: false, imageNote: note }),
    );
    expect(empty).not.toContain('secret/model-x');
    const gm = renderToStaticMarkup(
      createElement(ChapterImages, { storyId: 's', chapterId: 'c', images: [image('a')] as never, startOpen: true, isGM: true, imageNote: note }),
    );
    expect(gm).toContain('secret/model-x');
    expect(gm).toContain('Change in Settings, Models');
  });
});
