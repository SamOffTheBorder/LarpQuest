import { z } from 'zod';
import { NO_RESOLUTION_MODEL, registeredResolutionModels, RESOLUTION_CONFIG_SCHEMAS } from '@/lib/engine/resolution-models';

export type DiceModelOption = { name: string; preset: string; shape: string };

// Defaults come from the validation schema; required objects start empty for the
// owner to fill in. Some cross-field refinements are checked only on the server.
export function diceModelOptions(): DiceModelOption[] {
  return registeredResolutionModels().filter(name => name !== NO_RESOLUTION_MODEL).map(name => {
    const schema = z.toJSONSchema(RESOLUTION_CONFIG_SCHEMAS[name], { io: 'input' });
    const properties = (schema.properties ?? {}) as Record<string, { default?: unknown; type?: unknown }>;
    const preset = Object.fromEntries(Object.entries(properties).flatMap(([key, field]) =>
      field.default !== undefined ? [[key, field.default]] : field.type === 'object' ? [[key, {}]] : [],
    ));
    return { name, preset: JSON.stringify(preset, null, 2), shape: JSON.stringify(schema, null, 2) };
  });
}

export function displayName(value: string): string {
  return value.replaceAll('_', ' ').replace(/^./, c => c.toUpperCase());
}

export function initialDiceForm(model: string, config: Readonly<Record<string, unknown>>) {
  return model === NO_RESOLUTION_MODEL
    ? { model: '', config: '' }
    : { model, config: JSON.stringify(config, null, 2) };
}

export function chooseDiceModel(model: string, models: DiceModelOption[]) {
  return { model, config: models.find(option => option.name === model)?.preset ?? '' };
}
