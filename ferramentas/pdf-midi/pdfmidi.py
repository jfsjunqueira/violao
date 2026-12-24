import sys,os,re,difflib,pymupdf
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from midi import ler
AF=[64,59,55,50,45,40]
def tab(pdf,tamfonte=8.8):
    comp=[]
    for p in pymupdf.open(pdf):
        ds=[(w['type'],w['rect']) for w in p.get_drawings()]
        hs=sorted({round(r.y0,1) for t,r in ds if r.height<.6 and r.width>25})
        g=[]
        for y in hs:
            if g and y-g[-1][-1]<1: continue
            if g and y-g[-1][-1]<8: g[-1].append(y)
            else: g.append([y])
        tabs=[x for x in g if len(x)==6 and all(b-a>6 for a,b in zip(x,x[1:]))]
        ch=[dict(c=c['c'],x0=c['bbox'][0],x1=c['bbox'][2],y=(c['bbox'][1]+c['bbox'][3])/2) for b in p.get_text('rawdict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] if abs(s['size']-tamfonte)<.15 and 'Arial' in s['font'] for c in s['chars'] if c['c'].strip()]
        ac=[dict(t=s['text'].strip(),x=s['bbox'][0],y=s['bbox'][1]) for b in p.get_text('dict')['blocks'] for l in b.get('lines',[]) for s in l['spans'] if abs(s['size']-8)<.15 and 'Arial' in s['font'] and s['text'].strip()]
        arcs=[w['rect'] for w in p.get_drawings() if w['type']=='f' and any(i[0]=='c' for i in w['items']) and w['rect'].width>8 and w['rect'].height<7]
        for ta in tabs:
            pas=(ta[5]-ta[0])/5
            bs=sorted({round(r.x0,1) for t,r in ds if r.width<.6 and r.height>pas*4.5 and abs(r.y0-ta[0])<1.5 and abs(r.y1-ta[5])<1.5})
            bs=[b for i,b in enumerate(bs) if i==0 or b-bs[i-1]>8]
            tk=[]
            for c in sorted([c for c in ch if ta[0]-4<c['y']<ta[5]+4],key=lambda c:(round((c['y']-ta[0])/pas),c['x0'])):
                k=round((c['y']-ta[0])/pas)
                if tk and tk[-1]['k']==k and c['x0']-tk[-1]['x1']<.9: tk[-1]['t']+=c['c']; tk[-1]['x1']=c['x1']
                else: tk.append(dict(k=k,t=c['c'],x0=c['x0'],x1=c['x1']))
            for a,b in zip(bs,bs[1:]):
                cols=[]
                for q in sorted([q for q in tk if a-1<(q['x0']+q['x1'])/2<b],key=lambda q:q['x0']+q['x1']):
                    x=(q['x0']+q['x1'])/2
                    if cols and x-cols[-1]['x']<4: cols[-1]['n'].append(q)
                    else: cols.append(dict(x=x,n=[q]))
                for q in ac:
                    if a-1<q['x']<b and 0<ta[0]-q['y']<175 and not any(0<o[0]-q['y']<ta[0]-q['y'] for o in tabs) and cols: min(cols,key=lambda c:abs(c['x']-q['x']-4))['ac']=q['t']
                for u,v in zip(cols,cols[1:]):
                    for m in u['n']:
                        for n in v['n']:
                            if m['k']==n['k'] and m['t']!=n['t'] and any(abs(z.x0-u['x'])<6 and abs(z.x1-v['x'])<6 and abs(z.y1-(ta[0]+pas*m['k']))<8 for z in arcs): m['h']=1
                comp.append(cols)
    return comp
def grupos(mid):
    d,n,t,c=ler(mid); g={}
    for a,m,f,*_ in n: g.setdefault(round(a/d*24)/24,{})[m]=f/d
    return sorted(g.items()),t,c,d
if __name__=='__main__':
    for nome in sys.argv[1:]:
        C=tab(f'pdfs/{nome}.pdf'); G,t,c,d=grupos(f'mid/{nome}.mid')
        ruins=[q['t'] for cs in C for col in cs for q in col['n'] if not re.fullmatch(r'\(?\d+\)?|<\d+>|x',q['t'])]
        A=[]
        for i,cs in enumerate(C):
            for col in cs:
                s=tuple(sorted(AF[q['k']]+int(q['t']) for q in col['n'] if q['t'].isdigit()))
                if s: A.append((i,s))
        B=[tuple(sorted(x[1])) for x in G]
        sm=difflib.SequenceMatcher(None,[a[1] for a in A],B,autojunk=False)
        print('\n',nome,'compassos',len(C),'colunas',len(A),'grupos midi',len(B),'iguais',sum(m.size for m in sm.get_matching_blocks()),'ilegiveis',ruins[:12])
        for op,a,b,x,y in sm.get_opcodes():
            if op!='equal': print('  ',op,[(q[0]+1,q[1]) for q in A[a:b]][:5],b-a,'| midi',[(G[k][0],B[k]) for k in range(x,min(y,x+5))],y-x)
