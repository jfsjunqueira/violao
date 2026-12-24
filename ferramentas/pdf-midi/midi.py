import sys,struct
def ler(p):
    b=open(p,'rb').read(); assert b[:4]==b'MThd'; ntr,div=struct.unpack('>HH',b[10:14]); i=14; notas=[]; tempos=[]; comp=[]
    for tr in range(ntr):
        n=struct.unpack('>I',b[i+4:i+8])[0]; j=i+8; fim=j+n; i=fim; t=0; st=0; on={}
        def var():
            nonlocal j
            v=0
            while True:
                c=b[j]; j+=1; v=v<<7|c&127
                if c<128: return v
        while j<fim:
            t+=var()
            if b[j]&128: st=b[j]; j+=1
            if st==255:
                k=b[j]; j+=1; l=var(); d=b[j:j+l]; j+=l
                if k==0x51: tempos.append((t,60e6/int.from_bytes(d,'big')))
                if k==0x58: comp.append((t,d[0],2**d[1]))
            elif st in(240,247): l=var(); j+=l
            else:
                h=st>>4; a=b[j]; j+=1; v=0
                if h not in(12,13): v=b[j]; j+=1
                if h==9 and v: on.setdefault((st&15,a),[]).append(t)
                elif h in(8,9) and on.get((st&15,a)): notas.append((on[(st&15,a)].pop(0),a,t,tr,st&15))
    return div,sorted(notas),tempos,comp
if __name__=='__main__':
    for p in sys.argv[1:]:
        d,n,t,c=ler(p); print(p,'div',d,'notas',len(n),'tempos',t[:4],'comp',c[:5],'fim',max(x[2] for x in n)/d,'canais',{x[3:] for x in n}); print([(x[0]/d,x[1],round(x[2]/d,2)) for x in n[:14]])
