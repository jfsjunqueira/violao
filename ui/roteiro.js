/* Roteiro de estudo: divide a música em trechos curtos e diz o que aprender em cada um, na ordem que
   ajuda: a mão parada (posições), a mão em movimento (trocas), nota por nota, e junto com a música. */
const ROTEIRO = { compassos: 4, novas: 5, trocas: 2, trocaDificil: 2.5 };

// Código curto e estável, para guardar o que já foi aprendido
function codigo(texto) {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = (Math.imul(h, 33) ^ texto.charCodeAt(i)) >>> 0;
  return h.toString(36);
}
const codigoPosicao = (p) => p.completa.pontos.map((x) => x.chave).sort().join(' ') + (p.completa.pestana ? ' P' : '');

/* total: número de compassos. marcas: compassos (a partir de 0) em que começa uma parte da música.
   Devolve [{ de, ate, etapas }], com as etapas { tipo, chave, essencial, ... }. O que se repete na música
   tem a mesma chave: aprendeu uma vez, vale para todas. */
function montarRoteiro({ total, marcas = new Set() }, momentos, posicoes) {
  const compassos = Array.from({ length: total }, () => ({ notas: '', posicoes: new Set() }));
  for (const g of momentos) {
    const c = compassos[g.compasso];
    c.notas += '|' + g.novas.map((n) => n.corda + '/' + n.casa).sort().join(' ');
    if (posicoes[g.posicao].numero) c.posicoes.add(posicoes[g.posicao]);
  }

  const trechos = [], vistas = new Set();
  let t = null;
  compassos.forEach((c, i) => {
    const novas = new Set([...c.posicoes].map((p) => p.completa).filter((p) => !vistas.has(p)));
    const tamanho = t ? i - t.de : 0;
    if (!t || tamanho >= ROTEIRO.compassos || (t.novas && t.novas + novas.size > ROTEIRO.novas) || (marcas.has(i) && tamanho > 1)) {
      trechos.push((t = { de: i, ate: i, novas: 0, etapas: [] }));
    }
    t.ate = i;
    t.novas += novas.size;
    for (const p of novas) vistas.add(p);
  });
  // Um compasso sozinho no fim fica com o trecho anterior
  if (trechos.length > 1 && t.de === t.ate && t.novas <= 2) { trechos.pop(); trechos.at(-1).ate = t.ate; }

  const feitas = new Set();
  const numeradas = posicoes.filter((p) => p.numero);
  for (const t of trechos) {
    const dentro = (i) => momentos[i].compasso >= t.de && momentos[i].compasso <= t.ate;
    const nova = (chave) => !feitas.has(chave) && feitas.add(chave);
    for (const p of numeradas) if (dentro(p.inicio)) {
      const chave = 'p' + codigo(codigoPosicao(p));
      if (nova(chave)) t.etapas.push({ tipo: 'posicao', chave, posicao: p.completa, essencial: p.completa.pontos.length > 1 });
    }
    const trocas = [];
    numeradas.forEach((b, k) => {
      const a = numeradas[k - 1];
      if (!a || a.numero === b.numero || !dentro(b.inicio)) return;
      const chave = 't' + codigo(codigoPosicao(a) + '>' + codigoPosicao(b));
      if (nova(chave)) trocas.push({ tipo: 'troca', chave, a, b, custo: momentos[b.inicio].aperto, essencial: false });
    });
    for (const x of [...trocas].sort((a, b) => b.custo - a.custo).slice(0, ROTEIRO.trocas)) x.essencial = x.custo >= ROTEIRO.trocaDificil;
    const musica = codigo(compassos.slice(t.de, t.ate + 1).map((c) => c.notas).join('#'));
    if (momentos.some((g) => g.compasso >= t.de && g.compasso <= t.ate)) {
      t.etapas.push(...trocas, ...['notas', 'junto'].map((tipo) => ({ tipo, chave: tipo[0] + musica, de: t.de, ate: t.ate, essencial: true })));
    }
  }
  return trechos.filter((x) => x.etapas.length);
}
if (typeof module !== 'undefined') module.exports = { ROTEIRO, montarRoteiro, codigo };
