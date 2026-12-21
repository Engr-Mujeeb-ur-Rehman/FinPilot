import numpy as np
import pandas as pd
import pandas_market_calendars as mcal

def make_rows(bars):
    sessions=mcal.get_calendar("NYSE").valid_days("2010-01-01","2026-12-18").strftime("%Y-%m-%d")
    nxt=dict(zip(sessions,sessions[1:]))
    frames=[]
    for ticker,df in sorted(bars.items()):
        if not df.index.is_unique or not df.index.is_monotonic_increasing:
            raise ValueError("Expect ordered daily records")
        o,h,l,c,v = (df[name].astype(float) for name in ("Open","High","Low","Close","Volume"))
        prev=c.shift()
        ret=c.pct_change()
        vol=ret.rolling(20).std()
        r=h-l
        day=pd.to_datetime(df.index).dayofweek
        features=pd.DataFrame(dict(
            day_return=ret,
            gap=o/prev-1, intraday=c/o-1, range_frac=r/prev,
            close_position=((c-l)/r.replace(0,np.nan)).fillna(.5),
            upper_wick=(h-np.maximum(o,c))/prev,
            lower_wick=(np.minimum(o,c)-l)/prev,
            scaled_return=ret/vol, prev_return=ret.shift(),
            week=c.pct_change(5),month=c.pct_change(20),
            quarter=c.pct_change(63),volatility=vol, vol_ratio=ret.rolling(5).std()/vol,
            turnover=v/v.rolling(20).mean(),turnover_delta=np.log(v/v.shift()),
            high_gap=c/h.rolling(20).max()-1, sma_distance=c/c.rolling(50).mean()-1,
            weekday_sin=np.sin(2*np.pi*day/5),weekday_cos=np.cos(2*np.pi*day/5),
        ),index=df.index)
        cols=list(features.columns)
        features["session"]=df.index
        features["ticker"]=ticker
        features["target_session"]=features.session.shift(-1)
        features["next_return"]=c.shift(-1)/c-1
        features["up"]=(features.next_return>0).astype(int)
        valid=features.session.map(nxt)==features.target_session
        frames.append(features[valid].replace([np.inf,-np.inf],np.nan).dropna())
    rows=pd.concat(frames,ignore_index=True).sort_values(["session","ticker"]).reset_index(drop=True)
    assert not rows.duplicated(["ticker","session"]).any()
    return rows,cols

def split(rows):
    train=rows.target_session<"2024-01-01"
    valid=(rows.session>="2024-01-01") & (rows.target_session<"2025-01-01")
    test=rows.session>="2025-01-01"
    assert rows[train].target_session.max()<rows[valid].session.min()
    assert rows[valid].target_session.max()<rows[test].session.min()
    return train,valid,test
