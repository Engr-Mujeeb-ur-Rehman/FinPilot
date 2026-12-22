from pathlib import Path
import numpy as np,onnxruntime as ort
from tokenizers import BertWordPieceTokenizer
p=Path('mobile/modules/finpilot-model/android/src/main/assets')
tok=BertWordPieceTokenizer(str(p/'vocab.txt'),lowercase=True)
ids=np.array(tok.encode('Company reports severe losses and cuts outlook after a sharp decline in sales').ids,dtype=np.int64)
opts=ort.SessionOptions()
opts.intra_op_num_threads=2
opts.add_session_config_entry('session.disable_prepacking','1')
session=ort.InferenceSession(str(p/'finbert.onnx'),sess_options=opts,providers=['CPUExecutionProvider'])
scores=session.run(None,dict(ids=ids,positions=np.arange(len(ids),dtype=np.int64)))[0][0]
print(scores)
assert np.max(np.abs(scores-[0.01044547,0.97245526,0.01709926]))<0.0001
