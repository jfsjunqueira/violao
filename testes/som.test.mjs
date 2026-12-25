import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { Ouvido, JANELA } = require('../ui/ouvido.js');
const { medirAltura, midiDe, JANELA_AFINADOR } = require('../ui/altura.js');
const TAXA = 48000;
const freq = (m) => 440 * 2 ** ((m - 69) / 12);

// Uma corda dedilhada: harmônicos que vão morrendo, os agudos antes
function corda(som, midi, inicio) {
  for (let i = Math.floor(inicio * TAXA); i < som.length; i++) {
    const t = i / TAXA - inicio;
    for (let h = 1; h <= 6; h++) som[i] += 0.12 / h * Math.exp(-t * (1 + h)) * Math.min(1, t * 400) * Math.sin(2 * Math.PI * freq(midi) * h * t);
  }
}
// Toca as notas depois de 0,6 s de quase silêncio e devolve o que o programa respondeu
function tocar(esperadas, tocadas) {
  const som = new Float32Array(TAXA * 2).map((_, i) => 0.0003 * Math.sin(i * 12.9898) );
  for (const m of tocadas) corda(som, m, 0.6);
  const ouvido = new Ouvido(TAXA), respostas = [];
  ouvido.definir(esperadas, {}, 0);
  for (let fim = JANELA; fim <= som.length; fim += TAXA * 0.03) {
    const r = ouvido.processar(som.subarray(fim - JANELA, fim), fim / TAXA * 1000);
    if (r) respostas.push(r.tipo);
  }
  return respostas;
}

test('reconhece a nota certa', () => {
  for (const m of [40, 45, 50, 55, 59, 64, 72]) assert.equal(tocar([m], [m])[0], 'acerto', 'nota ' + m);
});
test('reconhece duas notas juntas', () => assert.equal(tocar([45, 60], [45, 60])[0], 'acerto'));
test('não aceita a nota errada', () => {
  assert.ok(!tocar([60], [62]).includes('acerto'));
  assert.ok(!tocar([45, 60], [45]).includes('acerto'));
});
test('silêncio não é resposta', () => assert.deepEqual(tocar([60], []), []));
test('o afinador mede a altura com erro menor que 3 centésimos', () => {
  for (const m of [40, 45, 50.1, 55, 59, 64.2]) {
    const som = new Float32Array(JANELA_AFINADOR);
    corda(som, m, 0);
    const medido = midiDe(medirAltura(som, TAXA));
    assert.ok(Math.abs(medido - m) < 0.03, `${m}: mediu ${medido}`);
  }
});
