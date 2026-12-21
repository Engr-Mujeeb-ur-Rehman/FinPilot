"""Score a fixed study snapshot without changing FinPilot's active estimator."""
import argparse
from pathlib import Path
import json
import sys

from direction_features import make_rows,split
from evaluate import export
import pandas as pd
import numpy as np
import joblib
from sklearn.base import clone

ROOT=Path(__file__).resolve().parents[3]
sys.path.insert(0,str(ROOT / "backend"))
from app.services.feature_engineering import compute_technical_frame, MODEL_FEATURE_COLUMNS


def compare(bars,champion,artifact,folder):
    rows,cols=make_rows(bars)
    train,valid,test=split(rows)
    assert cols==artifact['columns']
    assert list(champion['feature_columns'])==list(MODEL_FEATURE_COLUMNS)
    if champion["model_version"]!="xgb-p1-v1" or champion["train_end"]!="2026-05-20":
        raise ValueError("This study requires the original xgb-p1-v1 model from May 2026")
    p1=pd.concat([compute_technical_frame(v).assign(ticker=t,session=v.index) for t,v in bars.items()])
    frame=rows[['ticker','session']].merge(p1,on=['ticker','session'],how='left',validate='one_to_one')
    assert frame[['ticker','session']].equals(rows[['ticker','session']])
    X=frame[list(MODEL_FEATURE_COLUMNS)].to_numpy(dtype=float)
    assert np.isfinite(X).all()
    rows["active"]=np.nan
    post=rows.session>="2026-08-28"
    rows.loc[post,"active"]=champion["estimator"].predict_proba(X[post])[:,1]
    control=clone(champion['estimator'])
    last=rows[train].session.unique()[-315:]
    mask=train & rows.session.isin(last)
    control.fit(X[mask],rows.up[mask])
    rows["control"]=control.predict_proba(X)[:,1]
    return export(rows,artifact,folder)


if __name__=="__main__":
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prices",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    parser.add_argument("--weights",type=Path,required=True)
    args=parser.parse_args()
    tickers="AAPL AMZN GOOGL JPM META MSFT NVDA V".split()
    bars={t:pd.read_csv(args.prices/(t+'.csv'),index_col="Date") for t in tickers}
    bundle=joblib.load(ROOT/"ml/artifacts/active_model.joblib")
    compare(bars,bundle,json.loads(args.weights.read_text()),args.output)
