from direction_features import split
import torch, numpy as np, json, base64, zlib
from sklearn.metrics import roc_auc_score, accuracy_score, balanced_accuracy_score
from sklearn.preprocessing import StandardScaler

def fit_candidates(rows,cols,device="cuda"):
    train,valid,_=split(rows)
    X=rows[cols].to_numpy(dtype=np.float64)
    scaler=StandardScaler().fit(X[train])
    x=torch.as_tensor(scaler.transform(X).clip(-5,5),dtype=torch.float32,device=device)
    y=torch.as_tensor(rows.up.to_numpy(copy=True),dtype=torch.float32,device=device)
    fit=torch.tensor(np.flatnonzero(train),device=device)
    check=torch.tensor(np.flatnonzero(valid),device=device)
    target=y[check].cpu().numpy()
    assert x.device.type==device
    artifact=dict(columns=cols,mean=scaler.mean_.tolist(),scale=scaler.scale_.tolist(),
                  device=torch.cuda.get_device_name(0) if device=="cuda" else "CPU",
                  torch=str(torch.__version__),models={},validation={},
                  counts=[int(train.sum()),int(valid.sum())])
    def assess(pred):
        acc=accuracy_score(target,pred>=.5)
        bal=balanced_accuracy_score(target,pred>=.5)
        auc=roc_auc_score(target,pred)
        return dict(accuracy=float(acc),balanced_accuracy=float(bal),auc=float(auc),
                    score=float(.5*acc+.25*bal+.25*auc))
    votes={}
    for name,width in [("Logistic",0),("MLP",12)]:
        replicas=[]
        outputs=[]
        for seed in [1301,1302,1303]:
            torch.manual_seed(seed)
            net=(torch.nn.Sequential(torch.nn.Linear(len(cols),width),torch.nn.Tanh(),torch.nn.Linear(width,1))
                 if width else torch.nn.Sequential(torch.nn.Linear(len(cols),1))).to(device)
            opt=torch.optim.AdamW(net.parameters(),lr=.004 if width else .008,weight_decay=.05)
            best=-1
            for epoch in range(1,21):
                net.train()
                for ix in fit[torch.randperm(len(fit),device=device)].split(1024):
                    loss=torch.nn.functional.binary_cross_entropy_with_logits(net(x[ix]).flatten(),y[ix])
                    opt.zero_grad(set_to_none=True)
                    loss.backward()
                    opt.step()
                if epoch in (3,6,10,15,20):
                    net.eval()
                    with torch.no_grad():
                        p=net(x[check]).flatten().sigmoid().cpu().numpy()
                    score=assess(p)["score"]
                    if score>best:
                        best=score
                        params=dict(epoch=epoch,seed=seed,layers=[dict(w=l.weight.detach().cpu().tolist(),
                               b=l.bias.detach().cpu().tolist()) for l in net if isinstance(l,torch.nn.Linear)])
                        saved=p
            replicas.append(params)
            outputs.append(saved)
        votes[name]=np.mean(outputs,axis=0)
        artifact["models"][name]=replicas
    votes["Blend"]=(votes["Logistic"]+votes["MLP"])/2
    artifact["validation"]={key:assess(p) for key,p in votes.items()}
    artifact["selected"]=max(votes,key=lambda k:artifact["validation"][k]["score"])
    artifact["parity"]={k:v[:5].tolist() for k,v in votes.items()}
    return artifact
