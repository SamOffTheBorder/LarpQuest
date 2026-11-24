import { beforeEach, expect, it, vi } from 'vitest';
import type { ReactElement, ReactNode } from 'react';

const hooks = vi.hoisted(() => ({ values: [] as unknown[], cursor: 0 }));
vi.mock('react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('react')>()),
  useActionState: (_action: unknown, initial: unknown) => [initial, () => {}, false],
  useState: (initial: unknown) => {
    const index = hooks.cursor++;
    if (!(index in hooks.values)) hooks.values[index] = initial;
    return [hooks.values[index], (value: unknown) => { hooks.values[index] = typeof value === 'function' ? (value as (previous: unknown) => unknown)(hooks.values[index]) : value; }];
  },
}));
vi.mock('./actions', () => ({ createStoryAction: vi.fn(), generatePremiseAction: vi.fn() }));
vi.mock('./guided-actions', () => ({ startGuidedWorldAction: vi.fn() }));
vi.mock('@/app/stories/[storyId]/role-model-picker', () => ({ RoleModelPicker: () => null }));
vi.mock('@/app/stories/[storyId]/tier-model-picker', () => ({ TierModelPicker: () => null }));
vi.mock('@/components/free-model-role-guide', () => ({ FreeModelRoleGuide: () => null }));
import { IntentForm } from './intent-form';

type Element = ReactElement<Record<string, unknown>>;
function children(node: unknown): Element[] {
  if (Array.isArray(node)) return node.flatMap(children);
  if (!node || typeof node !== 'object' || !('props' in node)) return [];
  const element = node as Element;
  return [element, ...children(element.props.children)];
}
function root() { hooks.cursor = 0; return IntentForm({}); }
function grid(tree: ReactNode) {
  const section = children(tree).find((node) => typeof node.type === 'function' && node.type.name === 'ModelSection')!;
  const sectionTree = (section.type as (props: unknown) => ReactNode)(section.props);
  const component = children(sectionTree).find((node) => typeof node.type === 'function' && node.type.name === 'PremiseModelGrid')!;
  hooks.cursor = 3;
  return (component.type as (props: unknown) => ReactNode)(component.props);
}
function toggle(tree: ReactNode) {
  const button = children(tree).find((node) => node.type === 'button' && node.props['aria-expanded'] !== undefined)!;
  (button.props.onClick as () => void)();
}
beforeEach(() => { hooks.values = []; hooks.cursor = 0; });
it('submits the changed subscription when closed and shows it when reopened', () => {
  toggle(root());
  let tree = grid(root());
  const subscription = children(tree).find((node) => node.type === 'input' && node.props.name === 'subscriptionPreset')!;
  (subscription.props.onChange as (event: unknown) => void)({ target: { checked: true } });
  tree = grid(root());
  const model = children(tree).find((node) => node.type === 'select' && node.props.name === 'subscriptionModel')!;
  (model.props.onChange as (event: unknown) => void)({ target: { value: 'opus' } });
  tree = grid(root());
  const effort = children(tree).find((node) => node.type === 'select' && node.props.name === 'subscriptionEffort')!;
  (effort.props.onChange as (event: unknown) => void)({ target: { value: 'high' } });
  toggle(root());
  const hidden = children(root()).filter((node) => node.type === 'input' && node.props.type === 'hidden');
  expect(hidden.map((node) => [node.props.name, node.props.value])).toEqual([
    ['modelPreset', 'claude'], ['subscriptionPreset', 'on'], ['subscriptionModel', 'opus'], ['subscriptionEffort', 'high'],
  ]);
  toggle(root());
  tree = grid(root());
  expect(children(tree).find((node) => node.type === 'input' && node.props.name === 'subscriptionPreset')?.props.checked).toBe(true);
  expect(children(tree).find((node) => node.type === 'select' && node.props.name === 'subscriptionModel')?.props.value).toBe('opus');
  expect(children(tree).find((node) => node.type === 'select' && node.props.name === 'subscriptionEffort')?.props.value).toBe('high');
});
