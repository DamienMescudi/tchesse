import torch,sys,json,struct,numpy as np
def ecrire(etat,out):
    T=[(k,list(v.shape)) for k,v in etat.items()];h=json.dumps(T).encode();h+=b' '*(-len(h)%4)
    with open(out,'wb') as f:f.write(struct.pack('<I',len(h))+h);[f.write(v.detach().float().cpu().numpy().astype('<f4').tobytes()) for v in etat.values()]
if __name__=='__main__':ecrire(torch.load(sys.argv[1],weights_only=True,map_location='cpu')['etat'],sys.argv[2])
