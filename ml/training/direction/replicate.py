"""Rebuild the local CPU replication without touching the serving model."""
import argparse
import json
from pathlib import Path

import pandas as pd
import torch

from direction_features import make_rows,split
from train import fit_candidates


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--prices",type=Path,required=True)
    parser.add_argument("--output",type=Path,required=True)
    args=parser.parse_args()
    torch.set_num_threads(2)
    tickers="AAPL AMZN GOOGL JPM META MSFT NVDA V".split()
    bars={t:pd.read_csv(args.prices/(t+'.csv'),index_col="Date") for t in tickers}
    rows,cols=make_rows(bars)
    import io
    rows=pd.read_csv(io.StringIO(rows.to_csv(index=False)))
    _,_,test=split(rows)
    cpu=fit_candidates(rows.assign(up=rows.up.where(~test,0)),cols,"cpu")
    report=Path(__file__).resolve().parents[2]/"evaluation/direction_gpu/gpu_validation.json"
    cpu["cpu_selection"]=cpu["selected"]
    cpu["selected"]=json.loads(report.read_text())["selected"]
    cpu["selection_source"]="Family fixed by original T4 validation. Replica parameters and epochs fitted on CPU."
    args.output.write_text(json.dumps(cpu,separators=(",",":")),encoding="utf8")


if __name__=="__main__":
    main()
