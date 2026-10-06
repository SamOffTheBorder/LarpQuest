# Story Generation Reliability

## Executive finding

Story creation was failing for two independent reasons, neither of which was a missing Ollama installation.

First, local premise generation was routed to the Qwen prose model. Live usage records showed both attempts returning only two completion tokens, consistent with an empty JSON object. The premise contract is a large nested structured document, so a prose-oriented model operating under generic JSON mode was the wrong local route.

Second, the gateway asked providers only for a generic JSON object. It validated the result against a detailed Zod schema after generation, but it did not send that schema to the provider. Live OpenRouter attempts consequently generated between 2,162 and 8,000 completion tokens and still failed validation. One attempt hit the configured 8,000-token ceiling, indicating that free inference capacity was being consumed without producing an acceptable document.

The repaired path now converts the runtime Zod contract to JSON Schema and sends it as a strict `json_schema` response format. The local preset also assigns premise generation to the installed Dolphin structured-output model. A full live smoke test against the same Ollama server produced a valid premise in one request: 1,078 prompt tokens, 1,145 completion tokens, three cast members, and two story hooks.

A subsequent hosted reproduction isolated one further free-router failure: reasoning-capable candidates could consume the full completion ceiling before returning the required document. Structured calls now explicitly disable reasoning and require OpenRouter endpoints that honor every requested parameter. With those constraints, a live `openrouter/free` premise request succeeded in one pass through `nex-agi/nex-n2.5-pro:free`, using 1,845 completion tokens with zero reasoning tokens and zero cost.

## Evidence

| Check | Result | Meaning |
|---|---|---|
| Ollama API | Listening at `localhost:11434` | Local inference service is available |
| Required local models | Qwen 14B and Dolphin 8B both installed | Failure was not a missing-model error |
| Local failed calls | Two completion tokens per attempt | The model returned an effectively empty structured object |
| Free-router failed calls | Up to 8,000 completion tokens | Generic JSON mode did not constrain the response to the application schema |
| Strict-schema probe | Dolphin returned schema-valid JSON | Ollama's OpenAI-compatible structured-output path works on this installation |
| Full premise smoke test | Valid title, cast, and hooks in one pass | The repaired contract works for the real premise shape |
| Free-router constrained smoke test | Valid premise, zero reasoning tokens, zero cost | Hosted free generation works when parameter support is required and reasoning is disabled |
| Automated verification | 998 tests passed; typecheck and production build passed | The gateway change did not break the existing application suite |

## Why OpenRouter free models alone were unreliable

OpenRouter's `openrouter/free` route costs nothing and filters candidate models according to request features, including structured outputs.^1 It is still intended for experimentation and low-volume use. Availability varies, latency can rise at peak times, and free requests have low limits.^1

OpenRouter's FAQ currently states that accounts without at least $10 in purchased credits receive 50 free-model requests per day in total; accounts that have purchased at least $10 receive 1,000 free-model requests per day.^2 This is an account-level request allowance, not a per-model loophole. Switching among multiple `:free` model IDs therefore cannot guarantee that a rate-limited account will immediately resume.

The free router remains the best zero-cost hosted default because it can choose among currently available free models and can filter for capabilities required by the request.^1 Pinning a specific `:free` model is useful as a manual alternative, but each free variant can have different rate limits and availability.^3

## Why the schema change matters

OpenRouter documents `response_format.type = "json_schema"` as the mechanism for enforcing a supplied JSON Schema. It recommends checking model support and using required-parameter routing so an incompatible provider is not selected.^4 Generic `json_object` mode guarantees, at most, parseable JSON; it does not communicate the required fields and nesting.

Ollama supports the same structured-output behavior through its OpenAI-compatible chat-completions endpoint. Its documentation explicitly supports `response_format` and recommends providing the schema to improve consistency.^5 Ollama's native structured-output guidance also recommends schema-driven generation and runtime validation, which now mirrors StoryForge's Zod validation boundary.^6

Zod 4 has a first-party `z.toJSONSchema()` conversion API intended for uses such as AI structured outputs.^7 Using the same schema for provider guidance and final runtime validation prevents the wire contract from drifting away from the application contract.

## Implemented reliability path

1. Every `callStructured` request derives a JSON Schema from its Zod schema.
2. The gateway sends that schema using strict `json_schema` response formatting.
3. Hosted structured requests disable reasoning and require endpoints that support all supplied parameters.
4. The returned content is still parsed and validated through Zod; provider enforcement does not replace application validation.
5. Local premise generation uses Dolphin 8B, the installed model already assigned to schema-sensitive roles.
6. The all-free OpenRouter preset still sets every text role, including premise, to `openrouter/free`.
7. HTTP 429 responses now explain the actual free-capacity limitation and offer usable alternatives.

## Recommended operating order

For reliable zero-cost story creation on this machine, use **Try with local Ollama models**. Ollama is running, the selected model is installed, and the full premise contract has been verified live.

Use **Try all free OpenRouter models** when hosted inference is preferred. If it returns 429, waiting or returning to local Ollama is necessary; selecting another free model may help with temporary provider saturation but cannot bypass an exhausted account-level daily allowance.

The media and embedding roles are outside this guarantee. The preset covers all chat/text roles used to create and run the story; image, video, and embedding transports have separate contracts and may require separate providers.

## Sources

1. OpenRouter. “[Free Models Router](https://openrouter.ai/docs/guides/routing/routers/free-router).” Accessed September 2026.
2. OpenRouter. “[FAQ](https://openrouter.ai/docs/faq).” Accessed September 2026.
3. OpenRouter. “[Free Variant](https://openrouter.ai/docs/guides/routing/model-variants/free).” Accessed September 2026.
4. OpenRouter. “[Structured Outputs](https://openrouter.ai/docs/guides/features/structured-outputs).” Accessed September 2026.
5. Ollama. “[OpenAI Compatibility](https://docs.ollama.com/api/openai-compatibility).” Accessed September 2026.
6. Ollama. “[Structured Outputs](https://docs.ollama.com/capabilities/structured-outputs).” Accessed September 2026.
7. Zod. “[JSON Schema](https://zod.dev/json-schema).” Accessed September 2026.

## Local implementation references

- `apps/web/src/lib/ai/gateway.ts`
- `apps/web/src/lib/ai/roles.ts`
- `apps/web/src/lib/engine/premise.ts`
- `apps/web/src/lib/engine/premise-schema.ts`
