// Offline diagnostic: mutate the runner in memory only, never on disk.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os');
const target = path.resolve('scripts/model-bakeoff.ts');
const normalLoader = require.extensions['.ts'];
if (process.argv.includes('--mutate')) {
  const ts = require(path.resolve('node_modules/typescript'));
  require.extensions['.ts'] = (module, filename) => {
    if (filename !== target) return normalLoader(module,filename);
    const source = fs.readFileSync(filename,'utf8');
    const comparison = ' || ledger.spentUsd + reserved + entry.bound! > options.maxUsd! + 1e-12';
    if (!source.includes(comparison)) throw new Error('Expected comparison not found');
    const result = ts.transpileModule(source.replace(comparison,''), { compilerOptions: {module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true} });
    module._compile(result.outputText,filename);
  };
}
global.fetch = async () => { throw new Error('Network forbidden'); };
const {runBakeoff} = require(target);
const id='deepseek/deepseek-v4.1-flash', root=fs.mkdtempSync(path.join(os.tmpdir(),'bakeoff-reserve-probe-'));
const config=path.join(root,'candidates.json');
fs.writeFileSync(config,JSON.stringify([{id,mode:'writer'}]));
const ledger={spentUsd:0}, sent=[], bound=(32768*.05+8000*.199)/1e6;
const fetchImpl=async (url) => {
  if(String(url).endsWith('/models')) return Response.json({data:[{id,context_length:131072,architecture:{output_modalities:['text']},pricing:{prompt:'0.00000005',completion:'0.000000199'}}]});
  sent.push(ledger.spentUsd+bound); ledger.spentUsd=100-bound/2;
  return new Response(`data: ${JSON.stringify({model:id,usage:{cost:.00001,prompt_tokens:100,completion_tokens:20},choices:[{delta:{content:'Mira waits.'},finish_reason:'stop'}]})}\n\ndata: [DONE]\n\n`.replaceAll('\\n','\n'));
};
runBakeoff(['--candidates',config,'--out',path.join(root,'out'),'--confirm-spend','--max-usd','100'],{fetchImpl,budgetState:ledger,apiKey:'synthetic-probe-key',print:()=>{}}).then(()=>{
  const invariant=sent.length===1 && sent.every((total)=>total<=100);
  console.log(`Physical reservation invariant: ${invariant?'PASS':'FAIL'}; requests sent: ${sent.length}; comparison ${process.argv.includes('--mutate')?'removed in memory':'intact'}`);
  process.exitCode=invariant?0:2;
}).catch(()=>{console.error('Offline mutation diagnostic failed to execute');process.exitCode=3;});
