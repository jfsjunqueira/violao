/* Mão esquerda: calcula a digitação da música aberta e mostra, no painel, a posição de agora e a próxima.
   A ideia central é a posição: um jeito de pôr a mão que serve para várias notas seguidas.
   Os números e os desenhos em cima da tablatura ficam em posicoes.js, e as aulas em aprender.js. */
const mao = {
  modo: 'numeros',      // 'nada', 'numeros' ou 'desenhos'
  pauta: null, faixa: null,
  momentos: [], posicoes: [], passagens: [], porTick: new Map(),
  fixos: new Map(),     // nota -> dedo escrito no arquivo ou escolhido pelo usuário
  meus: {},             // só os do usuário, como ficam gravados
  i: 0,                 // momento atual
};
const DEDOS = ['', 'indicador', 'médio', 'anelar', 'mínimo'];
const ordinal = (c) => c + 'ª corda';
const enumerar = (l) => (l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' e ' + l.at(-1));
const minuscula = (t) => t[0].toLowerCase() + t.slice(1);
const maiuscula = (t) => t[0].toUpperCase() + t.slice(1);

const usaDedo = (n) => n.casa > 0 && !n.harmonico;
const chaveNota = (g, n) => [mao.faixa.index, g.compasso, g.tick, n.corda].join(':');
const dedoDe = (g, n) => (usaDedo(n) && (mao.fixos.get(n.nota) || g.forma?.por[n.corda])) || 0;
const posicaoEm = (i) => mao.posicoes[mao.momentos[i]?.posicao];
const mostraDedos = () => mao.modo !== 'nada' || !!pratica.aula;

function lerMusica() {
  const faixa = api.tracks[0];
  const pauta = (faixa && temTab(faixa) && faixa.staves.find((s) => s.tuning.length)) || null;
  if (mao.pauta === pauta) return;
  Object.assign(mao, { faixa, pauta, i: 0, momentos: pauta ? momentosDaMao(pauta) : [], meus: { ...dadosDe(atual?.rel).dedos } });
  mao.passagens = passagensDaMusica(mao.momentos);
  mao.porTick = new Map(mao.momentos.map((g, i) => [g.tick, i]));
  calcularMao();
}
// Outro arquivo vai abrir
function esquecerMusica() {
  Object.assign(mao, { pauta: undefined, momentos: [], posicoes: [] });
  Object.assign(aula, { pauta: undefined, roteiro: [], etapa: null });
  document.querySelector('.camadaDedos')?.remove();
  apagarMarcas();
  desenharAula();
  mostrarMao();
}
function calcularMao() {
  mao.fixos = new Map();
  for (const g of mao.momentos) for (const n of g.novas) {
    const d = mao.meus[chaveNota(g, n)] || n.dedo;
    if (d && usaDedo(n)) mao.fixos.set(n.nota, d);
  }
  digitar(mao.momentos, { fixos: mao.fixos });
  mao.posicoes = posicoesDaMao(mao.momentos);
  prepararAula();
}
// Depois de cada desenho da tablatura
function atualizarMao() {
  lerMusica();
  desenharDedos();
  if (desenharPosicoes()) mostrarMao();
}

/* ---------- Em palavras ---------- */
const nomePosicao = (p) => (p.numero ? 'Posição ' + p.numero : 'Cordas soltas');
const pestanaDe = (p) => (p.pestana ? { casa: p.dedos[1].casa, de: p.pestana, ate: Math.min(...p.dedos[1].cordas) } : null);
const nomePestana = (p) => { const { de, ate } = pestanaDe(p); return de - ate < 3 ? 'meia pestana' : 'pestana'; };
const ondePosicao = (p) => (!p.numero ? '' : (p.pestana ? nomePestana(p) + ' na ' : '') + 'casa ' + p.lugar);

// Como sair da posição a e chegar na b, na ordem em que se faz
function explicarTroca(a, b) {
  if (!a?.numero) return `Comece com a mão na casa ${b.lugar}`;
  const ficam = [], deslizam = [], novos = [], frases = [];
  const mesmaPestana = a.pestana && b.pestana && a.dedos[1].casa === b.dedos[1].casa;
  for (let d = 1; d <= 4; d++) {
    const x = a.dedos[d], y = b.dedos[d];
    if (!y) continue;
    const mesmaCorda = x && [...y.cordas].some((c) => x.cordas.has(c));
    if (d === 1 && b.pestana) { if (mesmaPestana) ficam.push(d); }
    else if (mesmaCorda) (x.casa === y.casa ? ficam : deslizam).push(d);
    else novos.push(d);
  }
  if (ficam.length) frases.push(`mantenha ${ficam.length > 1 ? 'os dedos' : 'o dedo'} ${enumerar(ficam)}`);
  if (a.pestana && !b.pestana) frases.push('solte a pestana');
  if (Math.abs(a.lugar - b.lugar) > 1) frases.push(`leve a mão da casa ${a.lugar} para a ${b.lugar}`);
  if (deslizam.length) frases.push(`deslize o dedo ${deslizam[0]} pela ${ordinal([...b.dedos[deslizam[0]].cordas][0])} até a casa ${b.dedos[deslizam[0]].casa}`);
  if (b.pestana && !mesmaPestana) frases.push(`faça ${nomePestana(b)} na casa ${b.dedos[1].casa}`);
  if (novos.length === 1) frases.push(`ponha o dedo ${novos[0]} na ${enumerar([...b.dedos[novos[0]].cordas].map(ordinal))}, casa ${b.dedos[novos[0]].casa}`);
  else if (novos.length) frases.push(`ponha os dedos ${enumerar(novos)}`);
  return maiuscula(enumerar(frases) || 'mude os dedos como no desenho');
}

/* ---------- Painel ---------- */
/* O desenho de uma posição. soando: chaves "corda/casa" para destacar. certas: as já tocadas na aula.
   momento: se vier, os dedos dele podem ser trocados com um clique. */
function desenhoDaPosicao(p, { soando, certas, momento } = {}) {
  const estado = (corda, casa) => {
    const k = corda + '/' + casa;
    return soando?.has(k) ? 'agora' : certas?.has(k) ? 'certo' : soando ? 'resto' : 'posicao';
  };
  const pontos = [...p.soltas].map((corda) => ({ corda, casa: 0, estado: estado(corda, 0) }));
  for (const x of p.pontos) {
    const n = momento?.novas.find((y) => y.corda === x.corda && y.casa === x.casa && usaDedo(y));
    pontos.push({ ...x, estado: estado(x.corda, x.casa), acao: n && ((e) => trocarDedo(momento, n, e)) });
  }
  return {
    pontos, cordas: mao.pauta.tuning.length,
    janela: p.numero ? p.lugar : undefined,
    pestana: pestanaDe(p),
  };
}
const chavesDe = (novas) => new Set(novas.map((n) => n.corda + '/' + n.casa));

function figura(id, titulo, p, opcoes) {
  $(id).hidden = !p;
  if (!p) return;
  $(id).querySelector('figcaption').replaceChildren(titulo + ' ', el('b', { textContent: nomePosicao(p) }), ' ' + ondePosicao(p));
  $(id).querySelector('div').replaceChildren(desenharBraco(desenhoDaPosicao(p, opcoes)));
}
function mostrarMao() {
  const tem = mao.momentos.length > 0 && !$('vistaTab').hidden;
  if (tem) mao.i = Math.min(Math.max(0, mao.i), mao.momentos.length - 1);
  if (tem) marcarPosicaoAtual(mao.momentos[mao.i].posicao);
  const comDesenho = tem && (pratica.ativa ? mostraDedos() : mao.modo === 'numeros');
  $('painel').hidden = !comDesenho && !pratica.ativa;
  $('mMeio').hidden = pratica.ativa;
  if (!comDesenho) { figura('mAgora'); figura('mDepois'); return; }

  const passo = pratica.ativa && pratica.passos[pratica.i], g = mao.momentos[mao.i];
  const agora = passo?.posicao || posicaoEm(mao.i);
  const depois = passo?.posicao ? passo.depois : mao.posicoes[mao.posicoes.indexOf(agora) + 1];
  figura('mAgora', 'Agora:', agora, passo?.posicao
    ? (pratica.fim ? { soando: new Set(), certas: new Set([...(passo.certas || []), ...passo.soando]) } : { soando: passo.soando, certas: passo.certas })
    : { soando: chavesDe(g.novas), momento: tocando || pratica.ativa ? null : g });
  figura('mDepois', 'Depois:', depois);
  if (pratica.ativa) return;

  $('mPassos').hidden = tocando;
  $('mTexto').textContent = g.impossivel && !tocando
    ? 'Não achei uma digitação que alcance todas estas notas juntas. Experimente arpejar ou tirar uma delas.'
    : depois?.numero ? `Para a posição ${depois.numero}: ${minuscula(explicarTroca(agora, depois))}.` : depois ? 'Depois, só cordas soltas.' : 'Última posição da música.';
}
function irParaMomento(i, mover) {
  if (i === undefined || i < 0 || i >= mao.momentos.length || (i === mao.i && !mover)) return;
  mao.i = i;
  if (mover) api.tickPosition = api.tickCache?.getBeatStart(mao.momentos[i].beat) ?? mao.momentos[i].tick;
  mostrarMao();
}
const seguirBeat = (beat) => { if (!pratica.ativa && beat) irParaMomento(mao.porTick.get(beat.absolutePlaybackStart)); };

/* ---------- Dedos na tablatura ---------- */
function desenharDedos() {
  document.querySelector('.camadaDedos')?.remove();
  if (mao.modo === 'nada' || !mao.pauta || !api.boundsLookup) return;
  const camada = el('div', { className: 'camadaDedos' });
  camada.setAttribute('aria-hidden', 'true'); // pelo teclado, os dedos estão no painel
  camada.style.setProperty('--esc', api.settings.display.scale);
  for (const g of mao.momentos) for (const n of g.novas) {
    const d = dedoDe(g, n);
    if (!d) continue;
    // Com partitura a nota aparece duas vezes: a de baixo é a da tablatura
    const onde = (api.boundsLookup.findBeats(n.nota.beat) || []).flatMap((b) => (b.notes || []).filter((x) => x.note === n.nota))
      .map((x) => x.noteHeadBounds).reduce((a, b) => (!a || b.y > a.y ? b : a), null);
    if (!onde) continue;
    const meu = mao.meus[chaveNota(g, n)];
    const e = el('i', { textContent: d, className: meu || n.dedo ? 'escrito' : '' });
    e.title = `Dedo ${d} (${DEDOS[d]}), ${meu ? 'escolhido por você' : n.dedo ? 'escrito no arquivo' : 'sugestão'}. Clique para trocar.`;
    e.style.left = onde.x + onde.w + 'px';
    e.style.top = onde.y + 'px';
    e.onclick = () => trocarDedo(g, n, e);
    camada.append(e);
  }
  $('tab').append(camada);
}

/* ---------- Correções ---------- */
function trocarDedo(g, n, perto) {
  if (pratica.ativa) return;
  // A mesma passagem em outros compassos recebe o mesmo dedo
  const passagem = mao.passagens[mao.momentos.indexOf(g)];
  const iguais = mao.momentos.filter((x, k) => mao.passagens[k] === passagem).map((x) => [x, x.novas.find((y) => y.corda === n.corda)]);
  const aplicar = (d) => {
    for (const [x, y] of iguais) { if (d) mao.meus[chaveNota(x, y)] = d; else delete mao.meus[chaveNota(x, y)]; }
    calcularMao();
    atualizarMao();
    if (atual?.rel) tentar(() => mudarDados(atual.rel, { dedos: Object.keys(mao.meus).length ? { ...mao.meus } : null }));
    const outros = [...new Set(iguais.map(([x]) => x.compasso + 1))].filter((c) => c !== g.compasso + 1);
    if (d && g.forma && g.forma.por[n.corda] !== d) avisar(`Com o dedo ${d} aí, as outras notas deste momento não encaixam. Troque também o dedo delas.`);
    else if (outros.length) avisar(`Trocado também ${outros.length > 1 ? 'nos compassos' : 'no compasso'} ${enumerar(outros)}, onde a passagem se repete.`, true);
  };
  const agora = dedoDe(g, n), r = perto.getBoundingClientRect();
  const itens = [1, 2, 3, 4].map((d) => [`Dedo ${d} (${DEDOS[d]})` + (d === agora ? ' ✓' : ''), () => aplicar(d)]);
  if (mao.meus[chaveNota(g, n)]) itens.push([n.dedo ? 'Voltar ao dedo do arquivo' : 'Voltar à sugestão', () => aplicar(0)]);
  abrirMenu(r.left, r.bottom + 6, itens);
}

/* ---------- Controles ---------- */
function verMao(modo) {
  mao.modo = modo;
  pref('mao', modo);
  marcarModoDaMao();
  if (!score) return;
  usarPerfil(api.tracks[0]);
  api.render();
}
function marcarModoDaMao() {
  for (const b of $('verMao').children) b.setAttribute('aria-pressed', b.value === mao.modo);
}
for (const b of $('verMao').children) b.onclick = () => verMao(b.value);
$('mAnterior').onclick = () => irParaMomento(mao.i - 1, true);
$('mProximo').onclick = () => irParaMomento(mao.i + 1, true);
addEventListener('keydown', (e) => {
  if ((e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') || !teclaLivre(e) || e.target.matches?.('input[type=range]')) return;
  const passo = e.key === 'ArrowLeft' ? -1 : 1;
  if (pratica.ativa) $(passo < 0 ? 'pVoltar' : 'pPular').click();
  else if (!tocando && mao.momentos.length) irParaMomento(mao.i + passo, true);
  else return;
  e.preventDefault();
});
