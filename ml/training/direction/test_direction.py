import json
from pathlib import Path
import numpy as np
import pandas as pd
from direction_features import make_rows, split
from portable import predict

ROOT=Path(__file__).resolve().parents[3]
OUT=ROOT/'ml/evaluation/direction_gpu'


def test_study_is_consistent():
    r=json.loads((OUT/'report.json').read_text())
    gpu=json.loads((OUT/'gpu_validation.json').read_text())
    assert r['selected']==gpu['selected']
    assert r['selected']==max(gpu['validation'],key=lambda k:gpu['validation'][k]['score'])
    assert not r['eligible'] and not r['checks']['sessions_30']
    assert r['windows']['fresh']['start']>r['windows']['previous']['end']
    for w in r['windows'].values():
        for score in w['models'].values():
            assert abs(score['correct']/w['rows']-score['accuracy'])<1e-8
    mobile=json.loads((ROOT/'mobile/src/data/directionStudy.json').read_text())
    for item,ref in zip(mobile["windows"],[gpu["validation"]]+[r["windows"][key]["models"] for key in ("fresh","history","previous")],strict=True):
        for m,target in zip(item["models"],ref.values(),strict=True):
            assert abs(m["accuracy"]-target["accuracy"])<1e-6
            assert abs(m["auc"]-target["auc"])<1e-6


def test_no_future_features_and_split_purges():
    import pandas_market_calendars as mcal
    days=mcal.get_calendar("NYSE").valid_days("2023-06-01","2025-02-01").strftime("%Y-%m-%d")
    v=np.arange(len(days),dtype=float)
    close=100+np.sin(v)+v/30
    df=pd.DataFrame(dict(Open=close-.2,Close=close,High=close+.4,Low=close-.7,Volume=1000+v),index=days)
    rows,cols=make_rows({"A":df})
    train,valid,test=split(rows)
    assert not (train & valid | valid & test).any()
    assert not train[rows.target_session>="2024-01-01"].any()
    assert not valid[rows.target_session>="2025-01-01"].any()
    df.loc[df.index>="2025-01-01","Close"]*=1.5
    changed,_=make_rows({"A":df})
    pd.testing.assert_frame_equal(rows.loc[~test,cols],changed.loc[~test,cols])
    weights=json.loads((OUT/'direction.json').read_text())
    p=predict(rows,weights)
    assert set(p)=={'Logistic','MLP','Blend'}
    assert all(np.isfinite(x).all() and ((x>=0)&(x<=1)).all() for x in p.values())
    np.testing.assert_allclose(p["Blend"],(p["Logistic"]+p["MLP"])/2)
