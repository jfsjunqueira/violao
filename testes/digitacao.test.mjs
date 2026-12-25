import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { musica, dedos, problemas, momentosDaMao, posicoesDaMao, digitar, abrirArquivo } from './apoio.mjs';

test('dó maior aberto usa os dedos 1, 2 e 3', () => {
  const { momentos } = musica('(0.1 1.2 0.3 2.4 3.5).1');
  assert.equal(dedos(momentos[0]), '2:1 4:2 5:3');
  assert.equal(momentos[0].forma.pestana, 0);
});
test('ré menor com sétima na casa 5 usa pestana', () => {
  const { momentos, posicoes } = musica('(5.1 6.2 5.3 7.4 5.5).1');
  assert.equal(dedos(momentos[0]), '1:1 2:2 3:1 4:3 5:1');
  assert.equal(posicoes[0].pestana, 5);
  assert.equal(posicoes[0].lugar, 5);
});
test('acorde com corda solta no meio não vira pestana', () => {
  const { momentos } = musica('(2.1 3.2 2.3 0.4).1'); // ré maior
  assert.equal(momentos[0].forma.pestana, 0);
});
test('compassos iguais recebem os mesmos dedos', () => {
  const { momentos } = musica('1.2.4 3.2 5.2 3.2 | (5.1 7.3).4 8.1 5.1 7.2 | 1.2.4 3.2 5.2 3.2');
  assert.deepEqual(momentos.slice(0, 4).map(dedos), momentos.slice(8).map(dedos));
});
test('o dedo escolhido manda e vale para a repetição', () => {
  const tex = '(0.1 1.2 0.3 2.4 3.5).1 | (0.1 1.2 0.3 2.4 3.5).1';
  const { momentos } = musica(tex, { '0/5': 4 });
  assert.match(dedos(momentos[0]), /5:4/);
  assert.match(dedos(momentos[1]), /5:4/);
});
test('a mesma mão tem sempre o mesmo número', () => {
  const { posicoes } = musica('(0.1 1.2 0.3 2.4 3.5).1 | (3.1 0.2 0.3 0.4 2.5 3.6).1 | (0.1 1.2 0.3 2.4 3.5).1');
  assert.deepEqual(posicoes.map((p) => p.numero), [1, 2, 1]);
  assert.equal(posicoes.unicas, 2);
});
test('sem o indicador no lugar, não é a mesma mão de uma pestana', () => {
  const { posicoes } = musica('(6.2 7.4 0.6).1 | (0.1 1.2 0.3 2.4 3.5).1 | (5.1 6.2 5.3 7.4 5.5).1', { '0/2': 2, '0/4': 3 });
  assert.deepEqual(posicoes.map((p) => [p.numero, !!p.pestana]), [[1, false], [2, false], [3, true]]);
});
test('com o indicador no lugar, deitar a pestana é a mesma mão', () => {
  const { posicoes } = musica('(5.5 7.4).1 | (0.1 1.2 0.3 2.4 3.5).1 | (5.1 6.2 5.3 7.4 5.5).1', { '0/5': 1, '0/4': 3 });
  assert.deepEqual(posicoes.map((p) => p.numero), [1, 2, 1]);
});
test('arpejo de um acorde é uma posição só', () => {
  const { posicoes } = musica('3.5.8 2.4 0.3 1.2 0.1 1.2 0.3 2.4');
  assert.equal(posicoes.length, 1);
  assert.equal(posicoes[0].pontos.length, 3);
});
test('trocar o dedo de uma nota repetida começa outra posição', () => {
  const { momentos, posicoes } = musica('3.6.4 0.3 3.6 0.3', { '0/6': 1, '2/6': 3 });
  assert.deepEqual([momentos[0], momentos[2]].map(dedos), ['6:1', '6:3']);
  assert.deepEqual(problemas({ momentos, posicoes }), []);
  assert.equal(posicoes.length, 2);
});
test('só cordas soltas não ganha número', () => {
  const { posicoes } = musica('0.1.4 0.2 0.3 0.4');
  assert.deepEqual(posicoes.map((p) => p.numero), [0]);
});
test('posição sem o indicador e música vazia não quebram', () => {
  assert.equal(musica('(3.1 2.3).1').posicoes.every((p) => Number.isFinite(p.lugar)), true);
  assert.deepEqual(problemas(musica('r.1 | r.1')), []);
});
test('arranjo de exemplo: nenhuma digitação impossível', () => {
  const tex = fs.readFileSync(new URL('../ferramentas/mini-arranjo.alphatex', import.meta.url));
  const momentos = momentosDaMao(abrirArquivo(tex).tracks[0].staves[0]);
  digitar(momentos);
  assert.ok(momentos.length > 10);
  assert.deepEqual(problemas({ momentos, posicoes: posicoesDaMao(momentos) }), []);
});
