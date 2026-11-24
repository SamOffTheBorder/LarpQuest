import base from '../../apps/web/vitest.config.mts';
import {readFileSync} from 'node:fs';
export default {...base,plugins:[{name:'reviewer-independent-accounting-scenarios',enforce:'pre' as const,transform(code:string,id:string){
 if(!id.replaceAll('\\','/').endsWith('/scripts/model-bakeoff.test.ts'))return;
 return {code:code+'\n'+readFileSync(new URL('./model-bakeoff-rereview4-scenarios.ts.txt',import.meta.url),'utf8'),map:null};
}}]};
