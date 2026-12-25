/* Modo prática: só avança quando o microfone ouve as notas certas. Serve para a música (Praticar)
   e para as aulas de aprender.js, que trazem os próprios passos. */
const pratica = { ativa: false, aula: null, passos: [], i: 0 };
const NOMES = ['Dó', 'Dó#', 'Ré', 'Ré#', 'Mi', 'Fá', 'Fá#', 'Sol', 'Sol#', 'Lá', 'Lá#', 'Si'];
const nomeNota = (m) => NOMES[((m % 12) + 12) % 12];

// Um passo por instante em que alguma nota começa, do compasso `de` ao `ate` (a partir de 0)
function montarPassos(de, ate) {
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
const passosDoTrecho = () => montarPassos((parseInt($('de').value, 10) || 1) - 1, (parseInt($('ate').value, 10) || score.masterBars.length) - 1);

function dedoDaNota(n) {
  const g = mostraDedos() && mao.momentos[mao.porTick.get(n.beat.absolutePlaybackStart)];
  const x = g && g.novas.find((y) => y.nota === n);
  return x ? dedoDe(g, x) : 0;
}
// "2ª corda casa 3, dedo 2", da mais grave para a mais aguda
function descrever(notas) {
  return [...notas].sort((a, b) => a.string - b.string).map((n) => {
    const total = n.beat.voice.bar.staff.tuning.length;
    if (!total) return nomeNota(n.realValue);
    const dedo = dedoDaNota(n);
    return (total - n.string + 1) + 'ª corda ' + (n.isDead ? 'abafada' : n.fret === 0 ? 'solta' : 'casa ' + n.fret + (dedo ? ', dedo ' + dedo : ''));
  }).join('  +  ');
}
function recado(txt, tipo = '') { $('pRecado').textContent = txt; $('pRecado').className = tipo; }

/* ---------- Microfone ---------- */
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
  const vez = pratica.vez = {};
  const fluxo = await pedirFluxo(id);
  if (!pratica.ativa || pratica.vez !== vez) { fluxo.getTracks().forEach((t) => t.stop()); return; }
  const ctx = new AudioContext({ sampleRate: 48000 });
  const an = ctx.createAnalyser();
  an.fftSize = JANELA;
  ctx.createMediaStreamSource(fluxo).connect(an);
  Object.assign(pratica, { fluxo, ctx, an, buf: new Float32Array(JANELA), ouvido: new Ouvido(ctx.sampleRate) });
  pratica.ouvido.ignorarAte(performance.now() + 600); // estalo do microfone ligando
  fluxo.getAudioTracks()[0].onended = () => { if (pratica.fluxo === fluxo) { pararPratica(); avisar('O microfone foi desconectado.'); } };
  await listarMics(fluxo);
  if (pratica.fluxo !== fluxo) return;
  pratica.relogio = setInterval(ouvir, 30);
}
function fecharMicrofone() {
  clearInterval(pratica.relogio);
  pratica.fluxo?.getTracks().forEach((t) => t.stop());
  pratica.ctx?.close();
  pratica.fluxo = pratica.ctx = pratica.ouvido = null;
}

/* ---------- Passo a passo ---------- */
/* aula: { passos, aoFim }. Cada passo pode trazer `onde` (texto), `posicao` e `depois` (desenhos), `soando` e
   `certas` (o que destacar neles) e `chegada` (mede o tempo desde o passo anterior). */
async function iniciarPratica(aula = null) {
  if (!score) return;
  if (api.tracks[0].isPercussion) return avisar('O modo prática não funciona com percussão.');
  const passos = aula ? aula.passos : passosDoTrecho();
  if (!passos.length) return avisar('Não há notas para praticar neste trecho.');
  avisar('');
  api.pause();
  Object.assign(pratica, { ativa: true, aula, passos, i: 0, erros: 0, errouEste: false, fim: false, tempos: [], ultimoAvanco: performance.now() });
  $('pratica').hidden = false;
  document.body.classList.add('praticando');
  mostrarFimDaAula(false);
  if (!pratica.ouvido && !pratica.semMic) {
    irPara(0);
    recado('Abrindo o microfone…');
    try { await abrirMicrofone($('pMic').value); }
    catch (e) {
      console.warn(e);
      if (!pratica.ativa) return;
      pratica.semMic = true; // dá para estudar assim mesmo, passando os passos à mão
      avisar(erroMicrofone(e) + ' Dá para seguir sem ele, passando as notas à mão.');
    }
    if (!pratica.ativa) return;
  }
  $('pMic').hidden = $('pNivel').hidden = !!pratica.semMic;
  $('pPular').textContent = pratica.semMic ? 'Próxima' : 'Pular';
  irPara(pratica.i);
}
function pararPratica() {
  if (!pratica.ativa) return;
  Object.assign(pratica, { ativa: false, aula: null, semMic: false, fim: false });
  fecharMicrofone();
  const tick = api.tickPosition; // encerra a nota avulsa de "Ouvir", se houver, sem sair do lugar
  api.stop();
  api.tickPosition = tick;
  $('pratica').hidden = true;
  document.body.classList.remove('praticando');
  sairDaAula();
  mostrarMao();
}
function irPara(i) {
  const p = pratica.passos[i];
  Object.assign(pratica, { i, errouEste: false });
  pratica.ouvido?.definir(p.alturas, p, performance.now());
  api.tickPosition = api.tickCache?.getBeatStart(p.beat) ?? p.tick;
  mao.i = mao.porTick.get(p.tick) ?? mao.i;
  mostrarMao();
  $('pAlvo').textContent = descrever(p.notas);
  $('pOnde').textContent = p.onde || `Compasso ${p.compasso} · ${i + 1}/${pratica.passos.length}`;
  recado(p.dica || (pratica.semMic ? 'Toque e aperte Próxima (ou a seta para a direita)' : 'Sua vez'));
}
function avancar(acertou) {
  if (pratica.fim) return;
  avisar('');
  const agora = performance.now(), { passos, i, aula } = pratica;
  if (passos[i].chegada && acertou) pratica.tempos.push(agora - pratica.ultimoAvanco);
  pratica.ultimoAvanco = agora;
  if (!pratica.semMic && (!acertou || pratica.errouEste)) pratica.erros++;
  if (i + 1 < passos.length) {
    irPara(i + 1);
    if (acertou) recado(passos[i + 1].dica || 'Certo! Próxima', 'certo');
    return;
  }
  const total = passos.length, bons = total - pratica.erros;
  if (aula) {
    pratica.fim = true;
    mostrarMao();
    return aula.aoFim({ total, bons, tempos: pratica.tempos });
  }
  pratica.erros = 0;
  irPara(0);
  recado(`Fim! ${bons} de ${total} de primeira. De novo:`, 'certo');
}
function ouvir() {
  const { an, buf, ouvido } = pratica;
  if (!ouvido) return;
  an.getFloatTimeDomainData(buf);
  const r = ouvido.processar(buf, performance.now());
  $('pNivel').value = Math.min(1, Math.max(0, (Math.log10(ouvido.nivel + 1e-6) + 4) / 3));
  if (!r || pratica.fim) return;
  if (r.tipo === 'acerto') return avancar(true);
  pratica.errouEste = true;
  const notas = pratica.passos[pratica.i].notas.filter((n) => r.faltou.includes(n.realValue));
  recado(!notas.length ? 'Quase, toque de novo'
    : (r.ouviu === null ? '' : 'Ouvi ' + nomeNota(r.ouviu) + (r.ouviu <= r.faltou[0] - 12 ? ' mais grave' : '') + '. ') + 'Faltou: ' + descrever(notas), 'errado');
}

$('praticar').onclick = () => iniciarPratica();
$('pSair').onclick = $('pFimSair').onclick = pararPratica;
$('pPular').onclick = () => avancar(false);
$('pVoltar').onclick = () => { if (!pratica.fim) irPara(Math.max(0, pratica.i - 1)); };
$('pOuvir').onclick = () => {
  const p = pratica.passos[pratica.i];
  pratica.ouvido?.ignorarAte(performance.now() + 2500); // não deixa o próprio programa "acertar" pela caixa de som
  if (p.avulsa) api.playNote(p.notas[0]); else api.playBeat(p.beat);
};
$('pMic').onchange = async () => {
  try { await abrirMicrofone($('pMic').value); pratica.semMic = false; if (pratica.ativa && !pratica.fim) irPara(pratica.i); }
  catch { avisar('Não consegui usar este microfone.'); }
};
