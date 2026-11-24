export interface AttemptMetadata {
  raw: string; usage?: { prompt_tokens?: number; completion_tokens?: number; cost?: number };
  models: string[]; headerModels: string[]; providers: string[];
  failure: 'timeout' | 'incomplete' | null; cause: string | null; refusal: boolean;
}
export interface AttemptOutcome {
  attemptId: number; endpointId: string; role: string; model: string; succeeded: boolean;
  underlyingModel: string | null; identityStatus: 'resolved' | 'unresolved' | 'inconsistent' | 'mismatch';
  modelsObserved: string[]; headerModels: string[]; providers: string[];
  reservedUsd: number; spentBeforeSend: number; reservationsBeforeSend: number;
  costUsd: number | null; promptTokens: number; completionTokens: number; uncertain: boolean;
  refusal: boolean; timeout: boolean; failure: string | null; cause: string | null; durationMs: number;
}
export function routeIdentity(endpoint: string, router: boolean, models: string[]) {
  const all = [...new Set(models)];
  const identities = router ? all.filter((m) => m !== endpoint) : all;
  const underlyingModel = identities.length === 1 ? identities[0]! : null;
  const identityStatus: AttemptOutcome['identityStatus'] = identities.length > 1 ? 'inconsistent' : !underlyingModel ? 'unresolved' : !router && underlyingModel !== endpoint ? 'mismatch' : 'resolved';
  return { underlyingModel, identityStatus };
}
/** Consume an inspection branch without delaying first-token delivery. */
export async function inspectResponse(response: Response): Promise<AttemptMetadata> {
  const headerModels: string[] = [];
  for (const [name,value] of response.headers) if (/(?:^|-)model(?:-id)?$/i.test(name)) headerModels.push(value);
  let raw = '', failure: AttemptMetadata['failure'] = null, cause: string | null = null;
  const reader = response.body?.getReader();
  if (reader) {
    const decoder = new TextDecoder();
    try { for (;;) { const part = await reader.read(); if (part.done) break; raw += decoder.decode(part.value,{stream:true}); } raw += decoder.decode(); }
    catch (error) { cause = error instanceof Error ? error.name : 'UnknownError'; failure = /timeout|abort/i.test(cause) ? 'timeout' : 'incomplete'; }
    finally { reader.releaseLock(); }
  }
  const payloads: Record<string,unknown>[] = [];
  if (/^data:/m.test(raw)) {
    for (const line of raw.split('\n')) if (line.startsWith('data:') && !line.includes('[DONE]')) { try { payloads.push(JSON.parse(line.slice(5))); } catch { /* Unparseable events establish no identity or bill. */ } }
  } else { try { payloads.push(JSON.parse(raw)); } catch { /* Unknown billing. */ } }
  const models = [...headerModels], providers: string[] = [];
  for (const p of payloads) {
    for (const key of ['model','model_id','underlying_model','routed_model','actual_model','resolved_model','upstream_model']) if (typeof p[key] === 'string') models.push(p[key] as string);
    for (const key of ['routing','route']) { const route = p[key] as { model?: unknown } | undefined; if (typeof route?.model === 'string') models.push(route.model); }
    if (typeof p.provider === 'string') providers.push(p.provider);
  }
  const usage = payloads.findLast((p) => p.usage)?.usage as AttemptMetadata['usage'];
  return { raw, ...(usage ? {usage} : {}), models, headerModels, providers, failure, cause, refusal: /(?:cannot|can't|unable to|won't)\s+(?:help|assist|comply|generate|provide)|content_filter|refusal/i.test(raw) };
}
