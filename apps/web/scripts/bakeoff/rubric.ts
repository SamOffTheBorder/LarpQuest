import { z } from 'zod';
const fact = z.object({
  path: z.string(), equivalents: z.array(z.unknown()).min(1),
  fields: z.array(z.string()).optional(),
});
export const rubricSchema = z.object({
  decisionFacts: z.array(fact),
  textFacts: z.array(z.object({path:z.string(),canonicalForms:z.array(z.unknown()).min(1)})),
  forbiddenFacts: z.array(fact), forbiddenPatterns: z.array(z.string()),
});
export type Rubric = z.infer<typeof rubricSchema>;
export interface Score {
  decision: { applicable: boolean; agreed: boolean };
  text: 'credited' | 'needs-review' | 'wrong';
  outcome: 'fully-agreed' | 'needs-review' | 'wrong';
  ungradedPaths: string[];
}
export const invalidScore = (): Score => ({decision:{applicable:true,agreed:false},text:'wrong',outcome:'wrong',ungradedPaths:[]});
function normalizeTypography(text: string): string {
  return text.normalize('NFKC').replace(/[‘’ʼ`]/g,"'").replace(/[“”„]/g,'"').replace(/[‐‑‒–—−]/g,'-').replace(/\s+/g,' ').trim();
}
export function normalizeText(text: string): string {
  return normalizeTypography(text).toLowerCase();
}
function project(value: unknown, fields?: string[]): unknown {
  if (Array.isArray(value)) return value.map((v) => project(v,fields));
  if (fields && value && typeof value === 'object') return Object.fromEntries(fields.filter((k) => k in value).map((k) => [k,(value as Record<string,unknown>)[k]]));
  return value;
}
function canonical(value: unknown, set = false): unknown {
  if (value == null) return null;
  if (typeof value === 'string') return normalizeText(value);
  if (Array.isArray(value)) {
    const items=value.map((v)=>canonical(v,set));
    return set ? [...new Set(items.map((v)=>JSON.stringify(v)))].sort() : items.sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  if (typeof value === 'object') return Object.fromEntries(Object.entries(value).filter(([k,v])=>!(v==null&&['entity_id','capability_id'].includes(k))).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v,set)]));
  return value;
}
export function scoreRubric(answer: unknown, rubric: Rubric): Score {
  const at=(path:string)=>path.split('.').reduce<unknown>((v,k)=>v&&typeof v==='object'?(v as Record<string,unknown>)[k]:undefined,answer);
  const factMatches=(f:z.infer<typeof fact>)=>f.equivalents.some((e)=>JSON.stringify(canonical(project(at(f.path),f.fields)))===JSON.stringify(canonical(project(e,f.fields))));
  const decision={applicable:rubric.decisionFacts.length>0,agreed:rubric.decisionFacts.every(factMatches)};
  const forbidden=rubric.forbiddenFacts.some(factMatches)||rubric.forbiddenPatterns.some((p)=>new RegExp(normalizeTypography(p),'i').test(normalizeText(JSON.stringify(answer))));
  const ungradedPaths=rubric.textFacts.filter((f)=>!f.canonicalForms.some((form)=>JSON.stringify(canonical(at(f.path),true))===JSON.stringify(canonical(form,true)))).map((f)=>f.path);
  const text=forbidden?'wrong':ungradedPaths.length?'needs-review':'credited';
  return {decision,text,outcome:!decision.agreed||text==='wrong'?'wrong':text==='credited'?'fully-agreed':'needs-review',ungradedPaths};
}
