"""Reconstrói a música de um PDF exportado pelo Guitar Pro 6 (partitura + tablatura, vetorial).
Uso: python pdf-gp6-para-tex.py entrada.pdf saida.alphatex ["Título"] ["Artista"]
Confere cada compasso (soma dos tempos) e cada nota (altura na tablatura x altura na partitura)."""
import re, sys
import pymupdf

AFIN = [64, 59, 55, 50, 45, 40]
TEMPOS = 3
GRAU = {0: 0, 2: 1, 4: 2, 5: 3, 7: 4, 9: 5, 11: 6}
problemas = []

def perto(a, b, t): return abs(a - b) <= t
def tam(r, w, h, t=0.25): return perto(r.width, w, t) and perto(r.height, h, t)

def ler_pagina(p):
    des = [(w['type'], w['rect'], ''.join(i[0] for i in w['items'])) for w in p.get_drawings()]
    # Pautas: linhas horizontais longas agrupadas por espaçamento (4,5 = partitura; ~6,75 = tablatura)
    ys = sorted({round(r.y0, 1) for t, r, _ in des if t == 's' and r.height < .1 and r.width > 40})
    grupos, atual = [], [ys[0]]
    for y in ys[1:]:
        if y - atual[-1] < 8: atual.append(y)
        else: grupos.append(atual); atual = [y]
    grupos.append(atual)
    pautas = [g for g in grupos if len(g) == 5]; tabs = [g for g in grupos if len(g) == 6]
    assert len(pautas) == len(tabs), [len(g) for g in grupos]
    chars = [c for b in p.get_text('rawdict')['blocks'] for l in b.get('lines', []) for s in l['spans'] for c in
             [dict(c=x['c'], x0=x['bbox'][0], x1=x['bbox'][2], y=(x['bbox'][1] + x['bbox'][3]) / 2, tam=s['size']) for x in s['chars']]]
    for pa, ta in zip(pautas, tabs):
        yield sistema(des, chars, pa, ta)

def sistema(des, chars, pa, ta):
    topo, base = pa[0] - 45, ta[0] - 8
    barras = sorted({round(r.x0, 1) for t, r, _ in des if t == 's' and r.width < .1 and r.height > 30 and perto(r.y0, ta[0], 1)})
    barras = [b for i, b in enumerate(barras) if i == 0 or b - barras[i - 1] > 8]  # barra dupla conta uma vez
    na = [(t, r, k) for t, r, k in des if topo < r.y0 < base]
    cabecas = [(r, True) for t, r, k in na if t == 'f' and k == 'cccc' and tam(r, 6.7, 5.2)] + \
              [(r, False) for t, r, k in na if t == 'f' and k == 'c' * 10 and tam(r, 6.6, 4.8)]
    losangos = [r for t, r, k in na if t == 'f' and 5 < r.width < 8 and 4 < r.height < 8 and k.startswith('l') and 'c' not in k]
    hastes = [r for t, r, k in na if t == 'f' and r.width < .6 and r.height > 12]
    pontos = [r for t, r, k in na if t == 'f' and tam(r, 2.6, 1.7, .15) and 'l' not in k]
    bandeiras = [r for t, r, k in na if t == 'f' and tam(r, 4.7, 9.9, .4)]
    traves = [r for t, r, k in na if t == 'f' and r.width > 8 and 1 < r.height < 12 and k.startswith(('l', 'q')) and 'c' not in k]
    arcos = [r for t, r, k in des if t == 'f' and 'c' in k and r.width > 6 and r.height < 5 and ta[0] - 12 < r.y0 < ta[5] and not tam(r, 6.7, 5.2) and not tam(r, 6.7, 4.9)]
    # números da tablatura
    pas = (ta[5] - ta[0]) / 5; tokens = []
    cs = sorted([c for c in chars if perto(c['tam'], 10.9, .2) and c['c'].strip() and ta[0] - 4 < c['y'] < ta[5] + 5], key=lambda c: (round((c['y'] - ta[0]) / pas), c['x0']))
    for c in cs:
        corda = round((c['y'] - ta[0]) / pas)
        u = tokens[-1] if tokens else None
        if u and u['corda'] == corda and c['x0'] - u['x1'] < 1.2: u['txt'] += c['c']; u['x1'] = c['x1']
        else: tokens.append(dict(corda=corda, txt=c['c'], x0=c['x0'], x1=c['x1']))
    for k in tokens:
        m = re.fullmatch(r'([(<]?)(\d+)[)>]?', k['txt'])
        if not m: problemas.append(f"número ilegível {k['txt']!r}"); continue
        k.update(casa=int(m[2]), ligada=m[1] == '(', harm=m[1] == '<', x=(k['x0'] + k['x1']) / 2, midi=AFIN[k['corda']] + int(m[2]))
    compassos = []
    for a, b in zip(barras, barras[1:]):
        dentro = lambda r: a - 1 < (r.x0 + r.x1) / 2 < b
        evs = {}
        for r, cheia in [c for c in cabecas if dentro(c[0])] + [(r, False) for r in losangos if dentro(r)]:
            yc = (r.y0 + r.y1) / 2
            sobe = [h for h in hastes if perto(h.x0, r.x1, 1) and h.y0 - 1.5 <= yc <= h.y1 + 1.5]
            desce = [h for h in hastes if perto(h.x0, r.x0, 1) and h.y0 - 1.5 <= yc <= h.y1 + 1.5]
            if not sobe and not desce: problemas.append(f'cabeça sem haste em x={r.x0:.0f}'); continue
            for h, voz in [(h, 0) for h in sobe[:1]] + [(h, 1) for h in desce[:1]]:
                ponta = h.y0 if voz == 0 else h.y1
                curta = any(perto(f.x0, h.x0, 1) and f.y0 - 2 <= ponta <= f.y1 + 2 for f in bandeiras) or \
                        any(t.x0 - 1 <= h.x0 <= t.x1 + 1 and t.y0 - 1 <= ponta <= t.y1 + 1 for t in traves)
                d = 2 if not cheia else .5 if curta else 1
                if any(0 < q.x0 - r.x1 < 5 and abs((q.y0 + q.y1) / 2 - yc) < 4 for q in pontos): d *= 1.5
                e = evs.setdefault((voz, round(h.x0, 1)), dict(voz=voz, dur=d, x=r.x0 + 3.3, ys=[]))
                e['ys'].append(yc)
                if e['dur'] != d: e['dur'] = max(e['dur'], d) if cheia == (e['dur'] < 2) else e['dur']; e.setdefault('misto', []).append(d)
        compassos.append(dict(evs=sorted(evs.values(), key=lambda e: e['x']), tab=[k for k in tokens if 'x' in k and a < k['x'] < b],
                              arcos=[r for r in arcos if a < r.x0 < b], pa=pa))
    return compassos

def altura(y, pa):  # posição na pauta -> grau diatônico (linha de cima = Fá5 escrito, violão soa 8ª abaixo)
    return round((pa[4] - y) / 2.25)  # 0 = Mi4 escrito

def tempos(n, c):
    """Dá o instante de cada evento, usando as vozes completas para situar as incompletas."""
    vozes = [[e for e in c['evs'] if e['voz'] == v] for v in (0, 1)]
    todos = c['evs']
    def corre(l):
        t = 0
        for e in l: e['t'] = t; t += e['dur']
        return t
    soma = [corre(v) for v in vozes]
    if all(s in (0, TEMPOS) for s in soma) and any(soma): return [v for v in vozes]
    # uma voz só, com hastes para os dois lados
    if len({round(e['x'] / 5) for e in todos}) == len(todos) and sum(e['dur'] for e in todos) == TEMPOS:
        corre(todos); return [todos, []]
    cheia = next((v for v, s in zip(vozes, soma) if s == TEMPOS), None)
    if cheia:
        for e in todos:
            if e in cheia: continue
            irmao = min(cheia, key=lambda q: abs(q['x'] - e['x']))
            if abs(irmao['x'] - e['x']) < 5: e['t'] = irmao['t']
        problemas.append(f'compasso {n}: voz incompleta, completada com pausa')
        return vozes
    if len(todos) == 1: problemas.append(f'compasso {n}: uma nota só, completada com pausa'); return vozes
    problemas.append(f'compasso {n}: SOMA {soma} ' + str([(e["voz"], e["dur"], round(e["x"])) for e in todos]))
    return vozes

DUR = {3: '2{d}', 2: '2', 1.5: '4{d}', 1: '4', .5: '8'}
def converter(pdf):
    d = pymupdf.open(pdf); comp = [c for p in d for s in ler_pagina(p) for c in s]
    linhas = [[], []]
    total = conferidas = 0
    for n, c in enumerate(comp, 1):
        if not c['evs'] and c['tab'] and all(k['harm'] for k in c['tab']):  # harmônicos: cabeça em losango
            c['evs'] = [dict(voz=0, dur=TEMPOS, x=c['tab'][0]['x'], t=0, notas=c['tab'])]
            problemas.append(f'compasso {n}: harmônicos, supus duração do compasso inteiro')
        else: tempos(n, c)
        restam = list(c['tab'])
        colunas = {}
        for e in c['evs']: colunas.setdefault(next((x for x in colunas if abs(x - e['x']) < 5), e['x']), []).append(e)
        for x, es in colunas.items():
            if 'notas' in es[0]: restam = []; continue
            ts = sorted([k for k in restam if abs(k['x'] - x) < 5.5], key=lambda k: -(k['midi']))
            restam = [k for k in restam if k not in ts]
            cab = sorted([(y, e) for e in es for y in e['ys']], key=lambda q: q[0])
            for e in es: e['notas'] = []
            if len(cab) != len(ts): problemas.append(f"compasso {n}: {len(cab)} cabeças x {len(ts)} números em x={x:.0f} {[k['txt'] for k in ts]}")
            for (y, e), k in zip(cab, ts):
                e['notas'].append(k); total += 1
                g = altura(y, c['pa'])
                # 0 -> Mi escrito 4 = soa Mi3 (52). Grau diatônico -> faixa de MIDI aceita (acidentes ±1)
                nat = 52 + [0, 1, 3, 5, 7, 8, 10][g % 7] + 12 * (g // 7)
                if abs(nat - k['midi']) <= 1: conferidas += 1
                else: problemas.append(f"compasso {n}: altura não bate, corda {k['corda']+1} casa {k['casa']} (pauta {nat}, tab {k['midi']})")
        if restam: problemas.append(f"compasso {n}: sobraram números {[k['txt'] for k in restam]}")
        for r in c['arcos']:  # ligaduras hammer-on/pull-off: da nota sob o início do arco para a do fim
            pares = [(a, b) for a in c['tab'] for b in c['tab'] if a['corda'] == b['corda'] and a['x'] < b['x'] and perto(a['x'], r.x0, 6) and perto(b['x'], r.x1, 6)]
            if len(pares) == 1: pares[0][0]['hp'] = True
            else: problemas.append(f'compasso {n}: arco sem par x={r.x0:.0f}-{r.x1:.0f}')
        uma = all('t' in e for e in c['evs'])
        for v in (0, 1):
            evs = sorted([e for e in c['evs'] if (e['voz'] == v)], key=lambda e: e.get('t', 0))
            if sum(e['dur'] for e in evs) != TEMPOS and sum(e['dur'] for e in c['evs']) == TEMPOS and len({e['t'] for e in c['evs']}) == len(c['evs']):
                evs = sorted(c['evs'], key=lambda e: e['t']) if v == 0 else []
            t, out = 0, []
            for e in evs:
                while e['t'] - t > 0: q = max(x for x in DUR if x <= e['t'] - t); out.append('r.' + DUR[q]); t += q
                ef = lambda k: ''.join(['h '] * bool(k.get('hp')) + ['nh '] * k['harm'] + ['pm '] * (n >= 82)).strip()
                nota = lambda k: ('-' if k['ligada'] else str(k['casa'])) + f".{k['corda']+1}" + (f'{{{ef(k)}}}' if ef(k) else '')
                out.append('(' + ' '.join(nota(k) for k in e['notas']) + ').' + DUR[e['dur']]); t += e['dur']
            while TEMPOS - t > 0 and evs: q = max(x for x in DUR if x <= TEMPOS - t); out.append('r.' + DUR[q]); t += q
            linhas[v].append(' '.join(out))
    print(len(comp), 'compassos;', total, 'notas;', conferidas, 'com altura conferida na partitura;', sum(len(c['tab']) for c in comp), 'números na tablatura')
    return comp, linhas

if __name__ == '__main__':
    comp, l = converter(sys.argv[1])
    for p in problemas: print(' !', p)
    meta = {1: '\\ts (3 4) \\tempo 150 ', 49: '\\ks eb ', 82: '\\tempo 130 '}
    s = [f'\\title "{sys.argv[3] if len(sys.argv) > 3 else "Sem título"}"', f'\\artist "{sys.argv[4] if len(sys.argv) > 4 else ""}"', '\\track "Violão"', '\\staff{score tabs}', '\\instrument 24', '\\tuning (E4 B3 G3 D3 A2 E2)', '\\voice']
    s += [meta.get(i, '') + (b or 'r.2{d}') + ' |' for i, b in enumerate(l[0], 1)] + ['\\voice'] + [(b or 'r.2{d}') + ' |' for b in l[1]]
    open(sys.argv[2], 'w', encoding='utf8', newline='\n').write('\n'.join(s) + '\n')
