import sys,json,os
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from pdfmidi import tab,grupos,AF
from fractions import Fraction as F
nome,titulo,autor,lr=sys.argv[1:5]; lr=lr=='1'
C=tab(f'pdfs/{nome}.pdf'); G,tp,c,d=grupos(f'mid/{nome}.mid')
fr=lambda x:F(x).limit_denominator(24)
G=[(fr(t),{m:fr(e) for m,e in n.items()}) for t,n in G]; fim=max(e for _,n in G for e in n.values())
sig=[(F(t,d),F(n*4,q),n,q) for t,n,q in c]; bars=[]; t=F(0)
while t<fim:
    s=[x for x in sig if x[0]<=t][-1]; bars.append((t,s[1],s[2],s[3])); t+=s[1]
PA=[next((c.get('ac','') for c in cs[:1] if not any(q['t'].isdigit() for q in c['n'])),'') for cs in C]
P=[[(tuple(sorted(AF[q['k']]+int(q['t']) for q in col['n'] if q['t'].isdigit())),col) for col in cs if any(q['t'].isdigit() for q in col['n'])] for cs in C]
D=[(F(4),'1'),(F(3),'2{d}'),(F(2),'2'),(F(3,2),'4{d}'),(F(1),'4'),(F(3,4),'8{d}'),(F(2,3),'4{tu 3}'),(F(1,2),'8'),(F(3,8),'16{d}'),(F(1,3),'8{tu 3}'),(F(1,4),'16'),(F(1,6),'16{tu 3}'),(F(1,8),'32'),(F(1,12),'32{tu 3}')]
def parte(x):
    o=[]
    while x>0:
        k=next((k for k in D if k[0]<=x),None); assert k,('duração',x); o.append(k[1]); x-=k[0]
    return o
prev=-1; out=[]; corda={}; soa={}; ref=[]; mapa=[]
for bi,(t0,L,n,q) in enumerate(bars):
    ev=[g for g in G if t0<=g[0]<t0+L]; s=[tuple(sorted(g[1])) for g in ev]
    cand=[i for i in ([prev+1]+list(range(len(P)))) if i<len(P) and [a for a,_ in P[i]]==s]
    assert cand,(bi+1,s,[a for a,_ in P[prev+1]] if prev+1<len(P) else None); i=cand[0]; prev=i; mapa.append(i+1)
    m=[]; pts=[g[0] for g in ev]
    if not pts or pts[0]>t0: pts=[None]+pts
    j=0
    for k,p in enumerate(pts):
        ini=t0 if p is None else p; prox=pts[k+1] if k+1<len(pts) else t0+L
        if p is None: notas={x:v for x,v in soa.items() if v[1]>=ini}; novo=False; ac=PA[i]; hs=set()
        else:
            g=ev[j]; col=P[i][j][1]; j+=1; novo=True; notas={}; ac=col.get('ac',''); hs=set()
            for z in col['n']:
                if z['t'].isdigit():
                    mi=AF[z['k']]+int(z['t']); notas[z['k']]=(int(z['t']),g[1][mi]); ref.append((float(ini),mi,z['k']+1))
                    if z.get('h'): hs.add(z['k'])
            for z in list(soa):
                if z in notas or soa[z][1]<=ini: soa.pop(z,None)
            soa.update(notas)
        if not lr:
            for z in notas: notas[z]=(notas[z][0],max(notas[z][1],prox)); soa[z]=notas[z]
        ate=min(prox,max([v[1] for v in notas.values()],default=ini)); 
        if prox-ate<F(1,8): ate=prox
        for w,du in enumerate(parte(ate-ini)):
            ks=[]
            for z,(casa,e) in sorted(notas.items(),reverse=True):
                ef=' '.join((['h'] if z in hs and w==0 else [])+(['lr'] if lr or e>prox else []))
                ks.append(('-' if (w or not novo) else str(casa))+f'.{z+1}'+(f'{{{ef}}}' if ef else ''))
            m.append('('+' '.join(ks)+').'+du+(f' {{ch "{ac}"}}' if ac and w==0 and '{' not in du else ''))
            if ac and w==0 and '{' in du: m[-1]='('+' '.join(ks)+').'+du[:-1]+f' ch "{ac}"}}'
        m+=['r.'+du for du in parte(prox-ate)]
    pre='' if bi and (n,q)==bars[bi-1][2:] else f'\\ts ({n} {q}) '
    out.append(pre+' '.join(m)+' |')
open(f'{nome}.alphatex','w',encoding='utf8').write('\n'.join([f'\\title "{titulo}"',f'\\artist "{autor}"',f'\\tempo {round(tp[0][1])}','\\track "Violão"','\\staff{score tabs}','\\instrument 24','\\tuning (E4 B3 G3 D3 A2 E2)']+out)+'\n')
json.dump(ref,open(f'{nome}.json','w'))
print(nome,len(C),'compassos no PDF ->',len(bars),'com repetições;',len(ref),'notas; acordes',sum('ch' in l for l in out),'ligaduras',sum(l.count('{h') for l in out)); print('  sem nome de acorde nas colunas:',[(i+1,c['ac']) for i,cs in enumerate(C) for c in cs if c.get('ac')].__len__())
