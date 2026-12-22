"""Run from the repository root to compare the Android export against XGBoost."""
import sys,subprocess,numpy as np, pandas as pd, joblib,json
sys.path.insert(0,'backend')
from app.services.feature_engineering import compute_technical_frame
m=joblib.load('ml/artifacts/active_model.joblib')
rng=np.random.default_rng(38)
p=pd.DataFrame(dict(Close=100*np.cumprod(1+rng.normal(0,.012,253)),Volume=rng.integers(100000,500000,253)))
expected=m['estimator'].predict_proba(compute_technical_frame(p)[m['feature_columns']].round(6).iloc[-50:])[:,1]
js="""import {predictOnDevice} from './mobile/src/utils/direction.ts';
import fs from 'node:fs';
const m=JSON.parse(fs.readFileSync('./mobile/src/data/androidModel.json'));
const bars=JSON.parse(fs.readFileSync(0,'utf8'));
console.log(JSON.stringify(Array.from({length:50},(_,i)=>predictOnDevice(bars.slice(0,bars.length-49+i),m).probability_up)))"""
actual=json.loads(subprocess.check_output(['node','--experimental-strip-types','--input-type=module','-e',js],input=p.rename(columns=str.lower).to_json(orient='records',double_precision=15).encode()))
print('maximum error',max(abs(expected-actual)))
assert np.allclose(expected,actual,atol=1e-6)
