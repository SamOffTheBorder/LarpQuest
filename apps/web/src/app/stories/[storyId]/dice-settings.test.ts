import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { DiceSettings } from './dice-settings';
import { chooseDiceModel, diceModelOptions, initialDiceForm } from './dice-settings-data';
import { NO_RESOLUTION_MODEL, registeredResolutionModels, RESOLUTION_CONFIG_SCHEMAS } from '@/lib/engine/resolution-models';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock('./settings-actions', () => ({ updateStoryResolutionAction: vi.fn(), updateStoryDiceAudienceAction: vi.fn() }));

const models = diceModelOptions();
const audiences = ['first', 'second'];
const settings = { model: NO_RESOLUTION_MODEL, config: {}, readOnly: false, hiddenAudience: audiences[0]! };
const render = (overrides = {}) => renderToStaticMarkup(createElement(DiceSettings, { storyId: 'story', models, audiences, settings: { ...settings, ...overrides } }));

describe('dice settings form', () => {
  it('renders a single off choice and the action field names', () => {
    const html = render();
    expect(html).toContain('name="resolutionModel"');
    expect(html).toContain('name="resolutionConfig" value=""');
    expect(html).toContain('name="hiddenAudience"');
    expect(html).toContain('<option value="" selected="">Off</option>');
    expect(html).not.toContain(`value="${NO_RESOLUTION_MODEL}"`);
    expect(html).toContain('existing rolls keep the audience');
  });
  it('renders the selected configuration and schema guidance', () => {
    const model = models[0]!;
    const html = render({ model: model.name, config: { sample: 123 } });
    expect(html).toContain('name="resolutionConfig"');
    expect(html).toContain('sample');
    expect(html).toContain('Configuration fields and limits');
  });
  it('keeps the model read-only when pinned and leaves audience editable', () => {
    const html = render({ model: models[0]!.name, config: { sample: 123 }, readOnly: true });
    expect(html).toContain('universe version');
    expect(html).toContain('sample');
    expect(html).not.toContain('name="resolutionModel"');
    expect(html).not.toMatch(/<(?:textarea|input)\b[^>]*name="resolutionConfig"/);
    expect(html).toContain('name="hiddenAudience"');
  });
  it('derives choices, defaults and field limits from the registry', () => {
    expect(models.map(m => m.name)).toEqual(registeredResolutionModels().filter(m => m !== NO_RESOLUTION_MODEL));
    for (const model of models) {
      const source = z.toJSONSchema(RESOLUTION_CONFIG_SCHEMAS[model.name as keyof typeof RESOLUTION_CONFIG_SCHEMAS], { io: 'input' });
      expect(JSON.parse(model.shape)).toEqual(source);
      for (const [key, field] of Object.entries(source.properties ?? {}) as [string, { default?: unknown }][]) {
        if (field.default !== undefined) expect(JSON.parse(model.preset)[key]).toEqual(field.default);
      }
      expect(chooseDiceModel(model.name, models).config).toBe(model.preset);
    }
    expect(chooseDiceModel('', models)).toEqual({ model: '', config: '' });
    expect(initialDiceForm(NO_RESOLUTION_MODEL, {})).toEqual({ model: '', config: '' });
  });
});
