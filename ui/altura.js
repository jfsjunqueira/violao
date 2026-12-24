/* Mede a altura de uma nota só (método YIN): procura o período em que a onda mais se repete. */
const JANELA_AFINADOR = 8192;
const difs = new Float32Array(1400);

// Devolve a frequência em Hz, ou null se não houver uma nota clara (silêncio, batida, chiado, acorde)
function medirAltura(buf, taxa, min = 38, max = 720) {
  const W = 4096, maior = Math.min(difs.length - 2, Math.ceil(taxa / min)), menor = Math.floor(taxa / max);
  const o = buf.length - W - maior - 1;
  let soma = 0, achado = 0;
  difs[0] = 1;
  for (let l = 1; l <= maior + 1; l++) {
    let d = 0;
    for (let i = o; i < o + W; i++) { const x = buf[i] - buf[i + l]; d += x * x; }
    soma += d;
    difs[l] = soma ? (d * l) / soma : 1;
  }
  for (let l = menor; l <= maior; l++) {
    if (difs[l] < 0.15 && difs[l] <= difs[l + 1] && difs[l] < difs[l - 1]) { achado = l; break; }
  }
  if (!achado) return null;
  // Fundo da curva entre duas amostras
  const fino = (l) => { const a = difs[l - 1], b = difs[l], c = difs[l + 1], curva = a - 2 * b + c; return l + (curva ? (a - c) / (2 * curva) : 0); };
  let periodo = fino(achado);
  // Medir 2, 4, 8... períodos de uma vez divide o erro: importante nas cordas agudas
  for (let k = 2; k * periodo < maior - 2; k *= 2) {
    let l = Math.round(k * periodo);
    while (l < maior && difs[l + 1] < difs[l]) l++;
    while (l > 1 && difs[l - 1] < difs[l]) l--;
    if (difs[l] > 0.2 || Math.abs(l / k - periodo) > periodo * 0.01) break;
    periodo = fino(l) / k;
  }
  return taxa / periodo;
}
const midiDe = (hz) => 69 + 12 * Math.log2(hz / 440);

// Junta as leituras: ignora o ataque da corda (sempre um pouco alto) e estabiliza o ponteiro
class Afinador {
  constructor(taxa) { this.taxa = taxa; this.leituras = []; this.ruido = null; this.surdoAte = 0; this.antes = 0; this.ataque = -1e9; }
  ouvir(buf, t) {
    let e = 0;
    for (let i = buf.length - 2048; i < buf.length; i++) e += buf[i] * buf[i];
    const nivel = Math.sqrt(e / 2048);
    this.nivel = nivel;
    if (t < this.surdoAte) { this.leituras = []; this.antes = nivel; return null; }
    this.ruido = this.ruido === null ? Math.min(nivel, 0.01) : Math.min(nivel, this.ruido * 1.003 + 1e-7);
    if (nivel > this.antes * 1.6 && nivel > 0.002) { this.ataque = t; this.leituras = []; }
    this.antes = nivel;
    if (nivel < Math.max(0.0012, this.ruido * 2.5) || t - this.ataque < 170) return null;
    const hz = medirAltura(buf, this.taxa);
    if (!hz) return null;
    const m = midiDe(hz), l = this.leituras;
    if (l.length && Math.abs(m - l[l.length - 1]) > 0.6) l.length = 0; // outra nota
    l.push(m);
    if (l.length > 7) l.shift();
    return l.length < 3 ? null : [...l].sort((a, b) => a - b)[l.length >> 1];
  }
}
if (typeof module !== 'undefined') module.exports = { medirAltura, midiDe, Afinador, JANELA_AFINADOR };
