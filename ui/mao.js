/* Mão esquerda: mostra a digitação na tablatura e no painel, em cada modo do programa.
   Tocando: a posição da mão no trecho, sem piscar a cada nota. Parado ou praticando: passo a passo. */
const mao = { ligada: true, modo: 'numeros', momentos: [], porTick: new Map(), i: -1, faixa: null, fixos: new Map(), chips: new Map() };
const ordinal = (c) => c + 'ª corda';
const chaveDedo = (g, n) => [mao.faixa.index, g.compasso, g.tick, n.corda].join(':');
const mexe = (n) => n.casa > 0 && !n.harmonico;
const dedoDe = (g, n) => mao.fixos.get(n.nota) || g.forma?.por[n.corda] || 0;
const origemDe = (g, n) => (dadosDe(atual?.rel).dedos?.[chaveDedo(g, n)] || mao.meus?.[chaveDedo(g, n)] ? 'sua' : n.dedo ? 'arquivo' : 'sugestao');

// Onde a mão está para quem olha: a casa do indicador, ou onde ele cairia
const lugar = (f) => f.casa[1] || f.p;

function calcularMao() {
  const faixa = api.tracks[0];
  const pauta = faixa && temTab(faixa) && faixa.staves.find((s) => s.tuning.length);
  if (!pauta) { Object.assign(mao, { faixa: null, pauta: null, momentos: [], i: -1 }); return; }
  if (mao.pauta !== pauta) {
    Object.assign(mao, { faixa, pauta, momentos: momentosDaMao(pauta), i: 0, meus: { ...(dadosDe(atual?.rel).dedos || {}) } });
    mao.porTick = new Map(mao.momentos.map((g, i) => [g.tick, i]));
  }
  mao.fixos = new Map();
  for (const g of mao.momentos) for (const n of g.novas) {
    const d = mao.meus[chaveDedo(g, n)] || n.dedo;
    if (d && mexe(n)) mao.fixos.set(n.nota, d);
  }
  resolverMao(mao.momentos, { fixos: mao.fixos });
  mao.trechos = posicoesDaMao(mao.momentos);
}

/* ---------- Números na tablatura ---------- */
function desenharChips() {
  document.querySelector('.camadaDedos')?.remove();
  mao.chips = new Map();
  if (!mao.ligada || !mao.pauta || !api.boundsLookup) return;
  const camada = el('div', { className: 'camadaDedos' });
  camada.setAttribute('aria-hidden', 'true');
  camada.style.setProperty('--esc', api.settings.display.scale);
  for (const g of mao.momentos) for (const n of g.novas) {
    const d = mexe(n) && dedoDe(g, n);
    if (!d) continue;
    // Com partitura a nota aparece duas vezes: a de baixo é a da tablatura
    const nb = (api.boundsLookup.findBeats(n.nota.beat) || []).flatMap((b) => (b.notes || []).filter((x) => x.note === n.nota))
      .reduce((a, b) => (!a || b.noteHeadBounds.y > a.noteHeadBounds.y ? b : a), null);
    if (nb) {
      const c = el('i', { textContent: d, className: origemDe(g, n) });
      c.style.left = nb.noteHeadBounds.x + nb.noteHeadBounds.w + 'px';
      c.style.top = nb.noteHeadBounds.y + 'px';
      camada.append(c);
    }
  }
  $('tab').append(camada);
}

/* ---------- Braço ---------- */
const svg = (tag, attrs = {}, ...filhos) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...filhos); return e;
};
// Cordas deitadas e a 1ª em cima, igual à tablatura
function desenharBraco(alvo, pontos, { pestana, janela, clicar, mini } = {}) {
  const casas = pontos.filter((p) => p.casa > 0).map((p) => p.casa);
  let ini = Math.max(1, Math.min(janela || 99, ...casas));
  if (ini === 99) ini = 1;
  const nCasas = Math.max(mini ? 4 : 5, Math.max(0, ...casas) - ini + 1), nc = mao.pauta.tuning.length;
  const [X0, L, H, Y0, R] = mini ? [13, 18, 10, 8, 6] : [30, 48, 17, 12, 8.5];
  const larg = X0 + nCasas * L + 6, alt = Y0 + (nc - 1) * H + (mini ? 18 : 26);
  const y = (c) => Y0 + (c - 1) * H, x = (casa) => X0 + (casa - ini + 0.5) * L;
  const s = svg('svg', { viewBox: `0 0 ${larg} ${alt}`, width: larg, height: alt, role: mini ? 'img' : 'group', class: mini ? 'mini' : '' });
  for (let k = 0; k <= nCasas; k++) s.append(svg('line', { x1: X0 + k * L, x2: X0 + k * L, y1: y(1), y2: y(nc), class: k === 0 && ini === 1 ? 'pestanaBraco' : 'traste' }));
  for (let c = 1; c <= nc; c++) s.append(svg('line', { x1: X0, x2: X0 + nCasas * L, y1: y(c), y2: y(c), class: 'corda', 'stroke-width': 0.8 + c * 0.22 }));
  for (let k = 0; k < nCasas; k++) s.append(Object.assign(svg('text', { x: X0 + (k + 0.5) * L, y: alt - 3, class: 'numCasa' }), { textContent: ini + k }));
  if (pestana) s.append(svg('rect', { x: x(pestana.casa) - R - 1, width: 2 * R + 2, y: y(pestana.ate) - R, height: y(pestana.de) - y(pestana.ate) + 2 * R, rx: R + 1, class: 'pestana' }));
  for (const p of pontos) {
    if (!p.casa) { s.append(svg('circle', { cx: X0 - (mini ? 7 : 14), cy: y(p.corda), r: mini ? 2.8 : 4.5, class: 'solta ' + p.estado })); continue; }
    const g = svg('g', { class: `ponto ${p.estado} ${p.origem}`, transform: `translate(${x(p.casa)} ${y(p.corda)})` }, svg('circle', { r: R }),
      Object.assign(svg('text', { y: mini ? 3 : 4 }), { textContent: p.dedo || '?' }));
    if (clicar && p.n) {
      g.setAttribute('role', 'button'); g.setAttribute('tabindex', 0);
      g.setAttribute('aria-label', `${ordinal(p.corda)}, casa ${p.casa}, dedo ${p.dedo || 'indefinido'}. Trocar dedo`);
      g.append(Object.assign(svg('title'), { textContent: 'Clique para trocar o dedo' }));
      g.onclick = () => clicar(p, g);
      g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); clicar(p, g); } };
    }
    s.append(g);
  }
  alvo.replaceChildren(s);
}
const pestanaDe = (f) => (f?.pestana ? { casa: f.casa[1], de: f.pestana, ate: f.meia || 1 } : null);
function pontosDoMomento(g) {
  const ponto = (n, estado) => ({ g, n, corda: n.corda, casa: n.casa, dedo: dedoDe(g, n), origem: origemDe(g, n), estado });
  const novas = g.novas.map((n) => (n.harmonico ? { ...ponto(n, 'agora'), dedo: '◇', n: null } : ponto(n, 'agora')));
  const seguras = (g.forma?.mantem || []).map((n) => ({ ...ponto(n, 'presa'), n: null, dedo: g.forma.por[n.corda] }));
  return [...seguras, ...novas];
}
// A posição inteira. Com iAgora, destaca o que soa neste instante
function pontosDaPosicao(t, iAgora) {
  const g = mao.momentos[iAgora], soa = (corda, casa) => g?.novas.some((n) => n.corda === corda && n.casa === casa);
  const estado = (corda, casa) => (!g ? 'posicao' : soa(corda, casa) ? 'agora' : 'trecho');
  return [...[...t.soltas].map((corda) => ({ corda, casa: 0, estado: estado(corda, 0) })),
    ...t.pontos.map((p) => ({ ...p, origem: 'arquivo', estado: estado(p.corda, p.casa) }))];
}
const pestanaDaPosicao = (t) => (t.pestana ? { casa: t.dedos[1].casa, de: t.pestana, ate: Math.min(...t.dedos[1].cordas) } : null);

/* ---------- Posições na música ---------- */
const nomePosicao = (t) => (t.numero ? `Posição ${t.numero} · ${t.pestana ? 'pestana na' : 'mão na'} casa ${t.lugar}` : 'Cordas soltas');
// Espaço acima de cada linha da tablatura para os números ou para as fileiras de desenhos
const ALT_NUMERO = 24, ALT_DESENHO = 98, LARG_DESENHO = 95;
function espacoDasPosicoes() {
  const alto = mao.modo === 'nada' ? 0 : mao.modo === 'numeros' ? ALT_NUMERO : ALT_DESENHO * (mao.fileiras || 1);
  const d = api.settings.display, esc = d.scale;
  d.systemPaddingTop = d.firstSystemPaddingTop = 10 + alto / esc;
  d.stretchForce = mao.modo === 'desenhos' ? 1.25 : 1;
  api.settings.player.scrollOffsetY = -30 - alto; // a rolagem deixa o desenho atual à vista
}
/* Põe as marcas de uma linha lado a lado, o mais perto possível do ponto da troca.
   Se alguma ficaria longe demais, usa mais uma fileira. Devolve quantas usou. */
function arrumarLinha(itens, larg, largura, podeEmpilhar) {
  for (let n = 1; ; n++) {
    let pior = 0;
    for (let f = 0; f < n; f++) {
      const fila = itens.filter((_, k) => k % n === f);
      let fim = 0;
      for (const m of fila) { m.f = f; m.esq = Math.max(fim, m.x - larg / 2); fim = m.esq + larg; }
      let limite = largura;
      for (const m of fila.toReversed()) { m.esq = Math.min(m.esq, limite - larg); limite = m.esq; }
      // Divide o desvio entre os dois lados quando há folga à esquerda
      for (let volta = 0; volta < 3; volta++) fila.forEach((m, k) => {
        const antes = k ? fila[k - 1].esq + larg : 0, depois = k + 1 < fila.length ? fila[k + 1].esq - larg : largura - larg;
        m.esq = Math.max(antes, Math.min(depois, m.x - larg / 2));
      });
      for (const m of fila) pior = Math.max(pior, Math.abs(m.esq + larg / 2 - m.x));
      if (fila.length * larg > largura) pior = Infinity;
    }
    if (!podeEmpilhar || pior <= 110 || n >= 3) return n;
  }
}
// Devolve falso se precisou redesenhar a tablatura com mais espaço
function desenharPosicoes() {
  document.querySelector('.camadaPosicoes')?.remove();
  $('balao').hidden = true;
  mao.marcas = [];
  if (!mao.ligada || !mao.pauta || !api.boundsLookup) return true;
  const desenhos = mao.modo === 'desenhos', camada = el('div', { className: 'camadaPosicoes' }), largura = $('tab').clientWidth;
  const linhas = new Map();
  mao.trechos.forEach((t, i) => {
    if (!t.numero) return;
    const g = mao.momentos[t.inicio], b = api.boundsLookup.findBeat(g.beat);
    if (!b) return;
    const linha = b.barBounds.masterBarBounds.staffSystemBounds;
    if (!linhas.has(linha)) linhas.set(linha, []);
    linhas.get(linha).push({ t, i, x: b.onNotesX });
  });
  let fileiras = 1;
  for (const itens of linhas.values()) fileiras = Math.max(fileiras, arrumarLinha(itens, desenhos ? LARG_DESENHO : 25, largura, desenhos));
  if (desenhos && fileiras !== (mao.fileiras || 1)) { mao.fileiras = fileiras; espacoDasPosicoes(); api.updateSettings(); api.render(); return false; }
  const larg = desenhos ? LARG_DESENHO : 25, fios = svg('svg', { class: 'fios' });
  camada.append(fios);
  for (const [linha, itens] of linhas) for (const m of itens) {
    const { t } = m, topoPauta = linha.visualBounds.y - 4;
    const b = el('button', { className: desenhos ? 'desenho' : 'numero' });
    b.append(el('b', { textContent: t.numero }));
    b.setAttribute('aria-label', nomePosicao(t));
    b.tabIndex = -1; // são centenas: pelo teclado, as setas andam pela música
    b.style.left = m.esq + 'px';
    const alto = desenhos ? ALT_DESENHO : ALT_NUMERO;
    b.style.top = topoPauta - alto * (m.f + 1) + 'px';
    if (desenhos) {
      const d = el('span'); b.append(d);
      desenharBraco(d, pontosDaPosicao(t), { pestana: pestanaDaPosicao(t), janela: t.lugar, mini: true });
      const meio = m.esq + larg / 2, base = topoPauta - alto * m.f - 5;
      fios.append(svg('path', { d: `M${meio} ${base}L${m.x} ${linha.visualBounds.y + 2}V${linha.visualBounds.y + linha.visualBounds.h}` }));
    }
    b.onclick = () => { irParaMomento(t.inicio, true); };
    b.onmouseenter = () => mostrarBalao(t, b);
    b.onmouseleave = () => { $('balao').hidden = true; };
    camada.append(b);
    mao.marcas[m.i] = b;
  }
  $('tab').append(camada);
  return true;
}
function mostrarBalao(t, perto) {
  const outros = [...new Set(mao.trechos.filter((x) => x.numero === t.numero).map((x) => mao.momentos[x.de].compasso + 1))];
  const falta = t.completa.pontos.filter((p) => !t.chaves.has(`${p.dedo}@${p.corda}/${p.casa}`)).map((p) => ({ ...p, origem: '', estado: 'falta' }));
  desenharBraco($('bBraco'), [...falta, ...pontosDaPosicao(t)], { pestana: pestanaDaPosicao(t), janela: t.completa.lugar });
  $('bNome').textContent = nomePosicao(t);
  $('bOnde').textContent = (outros.length > 1 ? 'Compassos ' + juntarFrases(outros.slice(0, 8).map(String)) + (outros.length > 8 ? '…' : '') : 'Só no compasso ' + outros[0])
    + (falta.length ? '. Tracejado: dedos desta posição que não são usados aqui.' : '');
  const b = $('balao'), r = perto.getBoundingClientRect();
  b.hidden = false;
  b.style.left = Math.max(8, Math.min(r.left + r.width / 2 - b.offsetWidth / 2, innerWidth - b.offsetWidth - 8)) + 'px';
  b.style.top = (r.bottom + 8 + b.offsetHeight < innerHeight ? r.bottom + 8 : r.top - b.offsetHeight - 8) + 'px';
}
function marcarPosicaoAtual(i) {
  const antes = document.querySelector('.camadaPosicoes .atual');
  while (i > 0 && !mao.marcas?.[i]) i--;
  const b = mao.marcas?.[i];
  if (b === antes) return;
  antes?.classList.remove('atual');
  b?.classList.add('atual');
  if (!tocando) b?.scrollIntoView({ block: 'nearest' }); // tocando, quem rola é o alphaTab
}

/* ---------- Em palavras ---------- */
const juntarFrases = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l.at(-1));
function explicarTroca(a, b) {
  if (!b) return '';
  if (!a) return `Comece com a mão na casa ${lugar(b)}`;
  const frases = [], ficam = [], deslizam = [], novos = [];
  for (let d = 1; d <= 4; d++) if (a.casa[d] && b.casa[d] && a.corda[d] === b.corda[d]) (a.casa[d] === b.casa[d] ? ficam : deslizam).push(d);
  for (let d = 1; d <= 4; d++) if (b.casa[d] && !ficam.includes(d) && !deslizam.includes(d) && !(d === 1 && b.pestana)) novos.push(d);
  const salto = Math.abs(lugar(a) - lugar(b)) > 1;
  if (salto) frases.push(`leve a mão da casa ${lugar(a)} para a ${lugar(b)}`);
  if (deslizam.length) { const d = deslizam[0]; frases.push(`deslize o dedo ${d} na ${ordinal(b.corda[d])} até a casa ${b.casa[d]}`); }
  if (ficam.length) frases.push(`mantenha ${ficam.length > 1 ? 'os dedos' : 'o dedo'} ${juntarFrases(ficam)}`);
  if (b.pestana && !(a.pestana && a.casa[1] === b.casa[1])) frases.push(`faça pestana na casa ${b.casa[1]}`);
  else if (a.pestana && !b.pestana) frases.push('solte a pestana');
  if (novos.length === 1) frases.push(`ponha o dedo ${novos[0]} na ${ordinal(b.corda[novos[0]])}, casa ${b.casa[novos[0]]}`);
  else if (novos.length) frases.push(`ponha os dedos ${juntarFrases(novos)}`);
  if (!frases.length) frases.push('sem mudança');
  const t = juntarFrases(frases);
  return t[0].toUpperCase() + t.slice(1);
}
const proximoCom = (i) => { let k = i + 1; while (k < mao.momentos.length && !mao.momentos[k].forma) k++; return mao.momentos[k]; };
const formaEm = (i) => { while (i >= 0 && !mao.momentos[i].forma) i--; return mao.momentos[i]?.forma || null; };

/* ---------- Painel ---------- */
function mostrarMao() {
  const serve = mao.ligada && mao.momentos.length > 0 && !$('vistaTab').hidden;
  $('mao').hidden = !serve || mao.modo === 'desenhos';
  if (!serve) return;
  const g = mao.momentos[mao.i = Math.min(Math.max(0, mao.i), mao.momentos.length - 1)];
  marcarPosicaoAtual(g.trecho);
  if ($('mao').hidden) return;
  const porTrecho = tocando && !pratica.ativa;
  $('mao').classList.toggle('tocando', porTrecho);
  $('mPassos').hidden = $('mLegenda').hidden = tocando || pratica.ativa;
  let texto, onde;
  if (porTrecho) {
    const t = mao.trechos[g.trecho], u = mao.trechos[g.trecho + 1];
    desenharBraco($('mAgora'), pontosDaPosicao(t, mao.i), { pestana: pestanaDaPosicao(t), janela: t.lugar });
    if (u) desenharBraco($('mDepois'), pontosDaPosicao(u), { pestana: pestanaDaPosicao(u), janela: u.lugar }); else $('mDepois').replaceChildren();
    onde = nomePosicao(t);
    texto = !u ? 'Última posição' : `Depois: posição ${u.numero}` + (Math.abs(u.lugar - t.lugar) < 2 ? ', sem sair do lugar' : `, na casa ${u.lugar}`);
  } else {
    const seg = proximoCom(mao.i), aqui = formaEm(mao.i);
    desenharBraco($('mAgora'), pontosDoMomento(g), { pestana: pestanaDe(g.forma), janela: aqui ? lugar(aqui) : seg && lugar(seg.forma), clicar: trocarDedo });
    if (seg) desenharBraco($('mDepois'), pontosDoMomento(seg), { pestana: pestanaDe(seg.forma), janela: lugar(seg.forma) }); else $('mDepois').replaceChildren();
    onde = `Compasso ${g.compasso + 1}` + (mao.trechos[g.trecho].numero ? ` · posição ${mao.trechos[g.trecho].numero}` : '') + (aqui ? `, casa ${lugar(aqui)}` : '');
    texto = g.impossivel ? 'Não achei uma digitação que alcance todas estas notas juntas. Experimente arpejar ou tirar uma delas.'
      : seg ? 'Depois: ' + explicarTroca(aqui, seg.forma).replace(/^./, (c) => c.toLowerCase()) : 'Última nota';
  }
  $('mOnde').textContent = onde;
  $('mTexto').textContent = texto;
  $('mDepoisBloco').hidden = !$('mDepois').firstChild;
}
function irParaMomento(i, mover) {
  if (i === undefined || i < 0 || i >= mao.momentos.length) return;
  if (i === mao.i && !mover) return;
  mao.i = i;
  if (mover) api.tickPosition = api.tickCache?.getBeatStart(mao.momentos[i].beat) ?? mao.momentos[i].tick;
  mostrarMao();
}
const seguirBeat = (beat) => { if (!pratica.ativa && beat) irParaMomento(mao.porTick.get(beat.absolutePlaybackStart)); };
function atualizarMao() { calcularMao(); desenharChips(); if (desenharPosicoes()) mostrarMao(); }

/* ---------- Correções ---------- */
function trocarDedo(p, onde) {
  const r = onde.getBoundingClientRect(), k = chaveDedo(p.g, p.n);
  const aplicar = async (d) => {
    if (d) mao.meus[k] = d; else delete mao.meus[k];
    atualizarMao();
    if (d && p.g.forma && p.g.forma.por[p.n.corda] !== d) avisar(`Com o dedo ${d} aí, as outras notas deste momento não encaixam. Troque também o dedo delas.`); else avisar('');
    if (atual?.rel) bib.dados[atual.rel] = await disco.dadosMusica(atual.rel, { dedos: Object.keys(mao.meus).length ? { ...mao.meus } : null });
  };
  const itens = [1, 2, 3, 4].map((d) => [(d === p.dedo ? '✓ ' : '') + `Dedo ${d} (${['indicador', 'médio', 'anelar', 'mínimo'][d - 1]})`, () => aplicar(d)]);
  if (mao.meus[k]) itens.push([p.n.dedo ? 'Voltar ao dedo do arquivo' : 'Voltar à sugestão', () => aplicar(0)]);
  abrirMenu(r.left, r.bottom + 6, itens);
}

/* ---------- Trocas difíceis ---------- */
function trocasDificeis() {
  const porCompasso = new Map();
  for (let i = 1; i < mao.momentos.length; i++) {
    const g = mao.momentos[i], a = formaEm(i - 1);
    if (!g.forma || !a) continue;
    const quem = { i, custo: g.aperto, texto: explicarTroca(a, g.forma), c: g.compasso, de: mao.momentos[i - 1].compasso };
    if (!porCompasso.has(g.compasso) || porCompasso.get(g.compasso).custo < quem.custo) porCompasso.set(g.compasso, quem);
  }
  const vistos = new Set(); // trechos repetidos aparecem uma vez só
  return [...porCompasso.values()].sort((a, b) => b.custo - a.custo).filter((t) => !vistos.has(t.texto) && vistos.add(t.texto)).slice(0, 5).sort((a, b) => a.i - b.i);
}
function treinarTroca(t) {
  $('de').value = t.de + 1; $('ate').value = t.c + 1;
  aplicarTrecho();
  $('loop').checked = true;
  aplicarOpcoes(); guardarEstado();
  irParaMomento(t.i - 1, true);
}

$('mAnterior').onclick = () => irParaMomento(mao.i - 1, true);
$('mProximo').onclick = () => irParaMomento(mao.i + 1, true);
$('mDificeis').onclick = () => {
  const r = $('mDificeis').getBoundingClientRect();
  abrirMenu(r.left, r.top - 200, trocasDificeis().map((t) => [`Compasso ${t.c + 1}: ${t.texto.replace(/^./, (c) => c.toLowerCase())}`, () => treinarTroca(t)]));
};
$('verMao').onchange = () => {
  mao.modo = $('verMao').value;
  mao.ligada = mao.modo !== 'nada';
  pref('mao', mao.modo);
  mao.fileiras = 1;
  usarPerfil(api.tracks[0]);
  api.render();
};
addEventListener('keydown', (e) => {
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !mao.ligada || !mao.momentos.length || tocando || pratica.ativa || !teclaLivre(e) || e.target.matches?.('input[type=range]')) return;
  e.preventDefault();
  irParaMomento(mao.i + (e.key === 'ArrowLeft' ? -1 : 1), true);
});
