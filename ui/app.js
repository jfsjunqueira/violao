const $ = (id) => document.getElementById(id);
const VISTAS = ['vazio', 'vistaTab', 'vistaPdf', 'vistaTexto', 'vistaAudio'];
const EXT_TAB = /\.(gp|gp3|gp4|gp5|gpx|musicxml|mxl|xml|cap|capx|alphatex)$/i;

let api = null;
let score = null;
let atual = null;       // { caminho, nome, tipo }
let urlBlob = null;
let textoSujo = false;
let pedido = 0;         // evita que um arquivo lento sobrescreva outro aberto depois

let timerAviso = null;
// bom: um recado, que some sozinho. Um problema fica na tela até a próxima ação
function avisar(msg, bom = false) {
  clearTimeout(timerAviso);
  $('aviso').textContent = msg;
  $('aviso').hidden = !msg;
  $('aviso').classList.toggle('bom', bom);
  if (msg && bom) timerAviso = setTimeout(() => avisar(''), 5000);
}
function mostrar(vista) {
  pararPratica();
  for (const v of VISTAS) $(v).hidden = v !== vista;
  $('controles').hidden = vista !== 'vistaTab';
  $('painelFaixas').hidden = vista !== 'vistaTab';
  $('controlesTexto').hidden = vista !== 'vistaTexto';
  esquecerMusica();
}
const mmss = (ms) => {
  const s = Math.max(0, Math.floor(ms / 1000));
  return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0');
};

/* ---------- Tablatura ---------- */
function criarApi() {
  api = new alphaTab.AlphaTabApi($('tab'), {
    core: { fontDirectory: '/alphatab/font/', includeNoteBounds: true },
    display: { staveProfile: $('perfil').value, scale: $('zoom').value / 100, resources: { barNumberColor: '#8a7d70' } },
    player: {
      playerMode: 'EnabledSynthesizer',
      soundFont: '/alphatab/soundfont/sonivox.sf2',
      scrollElement: $('vistaTab'),
      scrollOffsetY: -30,
    },
  });
  api.scoreLoaded.on((s) => {
    score = s;
    const ap = apresentarAtual(s);
    $('titulo').textContent = ap.titulo;
    $('sub').textContent = [ap.artista, s.masterBars.length + (s.masterBars.length === 1 ? ' compasso' : ' compassos'), Math.round(s.tempo) + ' bpm'].filter(Boolean).join(' · ');
    for (const id of ['de', 'ate']) { $(id).max = s.masterBars.length; $(id).value = ''; }
    mostrarNivel(ap.dif);
    desenharFaixas();
  });
  // Violão gravado de verdade no lugar do sintetizado. A última fonte carregada tem prioridade.
  api.soundFontLoaded.on(async () => {
    if (somDoViolao) return;
    somDoViolao = 'carregando';
    try {
      const nylon = new Uint8Array(await (await fetch('sons/violao.sf2')).arrayBuffer());
      api.loadSoundFont(comoInstrumento(nylon, 24), true); // o arquivo se declara piano (0); 24 = violão de nylon
      api.loadSoundFont(comoInstrumento(nylon, 25), true); // 25 = violão de aço, padrão de muitos arquivos
    } catch (e) { console.warn('Som do violão indisponível', e); }
  });
  api.playerReady.on(() => { $('tocar').disabled = $('praticar').disabled = false; $('tocar').textContent = 'Tocar'; });
  api.playerStateChanged.on((e) => { tocando = e.state === 1; $('tocar').textContent = e.state === 1 ? 'Pausar' : 'Tocar'; mostrarMao(); });
  api.playedBeatChanged.on(seguirBeat);
  api.beatMouseDown.on(seguirBeat);
  api.playerPositionChanged.on((e) => { $('tempo').textContent = mmss(e.currentTime) + ' / ' + mmss(e.endTime); });
  api.playerFinished.on(() => {
    fimDaVolta();
    if (!$('loop').checked || !$('acelerar').checked || +$('vel').value >= 100) return;
    $('vel').value = Math.min(100, +$('vel').value + 5);
    aplicarOpcoes();
    guardarEstado();
  });
  // O trecho salvo só pode ser marcado depois que a tablatura foi desenhada e o som preparado
  api.postRenderFinished.on(() => { carga.desenho = true; atualizarMao(); restaurarTrecho(); });
  api.midiLoaded.on(() => { carga.som = true; restaurarTrecho(); });
  // Trecho escolhido arrastando o mouse na tablatura
  api.playbackRangeHighlightChanged.on((e) => {
    $('de').value = e.startBeat ? e.startBeat.voice.bar.index + 1 : '';
    $('ate').value = e.endBeat ? e.endBeat.voice.bar.index + 1 : '';
    guardarEstado();
  });
  api.error.on((e) => {
    console.error(e);
    if (!score) mostrar('vazio');
    avisar('Não consegui abrir este arquivo: ' + (e.message || e));
  });
}

let somDoViolao = null;
// Copia um SF2 de um instrumento só, trocando o número dele (cabeçalho 'phdr': nome de 20 bytes, depois o número)
function comoInstrumento(sf2, numero) {
  const c = sf2.slice();
  for (let i = c.length - 8; i > 0; i--) {
    if (c[i] === 0x70 && c[i + 1] === 0x68 && c[i + 2] === 0x64 && c[i + 3] === 0x72) { c[i + 8 + 20] = numero; c[i + 8 + 21] = 0; return c; }
  }
  throw new Error('SF2 sem phdr');
}

function abrirTab(bytes) {
  mostrar('vistaTab');
  carga = {};
  if (!api) criarApi();
  score = null;
  let nova;
  try { nova = alphaTab.importer.ScoreLoader.loadScoreFromBytes(bytes, api.settings); }
  catch (e) {
    console.warn(e);
    mostrar('vazio');
    throw new Error('ele está danificado ou o formato não é compatível.');
  }
  api.stop();
  limparTrecho();
  const i = Math.max(0, nova.tracks.findIndex(temTab));
  usarPerfil(nova.tracks[i]);
  const d = dadosDe(atual.rel);
  carga = { trecho: d.de ? [d.de, d.ate] : null };
  $('vel').value = d.vel || 100;
  api.renderScore(nova, [i]);
  aplicarOpcoes();
}
let tocando = false;
let carga = {}; // { desenho, som, trecho, pronta }
function restaurarTrecho() {
  if (carga.pronta || !carga.desenho || !carga.som) return;
  const t = carga.trecho;
  if (t && score) { $('de').value = t[0]; $('ate').value = t[1]; aplicarTrecho(); }
  carga.pronta = true;
}
const temTab = (t) => !t.isPercussion && t.staves.some((s) => s.showTablature && s.tuning.length > 0);
// Piano, bateria etc. não têm tablatura: nesses casos só dá para mostrar a partitura.
function usarPerfil(faixa) {
  const p = temTab(faixa) ? $('perfil').value : 'Score';
  api.settings.display.staveProfile = alphaTab.StaveProfile[p];
  $('perfil').disabled = p === 'Score';
  espacoDasPosicoes();
  api.updateSettings();
}
function aplicarOpcoes() {
  api.playbackSpeed = $('vel').value / 100;
  api.isLooping = $('loop').checked;
  api.metronomeVolume = $('metro').checked ? 1 : 0;
  api.countInVolume = $('contagem').checked ? 1 : 0;
  api.masterVolume = $('volume').value / 100;
  $('velTxt').textContent = $('vel').value + '%';
}

function desenharFaixas() {
  $('painelFaixas').hidden = score.tracks.length < 2;
  $('faixas').replaceChildren(...score.tracks.map((t, i) => {
    const linha = document.createElement('div');
    linha.className = 'faixa';
    const botao = (txt, dica, ligado, acao) => {
      const b = document.createElement('button');
      b.textContent = txt; b.title = dica;
      b.setAttribute('aria-pressed', ligado);
      b.onclick = () => acao(b);
      return b;
    };
    const alternar = (f) => (b) => {
      const v = b.getAttribute('aria-pressed') !== 'true';
      b.setAttribute('aria-pressed', v);
      f([t], v);
    };
    const nome = botao(t.name || 'Faixa ' + (i + 1), 'Mostrar esta tablatura', t === api.tracks[0], (b) => {
      document.querySelectorAll('.faixa button:first-child').forEach((x) => x.setAttribute('aria-pressed', x === b));
      limparTrecho();
      usarPerfil(t);
      api.renderTracks([t]);
    });
    linha.append(nome,
      botao('Mudo', 'Silenciar', t.playbackInfo.isMute, alternar((ts, v) => api.changeTrackMute(ts, v))),
      botao('Solo', 'Ouvir só este', t.playbackInfo.isSolo, alternar((ts, v) => api.changeTrackSolo(ts, v))));
    return linha;
  }));
}

function limparTrecho() {
  pararPratica();
  const nota = api?.tracks?.[0]?.staves[0].bars[0].voices[0].beats[0];
  if (nota) {
    // clearPlaybackRangeHighlight() só apaga o desenho e a seleção volta no próximo render.
    // Aplicar uma seleção de início e fim iguais é o que faz o alphaTab esquecê-la.
    api.highlightPlaybackRange(nota, nota);
    api.applyPlaybackRangeFromHighlight();
    api.playbackRange = null;
  }
  $('de').value = $('ate').value = '';
}
function aplicarTrecho() {
  pararPratica();
  if (!score) return;
  const total = score.masterBars.length;
  let de = parseInt($('de').value, 10);
  let ate = parseInt($('ate').value, 10);
  if (!de && !ate) return limparTrecho();
  de = Math.min(total, Math.max(1, de || 1));
  ate = Math.min(total, Math.max(de, ate || total));
  const bars = api.tracks[0].staves[0].bars;
  const b1 = bars[de - 1].voices[0].beats;
  const b2 = bars[ate - 1].voices[0].beats;
  const fim = b2[b2.length - 1];
  if (b1[0] === fim) { // compasso com uma nota só: não dá para destacar, mas dá para repetir
    limparTrecho();
    const mb = score.masterBars[de - 1];
    const inicio = api.tickCache.getMasterBarStart(mb);
    api.playbackRange = { startTick: inicio, endTick: inicio + mb.calculateDuration() };
  } else {
    api.highlightPlaybackRange(b1[0], fim);
    api.applyPlaybackRangeFromHighlight();
  }
  $('de').value = de; $('ate').value = ate;
  irParaMomento(mao.momentos.findIndex((g) => g.compasso >= de - 1));
}

/* ---------- Abrir qualquer arquivo ---------- */
let bytesAtuais = null;
async function abrir(arq, bytesProntos) {
  if (textoSujo && !confirm('Descartar as alterações não salvas no texto?')) return;
  const meu = ++pedido;
  avisar('');
  try {
    const bytes = new Uint8Array(bytesProntos || await disco.ler(arq.caminho));
    if (meu !== pedido) return;
    textoSujo = false;
    if (api) api.pause();
    $('audio').pause();
    if (urlBlob) { URL.revokeObjectURL(urlBlob); urlBlob = null; }
    fecharEstudo();
    atual = arq;
    bytesAtuais = arq.rel ? null : bytes.slice();
    $('guardar').hidden = !!arq.rel;
    mostrarNivel(null);
    $('titulo').textContent = arq.nome;
    $('sub').textContent = '';
    if (arq.tipo === 'tab') abrirTab(bytes);
    else if (arq.tipo === 'pdf') {
      urlBlob = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      $('vistaPdf').src = urlBlob;
      mostrar('vistaPdf');
    } else if (arq.tipo === 'audio') {
      urlBlob = URL.createObjectURL(new Blob([bytes]));
      $('audio').src = urlBlob;
      mostrar('vistaAudio');
    } else {
      let t;
      try { t = new TextDecoder('utf-8', { fatal: true }).decode(bytes); }
      catch { t = new TextDecoder('windows-1252').decode(bytes); }
      $('texto').value = t;
      $('estadoTexto').textContent = '';
      $('salvar').disabled = !arq.caminho;
      mostrar('vistaTexto');
    }
    marcarAtual();
    abrirEstudo();
  } catch (e) {
    avisar('Não consegui abrir este arquivo: ' + e.message);
  }
}

/* ---------- Eventos ---------- */
$('abrir').onclick = async () => { const a = await disco.abrirDialogo(); if (a) abrir(a); };
$('tocar').onclick = () => api.playPause();
$('parar').onclick = () => { pararPratica(); api.stop(); };
for (const id of ['vel', 'loop', 'metro', 'contagem', 'volume']) $(id).oninput = () => { aplicarOpcoes(); guardarEstado(); };
$('acelerar').onchange = () => { if ($('acelerar').checked) { $('loop').checked = true; aplicarOpcoes(); } };
$('de').onchange = $('ate').onchange = () => { aplicarTrecho(); guardarEstado(); };
$('limpar').onclick = () => { limparTrecho(); guardarEstado(); };
$('perfil').onchange = $('zoom').onchange = () => {
  api.settings.display.scale = $('zoom').value / 100;
  usarPerfil(api.tracks[0]);
  api.render();
};
async function salvarTexto() {
  if (!atual || atual.tipo !== 'texto' || !atual.caminho) return;
  try {
    await disco.salvarTexto(atual.caminho, $('texto').value);
    textoSujo = false;
    $('estadoTexto').textContent = 'Salvo';
  } catch (e) { avisar('Não consegui salvar: ' + e.message); }
}
$('salvar').onclick = salvarTexto;
$('texto').oninput = () => { textoSujo = true; $('estadoTexto').textContent = 'Alterações não salvas'; };

// Atalhos só valem com a tablatura aberta e sem ninguém digitando
const teclaLivre = (e) => !$('vistaTab').hidden && !$('dialogo').open && !$('afinador').open && $('menu').hidden &&
  !e.target.closest?.('textarea, select, input:not([type=checkbox]):not([type=range]), #lateral, #pFim');
addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key.toLowerCase() === 'b') { e.preventDefault(); alternarLateral(); }
  if (e.ctrlKey && e.key.toLowerCase() === 't') { e.preventDefault(); abrirAfinador(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'f') { e.preventDefault(); alternarLateral(true); $('busca').select(); }
  if ((e.key === '-' || e.key === '+' || e.key === '=') && !e.ctrlKey && teclaLivre(e)) {
    e.preventDefault();
    $('vel').value = +$('vel').value + (e.key === '-' ? -5 : 5);
    aplicarOpcoes(); guardarEstado();
  }
  if (e.ctrlKey && e.key.toLowerCase() === 's') { e.preventDefault(); salvarTexto(); }
  if (e.ctrlKey && e.key.toLowerCase() === 'o') { e.preventDefault(); $('abrir').click(); }
  if (e.code === 'Space' && teclaLivre(e) && !$('tocar').disabled) {
    e.preventDefault();
    if (!e.repeat) (pratica.fim ? document.querySelector('#pFim .principal') : $(pratica.ativa ? 'pOuvir' : 'tocar')).click();
  }
  if (e.key === 'Escape' && pratica.ativa && teclaLivre(e)) pararPratica();
});
// Impede que o espaço também acione o botão que estiver com foco
addEventListener('keyup', (e) => { if (e.code === 'Space' && teclaLivre(e)) e.preventDefault(); });

const temArquivo = (e) => e.dataTransfer.types.includes('Files');
addEventListener('dragover', (e) => { if (!temArquivo(e)) return; e.preventDefault(); document.body.classList.add('solta'); });
addEventListener('dragleave', (e) => { if (!e.relatedTarget) document.body.classList.remove('solta'); });
addEventListener('drop', async (e) => {
  if (!temArquivo(e)) return;
  e.preventDefault();
  document.body.classList.remove('solta');
  const f = e.dataTransfer.files[0];
  if (!f) return;
  const n = f.name;
  const tipo = EXT_TAB.test(n) ? 'tab' : /\.pdf$/i.test(n) ? 'pdf' : /\.txt$/i.test(n) ? 'texto' : /\.(mp3|wav|ogg|m4a|flac)$/i.test(n) ? 'audio' : null;
  if (!tipo) return avisar('Formato não reconhecido: ' + n);
  abrir({ nome: n, tipo }, await f.arrayBuffer());
});

// Só depois que pratica.js (carregado em seguida) também estiver pronto
addEventListener('DOMContentLoaded', () => {
  disco.aoAbrir((a) => abrir(a));
  iniciarExplorador();
});
