/* Modo prática: a música só avança quando o microfone ouve as notas certas. */
const pratica = { ativa: false };
const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const nomeNota = (m) => NOMES[((m % 12) + 12) % 12];

function montarPassos() {
  const de = (parseInt($('de').value, 10) || 1) - 1;
  const ate = (parseInt($('ate').value, 10) || score.masterBars.length) - 1;
  const grupos = new Map(); // notas de vozes diferentes que soam juntas formam um passo só
  for (const staff of api.tracks[0].staves) {
    for (const bar of staff.bars.slice(de, ate + 1)) for (const voz of bar.voices) for (const beat of voz.beats) {
      if (beat.graceType !== 0) continue; // apojaturas são rápidas demais para cobrar
      const notas = beat.notes.filter((n) => !n.isTieDestination);
      if (!notas.length) continue;
      const k = beat.absolutePlaybackStart;
      if (!grupos.has(k)) grupos.set(k, { tick: k, beat, compasso: bar.index + 1, notas: [] });
      grupos.get(k).notas.push(...notas);
    }
  }
  return [...grupos.values()].sort((a, b) => a.tick - b.tick).map((g) => {
    const vivas = g.notas.filter((n) => !n.isDead);
    return {
      ...g,
      alturas: [...new Set(vivas.map((n) => n.realValue))].sort((a, b) => a - b),
      soAtaque: !vivas.length,
      ligado: vivas.length > 0 && vivas.every((n) => n.isHammerPullDestination || n.slideOrigin),
    };
  });
}

function dedoEmTexto(n) {
  const g = mao.ligada && mao.momentos[mao.porTick.get(n.beat.absolutePlaybackStart)];
  const x = g && g.novas.find((y) => y.nota === n), d = x && mexe(x) && dedoDe(g, x);
  return d ? ', dedo ' + d : '';
}
function descrever(notas) {
  return [...notas].sort((a, b) => a.string - b.string).map((n) => {
    const total = n.beat.voice.bar.staff.tuning.length;
    if (!total) return nomeNota(n.realValue);
    const corda = total - n.string + 1;
    return corda + 'ª corda ' + (n.isDead ? 'abafada' : n.fret === 0 ? 'solta' : 'casa ' + n.fret + dedoEmTexto(n));
  }).join('  +  ');
}
function recado(txt, tipo = '') { $('pRecado').textContent = txt; $('pRecado').className = tipo; }

const pedirFluxo = (id) => navigator.mediaDevices.getUserMedia({
  // Os filtros feitos para voz destroem o som do violão
  audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, ...(id ? { deviceId: { exact: id } } : {}) },
});
// O mesmo microfone vale para a prática e para o afinador
async function listarMics(fluxo) {
  const mics = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'audioinput');
  const atualId = fluxo.getAudioTracks()[0].getSettings().deviceId;
  for (const s of ['pMic', 'aMic']) $(s).replaceChildren(...mics.map((d, i) => new Option(d.label || 'Microfone ' + (i + 1), d.deviceId, false, d.deviceId === atualId)));
}
const erroMicrofone = (e) => (e.name === 'NotFoundError' || e.name === 'OverconstrainedError'
  ? 'Nenhum microfone encontrado.'
  : 'Não consegui usar o microfone. Veja em Configurações do Windows > Privacidade > Microfone se os aplicativos da área de trabalho têm permissão.');

async function abrirMicrofone(id) {
  fecharMicrofone();
  const fluxo = await pedirFluxo(id);
  if (!pratica.ativa) { fluxo.getTracks().forEach((t) => t.stop()); return; }
  const ctx = new AudioContext({ sampleRate: 48000 });
  const an = ctx.createAnalyser();
  an.fftSize = JANELA;
  ctx.createMediaStreamSource(fluxo).connect(an);
  Object.assign(pratica, { fluxo, ctx, an, buf: new Float32Array(JANELA), ouvido: new Ouvido(ctx.sampleRate) });
  pratica.ouvido.ignorarAte(performance.now() + 600); // estalo do microfone ligando
  fluxo.getAudioTracks()[0].onended = () => { if (pratica.fluxo === fluxo) { pararPratica(); avisar('O microfone foi desconectado.'); } };
  await listarMics(fluxo);
  if (!pratica.ativa) return fecharMicrofone();
  pratica.relogio = setInterval(ouvir, 30);
}
function fecharMicrofone() {
  clearInterval(pratica.relogio);
  pratica.fluxo?.getTracks().forEach((t) => t.stop());
  pratica.ctx?.close();
  pratica.fluxo = pratica.ctx = pratica.ouvido = null;
}

async function iniciarPratica() {
  if (!score || pratica.ativa) return;
  if (api.tracks[0].isPercussion) return avisar('O modo prática não funciona com percussão.');
  const passos = montarPassos();
  if (!passos.length) return avisar('Não há notas para praticar neste trecho.');
  avisar('');
  api.pause();
  Object.assign(pratica, { ativa: true, passos, i: 0, erros: 0, errouEste: false, ultimoAvanco: performance.now() });
  $('pratica').hidden = false;
  $('praticar').textContent = 'Sair da prática';
  document.body.classList.add('praticando');
  recado('Abrindo o microfone…');
  try {
    await abrirMicrofone($('pMic').value);
  } catch (e) {
    console.warn(e);
    pararPratica();
    return avisar(erroMicrofone(e));
  }
  if (pratica.ativa) irPara(0);
}
function pararPratica() {
  if (!pratica.ativa) return;
  pratica.ativa = false;
  fecharMicrofone();
  $('pratica').hidden = true;
  $('praticar').textContent = 'Praticar';
  document.body.classList.remove('praticando');
  mostrarMao();
}
function irPara(i) {
  const p = pratica.passos[i];
  pratica.i = i;
  pratica.errouEste = false;
  pratica.ouvido?.definir(p.alturas, p, performance.now());
  api.tickPosition = api.tickCache?.getBeatStart(p.beat) ?? p.tick;
  $('pAlvo').textContent = descrever(p.notas);
  irParaMomento(mao.porTick.get(p.tick));
  mostrarMao();
  $('pOnde').textContent = 'Compasso ' + p.compasso + ' · ' + (i + 1) + ' de ' + pratica.passos.length;
  recado('Sua vez');
}
function avancar(acertou) {
  pratica.ultimoAvanco = performance.now();
  if (!acertou || pratica.errouEste) pratica.erros++;
  if (pratica.i + 1 < pratica.passos.length) {
    irPara(pratica.i + 1);
    if (acertou) recado('Certo! Próxima', 'certo');
    return;
  }
  const total = pratica.passos.length, bons = total - pratica.erros;
  pratica.erros = 0;
  irPara(0);
  recado('Fim! ' + bons + ' de ' + total + ' de primeira. ' + ($('loop').checked ? 'De novo:' : 'Toque para recomeçar.'), 'certo');
}
function ouvir() {
  const { an, buf, ouvido } = pratica;
  if (!ouvido) return;
  an.getFloatTimeDomainData(buf);
  const r = ouvido.processar(buf, performance.now());
  $('pNivel').value = Math.min(1, Math.max(0, (Math.log10(ouvido.nivel + 1e-6) + 4) / 3));
  if (!r) return;
  if (r.tipo === 'acerto') return avancar(true);
  pratica.errouEste = true;
  const notas = pratica.passos[pratica.i].notas.filter((n) => r.faltou.includes(n.realValue));
  recado(!notas.length ? 'Quase, toque de novo'
    : (r.ouviu === null ? '' : 'Ouvi ' + nomeNota(r.ouviu) + (r.ouviu <= r.faltou[0] - 12 ? ' mais grave' : '') + '. ') + 'Faltou: ' + descrever(notas), 'errado');
}

$('praticar').onclick = () => (pratica.ativa ? pararPratica() : iniciarPratica());
$('pPular').onclick = () => avancar(false);
$('pVoltar').onclick = () => irPara(Math.max(0, pratica.i - 1));
$('pOuvir').onclick = () => {
  pratica.ouvido?.ignorarAte(performance.now() + 2500); // não deixa o próprio programa "acertar" pela caixa de som
  api.playBeat(pratica.passos[pratica.i].beat);
};
$('pMic').onchange = async () => {
  try { await abrirMicrofone($('pMic').value); if (pratica.ativa) irPara(pratica.i); }
  catch { pararPratica(); avisar('Não consegui usar este microfone.'); }
};
