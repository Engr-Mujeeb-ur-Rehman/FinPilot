"""Download adjusted market history for the study to a local, untracked directory."""
import argparse
parser=argparse.ArgumentParser(description=__doc__)
parser.add_argument("--prices",required=True)
args=parser.parse_args()
import pandas as pd, numpy as np, yfinance as yf, sys, hashlib, time, json
from pathlib import Path
tickers="AAPL AMZN GOOGL JPM META MSFT NVDA V".split()
start="2010-01-01"
end="2026-12-19"
folder=Path(args.prices)
folder.mkdir(parents=True,exist_ok=True)
bars={}
for name in tickers:
    df=yf.Ticker(name).history(start=start,end=end,interval="1d",auto_adjust=True,actions=False)
    df=df[['Open','High','Low','Close','Volume']].copy()
    df.index=df.index.strftime("%Y-%m-%d")
    df=df.sort_index()
    assert df.index.is_unique and len(df)>2800 and (df.Close>0).all() and df.notna().all().all()
    bars[name]=df
    print(name,len(df),df.index[0],df.index[-1],flush=True)
    df.to_csv(folder/(name+'.csv'),index_label='Date')
