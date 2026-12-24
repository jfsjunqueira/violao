/* Estima a dificuldade de uma tablatura para violão a partir do que está escrito nela. */
const NIVEIS = ['Iniciante', 'Fácil', 'Médio', 'Difícil', 'Avançado'];

const percentil = (l, p) => (l.length ? [...l].sort((a, b) => a - b)[Math.min(l.length - 1, Math.floor(p * l.length))] : 0);
const media = (l) => (l.length ? l.reduce((a, b) => a + b, 0) / l.length : 0);

// Junta as notas que começam juntas (em qualquer voz) e calcula o instante real de cada grupo.
function gruposDeNotas(faixa) {
  const pauta = faixa.staves.find((s) => s.tuning.length) || faixa.staves[0];
  const grupos = new Map();
  let seg = 0, bpm = faixa.score.tempo || 120, enfeites = 0;
  for (const bar of pauta.bars) {
    const mb = bar.masterBar;
    if (mb.tempoAutomations?.length) bpm = mb.tempoAutomations[0].value || bpm;
    const porTick = 60 / bpm / 960;
    for (const voz of bar.voices) for (const beat of voz.beats) {
      if (beat.graceType) { enfeites++; continue; }
      const notas = beat.notes.filter((n) => !n.isTieDestination && !n.isDead);
      if (!notas.length) continue;
      const t = seg + beat.playbackStart * porTick, k = Math.round(t * 200);
      if (!grupos.has(k)) grupos.set(k, { t, notas: [], fim: 0 });
      const g = grupos.get(k);
      for (const n of notas) g.notas.push({ corda: n.string, casa: n.fret, ate: t + beat.playbackDuration * porTick, n });
    }
    seg += mb.calculateDuration() * porTick;
  }
  return { grupos: [...grupos.values()].sort((a, b) => a.t - b.t), duracao: seg, enfeites, compassos: pauta.bars.length };
}

function medirDificuldade(faixa) {
  const { grupos, duracao, enfeites, compassos } = gruposDeNotas(faixa);
  if (grupos.length < 2) return null;
  // Velocidade: ataques por segundo nos trechos mais corridos
  const taxas = grupos.map((g) => grupos.filter((h) => h.t >= g.t && h.t < g.t + 3).length / 3);
  // Mão esquerda: abertura e dedos, contando notas que ainda precisam estar presas
  const esforco = [], saltos = [];
  let presas = [], posicao = null, tecnicas = enfeites, altas = 0, total = 0, juntas = 0;
  for (const g of grupos) {
    presas = presas.filter((p) => p.ate > g.t + 0.02 && !g.notas.some((n) => n.corda === p.corda));
    const mao = [...presas, ...g.notas].filter((n) => n.casa > 0 && !n.n.harmonicType).map((n) => n.casa);
    presas.push(...g.notas);
    if (mao.length) {
      const min = Math.min(...mao), abertura = Math.max(...mao) - min;
      const dedos = new Set(mao.filter((c) => c > min)).size + mao.filter((c) => c > min).length / 2 + 1;
      esforco.push((abertura >= 4 ? 2.5 : abertura === 3 ? 1.2 : abertura * 0.3) + Math.min(3, dedos) * 0.4 + (mao.filter((c) => c === min).length > 2 ? 0.8 : 0));
      if (posicao !== null) saltos.push(Math.max(0, Math.abs(min - posicao) - 1));
      posicao = min;
    } else esforco.push(0);
    if (g.notas.length > 1) juntas++;
    for (const n of g.notas) {
      total++;
      if (n.casa > 7) altas++;
      if (n.n.harmonicType || n.n.isHammerPullOrigin || n.n.slideOutType || n.n.isTrill || n.n.vibrato || n.n.bendType) tecnicas++;
    }
  }
  return {
    rapidez: percentil(taxas, 0.85),
    mao: media(esforco), maoPico: percentil(esforco, 0.9),
    saltos: saltos.reduce((a, b) => a + b, 0) / duracao,
    altas: altas / total, juntas: juntas / grupos.length, densidade: total / grupos.length,
    tecnicas: tecnicas / grupos.length, compassos, casaMax: Math.max(...grupos.flatMap((g) => g.notas.map((n) => n.casa))),
  };
}
// Nota de 0 a 10, calibrada com peças de dificuldade conhecida, e o que mais pesou nela.
function notaDificuldade(m) {
  if (!m) return null;
  const lim = (x, a, b) => Math.min(b, Math.max(a, x));
  const partes = {
    rapidez: lim((m.rapidez - 1.3) * 0.75, 0, 3.6),
    mao: m.mao * 1.3,
    saltos: lim(m.saltos * 0.7, 0, 2),
    altas: m.altas * 2.5,
    acordes: m.juntas * 0.8 + (m.densidade - 1) * 0.5,
    tecnicas: lim(m.tecnicas * 3, 0, 1),
    tamanho: lim(Math.log2(m.compassos / 8) * 0.45, 0, 1.5),
  };
  const nota = lim(Object.values(partes).reduce((a, b) => a + b, 0), 0, 10);
  const nivel = nota < 3.3 ? 1 : nota < 5.1 ? 2 : nota < 6.5 ? 3 : nota < 7.7 ? 4 : 5;
  const motivos = [
    [partes.rapidez / 1.6, 'trechos rápidos'], [partes.mao / 1.35, 'aberturas na mão esquerda'],
    [partes.saltos / 0.9, 'muitas trocas de posição'], [partes.altas / 0.5, 'vai até a casa ' + m.casaMax],
    [partes.acordes / 1.1, 'várias notas juntas'], [partes.tecnicas / 0.35, 'ligaduras, harmônicos ou enfeites'],
    [partes.tamanho / 1.35, 'peça longa'],
  ].filter(([p]) => p >= 1).sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, t]) => t);
  if (!motivos.length) motivos.push('ritmo tranquilo e poucas mudanças de posição');
  return { nota: Math.round(nota * 10) / 10, nivel, motivos };
}
if (typeof module !== 'undefined') module.exports = { medirDificuldade, notaDificuldade, NIVEIS };
