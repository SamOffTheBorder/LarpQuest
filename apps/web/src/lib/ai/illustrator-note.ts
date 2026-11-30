import { modelCostKind } from '@/lib/ai/model-cost-kind';
import { previewModel, type ModelConfig } from '@/lib/ai/roles';

/** Plain GM-facing line about the image model in use. Display only. */
export interface IllustratorNote {
  model: string;
  text: string;
  /** True when the route bills an OpenRouter key (or its cost is unknown), so the Models link is shown. */
  paid: boolean;
}

export function illustratorNote(config: ModelConfig | null | undefined): IllustratorNote {
  const { model } = previewModel('illustrator', config);
  const info = modelCostKind(model);
  const paid = info.kind === 'paid' || info.kind === 'unknown';
  const text = paid
    ? `Image model: ${model} (${info.tag}). It needs OpenRouter credit or a key; Antigravity on this computer is the no-credit option.`
    : `Image model: ${model} (${info.tag}).`;
  return { model, text, paid };
}
