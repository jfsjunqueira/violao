/* As posições em cima da tablatura: um número (ou o desenho da mão) no ponto exato em que a mão muda. */
const MARCA = { numeros: { larg: 25, alto: 24 }, desenhos: { larg: 95, alto: 98 } };
const marcas = { botoes: [], atual: null, faixa: null, quebras: null, largura: 0 };

function medidas() {
  const m = MARCA[mao.modo], k = mao.modo === 'desenhos' ? Math.max(0.8, api.settings.display.scale / 1.1) : 1;
  return m ? { larg: m.larg * k, alto: m.alto * k } : { larg: 0, alto: 0 };
}
// Abre espaço acima de cada linha da tablatura
function espacoDasPosicoes() {
  const d = api.settings.display, { alto } = medidas();
  d.systemPaddingTop = d.firstSystemPaddingTop = 10 + alto / d.scale;
  d.stretchForce = mao.modo === 'desenhos' ? 1.25 : 1;
  api.settings.player.scrollOffsetY = -30 - alto; // a rolagem deixa a marca atual à vista
  juntarLinhas();
}

/* Põe as marcas de uma linha lado a lado, cada uma o mais perto possível do ponto da troca.
   Devolve a maior distância que sobrou, ou infinito se elas não cabem. */
function arrumarLinha(itens, larg, largura) {
  let limite = 0;
  for (const m of itens) { m.esq = Math.max(limite, m.x - larg / 2); limite = m.esq + larg; }
  limite = largura;
  for (const m of itens.toReversed()) { m.esq = Math.min(m.esq, limite - larg); limite = m.esq; }
  for (let volta = 0; volta < 3; volta++) itens.forEach((m, k) => {
    const min = k ? itens[k - 1].esq + larg : 0, max = (k + 1 < itens.length ? itens[k + 1].esq : largura) - larg;
    m.esq = Math.max(min, Math.min(max, m.x - larg / 2));
  });
  return itens.length * larg > largura ? Infinity : Math.max(...itens.map((m) => Math.abs(m.esq + larg / 2 - m.x)));
}
/* Quando os desenhos de uma linha não cabem lado a lado, ela é dividida em duas, deixando
   mais ou menos a mesma quantidade de cada lado. Devolve falso se nenhuma precisou. */
function dividirLinhas(linhas, larg, largura) {
  const novas = new Set();
  for (const [linha, itens] of linhas) {
    const de = linha.bars[0].index, ate = linha.bars.at(-1).index;
    if (de === ate || arrumarLinha(itens, larg, largura) <= larg * 1.15) continue;
    let melhor = null;
    for (let c = de + 1; c <= ate; c++) {
      const antes = itens.filter((m) => m.compasso < c).length;
      const pior = Math.max(antes, itens.length - antes) + Math.abs(c - de - (ate + 1 - c)) / 100;
      if (!melhor || pior < melhor.pior) melhor = { c, pior };
    }
    novas.add(melhor.c).add(ate + 1); // o resto da música continua quebrando onde já quebrava
  }
  if (!novas.size) return false;
  if (!marcas.quebras) Object.assign(marcas, { faixa: api.tracks[0], quebras: api.tracks[0].lineBreaks || new Set(), largura });
  marcas.faixa.lineBreaks = new Set([...(marcas.faixa.lineBreaks || []), ...novas]);
  return true;
}
// Desfaz as divisões: outra largura, outro tamanho ou outro modo pedem outras
function juntarLinhas() {
  if (!marcas.quebras) return;
  marcas.faixa.lineBreaks = marcas.quebras;
  Object.assign(marcas, { faixa: null, quebras: null });
}

function apagarMarcas() {
  document.querySelector('.camadaPosicoes')?.remove();
  $('balao').hidden = true;
  Object.assign(marcas, { botoes: [], atual: null });
}
// Devolve falso se pediu um novo desenho da tablatura, com outras quebras de linha
function desenharPosicoes() {
  apagarMarcas();
  if (mao.modo === 'nada' || !mao.pauta || !api.boundsLookup) return true;
  const desenhos = mao.modo === 'desenhos', { larg, alto } = medidas(), largura = $('tab').clientWidth;
  if (marcas.quebras && marcas.largura !== largura) { juntarLinhas(); api.render(); return false; }
  const linhas = new Map();
  mao.posicoes.forEach((p, i) => {
    const g = mao.momentos[p.inicio], b = p.numero && api.boundsLookup.findBeat(g.beat);
    if (!b) return;
    const linha = b.barBounds.masterBarBounds.staffSystemBounds;
    if (!linhas.has(linha)) linhas.set(linha, []);
    linhas.get(linha).push({ p, i, x: b.onNotesX, compasso: g.compasso });
  });
  if (desenhos && dividirLinhas(linhas, larg, largura)) { api.render(); return false; }

  const fios = svg('svg', { class: 'fios' }), camada = el('div', { className: 'camadaPosicoes' }, fios);
  for (const [linha, itens] of linhas) {
    const l = Math.min(larg, largura / itens.length); // um compasso sozinho com trocas demais: desenhos menores
    arrumarLinha(itens, l, largura);
    for (const m of itens) porMarca(m, linha.visualBounds, l);
  }
  function porMarca({ p, i, x, esq }, { y, h }, larg) {
    const base = y - 4;
    const b = el('button', { className: desenhos ? 'desenho' : 'numero' }, el('b', { textContent: p.numero }));
    b.setAttribute('aria-label', `${nomePosicao(p)}, ${ondePosicao(p)}`);
    b.tabIndex = -1; // são centenas: pelo teclado, as setas andam pela música
    Object.assign(b.style, { left: esq + 'px', top: base - alto + 'px' });
    if (desenhos) {
      Object.assign(b.style, { width: larg - 2 + 'px', height: alto - 4 + 'px' });
      b.append(desenharBraco(desenhoDaPosicao(p), true));
      fios.append(svg('path', { d: `M${esq + larg / 2} ${base - 5}L${x} ${y + 2}V${y + h}` }));
    }
    b.onclick = () => { if (!pratica.ativa) irParaMomento(p.inicio, true); };
    b.onmouseenter = () => mostrarBalao(p, i, b);
    b.onmouseleave = () => { $('balao').hidden = true; };
    camada.append(b);
    marcas.botoes[i] = b;
  }
  $('tab').append(camada);
  marcarAprendidas();
  return true;
}
function marcarAprendidas() {
  marcas.botoes.forEach((b, i) => b.classList.toggle('sabe', sabePosicao(mao.posicoes[i])));
}
function marcarPosicaoAtual(i) {
  while (i > 0 && !marcas.botoes[i]) i--;
  const b = marcas.botoes[i] || null;
  if (b === marcas.atual) return;
  marcas.atual?.classList.remove('atual');
  b?.classList.add('atual');
  if (marcas.atual && !tocando) b?.scrollIntoView({ block: 'nearest' }); // tocando, quem rola é o alphaTab
  marcas.atual = b;
}

/* ---------- Balão: a mão em tamanho grande ---------- */
function mostrarBalao(p, i, perto) {
  const compassos = [...new Set(mao.posicoes.filter((x) => x.numero === p.numero).map((x) => mao.momentos[x.inicio].compasso + 1))];
  const aqui = desenhoDaPosicao(p), usados = new Set(p.pontos.map((x) => x.chave));
  const falta = p.completa.pontos.filter((x) => !usados.has(x.chave)).map((x) => ({ ...x, estado: 'falta' }));
  const antes = mao.posicoes.slice(0, i).findLast((x) => x.numero);
  $('bNome').textContent = `${nomePosicao(p)}, ${ondePosicao(p)}`;
  $('bBraco').replaceChildren(desenharBraco({ ...aqui, pontos: [...falta, ...aqui.pontos], janela: p.completa.lugar }));
  $('bComo').textContent = (antes ? `Vindo da ${antes.numero}: ${minuscula(explicarTroca(antes, p))}` : explicarTroca(null, p)) + '.';
  $('bOnde').textContent = (compassos.length > 1 ? 'Aparece nos compassos ' + enumerar([...compassos.slice(0, 8), ...(compassos.length > 8 ? ['outros'] : [])]) : 'Só aparece aqui') + '.'
    + (falta.length ? ' Tracejados: dedos desta posição que aqui ficam livres.' : '');
  const b = $('balao'), r = perto.getBoundingClientRect();
  b.hidden = false;
  b.style.left = Math.max(8, Math.min(r.left + r.width / 2 - b.offsetWidth / 2, innerWidth - b.offsetWidth - 8)) + 'px';
  b.style.top = (r.bottom + 8 + b.offsetHeight < innerHeight ? r.bottom + 8 : Math.max(8, r.top - b.offsetHeight - 8)) + 'px';
}
