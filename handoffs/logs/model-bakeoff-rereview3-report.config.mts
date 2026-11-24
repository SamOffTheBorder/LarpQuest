import base from '../../apps/web/vitest.config.mts';
export default {...base,plugins:[{name:'reviewer-capture-refusal-report',enforce:'pre' as const,transform(code:string,id:string){
 if(!id.replaceAll('\\','/').endsWith('/scripts/model-bakeoff.test.ts'))return;
 const start=code.indexOf("it('refuses a physical request when recorded spend leaves insufficient reservation capacity'");
 if(start<0)throw Error('Reservation test missing');const end=code.indexOf("it('redacts the key",start);if(end<0)throw Error('Reservation test end missing');
 let scenario=code.slice(start,end).replace('const box=sandbox();','const box=sandbox([{id,mode:\'judge\'}]);');const needle="expect(sentStates.every((total)=>total<=100)).toBe(true);";if(!scenario.includes(needle))throw Error('Capture insertion missing');
 scenario=scenario.replace(needle,`writeFileSync('../../handoffs/logs/model-bakeoff-rereview3-refusal-report.md',readFileSync(join(result.out!,'report.md')));
 writeFileSync('../../handoffs/logs/model-bakeoff-rereview3-refusal-summary.json',readFileSync(join(result.out!,'organizer/scoring-summary.json')));
 ${needle}`);
 return {code:code.slice(0,start)+scenario+code.slice(end),map:null};
}}]};
