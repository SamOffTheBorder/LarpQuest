import base from '../../apps/web/vitest.config.mts';
export default {...base,plugins:[{
  name:'reviewer-majority-ungraded',enforce:'pre' as const,
  transform(code:string,id:string){
    if(!id.replaceAll('\\','/').endsWith('/scripts/model-bakeoff.test.ts'))return;
    const start=code.indexOf("it('reports ungraded prose separately and excludes it from agreement'");
    if(start<0)throw Error('Report test missing');
    const prefix=code.slice(0,start);let scenario=code.slice(start);
    const call="const result=await runBakeoff(box.paid,{fetchImpl,apiKey:'test-secret',print:()=>{}});";
    if(!scenario.includes(call))throw Error('Report scenario call missing');
    scenario=scenario.replace(call,`const registry=createRegistry();const seen=new Map<string,number>();
      for(const c of registry.values()){const original=c.score;c.score=(a,f)=>{const n=seen.get(f.id)??0;seen.set(f.id,n+1);return n<2?original(a,f):f.id==='extractor-0'?1:'ungraded';};}
      const result=await runBakeoff(box.paid,{fetchImpl,registry,apiKey:'test-secret',print:()=>{}});`)
      .replace('toHaveLength(12)','toHaveLength(21)')
      .replace("'12/12 graded'","'3/3 graded'")
      .replace("'12 excluded, needs review'","'21 excluded, needs review'")
      .replace("expect(report).toContain('3/3 graded');","writeFileSync('../../handoffs/logs/model-bakeoff-rereview2-majority-report.md',report);expect(report).toContain('3/3 graded');");
    return {code:prefix+scenario,map:null};
  }
}]};
