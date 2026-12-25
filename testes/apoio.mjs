import * as alphaTab from '@coderline/alphatab';
import digitacao from '../ui/digitacao.js';

export const { digitar, momentosDaMao, posicoesDaMao } = digitacao;
export const pauta = (tex) => alphaTab.importer.ScoreLoader.loadAlphaTex(tex, new alphaTab.Settings()).tracks[0].staves[0];
export const abrirArquivo = (bytes) => alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(bytes), new alphaTab.Settings());
export const temTab = (t) => !t.isPercussion && t.staves[0].showTablature && t.staves[0].tuning.length > 0;

// Digita um texto alphaTex, em que as notas são casa.corda e a corda 1 é a mais aguda
export function musica(tex, fixos = {}) {
  const momentos = momentosDaMao(pauta(tex));
  const mapa = new Map(Object.entries(fixos).map(([k, dedo]) => {
    const [i, corda] = k.split('/').map(Number);
    return [momentos[i].novas.find((n) => n.corda === corda).nota, dedo];
  }));
  digitar(momentos, { fixos: mapa });
  return { momentos, posicoes: posicoesDaMao(momentos) };
}
// "corda:dedo" de um momento, da corda mais aguda para a mais grave
export const dedos = (g) => g.novas.filter((n) => n.casa).sort((a, b) => a.corda - b.corda).map((n) => n.corda + ':' + g.forma.por[n.corda]).join(' ');

// Tudo o que uma digitação não pode fazer. Devolve a lista de problemas.
export function problemas({ momentos, posicoes }) {
  const erros = [];
  momentos.forEach((g, i) => {
    const f = g.forma, onde = `compasso ${g.compasso + 1}, momento ${i}`;
    if (!f) { if (g.impossivel) erros.push(onde + ': sem digitação'); return; }
    const p = posicoes[g.posicao];
    for (const n of g.novas) {
      if (!n.casa && f.pestana > n.corda && n.corda > (f.meia || 1) - 1) erros.push(onde + ': corda solta embaixo da pestana');
      if (!n.casa || n.harmonico) continue;
      const d = f.por[n.corda];
      if (!d || f.casa[d] !== n.casa) erros.push(onde + ': dedo fora da casa da nota');
      if (!p.pontos.some((x) => x.corda === n.corda && x.casa === n.casa && x.dedo === d)) erros.push(onde + ': nota fora do desenho da posição');
    }
  });
  posicoes.forEach((p, i) => {
    if (new Set(p.pontos.map((x) => x.corda + '/' + x.casa)).size < p.pontos.length) erros.push(`posição ${i}: dois dedos na mesma nota`);
    if (p.pontos.some((x) => p.dedos[x.dedo].casa !== x.casa)) erros.push(`posição ${i}: um dedo em duas casas`);
    if (i && p.de !== posicoes[i - 1].ate + 1) erros.push(`posição ${i}: deixou um buraco`);
    if (p.numero && !p.pontos.every((x) => p.completa.pontos.some((y) => y.chave === x.chave))) erros.push(`posição ${i}: diferente da que tem o mesmo número`);
  });
  return erros;
}
