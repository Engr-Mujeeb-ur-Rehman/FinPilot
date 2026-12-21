import json
import numpy as np
import pandas as pd
from sklearn.metrics import accuracy_score,balanced_accuracy_score,f1_score,roc_auc_score,brier_score_loss

def metrics(y, prob, returns):
    y=np.asarray(y)
    prob=np.asarray(prob)
    if not np.isfinite(prob).all() or not ((prob>=0)&(prob<=1)).all():
        raise ValueError("Invalid probabilities")
    vote=prob>=.5
    return dict(accuracy=float(accuracy_score(y,vote)),balanced=float(balanced_accuracy_score(y,vote)),
                auc=float(roc_auc_score(y,prob)),f1=float(f1_score(y,vote,zero_division=0)),
                brier=float(brier_score_loss(y,prob)),up_share=float(vote.mean()),
                net_proxy=float(np.mean(np.where(vote,np.asarray(returns)-.002,0.))),
                correct=int((y==vote).sum()))

def paired_interval(rows,candidate,reference):
    # Moving blocks of 5 sessions preserve within-day dependence across stocks.
    rng=np.random.default_rng(793)
    diff=((rows[candidate]>=.5)==rows.up).astype(int)-((rows[reference]>=.5)==rows.up).astype(int)
    series=diff.groupby(rows.session).mean().to_numpy()
    n=len(series)
    if n<30:return None
    starts=rng.integers(n,size=(3000,(n+4)//5))
    blocks=(starts[:,:,None]+np.arange(5))%n
    avgs=series[blocks.reshape(3000,-1)[:,:n]].mean(axis=1)
    return [float(x) for x in np.quantile(avgs,[.025,.975])]

def evaluate(rows,artifact):
    selected=artifact["selected"]
    windows={
        "history":(rows.session>="2025-01-01","control"),
        "previous":(rows.session.between("2026-08-28","2026-12-03"),"active"),
        "fresh":(rows.session>"2026-12-03","active")}
    report={}
    for name,(mask,reference) in windows.items():
        table=rows[mask].copy()
        assert not table.empty and table.up.nunique()==2
        table["Always up"]=1.
        models=[reference,"Always up","Logistic","MLP","Blend"]
        scores={k:metrics(table.up,table[k],table.next_return) for k in models}
        per_ticker={t:{k:float(((g[k]>=.5)==g.up).mean()) for k in models} for t,g in table.groupby("ticker")}
        report[name]=dict(start=table.session.min(),end=table.session.max(),target_end=table.target_session.max(),
                          sessions=int(table.session.nunique()),rows=len(table),reference=reference,models=scores,
                          accuracy_delta=scores[selected]["accuracy"]-scores[reference]["accuracy"],
                          delta_interval=paired_interval(table,selected,reference),per_ticker=per_ticker)
    fresh=report['fresh']
    active=fresh["models"]["active"]
    new=fresh["models"][selected]
    checks=dict(sessions_30=fresh['sessions']>=30,examples_100=fresh['rows']>=100,
                auc_gain_01=new['auc']>=active['auc']+.01,auc_above_half=new['auc']>.5,
                no_balanced_drop=new['balanced']>=active['balanced'],no_net_drop=new['net_proxy']>=active['net_proxy'],
                accuracy_improved=new['accuracy']>active['accuracy'])
    return dict(selected=selected,validation=artifact["validation"],training_rows=artifact["counts"][0],
                validation_rows=artifact["counts"][1],device=artifact["device"],torch=artifact["torch"],
                windows=report,checks=checks,eligible=all(checks.values()))
