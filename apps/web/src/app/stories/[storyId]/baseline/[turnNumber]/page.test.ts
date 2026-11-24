import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => {
  class InsufficientRoleError extends Error {}
  class StoryNotFoundError extends Error {}
  return { InsufficientRoleError, StoryNotFoundError, getStory: vi.fn(), generate: vi.fn() };
});
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); } }));
vi.mock('next/link', () => ({ default: ({ children }: { children: React.ReactNode }) => children }));
vi.mock('@/lib/auth', () => ({ requireUser: async () => ({ id: 'user' }) }));
vi.mock('@/lib/engine/membership', () => ({ InsufficientRoleError: mocks.InsufficientRoleError }));
vi.mock('@/lib/engine/stories', () => ({ StoryNotFoundError: mocks.StoryNotFoundError, getStory: mocks.getStory }));
vi.mock('@/lib/engine/baseline', () => ({ generateBaseline: mocks.generate }));
import Page from './page';

const props = () => ({ params: Promise.resolve({ storyId: 'story', turnNumber: '1' }) });
beforeEach(() => { mocks.getStory.mockReset().mockResolvedValue({}); mocks.generate.mockReset(); });

it('returns not found for a member without the owner role', async () => {
  mocks.generate.mockRejectedValue(new mocks.InsufficientRoleError('role denied'));
  await expect(Page(props())).rejects.toThrow('NOT_FOUND');
  expect(mocks.generate).toHaveBeenCalledWith('story', 'user', 1);
});
it('returns not found for a non-member', async () => {
  mocks.getStory.mockRejectedValue(new mocks.StoryNotFoundError());
  await expect(Page(props())).rejects.toThrow('NOT_FOUND');
  expect(mocks.generate).not.toHaveBeenCalled();
});
it('continues to render other errors', async () => {
  mocks.generate.mockRejectedValue(new Error('provider unavailable'));
  expect(renderToStaticMarkup(await Page(props()))).toContain('provider unavailable');
});
