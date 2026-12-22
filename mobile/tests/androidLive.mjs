// Run from mobile with Node 22 and the exported model files.
// Exercise the Android JS pipeline with the desktop ONNX runtime instead of JNI.
import { readFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import ts from 'typescript';
import assert from 'node:assert/strict';
import * as direction from '../src/utils/direction.ts';
import { assessInvestmentRisk } from '../src/utils/investmentRisk.ts';

const python = process.env.PYTHON || (process.platform === 'win32'
  ? '../.venv/Scripts/python.exe' : '../.venv/bin/python');
const runtime = `
import sys,json
import onnxruntime as ort,numpy as np
from tokenizers import BertWordPieceTokenizer
assets="modules/finpilot-model/android/src/main/assets/"
tokenizer=BertWordPieceTokenizer(assets+"vocab.txt",lowercase=True)
opts=ort.SessionOptions()
opts.intra_op_num_threads=2
opts.add_session_config_entry("session.disable_prepacking","1")
session=ort.InferenceSession(assets+"finbert.onnx",sess_options=opts,providers=["CPUExecutionProvider"])
rows=[]
for text in json.load(sys.stdin):
    ids=np.asarray(tokenizer.encode(text).ids,dtype=np.int64)
    rows.append(session.run(None,dict(ids=ids,positions=np.arange(len(ids),dtype=np.int64)))[0][0].tolist())
print(json.dumps(rows))
`;
function score(titles) {
  return JSON.parse(execFileSync(python, ['-X','utf8','-c',runtime], {
    input: JSON.stringify(titles), encoding:'utf8', timeout:120000
  }));
}
const file = resolve('src/services/androidMarket.ts');
const require = createRequire(file);
const js = ts.transpileModule(readFileSync(file,'utf8'), {
  compilerOptions: {module:ts.ModuleKind.CommonJS, target:ts.ScriptTarget.ES2022,esModuleInterop:true}
}).outputText;
const market = {};
new Function('require','exports',js)(name=>{
  if(name==='expo-modules-core') return {requireOptionalNativeModule:()=>({score})};
  if(name==='../utils/direction') return direction;
  return require(name);
},market);
const analysis = await market.analyze('AAPL');
assert.equal(analysis.data_status,'provider');
assert.ok(analysis.historical_loss_fractions.length>20);
assert.ok(analysis.sentiment.available,analysis.sentiment.reason);
const results=[20,100].map(limit=>assessInvestmentRisk(
  analysis.historical_loss_fractions, 1000, limit, analysis.sentiment.score
));
assert.ok(results[0].breaches>=results[1].breaches);
console.log({session:analysis.as_of_session,headlines:analysis.sentiment.headline_count,
 sentiment:analysis.sentiment.score, windows:analysis.historical_loss_fractions.length,
 breaches:results.map(r=>r.breaches)});
