"""Export the approved local artifacts for the Android APK. No pickle is shipped."""
import json
import shutil
import struct
from pathlib import Path

import joblib
import numpy as np
from onnx import TensorProto as T, helper as h, numpy_helper

ROOT = Path(__file__).resolve().parents[1]
source = ROOT / 'ml/artifacts/finbert'
dest = ROOT / 'mobile/modules/finpilot-model/android/src/main/assets'
dest.mkdir(parents=True, exist_ok=True)
revision = '0bc2ac10dda6929bcb1f77ccc43c7ec5c424f031'
assert (source / 'FINPILOT_REVISION').read_text().strip() == revision
weights = source / 'model.safetensors'
with weights.open('rb') as f:
    size = struct.unpack('<Q', f.read(8))[0]
    header = json.loads(f.read(size))

# External tensor offsets reuse the original snapshot without duplicating 438MB in memory.
nodes, params = [], {}
def weight(key):
    if key not in params:
        meta = header[key]
        assert meta['dtype'] == 'F32'
        start, end = meta['data_offsets']
        tensor = T(name=key, data_type=T.FLOAT, dims=meta['shape'], data_location=T.EXTERNAL)
        for field, value in [('location', weights.name), ('offset', 8+size+start), ('length', end-start)]:
            tensor.external_data.add(key=field, value=str(value))
        params[key] = tensor
    return key

def const(name, value, dtype=np.int64):
    params[name] = numpy_helper.from_array(np.asarray(value,dtype=dtype),name)
    return name

def op(kind, *inputs, **attrs):
    name = 'v'+str(len(nodes))
    nodes.append(h.make_node(kind,inputs,[name],**attrs))
    return name

def dense(x,key):
    return op('Gemm',x,weight(key+'.weight'),weight(key+'.bias'),transB=1)

def norm(x,key):
    return op('LayerNormalization',x,weight(key+'.weight'),weight(key+'.bias'),epsilon=1e-12)

emb = 'bert.embeddings.'
word = op('Gather',weight(emb+'word_embeddings.weight'),'ids')
pos = op('Gather',weight(emb+'position_embeddings.weight'),'positions')
type0 = op('Gather',weight(emb+'token_type_embeddings.weight'),const('zero',0))
x = norm(op('Add',op('Add',word,type0),pos),emb+'LayerNorm')
heads = const('heads',[-1,12,64])
flat = const('flat',[-1,768])
scale = const('scale',8.,np.float32)
for i in range(12):
    layer = f'bert.encoder.layer.{i}.'
    att = layer+'attention.'
    q,k,v = [op('Reshape',dense(x,att+'self.'+key),heads) for key in ('query','key','value')]
    dot = op('MatMul',op('Transpose',q,perm=[1,0,2]),op('Transpose',k,perm=[1,2,0]))
    scores = op('Softmax',op('Div',dot,scale),axis=-1)
    context = op('MatMul',scores,op('Transpose',v,perm=[1,0,2]))
    context = op('Reshape',op('Transpose',context,perm=[1,0,2]),flat)
    x = norm(op('Add',x,dense(context,att+'output.dense')),att+'output.LayerNorm')
    hidden = op('Gelu',dense(x,layer+'intermediate.dense'))
    x = norm(op('Add',x,dense(hidden,layer+'output.dense')),layer+'output.LayerNorm')
cls = op('Gather',x,const('first',[0]))
pooled = op('Tanh',dense(cls,'bert.pooler.dense'))
result = op('Softmax',dense(pooled,'classifier'),axis=-1)
graph = h.make_graph(nodes,'ProsusAI-FinBERT',
    [h.make_tensor_value_info(k,T.INT64,['tokens']) for k in ('ids','positions')],
    [h.make_tensor_value_info(result,T.FLOAT,[1,3])],list(params.values()))
model = h.make_model(graph,opset_imports=[h.make_opsetid('',20)],ir_version=9)
(dest/'finbert.onnx').write_bytes(model.SerializeToString())
for name in ('model.safetensors','vocab.txt'):
    shutil.copyfile(source/name,dest/name)

bundle = joblib.load(ROOT/'ml/artifacts/active_model.joblib')
booster = bundle['estimator'].get_booster()
config = json.loads(booster.save_config())['learner']
assert config['objective']['name']=='binary:logistic'
base = float(config['learner_model_param']['base_score'].strip('[]'))
cols = bundle['feature_columns']
def tree(node):
    if 'leaf' in node:
        return node['leaf']
    key = node['split']
    index = cols.index(key) if key in cols else int(key[1:])
    children = {child['nodeid']:child for child in node['children']}
    return [index,node['split_condition'],tree(children[node['yes']]),tree(children[node['no']])]
trees = [tree(json.loads(raw)) for raw in booster.get_dump(dump_format='json')]
target = ROOT/'mobile/src/data/androidModel.json'
target.write_text(json.dumps(dict(version=bundle['model_version'],columns=cols,
    bias=np.log(base/(1-base)),trees=trees),separators=(',',':')))
print('Exported',len(trees),'trees and',len(nodes),'FinBERT operators')
