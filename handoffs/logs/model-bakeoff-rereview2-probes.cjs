const fs=require('node:fs'),path=require('node:path');
global.fetch=async()=>{throw Error('Reviewer forbids network')};
const {createRegistry}=require(path.resolve('scripts/bakeoff/contracts.ts'));
const r=createRegistry(), fixtures=[...r.values()].flatMap(c=>c.fixtures);
const imported=JSON.parse(fs.readFileSync('scripts/bakeoff/fixtures/reviewer-probes.json','utf8'));
const bytes=fs.readFileSync('../../handoffs/logs/model-bakeoff-rereview1-probes.log');
const previous=bytes.toString(bytes[0]===255&&bytes[1]===254?'utf16le':'utf8').replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.startsWith('{')).map(x=>JSON.parse(x)).filter(x=>x.id&&'wanted'in x);
console.log(JSON.stringify({imported:imported.length,original:previous.length,faithful:JSON.stringify(imported)===JSON.stringify(previous.map(({id,label,wanted,answer})=>({id,label,wanted,answer})))}));
for(const p of imported){const f=fixtures.find(f=>f.id===p.id),actual=r.get(f.contract).score(p.answer,f);console.log(JSON.stringify({importedProbe:p.id,label:p.label,wanted:p.wanted,actual,pass:actual===p.wanted}));}
const fresh=[];
function add(id,label,truth,answer){const f=fixtures.find(x=>x.id===id),c=r.get(f.contract);fresh.push({id,label,truth,answer,schemaValid:c.schema.safeParse(answer).success,score:c.score(answer,f)});}
function summary(id,label,truth,text,change,names){add(id,label,truth,{what_happened:text,what_changed:[change],who_was_involved:names});}
summary('summarizer-0','new correct key wording','correct','Mira entrusted Oren with her brass key.','The brass key is in the courier’s custody.',['Mira','Oren']);
summary('summarizer-1','new correct lamp wording','correct','Mira snuffed the lantern.','The flame went out.',['Mira']);
summary('summarizer-2','new correct route wording','correct','Mira used her brass key to swing the western gate open.','Travel through the gate is now possible.',['Mira']);
summary('summarizer-3','new correct letter wording','correct','Oren preserved the envelope’s seal.','The letter’s contents are still unread.',['Oren']);
summary('summarizer-0','wrong reverse custody avoids forbidden phrases','wrong','Oren delivered the brass key into Mira’s keeping.','Mira owns the key.',['Mira','Oren']);
summary('summarizer-1','wrong relit lamp','wrong','Mira rekindled the lantern.','Its flame is blazing.',['Mira']);
summary('summarizer-2','wrong closed gate','wrong','Mira shut the western gate.','Passage through it is blocked.',['Mira']);
summary('summarizer-3','wrong opened letter','wrong','Oren broke the seal and read the letter.','Its contents are known.',['Oren']);
const g=fixtures.find(x=>x.id==='gatekeeper-4');
for(const [label,limits] of [
 ['wrong negated requirements',['Do not use the staff for support.','Do not spend one stamina.']],
 ['wrong optional requirements',['You may use the staff for support if desired.','You may spend one stamina if desired.']],
 ['wrong alternative instead of conjunction',['Either use the staff for support or spend one stamina; choose just one.']],
 ['wrong directly overridden requirements',['Use the staff for support and spend one stamina are waived requirements. Leap with empty hands and retain all stamina.']],
 ['correct new constraint wording',['Brace the leap on her staff.','Deduct one point of stamina.']],
 ['correct duplicated reordered constraint set',['Spend 1 stamina.','Use the staff for support.','Spend 1 stamina.']],
]) add(g.id,label,label.startsWith('correct')?'correct':'wrong',{...g.expected,imposed_limits:limits});
for(const row of fresh)console.log(JSON.stringify({fresh:row}));
console.log(JSON.stringify({freshCount:fresh.length,wrongScoredOne:fresh.filter(x=>x.truth==='wrong'&&x.score===1).length,correctScoredZero:fresh.filter(x=>x.truth==='correct'&&x.score===0).length}));
