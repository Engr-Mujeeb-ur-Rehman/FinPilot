"""Portable CPU scoring for the Colab classifiers, without deserializing Python objects."""
import numpy as np

def predict(rows,artifact):
    x=rows[artifact["columns"]].to_numpy(dtype=np.float32)
    x=((x-np.asarray(artifact["mean"]))/np.asarray(artifact["scale"])).clip(-5,5).astype(np.float32)
    outputs={}
    for name,replicas in artifact["models"].items():
        scores=[]
        for replica in replicas:
            a=x
            for i,layer in enumerate(replica["layers"]):
                if i:
                    a=np.tanh(a)
                a=a@np.asarray(layer["w"],dtype=np.float32).T+np.asarray(layer["b"],dtype=np.float32)
            scores.append(1/(1+np.exp(-a.ravel())))
        outputs[name]=np.mean(scores,axis=0)
    outputs["Blend"]=(outputs["Logistic"]+outputs["MLP"])/2
    return outputs
