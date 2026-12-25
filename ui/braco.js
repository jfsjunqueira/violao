/* Desenha um pedaço do braço do violão, com as cordas deitadas e a 1ª em cima, como na tablatura. */
const BRACO = { x0: 30, casa: 48, corda: 17, topo: 12, pe: 26, raio: 8.5, solta: 4.5, casas: 5, texto: 4 };
const BRACO_MINI = { x0: 13, casa: 18, corda: 10, topo: 8, pe: 18, raio: 6, solta: 2.8, casas: 4, texto: 3 };

const svg = (tag, attrs = {}, ...filhos) => {
  const e = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  e.append(...filhos);
  return e;
};

/* pontos: [{ corda, casa, dedo, estado, acao? }]. estado: 'posicao' (o normal), 'agora' (toque esta), 'resto' (as outras),
   'certo' (já tocada) ou 'falta' (dedo da posição que não é usado aqui). acao: o que fazer ao clicar.
   pestana: { casa, de, ate }. janela: primeira casa a mostrar. */
function desenharBraco({ pontos, pestana, janela, cordas = 6 }, mini = false) {
  const m = mini ? BRACO_MINI : BRACO;
  const casas = pontos.filter((p) => p.casa).map((p) => p.casa);
  const primeira = janela || casas.length ? Math.max(1, Math.min(janela ?? Infinity, ...casas)) : 1;
  const n = Math.max(m.casas, Math.max(0, ...casas) - primeira + 1);
  const largura = m.x0 + n * m.casa + 6, altura = m.topo + (cordas - 1) * m.corda + m.pe;
  const y = (corda) => m.topo + (corda - 1) * m.corda, x = (casa) => m.x0 + (casa - primeira + 0.5) * m.casa;
  const s = svg('svg', { viewBox: `0 0 ${largura} ${altura}`, width: largura, height: altura, class: mini ? 'braco mini' : 'braco', role: 'group' });

  for (let k = 0; k <= n; k++) {
    const em = m.x0 + k * m.casa;
    s.append(svg('line', { x1: em, x2: em, y1: y(1), y2: y(cordas), class: !k && primeira === 1 ? 'cabeca' : 'traste' }));
  }
  for (let c = 1; c <= cordas; c++) s.append(svg('line', { x1: m.x0, x2: m.x0 + n * m.casa, y1: y(c), y2: y(c), class: 'corda', 'stroke-width': 0.8 + c * 0.22 }));
  for (let k = 0; k < n; k++) s.append(svg('text', { x: x(primeira + k), y: altura - 3, class: 'casa' }, String(primeira + k)));
  if (pestana) {
    const r = m.raio + 1;
    s.append(svg('rect', { x: x(pestana.casa) - r, width: 2 * r, y: y(pestana.ate) - r, height: y(pestana.de) - y(pestana.ate) + 2 * r, rx: r, class: 'pestana' }));
  }
  for (const p of pontos) {
    if (!p.casa) { s.append(svg('circle', { cx: m.x0 - m.solta * 3, cy: y(p.corda), r: m.solta, class: 'solta ' + p.estado })); continue; }
    const g = svg('g', { class: 'ponto ' + p.estado, transform: `translate(${x(p.casa)} ${y(p.corda)})` },
      svg('circle', { r: m.raio }), svg('text', { y: m.texto }, String(p.dedo || '?')));
    if (p.acao) {
      g.setAttribute('role', 'button');
      g.setAttribute('tabindex', 0);
      g.setAttribute('aria-label', `Trocar o dedo ${p.dedo} da ${p.corda}ª corda, casa ${p.casa}`);
      g.append(svg('title', {}, 'Clique para trocar o dedo'));
      g.onclick = () => p.acao(g);
      g.onkeydown = (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); p.acao(g); } };
    }
    s.append(g);
  }
  return s;
}
