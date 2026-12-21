import hashlib
import sys
from pathlib import Path
import json
import numpy as np, pandas as pd
from direction_features import split
from portable import predict
from metrics import evaluate

def export(rows,artifact,folder):
    folder=Path(folder)
    folder.mkdir(parents=True,exist_ok=True)
    _,valid,_=split(rows)
    predictions=predict(rows,artifact)
    for key,prob in predictions.items():
        parity_delta=float(np.max(np.abs(prob[valid][:5]-artifact['parity'][key])))
        print(key,'export parity error',parity_delta)
        rows[key]=prob
    report=evaluate(rows,artifact)
    report["tickers"]=sorted(rows.ticker.unique().tolist())
    report["train_start"]=rows.session.min()
    report["data_rows"]=len(rows)
    report["model_sha256"]=hashlib.sha256(json.dumps(artifact,separators=(",",":")).encode()).hexdigest()
    (folder/'report.json').write_text(json.dumps(report,indent=2)+'\n',encoding='utf8',newline='\n')
    series=[]
    ticker=[]
    for window,data in report["windows"].items():
        print(window,data["rows"],data["sessions"],data["delta_interval"])
        for key,score in data["models"].items():
            print(key,round(score["accuracy"],4),round(score['balanced'],4),round(score['auc'],4),round(score['up_share'],3))
            series.append(dict(window=window,model=key,**score))
        for key,val in data["per_ticker"].items():
            for model,acc in val.items():
                ticker.append(dict(window=window,model=model,ticker=key,accuracy=acc))
    pd.DataFrame(series).to_csv(folder/'comparison.csv',index=False,lineterminator='\n')
    pd.DataFrame(ticker).to_csv(folder/'by_ticker.csv',index=False,lineterminator='\n')
    print(report["checks"])
    return report

if __name__=="__main__":
    export(pd.read_csv(sys.argv[1]),json.loads(Path(sys.argv[2]).read_text()),sys.argv[3])
