import test from 'node:test';
import assert from 'node:assert/strict';
import roteiro from '../ui/roteiro.js';
import { musica } from './apoio.mjs';

const DO = '(0.1 1.2 0.3 2.4 3.5).1', SOL = '(3.1 0.2 0.3 0.4 2.5 3.6).1', LA = '(0.1 1.2 2.3 2.4 0.5).1';
const estudar = (compassos, marcas = []) => {
  const { momentos, posicoes } = musica(compassos.join(' | '));
  return roteiro.montarRoteiro({ total: compassos.length, marcas: new Set(marcas) }, momentos, posicoes);
};

test('todo compasso está em um trecho, uma vez só', () => {
  const trechos = estudar([DO, SOL, LA, DO, SOL, LA, DO, SOL, LA, DO]);
  assert.deepEqual(trechos.flatMap((t) => Array.from({ length: t.ate - t.de + 1 }, (_, i) => t.de + i)), [...Array(10).keys()]);
  assert.ok(trechos.every((t) => t.ate - t.de + 1 <= roteiro.ROTEIRO.compassos + 1));
});
test('cada posição e cada troca é ensinada uma vez, onde aparece primeiro', () => {
  const etapas = estudar([DO, SOL, DO, SOL, DO, SOL, DO, SOL]).flatMap((t) => t.etapas);
  assert.equal(etapas.filter((e) => e.tipo === 'posicao').length, 2);
  assert.equal(etapas.filter((e) => e.tipo === 'troca').length, 2); // ida e volta
});
test('trecho repetido tem a mesma chave: aprendeu uma vez, vale para todas', () => {
  const [a, b] = estudar([DO, SOL, LA, DO, DO, SOL, LA, DO]);
  const chave = (t) => t.etapas.find((e) => e.tipo === 'notas').chave;
  assert.equal(chave(a), chave(b));
});
test('uma parte nova da música começa um trecho novo', () => {
  assert.equal(estudar([DO, SOL, LA, DO, SOL, LA], [2])[1].de, 2);
});
