// Reconhece se as notas ESPERADAS foram tocadas. Não transcreve o que ouve: verifica uma hipótese,
// o que funciona bem melhor para acordes do que tentar adivinhar todas as notas.
const REGRA = { sobe: 0.5, cai: 0.6, dura: 0.4, vezes: 3, sinal: 3.5 };
const JANELA = 8192;       // ~170 ms de som
const TAM_FFT = 16384;
const freqDe = (midi) => 440 * 2 ** ((midi - 69) / 12);

const fftRe = new Float64Array(TAM_FFT), fftIm = new Float64Array(TAM_FFT);
const cosT = new Float64Array(TAM_FFT / 2), senT = new Float64Array(TAM_FFT / 2);
for (let i = 0; i < TAM_FFT / 2; i++) { cosT[i] = Math.cos(2 * Math.PI * i / TAM_FFT); senT[i] = Math.sin(2 * Math.PI * i / TAM_FFT); }
const hann = Float64Array.from({ length: JANELA }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / JANELA));

function espectro(buf) {
  fftRe.fill(0); fftIm.fill(0);
  for (let i = 0; i < JANELA; i++) fftRe[i] = buf[i] * hann[i];
  for (let i = 1, j = 0; i < TAM_FFT; i++) {
    let bit = TAM_FFT >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) { const t = fftRe[i]; fftRe[i] = fftRe[j]; fftRe[j] = t; }
  }
  for (let n = 2; n <= TAM_FFT; n <<= 1) {
    const meio = n >> 1, passo = TAM_FFT / n;
    for (let i = 0; i < TAM_FFT; i += n) for (let k = 0; k < meio; k++) {
      const c = cosT[k * passo], s = senT[k * passo], a = i + k, b = a + meio;
      const re = fftRe[b] * c + fftIm[b] * s, im = fftIm[b] * c - fftRe[b] * s;
      fftRe[b] = fftRe[a] - re; fftIm[b] = fftIm[a] - im;
      fftRe[a] += re; fftIm[a] += im;
    }
  }
  const mag = new Float32Array(2400);
  for (let i = 0; i < mag.length; i++) mag[i] = Math.hypot(fftRe[i], fftIm[i]);
  return mag;
}

// A altura `alt` coincide com `n` ou com um harmônico de `n`?
function harmonicoDe(alt, n) {
  for (let h = 1; h <= 8; h++) if (Math.abs(n + 12 * Math.log2(h) - alt) < 0.35) return true;
  return false;
}

// Nível do chiado em volta de uma frequência: o quartil inferior da vizinhança.
// Corda de violão é um pico fino bem acima disso; batida, clique e sopro não são.
const viz = new Float32Array(41);
function fundo(mag, x) {
  const i = Math.max(20, Math.min(mag.length - 21, Math.round(x)));
  viz.set(mag.subarray(i - 20, i + 21));
  return viz.sort()[10];
}

class Ouvido {
  constructor(taxa) {
    this.taxa = taxa;
    this.ruido = 0.002;
    this.energias = [];
    this.historico = [];
    this.ataque = null;
    this.surdoAte = 0;
    this.definir([], {}, 0);
  }

  // notas: alturas MIDI. ligado: hammer-on, pull-off ou slide (não tem ataque forte). soAtaque: nota abafada.
  definir(notas, { ligado = false, soAtaque = false } = {}, t = 0) {
    this.notas = notas; this.ligado = ligado; this.soAtaque = soAtaque;
    this.ataque = null; this.seguidos = 0; this.auge = 0;
    this.base = this.historico.length ? this.historico[this.historico.length - 1] : null;
    this.surdoAte = Math.max(this.surdoAte, t + 120);
  }
  ignorarAte(t) { this.surdoAte = t; this.ataque = null; }

  // Força de uma altura no espectro, e se os harmônicos dela aparecem como picos próprios.
  // `vao`: a que distância (em semitons) o som precisa cair para contar como pico.
  // Com `base` (o som de antes do ataque), desconta as cordas vizinhas que já estavam soando.
  medir(mag, midi, base = null, vao = 1) {
    const f = freqDe(midi), bin = this.taxa / TAM_FFT;
    const em = (m, fr) => {
      const x = fr / bin, i = Math.floor(x);
      return i + 1 < m.length ? m[i] + (m[i + 1] - m[i]) * (x - i) : 0;
    };
    const pico = (m, fr) => Math.max(...[-30, -15, 0, 15, 30].map((c) => em(m, fr * 2 ** (c / 1200))));
    let forca = 0, picos = 0, n = 0, primeiro = true;
    for (let h = 1; n < 4 && h * f < 3200; h++) {
      const fh = h * f;
      if (fh < 190) continue; // grave demais para separar semitons nesta janela
      n++;
      const c = pico(mag, fh), baixo = fh * 2 ** (-vao / 12), cima = fh * 2 ** (vao / 12);
      let v = Math.max(em(mag, baixo), em(mag, cima));
      if (base && c > 1.1 * pico(base, fh)) {
        const novo = (fr) => { const x = em(mag, fr); return Math.max(x - em(base, fr), 0.3 * x); };
        v = Math.max(novo(baixo), novo(cima));
      }
      if (c > 1.4 * v && c > 0.012 * this.maximo && c > REGRA.sinal * fundo(mag, fh / bin)) { picos++; forca += c - v; }
      else if (h === 1) primeiro = false; // sem a fundamental, são só harmônicos de outra corda
    }
    return { forca, presente: primeiro && picos >= Math.ceil(n / 2) };
  }

  avaliar(mag) {
    this.maximo = 0;
    for (let i = 20; i < mag.length; i++) if (mag[i] > this.maximo) this.maximo = mag[i];
    const faltou = [];
    let subiram = 0, caiu = 0, ouviu = null, total = 0;
    for (const nota of this.notas) {
      const m = this.medir(mag, nota, this.base);
      const antes = this.base ? this.medir(this.base, nota).forca : 0;
      total += m.forca;
      if (m.forca > 1.15 * antes) subiram++;
      else if (m.forca < REGRA.cai * antes) caiu++; // só está sumindo: não foi tocada de novo
      // Uma nota vizinha recém-tocada indica casa errada. Se a esperada também é harmônico de um
      // baixo do acorde (Mi agudo dentro do Lá grave), ela parece presente mesmo sem ser tocada:
      // aí basta uma vizinha mais fraca para desconfiar.
      const ambigua = this.notas.some((n) => n < nota && harmonicoDe(nota, n));
      let trocada = null, maior = (!ambigua ? 1.5 : this.notas.length > 2 ? 0.7 : 0.3) * m.forca;
      for (let d = -4; d <= 4; d++) {
        const alt = nota + d;
        if (!d || this.explicada(alt)) continue;
        const a = this.medir(mag, alt, this.base, 0.55);
        if (a.presente && a.forca > maior && a.forca > 1.5 * (this.base ? this.medir(this.base, alt).forca : 0)) { maior = a.forca; trocada = alt; }
      }
      if (!m.presente || trocada !== null) { faltou.push(nota); ouviu ??= trocada; }
    }
    if (this.notas.length === 1 && !faltou.length && this.oitavaAbaixo(mag) !== null) { faltou.push(this.notas[0]); ouviu = this.oitavaAbaixo(mag); }
    return { ok: !faltou.length && subiram >= Math.ceil(this.notas.length * REGRA.sobe) && caiu === 0, faltou, ouviu, total };
  }
  // Uma nota mais grave (oitava, ou oitava e quinta, abaixo) contém todos os harmônicos da esperada.
  // Ela se entrega pelos picos que a esperada não teria: em f/2 e 3f/2, ou f/3 e 2f/3.
  oitavaAbaixo(mag) {
    const f = freqDe(this.notas[0]), bin = this.taxa / TAM_FFT;
    const pico = (m, fr) => { const i = Math.round(fr / bin); return Math.max(m[i - 1], m[i], m[i + 1]); };
    for (const [a, b, d] of [[1 / 2, 3 / 2, 12], [1 / 3, 2 / 3, 19]]) {
      if (f * a < 75) continue;
      const nova = (fr) => { const c = pico(mag, fr); return c > 0.3 * pico(mag, f) && c > 5 * fundo(mag, fr / bin) && (!this.base || c > 1.5 * pico(this.base, fr)); };
      if (nova(f * a) && nova(f * b)) return this.notas[0] - d;
    }
    return null;
  }

  // A altura é uma das esperadas ou um harmônico de uma delas?
  explicada(alt) {
    return this.notas.some((n) => harmonicoDe(alt, n));
  }

  // buf: as últimas JANELA amostras. t: relógio em ms. Chamar a cada ~30 ms.
  processar(buf, t) {
    let e = 0;
    const N = 1024;
    for (let i = JANELA - N; i < JANELA; i++) { const d = buf[i] - buf[i - 1]; e += d * d; }
    e = Math.sqrt(e / N);
    this.nivel = e;
    this.ruido = Math.max(1e-5, Math.min(this.ruido * 1.004, e));
    const minimo = Math.min(...this.energias, Infinity);
    this.energias.push(e);
    if (this.energias.length > 6) this.energias.shift();

    const mag = espectro(buf);
    const anterior = this.historico[0] || null;
    this.historico.push(mag);
    if (this.historico.length > 4) this.historico.shift();

    if (t < this.surdoAte || (!this.notas.length && !this.soAtaque)) return null;
    if (e > 1.5 * minimo && e > 3 * this.ruido && e > 0.0003) {
      if (this.soAtaque) return { tipo: 'acerto' };
      if (!this.ataque) { this.ataque = { inicio: t }; if (!this.ligado) this.base = anterior; }
      this.ataque.ultimo = t;
    }
    if (!this.ataque && !this.ligado) return null;
    if (this.ataque && t - this.ataque.inicio < 90) return null;

    const r = this.avaliar(mag);
    // A nota tem que se sustentar: uma batida na mesa soa afinada por um instante e some.
    this.auge = Math.max(this.auge, r.total);
    this.seguidos = r.ok && r.total > REGRA.dura * this.auge ? this.seguidos + 1 : 0;
    if (this.seguidos >= REGRA.vezes) return { tipo: 'acerto' };
    if (this.ataque && t - this.ataque.ultimo > 700) {
      this.ataque = null; this.seguidos = 0; this.auge = 0;
      // Só avisa se ainda há corda soando; barulho do ambiente já sumiu a esta altura.
      const pico = mag.indexOf(this.maximo);
      return this.maximo > 25 * fundo(mag, pico) ? { tipo: 'erro', faltou: r.faltou, ouviu: r.ouviu } : null;
    }
    return null;
  }
}
if (typeof module !== 'undefined') module.exports = { Ouvido, JANELA, REGRA };
