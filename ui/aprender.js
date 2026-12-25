/* Aba Aprender: o roteiro de estudo da música aberta, as aulas e o que já foi aprendido. */
const aula = { pauta: null, roteiro: [], feito: {}, chaves: new Map(), etapa: null, abertos: new Set() };
const VOLTAS_TROCA = 3, VEL_INICIAL = 50;

const compassosDe = ({ de, ate }) => (de === ate ? `Compasso ${de + 1}` : `Compassos ${de + 1} a ${ate + 1}`);
const nomeEtapa = (e) => ({
  posicao: () => 'Posição ' + e.posicao.numero,
  troca: () => `Troca ${e.a.numero} → ${e.b.numero}`,
  notas: () => compassosDe(e) + ', nota por nota',
  junto: () => compassosDe(e) + ', com a música',
})[e.tipo]();
const feita = (e) => !!aula.feito[e.chave];
const sabePosicao = (p) => !!aula.feito[aula.chaves.get(p?.completa)];
const etapas = () => aula.roteiro.flatMap((t) => t.etapas);
const proximaEtapa = () => etapas().find((e) => e.essencial && !feita(e));

// Chamada sempre que as posições mudam: música nova ou dedo corrigido
function prepararAula() {
  if (aula.pauta !== mao.pauta) Object.assign(aula, { pauta: mao.pauta, feito: { ...dadosDe(atual?.rel).aprendido }, etapa: null, abertos: new Set() });
  const partes = mao.pauta ? score.masterBars.filter((m) => {
    const antes = m.previousMasterBar;
    return m.section || m.isRepeatStart || antes?.repeatCount > 0 || antes?.isDoubleBar;
  }) : [];
  aula.roteiro = mao.pauta ? montarRoteiro({ total: score.masterBars.length, marcas: new Set(partes.map((m) => m.index)) }, mao.momentos, mao.posicoes) : [];
  aula.chaves = new Map(etapas().filter((e) => e.tipo === 'posicao').map((e) => [e.posicao, e.chave]));
  desenharAula();
}

function marcar(e, sim) {
  if (sim) aula.feito[e.chave] = Date.now(); else delete aula.feito[e.chave];
  if (atual?.rel) tentar(() => mudarDados(atual.rel, { aprendido: Object.keys(aula.feito).length ? { ...aula.feito } : null }));
  marcarAprendidas();
  desenharAula();
}

/* ---------- As aulas ---------- */
function abrirEtapa(e) {
  aula.etapa = e;
  avisar('');
  if (e.tipo === 'junto') tocarJunto(e);
  else iniciarPratica({ passos: { posicao: passosDaPosicao, troca: passosDaTroca, notas: (x) => montarPassos(x.de, x.ate) }[e.tipo](e), aoFim: (r) => fimDaAula(e, r) });
  desenharAula();
}
// Corda por corda, da mais grave para a mais aguda, com a mão já montada
function passosDaPosicao({ posicao: p }) {
  const alvos = [...[...p.soltas].map((corda) => ({ corda, casa: 0 })), ...p.pontos].sort((a, b) => b.corda - a.corda || a.casa - b.casa);
  const passos = [], certas = new Set();
  for (const { corda, casa } of alvos) {
    // A nota da música que soa ali: primeiro dentro desta posição, depois em qualquer lugar
    const acha = (de, ate) => { for (let i = de; i <= ate; i++) for (const n of mao.momentos[i].novas) if (n.corda === corda && n.casa === casa && !n.harmonico) return [mao.momentos[i], n.nota]; return null; };
    const [g, nota] = acha(p.de, p.ate) || acha(0, mao.momentos.length - 1) || [];
    if (!nota) continue;
    const chave = corda + '/' + casa;
    passos.push({ tick: g.tick, beat: nota.beat, compasso: g.compasso + 1, notas: [nota], alturas: [nota.realValue], avulsa: true, posicao: p, soando: new Set([chave]), certas: new Set(certas) });
    certas.add(chave);
  }
  passos.forEach((x, i) => { x.onde = `Posição ${p.numero} · nota ${i + 1}/${passos.length}`; });
  if (passos.length) passos[0].dica = 'Monte a mão como no desenho e toque uma corda de cada vez';
  return passos;
}
// O fim de uma posição e o começo da outra, algumas vezes seguidas
function passosDaTroca({ a, b }) {
  const de = Math.max(a.de, a.ate - 2), ate = Math.min(b.ate, b.inicio + 2);
  const base = montarPassos(mao.momentos[de].compasso, mao.momentos[ate].compasso)
    .map((x) => ({ ...x, m: mao.porTick.get(x.tick) })).filter((x) => x.m >= de && x.m <= ate);
  const primeira = base.findIndex((x) => x.m > a.ate);
  return Array.from({ length: VOLTAS_TROCA }, (_, v) => base.map((x, k) => ({
    ...x,
    onde: `Troca ${a.numero} → ${b.numero} · volta ${v + 1}/${VOLTAS_TROCA}`,
    dica: k === 0 && v === 0 ? 'Devagar: pense no desenho seguinte antes de mover a mão' : k === primeira - 1 ? maiuscula(explicarTroca(a, b)) : '',
    posicao: x.m > a.ate ? b : a, depois: x.m > a.ate ? (v + 1 < VOLTAS_TROCA ? a : null) : b,
    soando: chavesDe(mao.momentos[x.m].novas), chegada: k === primeira,
  }))).flat();
}
// Repete o trecho com a música, começando devagar. A partir do segundo, emenda com o compasso anterior
function tocarJunto(e) {
  pararPratica();
  aula.etapa = e;
  $('de').value = Math.max(0, e.de - 1) + 1;
  $('ate').value = e.ate + 1;
  $('vel').value = VEL_INICIAL;
  for (const id of ['loop', 'acelerar', 'contagem']) $(id).checked = true;
  aplicarTrecho();
  aplicarOpcoes();
  guardarEstado();
  avisar(`Toque junto. Começa a ${VEL_INICIAL}% e acelera a cada repetição.`, true);
  api.play();
}
// O alphaTab chegou ao fim do trecho
function fimDaVolta() {
  const e = aula.etapa;
  if (e?.tipo !== 'junto' || +$('vel').value < 100 || +$('ate').value !== e.ate + 1) return;
  aula.etapa = null;
  marcar(e, true);
  avisar(`${compassosDe(e)} na velocidade normal. Muito bem!`, true);
}

function fimDaAula(e, { total, bons, tempos }) {
  const repetir = bons < total * 0.8; // aí só vale como aprendida se a pessoa disser que sim
  if (!repetir) marcar(e, true);
  const segundos = (ms) => (ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 }) + ' s';
  let texto = `${bons} de ${total} de primeira.`;
  if (e.tipo === 'troca' && tempos.length) {
    const naMusica = (mao.momentos[e.a.ate + 1].t - mao.momentos[e.a.ate].t) * 1000;
    texto += ` Você trocou em ${segundos(tempos.reduce((a, b) => a + b, 0) / tempos.length)}; na música são ${segundos(naMusica)}.`;
  }
  const proxima = etapas().find((x) => x.essencial && !feita(x) && x.chave !== e.chave);
  $('pOnde').textContent = nomeEtapa(e);
  $('pAlvo').textContent = repetir ? 'Quase lá!' : 'Muito bem!';
  recado(pratica.semMic ? '' : texto, repetir ? '' : 'certo');
  $('pProxima').textContent = !proxima ? 'Tocar a música' : repetir ? 'Já sei, seguir' : 'Próxima: ' + minuscula(nomeEtapa(proxima));
  $('pProxima').onclick = () => { marcar(e, true); if (proxima) abrirEtapa(proxima); else { limparTrecho(); api.stop(); api.play(); } };
  $('pDeNovo').onclick = () => abrirEtapa(e);
  $('pProxima').classList.toggle('principal', !repetir);
  $('pDeNovo').classList.toggle('principal', repetir);
  mostrarFimDaAula(true);
  $(repetir ? 'pDeNovo' : 'pProxima').focus();
}
function mostrarFimDaAula(sim) {
  $('pFim').hidden = !sim;
  $('pBotoes').hidden = sim;
}
function sairDaAula() {
  aula.etapa = null;
  desenharAula();
}

/* ---------- O roteiro na lateral ---------- */
function botaoFeito(e) {
  const b = el('button', { className: 'feito', textContent: feita(e) ? '✓' : '', title: feita(e) ? 'Marcar para estudar de novo' : 'Já sei' });
  b.setAttribute('aria-label', `${nomeEtapa(e)}: já sei`);
  b.setAttribute('aria-pressed', feita(e));
  b.onclick = () => marcar(e, !feita(e));
  return b;
}
function itemEtapa(e) {
  const ir = el('button', { className: 'ir', title: 'Treinar: ' + nomeEtapa(e) });
  ir.onclick = () => abrirEtapa(e);
  if (e.tipo === 'posicao') ir.append(el('b', { textContent: e.posicao.numero }), desenharBraco(desenhoDaPosicao(e.posicao), true));
  else if (e.tipo === 'troca') ir.append(`${e.a.numero} → ${e.b.numero}`, ...(e.essencial ? [el('small', { textContent: 'difícil' })] : []));
  else ir.append(e.tipo === 'notas' ? 'Nota por nota' : 'Com a música, acelerando');
  const item = el('div', { className: `etapa ${e.tipo}` }, ir, botaoFeito(e));
  item.classList.toggle('sabe', feita(e));
  if (aula.etapa?.chave === e.chave) item.setAttribute('aria-current', 'step');
  return item;
}
function blocoTrecho(t, aberto) {
  const essenciais = t.etapas.filter((e) => e.essencial), prontas = essenciais.filter(feita).length;
  const d = el('details', { open: aberto || aula.abertos.has(t.de) },
    el('summary', {}, el('span', { textContent: compassosDe(t) }),
      el('span', { className: 'conta', textContent: prontas === essenciais.length ? '✓' : `${prontas} de ${essenciais.length}` })));
  d.ontoggle = () => aula.abertos[d.open ? 'add' : 'delete'](t.de);
  for (const [titulo, tipos] of [['Posições', ['posicao']], ['Trocas', ['troca']], ['Música', ['notas', 'junto']]]) {
    const itens = t.etapas.filter((e) => tipos.includes(e.tipo));
    if (itens.length) d.append(el('h3', { textContent: titulo }), el('div', { className: 'etapas' }, ...itens.map(itemEtapa)));
  }
  return d;
}
function desenharAula() {
  const alvo = $('aprender'), rolagem = alvo.scrollTop;
  if (!aula.roteiro.length) {
    alvo.replaceChildren(el('p', { textContent: 'Abra uma tablatura de violão para ver o roteiro de estudo dela.' }));
    return;
  }
  const unicas = new Map(etapas().filter((e) => e.essencial).map((e) => [e.chave, e]));
  const prontas = [...unicas.values()].filter(feita).length, proxima = proximaEtapa();
  const continuar = el('button', { className: 'principal continuar', disabled: !proxima },
    el('b', { textContent: !proxima ? 'Roteiro completo!' : prontas ? 'Continuar' : 'Começar' }),
    ...(proxima ? [el('small', { textContent: nomeEtapa(proxima) })] : []));
  continuar.onclick = () => abrirEtapa(proxima);
  const barra = el('progress', { max: unicas.size, value: prontas });
  barra.setAttribute('aria-label', 'Progresso na música');
  const aqui = aula.etapa || proxima;
  alvo.replaceChildren(
    el('h2', { textContent: apresentar(atual).titulo }), barra,
    el('p', { textContent: `${prontas} de ${unicas.size} etapas, ${mao.posicoes.unicas} posições` }),
    continuar,
    ...aula.roteiro.map((t) => blocoTrecho(t, t.etapas.includes(aqui))));
  alvo.scrollTop = rolagem;
  if (aula.etapa) alvo.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest' });
}

function verAba(nome) {
  for (const [aba, painel] of [['abaMusicas', 'musicas'], ['abaAprender', 'aprender']]) {
    $(aba).setAttribute('aria-selected', painel === nome);
    $(painel).hidden = painel !== nome;
  }
  pref('aba', nome);
}
$('abaMusicas').onclick = () => verAba('musicas');
$('abaAprender').onclick = () => verAba('aprender');
