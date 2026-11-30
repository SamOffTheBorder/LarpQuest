# Image model research: cheapest with best style consistency (2026-11-27)

Question: which image model gives the most consistent art style at the lowest cost, OpenRouter or not. Source quality is mixed: mostly vendor-adjacent comparison blogs, so prices are directional. No source benchmarked style consistency across several generations. Nothing was bought or tested. Verify live prices before spending.

## Recommendation
1. Now: switch the illustrator to Antigravity (no per-image cost). Not yet confirmed that the route works today.
2. For a locked art style: train a style LoRA on FLUX.2 Klein (20-40 images in the target style). Hosted on fal, or local if the owner has a 12GB+ VRAM GPU. Needs an owner-approved plan before any spend, plus new code (the app only knows OpenRouter and Antigravity) and possibly a new npm dependency (owner OK needed).
3. Cheap no-training fallback: Seedream 5.x with fixed style references and a fixed seed.

## Options
| Route | Cost | Consistency levers | Notes |
|---|---|---|---|
| FLUX.2 Klein LoRA on fal | about $4.30 once (1,000 steps), then about $0.012 per megapixel | Style trained in | Sources conflict on training price ($2 to $6.40 per run) |
| Same LoRA run locally | $0 per image | Style trained in | About 12GB VRAM for Klein 4B; Klein 4B is Apache 2.0 |
| Seedream 5.x (OpenRouter `bytedance-seed/seedream-5-0-lite`, 5.5 also listed) | about $0.02 to $0.035 per image | Up to 14 references, seed | |
| Nano Banana / Gemini 3.1 flash image | about $0.034 to $0.04 | Up to 14 references, no seed | Strong at character consistency |
| `openai/gpt-image-2` | $0.006 default, $0.21 at high quality | 16 references, no seed | Pin the quality setting |
| `black-forest-labs/flux.2-klein-4b` (OpenRouter) | $0.014 | 4 references, seed (byte-identical on same seed) | |
| `black-forest-labs/flux.2-pro` | $0.03 | 8 references, seed | |
| Ideogram character reference | about $0.15 | Character reference | Pricey |
| Midjourney | n/a | Strong default look | No official API |

OpenRouter blog prices measured 11 Sep 2026. OpenRouter's collection also lists newer ids with no prices found: `google/gemini-nano-banana-2.1`, `bytedance-seed/seedream-5-5`, `openai/gpt-image-2.5-sunburst`, `tencent/hy-image-v3.5-preview`, `black-forest-labs/flux-3-image-klein`, and `recraft/recraft-v4.1-flash-v2:free` (free, but Recraft takes 1 reference).

The app's current illustrator default, `google/gemini-2.5-flash-image` (`apps/web/src/lib/ai/roles.ts`), is not in any of these lists.

## Open items
- Owner choice: Antigravity only for now, or a plan for fal Klein LoRA training.
- Owner's GPU and VRAM unknown (local route).
- Commercial licence terms for FLUX dev models unclear; Klein 4B is Apache 2.0.
- OpenRouter's own edit test found none of four models reproduced a source image exactly.

## Sources
- OpenRouter, image models compared: https://openrouter.ai/blog/insights/image-generation-models-compared/
- OpenRouter image collection: https://openrouter.ai/collections/image-models
- Pantr AI, best OpenRouter image models: https://www.pantr.ai/blog/best-openrouter-image-models-2026
- fal Flux LoRA training: https://fal.ai/models/fal-ai/flux-lora-fast-training
- fal fine-tuning guide: https://fal.ai/learn/devs/how-to-fine-tune-flux-with-the-api
- BFL Klein training docs: https://docs.bfl.ai/flux_2/flux2_klein_training
- Character consistency roundup: https://7brewscoffee.com/top-10-ai-image-generators-for-character-consistency-in-2026/
