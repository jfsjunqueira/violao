// Confere a digitação em uma pasta de tablaturas: node ferramentas/avaliar-digitacao.mjs <pasta>
// Mostra quantos dedos coincidem com os escritos nos arquivos (quando há) e os problemas encontrados.
import fs from 'node:fs';
import path from 'node:path';
import { abrirArquivo, temTab, momentosDaMao, posicoesDaMao, digitar, problemas } from '../testes/apoio.mjs';

const pasta = process.argv[2] || '..';
const arquivos = fs.readdirSync(pasta, { recursive: true })
  .filter((f) => /\.(gp|gp[345]|gpx)$/i.test(f) && !/node_modules|[\\/]pronto[\\/]/.test(f));
let iguais = 0, escritos = 0, momentosTotal = 0, posicoesTotal = 0, ruins = 0;
for (const f of arquivos) {
  const faixa = abrirArquivo(fs.readFileSync(path.join(pasta, f))).tracks.find(temTab);
  if (!faixa) continue;
  const momentos = momentosDaMao(faixa.staves[0]), inicio = performance.now();
  digitar(momentos);
  const ms = performance.now() - inicio, posicoes = posicoesDaMao(momentos);
  const comDedo = momentos.filter((g) => g.forma).flatMap((g) => g.novas.filter((n) => n.dedo).map((n) => n.dedo === g.forma.por[n.corda]));
  const certos = comDedo.filter(Boolean).length, erros = problemas({ momentos, posicoes });
  iguais += certos; escritos += comDedo.length; momentosTotal += momentos.length; posicoesTotal += posicoes.length; ruins += erros.length;
  console.log(path.basename(f).slice(0, 45).padEnd(46), `${posicoes.unicas} posições`.padEnd(14), `${ms.toFixed(0)} ms`.padEnd(8),
    comDedo.length > 20 ? `coincide em ${Math.round(100 * certos / comDedo.length)}%` : '', ...erros.slice(0, 3));
}
console.log(`\n${arquivos.length} arquivos, ${momentosTotal} momentos, ${posicoesTotal} trocas, ${ruins} problemas`
  + (escritos ? `, ${(100 * iguais / escritos).toFixed(1)}% dos dedos escritos coincidem` : ''));
