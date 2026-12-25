/* Sugere a digitação da mão esquerda: entre todas as formas possíveis de cada momento,
   escolhe o caminho mais confortável pela música inteira (programação dinâmica). */
const PESOS = {
  // trocar a mão de lugar: fixo, por casa, e quanto pesa a pressa
  mudar: 0.6, casa: 0.5, pressa: 0.5,
  // preferência entre os dedos
  d3: 0.1, d4: 0.35,
  // dedo uma casa antes do natural (o 4 aceita bem com o 1 longe ou em pestana)
  junta2: 1.1, junta3: 1.1, junta4: 1.1, longe4: 0.6, pest4: 0.6,
  // dedo uma casa depois do natural (o 1 recua com facilidade), e duas casas
  abre: 1.3, abre1: 0.8, abre2: 4,
  // pestana: montar, manter, e por corda coberta
  pestana: 1.4, segue: 0.2, larga: 0.1,
  // dedo maior em corda mais grave, na mesma casa
  cruza: 1.5,
  // o dedo pula de corda, desliza na mesma corda, repete a nota, ou é trocado por outro nela
  pula: 0.9, guia: 0.6, volta: 0.3, troca: 1.2,
  // soltar uma nota antes do tempo escrito, e levantar um dedo que podia ficar onde estava
  larga1: 2, solta: 0.6,
  // tocar uma passagem repetida com outros dedos
  igual: 2.5,
};

// Agrupa o que começa junto e o que ainda está soando em cada momento. corda: 1 = mais aguda.
function momentosDaMao(pauta) {
  const mapa = new Map(), total = pauta.tuning.length;
  let seg = 0, bpm = pauta.track.score.tempo || 100;
  for (const bar of pauta.bars) {
    const mb = bar.masterBar;
    if (mb.tempoAutomations?.length) bpm = mb.tempoAutomations[0].value || bpm;
    const porTick = 60 / bpm / 960;
    for (const voz of bar.voices) for (const beat of voz.beats) {
      if (beat.graceType) continue;
      const t = seg + beat.playbackStart * porTick, fim = t + beat.playbackDuration * porTick;
      for (const n of beat.notes) {
        if (n.isDead) continue;
        const corda = total - n.string + 1, k = Math.round(t * 100);
        if (n.isTieDestination) {
          for (const g of mapa.values()) for (const x of g.novas) if (x.corda === corda && x.casa === n.fret && Math.abs(x.fim - t) < 0.03) x.fim = fim;
          continue;
        }
        if (!mapa.has(k)) mapa.set(k, { t, compasso: bar.index, tick: beat.absolutePlaybackStart, beat, novas: [], pestana: 0 });
        const g = mapa.get(k);
        if (beat.barreFret > 0) g.pestana = beat.barreFret;
        if (!g.novas.some((x) => x.corda === corda)) {
          g.novas.push({ corda, casa: n.fret, fim, nota: n, dedo: n.leftHandFinger >= 1 && n.leftHandFinger <= 4 && n.fret > 0 ? n.leftHandFinger : 0, harmonico: !!n.harmonicType });
        }
      }
    }
    seg += mb.calculateDuration() * porTick;
  }
  const lista = [...mapa.values()].sort((a, b) => a.t - b.t);
  let soando = [], resto = [], compasso = -1;
  for (const g of lista) {
    // Quem toca deixa o dedo na corda depois que a nota acaba no papel: até o fim do compasso, se a corda não for usada
    if (g.compasso !== compasso) { resto = []; compasso = g.compasso; }
    resto = resto.filter((x) => !g.novas.some((n) => n.corda === x.corda));
    soando = soando.filter((x) => x.fim > g.t + 0.03 && !g.novas.some((n) => n.corda === x.corda));
    g.presas = soando.filter((x) => x.casa > 0 && !x.harmonico);
    g.soltas = [...soando, ...g.novas].filter((x) => x.casa === 0).map((x) => x.corda);
    g.resto = resto.filter((x) => !g.presas.includes(x)).reverse().slice(0, 3); // a mais recente primeiro
    soando.push(...g.novas);
    resto.push(...g.novas.filter((x) => x.casa > 0 && !x.harmonico));
  }
  return lista;
}

// Todas as formas de mão que tocam estas notas. Cada forma guarda, por dedo, a casa e a corda.
function formasDaMao(notas, soltas, juntas = false) { // juntas: o dedo 3 ou 4 pode deitar em cordas vizinhas
  const a = [...notas].sort((x, y) => x.casa - y.casa || y.corda - x.corda), formas = [], dedos = [];
  if (!a.length) return formas;
  const fechar = () => {
    const casa = [0, 0, 0, 0, 0], corda = [0, 0, 0, 0, 0], por = new Int8Array(8);
    let b1 = 0, b2 = 9;
    a.forEach((n, i) => { const d = dedos[i]; casa[d] = n.casa; corda[d] = n.corda; por[n.corda] = d; if (d === 1) { b1 = Math.max(b1, n.corda); b2 = Math.min(b2, n.corda); } });
    const precisa = b1 > b2 && b1 > 0;
    // Pestana: nenhuma corda solta embaixo dela
    const cabe = b1 > 0 && !soltas.some((s) => s < b1 && s > (precisa ? b2 : 0));
    if (precisa && !cabe) return;
    const min = a[0].casa;
    let cruza = 0;
    for (let i = 0; i < a.length; i++) for (let j = i + 1; j < a.length; j++) if (a[i].casa === a[j].casa && dedos[i] > dedos[j]) cruza++;
    for (let p = Math.max(1, min - 3); p <= min; p++) {
      if (casa[1] && casa[1] !== p && casa[1] !== p + 1) continue;
      const desvio = [0, 0, 0, 0, 0]; let feio = 0;
      for (let d = 1; d <= 4; d++) if (casa[d]) { desvio[d] = casa[d] - (p + d - 1); if (desvio[d] < -2 || desvio[d] > 2) feio = 1; }
      if (feio) continue;
      const base = { casa, corda, por, p, desvio, cruza };
      if (!precisa) formas.push({ ...base, pestana: 0 });
      if (cabe && casa[1] === p && (precisa || a.length > 1 || b1 > 1)) formas.push({ ...base, pestana: b1, meia: precisa ? b2 : 1 });
    }
  };
  const tentar = (i) => {
    if (i === a.length) return fechar();
    for (let d = 1; d <= 4; d++) {
      let ok = true;
      for (let j = 0; j < i && ok; j++) {
        const dj = dedos[j], dif = a[i].casa - a[j].casa;
        if (dj === d) ok = dif === 0 && (d === 1 || (juntas && d > 2 && a[j].corda - a[i].corda === i - j));
        else if (dj > d) ok = dif === 0;
        else ok = dif <= d - dj + 1;
      }
      if (ok) { dedos[i] = d; tentar(i + 1); }
    }
  };
  tentar(0);
  return formas;
}

function custoForma(f, w) {
  let c = f.cruza * w.cruza + (f.pestana ? w.larga * f.pestana : 0);
  const uso = [0, 0, 0, w.d3, w.d4], junta = [0, 1.5, w.junta2, w.junta3, w.junta4];
  for (let d = 1; d <= 4; d++) if (f.casa[d]) {
    const v = f.desvio[d];
    c += uso[d];
    if (v < 0) c += (d === 4 && f.pestana ? w.pest4 : d === 4 && f.corda[1] - f.corda[4] >= 2 ? w.longe4 : junta[d]) * (v === -1 ? 1 : 3);
    else if (v > 0) c += v > 1 ? w.abre2 : d === 1 ? w.abre1 : w.abre;
  }
  return c;
}
function custoTroca(a, b, dt, w) {
  const aperto = Math.min(3, 0.35 / Math.max(0.08, dt)), pressa = 1 + w.pressa * (aperto - 1);
  let c = 0;
  const dp = Math.abs(a.p - b.p);
  if (dp) c += (w.mudar + w.casa * Math.min(dp, 7)) * Math.max(0.3, pressa);
  if (b.pestana) c += a.pestana && a.casa[1] === b.casa[1] ? w.segue + (b.pestana > a.pestana ? 0.3 : 0) : w.pestana;
  for (let d = 1; d <= 4; d++) {
    if (!b.casa[d] || !a.casa[d]) continue;
    if (a.corda[d] === b.corda[d]) { if (a.casa[d] === b.casa[d]) c -= w.volta; else c += dp ? -w.guia : 0.3; }
    else if (!(d === 1 && a.pestana && b.pestana && a.casa[1] === b.casa[1])) c += w.pula * Math.max(0.3, pressa);
  }
  for (let s = 1; s <= 7; s++) { // a mesma nota com outro dedo
    const x = a.por[s], y = b.por[s];
    if (x && y && x !== y && a.casa[x] === b.casa[y]) c += w.troca;
  }
  return c;
}

/* Além de segurar tudo o que está escrito, considera soltar notas antigas antes do tempo (antes)
   e deixar ou não na corda os dedos de notas que já acabaram (larga). */
function todasAsFormas(g, novas) {
  const formas = [], n = g.presas.length, r = g.resto.length;
  const soAgora = g.novas.filter((x) => !x.casa).map((x) => x.corda);
  const juntar = (segura, resto, antes, larga, soltas, juntas) => {
    const mantem = [...segura, ...resto];
    for (const f of formasDaMao([...mantem, ...novas], soltas, juntas)) formas.push(Object.assign(f, { mantem, antes, larga }));
  };
  for (let m = 0; m < 1 << n; m++) {
    const segura = g.presas.filter((_, i) => !(m >> i & 1));
    if (segura.length || novas.length) juntar(segura, [], n - segura.length, r, g.soltas);
  }
  if (novas.length) for (let k = 1; k <= r; k++) juntar(g.presas, g.resto.slice(0, k), 0, r - k, g.soltas);
  // Corda solta antiga abafada por uma pestana, só se não houver outro jeito
  if (!formas.length) for (let m = 0; m < 1 << n; m++) {
    const segura = g.presas.filter((_, i) => !(m >> i & 1));
    if (segura.length || novas.length) juntar(segura, [], n - segura.length + 1, r, soAgora);
  }
  if (!formas.length && novas.length) juntar([], [], n + 1, r, soAgora, true);
  return formas;
}

/* fixos: Map(nota do alphaTab -> dedo) com as escolhas do arquivo e do usuário, que mandam.
   preferidos: o mesmo, mas só desempata. */
function resolverMao(momentos, { pesos = PESOS, fixos = new Map(), preferidos = new Map() } = {}) {
  let antes = null, tAntes = 0;
  const trilha = [];
  for (const g of momentos) {
    g.forma = null; g.aperto = 0; g.impossivel = false;
    const novas = g.novas.filter((n) => n.casa > 0 && !n.harmonico);
    if (!novas.length && !g.presas.length) continue;
    g.formas ??= todasAsFormas(g, novas);
    if (!g.formas.length) { g.impossivel = novas.length > 0; continue; }
    const dt = g.t - tAntes;
    const estados = [];
    for (const f of g.formas) {
      let c = custoForma(f, pesos) + f.larga * pesos.solta + f.antes * pesos.larga1, imposto = 0;
      for (const n of g.novas) { const d = fixos.get(n.nota); if (d && f.por[n.corda] !== d) imposto += 50; }
      for (const n of g.presas) { const d = fixos.get(n.nota); if (d && f.mantem.includes(n) && f.por[n.corda] !== d) imposto += 50; }
      c += imposto;
      for (const n of novas) { const d = preferidos.get(n.nota); if (d && f.por[n.corda] !== d) c += pesos.igual; }
      if (g.pestana && !(f.pestana && f.casa[1] === g.pestana) && g.formas.some((x) => x.pestana && x.casa[1] === g.pestana)) c += 6;
      estados.push({ f, c, imposto, de: null });
    }
    if (antes) {
      for (const e of estados) {
        let melhor = Infinity, de = null;
        for (const q of antes) {
          if (q.c >= melhor + 3) break; // em ordem de custo: daqui em diante nenhum ganha
          let c = q.c + custoTroca(q.f, e.f, dt, pesos);
          // nota que continua presa não pode trocar de dedo
          for (const n of e.f.mantem) { const x = q.f.por[n.corda], y = e.f.por[n.corda]; if (x && y && x !== y) c += 8; }
          if (c < melhor) { melhor = c; de = q; }
        }
        e.c += melhor; e.de = de;
      }
    } else for (const e of estados) if (e.f.pestana) e.c += pesos.pestana;
    estados.sort((a, b) => a.c - b.c);
    trilha.push([g, estados]);
    antes = estados; tAntes = g.t;
  }
  if (!antes) return momentos;
  let e = antes[0];
  for (let i = trilha.length - 1; i >= 0; i--) {
    const g = trilha[i][0];
    g.forma = e.f;
    g.aperto = e.c - (e.de ? e.de.c : 0) - e.imposto; // sem contar dedos impostos que não encaixam
    e = e.de;
  }
  return momentos;
}

/* Em que passagem cada momento está: o mesmo código quer dizer as mesmas notas no mesmo contexto.
   Vale o compasso inteiro ou, se ele não se repete, a nota entre as mesmas vizinhas. */
function passagensDaMusica(momentos) {
  const notas = momentos.map((g) => g.novas.map((n) => n.corda + '/' + n.casa).sort().join(' '));
  const compassos = new Map(), vezes = new Map();
  momentos.forEach((g, i) => compassos.set(g.compasso, (compassos.get(g.compasso) || '') + '|' + notas[i]));
  for (const c of compassos.values()) vezes.set(c, (vezes.get(c) || 0) + 1);
  let compasso = -1, primeiro = 0;
  return momentos.map((g, i) => {
    if (g.compasso !== compasso) { compasso = g.compasso; primeiro = i; }
    const inteiro = compassos.get(compasso);
    return vezes.get(inteiro) > 1 ? inteiro + '@' + (i - primeiro) : [i - 1, i, i + 1].map((k) => notas[k]).join('|');
  });
}

/* Digita a música inteira. Uma passagem repetida deve usar sempre os mesmos dedos: depois de resolver
   uma vez, cada repetição vota (um dedo do arquivo ou do usuário vale mais) e a música é resolvida de novo. */
function digitar(momentos, { fixos = new Map(), ...opcoes } = {}) {
  resolverMao(momentos, { ...opcoes, fixos });
  const urnas = new Map(), preferidos = new Map();
  passagensDaMusica(momentos).forEach((passagem, i) => {
    const g = momentos[i];
    if (!g.forma) return;
    for (const n of g.novas) {
      const dedo = fixos.get(n.nota) || g.forma.por[n.corda];
      if (!dedo) continue;
      const chave = passagem + '#' + n.corda;
      if (!urnas.has(chave)) urnas.set(chave, { notas: [], votos: [0, 0, 0, 0, 0] });
      const urna = urnas.get(chave);
      urna.notas.push(n.nota);
      urna.votos[dedo] += fixos.has(n.nota) ? 3 : 1;
    }
  });
  for (const { notas, votos } of urnas.values()) {
    if (notas.length > 1) for (const nota of notas) preferidos.set(nota, votos.indexOf(Math.max(...votos)));
  }
  return preferidos.size ? resolverMao(momentos, { ...opcoes, fixos, preferidos }) : momentos;
}

/* Junta momentos seguidos que cabem numa mesma posição da mão: cada dedo em um lugar só.
   Devolve cada vez que uma posição aparece: { de, ate, inicio } (momentos; inicio é o primeiro com dedo na corda),
   dedos, soltas, pestana, lugar (casa do indicador) e numero. */
function posicoesDaMao(momentos) {
  const lista = [];
  let p = null;
  const cabe = (f, g) => {
    // A mesma nota com outro dedo: a mão se mexeu
    for (const x of p.dedos) if (x) for (const c of x.cordas) if (f.por[c] && f.casa[f.por[c]] === x.casa && p.dedos[f.por[c]] !== x) return false;
    for (let d = 1; d <= 4; d++) if (f.casa[d]) {
      const x = p.dedos[d];
      if (x && (x.casa !== f.casa[d] || (!x.cordas.has(f.corda[d]) && !(d === 1 && (p.pestana || f.pestana))))) return false;
      for (let o = 1; o <= 4; o++) if (o !== d && p.dedos[o]) {
        const dif = (f.casa[d] - p.dedos[o].casa) * Math.sign(d - o);
        if (dif < 0 || dif > Math.abs(d - o) + 1) return false;
      }
    }
    const deitada = Math.max(p.pestana, f.pestana);
    return !deitada || ![...p.soltas, ...g.novas.filter((n) => !n.casa).map((n) => n.corda)].some((c) => c < deitada);
  };
  momentos.forEach((g, i) => {
    const f = g.forma, montada = p?.inicio >= 0;
    // Corda solta embaixo da pestana: a mão já saiu, mesmo que o próximo dedo só chegue depois
    const saiu = !f && p?.pestana && g.novas.some((n) => !n.casa && n.corda < p.pestana);
    if (!p || saiu || (montada && (g.impossivel || (f && !cabe(f, g))))) {
      lista.push((p = { de: i, ate: i, inicio: -1, dedos: [], soltas: new Set(), pestana: 0 }));
    }
    p.ate = i;
    g.posicao = lista.length - 1;
    for (const n of g.novas) if (!n.casa) p.soltas.add(n.corda);
    if (!f) return;
    if (p.inicio < 0) {
      p.inicio = i;
      // Soltas tocadas antes de a pestana descer não fazem parte do desenho
      for (const c of [...p.soltas]) if (c < f.pestana && c >= (f.meia || 1)) p.soltas.delete(c);
    }
    p.pestana = Math.max(p.pestana, f.pestana);
    f.por.forEach((d, corda) => { if (d) (p.dedos[d] ??= { casa: f.casa[d], cordas: new Set() }).cordas.add(corda); });
  });
  for (const p of lista) {
    p.pontos = p.dedos.flatMap((x, dedo) => [...x.cordas].map((corda) => ({ corda, casa: x.casa, dedo, chave: `${dedo}@${corda}/${x.casa}` })));
    p.lugar = p.dedos[1]?.casa || Math.max(1, Math.min(...p.pontos.map((x) => x.casa - x.dedo + 1))); // sem o indicador, onde ele cairia
  }
  numerarPosicoes(lista);
  return lista;
}

/* Posições iguais ganham o mesmo número, na ordem em que aparecem na música. Uma posição com parte
   dos dedos de outra é a mesma mão ainda incompleta: ganha o número da completa. */
function numerarPosicoes(lista) {
  const completas = [];
  const contem = (c, p) => p.pontos.every((x) => c.pontos.some((y) => y.chave === x.chave));
  // Pestana em uma só: vale se o indicador já está no lugar, faltando deitar, e nenhuma corda solta seria abafada
  const pestanaServe = (c, p) => !!c.pestana === !!p.pestana || (c.pestana && p.dedos[1] && ![...p.soltas].some((s) => s < c.pestana));
  for (const p of lista.filter((x) => x.inicio >= 0).sort((a, b) => b.pontos.length - a.pontos.length || b.pestana - a.pestana)) {
    p.completa = completas.find((c) => (p.pontos.length > 1 || c.pontos.length === 1) && contem(c, p) && pestanaServe(c, p));
    if (!p.completa) completas.push((p.completa = p));
  }
  let numero = 0;
  for (const p of lista) p.numero = 0;
  for (const p of lista) if (p.completa) p.numero = p.completa.numero ||= ++numero;
  lista.unicas = numero;
}
if (typeof module !== 'undefined') module.exports = { PESOS, momentosDaMao, formasDaMao, resolverMao, passagensDaMusica, digitar, posicoesDaMao };
