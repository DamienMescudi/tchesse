import os;os.environ["CUDA_VISIBLE_DEVICES"]="";import torch,numpy as np,json,sys
from instinct import *
P=torch.load(sys.argv[1],weights_only=True,map_location='cpu');net=Instinct(*P['cfg']);net.load_state_dict(P['etat']);R=torch.from_numpy(np.fromfile(sys.argv[2],np.uint8).reshape(-1,80)[:40])
with torch.no_grad():B,e,q,_=decode(R);print(json.dumps(net(B,e,q)[:,[0,100,801,1700,3000,4095]].cpu().numpy().round(4).tolist()))
