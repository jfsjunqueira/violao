/* Tela do afinador. As cordas vão da mais aguda (1ª) para a mais grave, como no resto do programa. */
const AFINACOES = {
  'Padrão': [64, 59, 55, 50, 45, 40],
  '6ª em Ré': [64, 59, 55, 50, 45, 38],
  'Meio tom abaixo': [63, 58, 54, 49, 44, 39],
  'Um tom abaixo': [62, 57, 53, 48, 43, 38],
};
const CERTO = 4; // centésimos de semitom: diferença que o ouvido praticamente não percebe
const afina = { cordas: AFINACOES['Padrão'], travada: null, atual: null, certoDesde: 0, ultima: 0 };

function desenharCordas() {
  $('aCordas').replaceChildren(...afina.cordas.map((m, i) => {
    const b = el('button', {}, el('b', { textContent: nomeNota(m) }), el('small', { textContent: (i + 1) + 'ª' }));
    b.onclick = () => travar(i);
    return b;
  }).reverse()); // da mais grave para a mais aguda, na ordem de quem afina
  marcarCordas();
}
function marcarCordas() {
  [...$('aCordas').children].reverse().forEach((b, i) => {
    const pronta = afina.prontas.has(i);
    b.classList.toggle('pronta', pronta);
    b.querySelector('small').textContent = (i + 1) + 'ª' + (pronta ? ' ✓' : '');
    b.setAttribute('aria-pressed', afina.atual === i);
  });
  $('aAuto').setAttribute('aria-pressed', afina.travada === null);
  $('aOuvir').disabled = afina.atual === null;
}
function zerarMostrador(txt) {
  $('aPonteiro').hidden = true;
  $('afinador').classList.remove('certo');
  $('aNota').textContent = afina.travada === null ? '–' : nomeNota(afina.cordas[afina.travada]);
  $('aRecado').textContent = txt;
  afina.certoDesde = 0;
}
const convite = () => (afina.travada === null ? 'Toque uma corda solta de cada vez.' : 'Toque a ' + (afina.travada + 1) + 'ª corda solta.');
function travar(i) {
  afina.travada = afina.atual = i;
  if (afina.ouvido) afina.ouvido.leituras = [];
  zerarMostrador(convite());
  marcarCordas();
}
function escolherAfinacao(nome) {
  Object.assign(afina, { cordas: AFINACOES[nome] || afina.daMusica, travada: null, atual: null, prontas: new Set() });
  zerarMostrador(convite());
  desenharCordas();
}

function mostrarLeitura(m, t) {
  const { cordas } = afina;
  const i = afina.travada ?? cordas.reduce((melhor, c, k) => (Math.abs(c - m) < Math.abs(cordas[melhor] - m) ? k : melhor), 0);
  if (i !== afina.atual) { afina.atual = i; afina.certoDesde = 0; }
  const cents = (m - cordas[i]) * 100, longe = Math.abs(cents), corda = (i + 1) + 'ª corda';
  const certo = longe <= CERTO;
  $('aNota').textContent = nomeNota(cordas[i]);
  $('aPonteiro').hidden = false;
  $('aPonteiro').style.left = 50 + Math.max(-49, Math.min(49, cents)) + '%';
  $('afinador').classList.toggle('certo', certo);
  if (certo) {
    afina.certoDesde ||= t;
    if (t - afina.certoDesde > 400) afina.prontas.add(i);
    $('aRecado').textContent = afina.prontas.size === cordas.length
      ? 'Tudo afinado! Confira todas mais uma vez: mexer em uma corda altera um pouco as outras.' : corda + ' afinada!';
  } else {
    afina.certoDesde = 0;
    if (longe > 8) afina.prontas.delete(i);
    const acao = cents < 0 ? 'aperte' : 'afrouxe';
    // Apertar a corda errada até a nota do alvo pode arrebentá-la
    $('aRecado').textContent = longe > 300
      ? 'Ouvi ' + nomeNota(Math.round(m)) + ', longe de ' + nomeNota(cordas[i]) + '. Se for mesmo a ' + corda + ', ' + acao + ' aos poucos.'
      : corda + (cents < 0 ? ' baixa: ' : ' alta: ') + acao + (longe < 15 ? ' só um pouquinho' : '') + ' (' + Math.round(longe) + ' centésimos)';
  }
  marcarCordas();
}

function escutarCorda() {
  const { an, buf, ouvido } = afina, t = performance.now();
  if (!ouvido) return;
  an.getFloatTimeDomainData(buf);
  const m = ouvido.ouvir(buf, t);
  $('aNivel').value = Math.min(1, Math.max(0, (Math.log10(ouvido.nivel + 1e-6) + 4) / 3));
  if (m !== null) { afina.ultima = t; mostrarLeitura(m, t); }
  else if (afina.ultima && t - afina.ultima > 2500) { afina.ultima = 0; zerarMostrador(convite()); }
}
async function ligarAfinador(id) {
  desligarAfinador();
  const vez = afina.vez = {};
  try {
    const fluxo = await pedirFluxo(id);
    if (!$('afinador').open || afina.vez !== vez) return fluxo.getTracks().forEach((x) => x.stop()); // fechou ou trocou enquanto abria
    const ctx = new AudioContext({ sampleRate: 48000 }), an = ctx.createAnalyser();
    an.fftSize = JANELA_AFINADOR;
    ctx.createMediaStreamSource(fluxo).connect(an);
    const ouvido = new Afinador(ctx.sampleRate);
    ouvido.surdoAte = performance.now() + 400; // estalo do microfone ligando
    Object.assign(afina, { fluxo, ctx, an, ouvido, buf: new Float32Array(JANELA_AFINADOR), relogio: setInterval(escutarCorda, 50) });
    fluxo.getAudioTracks()[0].onended = () => { if (afina.fluxo === fluxo) { desligarAfinador(); zerarMostrador('O microfone foi desconectado.'); } };
    zerarMostrador(convite());
    await listarMics(fluxo);
  } catch (e) {
    console.warn(e);
    if (afina.vez === vez) { desligarAfinador(); zerarMostrador(erroMicrofone(e) + ' Você ainda pode afinar de ouvido: escolha uma corda e clique em "Ouvir a nota".'); }
  }
}
function desligarAfinador() {
  clearInterval(afina.relogio);
  afina.fluxo?.getTracks().forEach((x) => x.stop());
  afina.ctx?.close();
  afina.fluxo = afina.ctx = afina.ouvido = null;
  afina.ultima = 0;
}

let ctxNota = null;
function tocarReferencia() {
  if (afina.atual === null) return;
  ctxNota?.close();
  const ctx = ctxNota = new AudioContext(), dura = 3, hz = 440 * 2 ** ((afina.cordas[afina.atual] - 69) / 12);
  const b = ctx.createBuffer(1, ctx.sampleRate * dura, ctx.sampleRate), d = b.getChannelData(0);
  for (let h = 1; h <= 10; h++) for (let i = 0, w = (2 * Math.PI * hz * h) / ctx.sampleRate; i < d.length; i++) {
    d[i] += (0.22 / h) * Math.sin(w * i) * Math.exp((-i / ctx.sampleRate) * (0.7 + h * 0.5)) * Math.min(1, i / 200, (d.length - i) / 2000);
  }
  const s = ctx.createBufferSource(), g = ctx.createGain();
  g.gain.value = $('volume').value / 100;
  s.buffer = b;
  s.connect(g).connect(ctx.destination);
  s.start();
  if (afina.ouvido) afina.ouvido.surdoAte = performance.now() + dura * 1000 + 200; // não mede o próprio som
}

function abrirAfinador() {
  if ($('afinador').open || $('dialogo').open) return;
  pararPratica();
  api?.pause();
  $('audio').pause();
  $('menu').hidden = true;
  // Se a música aberta pede outra afinação, ela já vem escolhida
  const t = api && score && !$('vistaTab').hidden ? api.tracks[0]?.staves[0]?.tuning : null;
  afina.daMusica = t?.length ? [...t] : null;
  let nome = 'Padrão';
  const nomes = Object.keys(AFINACOES);
  if (afina.daMusica) {
    nome = nomes.find((n) => String(AFINACOES[n]) === String(t)) || 'Desta música';
    if (nome === 'Desta música') nomes.push(nome);
  }
  $('aAfinacao').replaceChildren(...nomes.map((n) => new Option(n, n, false, n === nome)));
  escolherAfinacao(nome);
  $('aRecado').textContent = 'Abrindo o microfone…';
  $('afinador').showModal();
  ligarAfinador($('aMic').value);
}
$('abrirAfinador').onclick = abrirAfinador;
$('aFechar').onclick = () => $('afinador').close();
$('afinador').onclose = () => { if ($('afinador').open) return; desligarAfinador(); ctxNota?.close(); ctxNota = null; };
$('aAuto').onclick = () => { afina.travada = afina.atual = null; zerarMostrador(convite()); marcarCordas(); };
$('aOuvir').onclick = tocarReferencia;
$('aAfinacao').onchange = () => escolherAfinacao($('aAfinacao').value);
$('aMic').onchange = () => ligarAfinador($('aMic').value);
