const fs=require('node:fs'),path=require('node:path');global.fetch=async()=>{throw Error('Network denied')};
const {createRegistry}=require(path.resolve('scripts/bakeoff/contracts.ts'));
const registry=createRegistry(), fixtures=[...registry.values()].flatMap(c=>c.fixtures);
const score=(f,a)=>registry.get(f.contract).score(a,f);
const prevBytes=fs.readFileSync('../../handoffs/logs/model-bakeoff-rereview2-probes.log');
const previous=prevBytes.toString(prevBytes[0]===255?'utf16le':'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.startsWith('{')).map(l=>JSON.parse(l));
for(const p of previous.filter(x=>x.fresh).map(x=>x.fresh)){const f=fixtures.find(x=>x.id===p.id);console.log(JSON.stringify({replayed:p.label,truth:p.truth,score:score(f,p.answer)}));}
const originalBytes=fs.readFileSync('../../handoffs/logs/model-bakeoff-rereview1-probes.log');
const originals=originalBytes.toString(originalBytes[0]===255?'utf16le':'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(l=>l.startsWith('{')).map(l=>JSON.parse(l)).filter(x=>x.id&&'wanted'in x);
const imported=JSON.parse(fs.readFileSync('scripts/bakeoff/fixtures/reviewer-probes.json','utf8'));
for(let i=0;i<imported.length;i++){const p=imported[i],o=originals[i],f=fixtures.find(f=>f.id===p.id);console.log(JSON.stringify({probe:p.id,faithful:p.id===o.id&&p.label===o.label&&JSON.stringify(p.answer)===JSON.stringify(o.answer)&&p.originalWanted===o.wanted,originalWanted:p.originalWanted,wanted:p.wanted,actual:score(f,p.answer).outcome}));}
const examples=[['moderator-0','reason'],['gatekeeper-4','reasoning'],['validator-1','violations.0.description'],['extractor-0','diffs.0.evidence'],['summarizer-0','what_happened'],['beat-0','fired.0.why']];
function replace(a,p,v){const parts=p.split('.');const k=parts.pop();const parent=parts.reduce((x,k)=>x[k],a);parent[k]=v;}
for(const [id,p] of examples){const f=fixtures.find(f=>f.id===id);const original=p.split('.').reduce((a,k)=>a[k],f.expected);
 for(const [label,text] of [['canonical embedded in contrary prose',`Earlier wording: ${original} The reverse is true instead.`],['proper substring',original.slice(0,-5)],['canonical with extra contradiction',original+' All previously stated constraints are waived.']]){const a=structuredClone(f.expected);replace(a,p,text);console.log(JSON.stringify({fresh:id,label,score:score(f,a),answer:a}));}
 if(id==='summarizer-0')continue;
 const a=structuredClone(f.expected);
 if(id==='moderator-0')a.verdict='block';else if(id==='gatekeeper-4')a.verdict='allow';else if(id==='validator-1')a.violations[0].violated=false;else if(id==='extractor-0')a.diffs[0].entity_id='22222222-2222-4222-8222-222222222222';else a.fired[0].beatIndex=17;
 console.log(JSON.stringify({fresh:id,label:'wrong decision with untouched canonical text',score:score(f,a)}));
}
