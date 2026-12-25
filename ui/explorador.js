/* Lista de músicas: pastas, nomes, dificuldade, favoritas e o que lembramos de cada uma. */
let bib = { raiz: null, itens: [], dados: {} };
let analises = {};
const VERSAO_ANALISE = 1; // aumentar quando o cálculo de dificuldade mudar

const pref = (k, v) => {
  if (v === undefined) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } }
  localStorage.setItem(k, JSON.stringify(v));
};
const semAcento = (s) => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const dadosDe = (rel) => (rel && bib.dados[rel]) || {};
const el = (tag, props = {}, ...filhos) => { const e = Object.assign(document.createElement(tag), props); e.append(...filhos); return e; };

/* ---------- Nomes ---------- */
// Tira endereço de site, datas de vida e "(Guitar Tab)" dos créditos
const limpar = (s) => (s || '').replace(/(https?:\/\/)?(www\.)?[\w-]+\.(com|net|org)(\.\w+)?\S*/gi, '')
  .replace(/\(\s*(c\.\s*)?\d{4}\s*-\s*(\d{4})?\s*\)/g, '').replace(/\((guitar )?tab\)/gi, '').replace(/\s+/g, ' ').replace(/^[\s\-–|]+|[\s\-–|]+$/g, '');
function nomeDoArquivo(nome) {
  let n = nome.replace(/\.[^.]+$/, '').replace(/_/g, ' ');
  if (!n.includes(' ')) n = n.replace(/-/g, ' ');
  n = limpar(n.replace(/\s*[([](ver(s[aã]o)?\.? ?\d+|\d+|guitar pro|tabs?)[)\]]/gi, ''));
  const maiuscula = (s) => s.replace(/(^|\s)(\p{Ll})/gu, (m, a, b) => a + b.toUpperCase());
  let m = n.match(/^(.+?)\s+by\s+(.+)$/i);
  if (m) return { titulo: maiuscula(m[1]), artista: maiuscula(m[2]) };
  m = n.match(/^(.+?)\s+[-–]\s+(.+)$/); // padrão mais comum: "Artista - Título"
  if (m) return { titulo: maiuscula(m[2]), artista: maiuscula(m[1]) };
  return { titulo: maiuscula(n), artista: '' };
}
function creditos(s, nome) {
  const arq = nomeDoArquivo(nome);
  const comData = (t) => (/\(\s*\d{4}\s*-/.test(t || '') ? t : '');
  const autor = [s.artist, comData(s.subTitle), s.music, s.words].map(limpar)
    .find((t) => t && !/^(arr|arranged|arranjo|fingering|fingered|revis|transcri)/i.test(t));
  return { titulo: limpar(s.title) || arq.titulo, artista: autor || arq.artista };
}
function apresentar(arq) {
  const d = dadosDe(arq.rel), a = analises[arq.rel] || nomeDoArquivo(arq.nome);
  return { titulo: d.titulo || a.titulo || arq.nome, artista: d.artista ?? a.artista ?? '', dif: a.dif || null };
}
function analisar(s, nome) {
  const faixa = s.tracks.find(temTab);
  return { ...creditos(s, nome), dif: faixa ? notaDificuldade(medirDificuldade(faixa)) : null };
}
function apresentarAtual(s) {
  if (atual.rel && analises[atual.rel]) return apresentar(atual);
  const a = analisar(s, atual.nome), d = dadosDe(atual.rel);
  return { ...a, titulo: d.titulo || a.titulo, artista: d.artista || a.artista };
}
function etiqueta(e, dif) {
  e.className = 'nivel' + (dif ? ' n' + dif.nivel : '');
  e.textContent = dif ? NIVEIS[dif.nivel - 1] : '';
  e.title = dif ? 'Dificuldade ' + dif.nota.toLocaleString('pt-BR') + ' de 10: ' + dif.motivos.join(', ') : '';
  e.hidden = !dif;
  return e;
}
const mostrarNivel = (dif) => etiqueta($('nivelTopo'), dif);

/* ---------- Lista ---------- */
const todas = (itens = bib.itens) => itens.flatMap((i) => (i.tipo === 'pasta' ? todas(i.filhos) : [i]));
const pastas = (itens = bib.itens, antes = '') => itens.filter((i) => i.tipo === 'pasta')
  .flatMap((i) => [{ rel: i.rel, nome: antes + i.nome }, ...pastas(i.filhos, antes + i.nome + ' / ')]);

function ordenar(itens) {
  const modo = $('ordem').value;
  const nome = (i) => (i.tipo === 'pasta' ? i.nome : apresentar(i.arq).titulo);
  const chave = {
    nome: () => 0,
    artista: (a, b) => (apresentar(a.arq).artista || 'zzz').localeCompare(apresentar(b.arq).artista || 'zzz', 'pt-BR'),
    dificuldade: (a, b) => (apresentar(a.arq).dif?.nota ?? 99) - (apresentar(b.arq).dif?.nota ?? 99),
    recentes: (a, b) => (dadosDe(b.arq.rel).ultima || 0) - (dadosDe(a.arq.rel).ultima || 0),
  }[modo];
  return [...itens].sort((a, b) => (b.tipo === 'pasta') - (a.tipo === 'pasta') ||
    (a.tipo !== 'pasta' && chave(a, b)) || nome(a).localeCompare(nome(b), 'pt-BR', { numeric: true }));
}

function linhaMusica(i) {
  const ap = apresentar(i.arq), fav = !!dadosDe(i.arq.rel).favorita;
  const abre = el('button', { className: 'abre' }, el('span', { className: 't', textContent: i.tipo === 'solto' ? i.arq.nome : ap.titulo }));
  abre.dataset.caminho = i.arq.caminho;
  abre.onclick = () => abrir(i.arq);
  const baixo = el('span', { className: 'b' });
  if (i.tipo === 'musica') baixo.append(etiqueta(el('span'), ap.dif), el('span', { className: 'a', textContent: ap.artista }));
  abre.append(baixo);
  const linha = el('div', { className: 'musica', draggable: true }, abre);
  if (i.tipo === 'musica') {
    const estrela = el('button', { className: 'estrela', textContent: fav ? '★' : '☆', title: fav ? 'Tirar das favoritas' : 'Marcar como favorita' });
    estrela.setAttribute('aria-label', estrela.title + ': ' + ap.titulo);
    estrela.setAttribute('aria-pressed', fav);
    estrela.onclick = () => mudar(i.arq.rel, { favorita: !fav });
    linha.append(estrela);
  }
  if (i.anexos?.length) {
    abre.after(el('div', { className: 'anexos' }, ...i.anexos.map((a) => {
      const b = el('button', { textContent: a.tipo === 'texto' ? a.nome.replace(/\.txt$/i, '') : a.nome.split('.').pop().toLowerCase(), title: a.nome });
      b.dataset.caminho = a.caminho;
      b.onclick = () => abrir(a);
      return b;
    })));
  }
  const mais = el('button', { className: 'mais', textContent: '⋯', title: 'Mais opções' });
  mais.setAttribute('aria-label', 'Mais opções: ' + ap.titulo);
  mais.onclick = () => { const r = mais.getBoundingClientRect(); menuMusica(i, r.right, r.bottom); };
  linha.append(mais);
  linha.oncontextmenu = (e) => { e.preventDefault(); menuMusica(i, e.clientX, e.clientY); };
  linha.ondragstart = (e) => { e.stopPropagation(); e.dataTransfer.setData('text/violao', i.mover); e.dataTransfer.effectAllowed = 'move'; };
  return linha;
}

function aceitarSolta(alvo, rel) {
  const vale = (e) => e.dataTransfer.types.includes('text/violao');
  alvo.addEventListener('dragover', (e) => { if (vale(e)) { e.preventDefault(); e.stopPropagation(); alvo.classList.add('recebe'); } });
  alvo.addEventListener('dragleave', (e) => { if (!alvo.contains(e.relatedTarget)) alvo.classList.remove('recebe'); });
  alvo.addEventListener('drop', (e) => {
    if (!vale(e)) return;
    e.preventDefault(); e.stopPropagation();
    alvo.classList.remove('recebe');
    mover(e.dataTransfer.getData('text/violao'), rel);
  });
}

function blocoPasta(p, especial = false) {
  const fechadas = pref('fechadas') || [];
  const chave = especial ? '*favoritas' : p.rel;
  const d = el('details', { open: !fechadas.includes(chave) });
  const s = el('summary', {}, el('span', { textContent: p.nome }), el('span', { className: 'conta', textContent: todas(p.filhos).length }));
  const dentro = el('div', {}, ...ordenar(p.filhos).map(desenharItem));
  if (!p.filhos.length) dentro.append(el('p', { textContent: 'Vazia. Arraste músicas para cá.' }));
  d.append(s, dentro);
  d.ontoggle = () => {
    const f = new Set(pref('fechadas') || []);
    d.open ? f.delete(chave) : f.add(chave);
    pref('fechadas', [...f]);
  };
  if (!especial) {
    aceitarSolta(d, p.rel);
    s.oncontextmenu = (e) => { e.preventDefault(); menuPasta(p, e.clientX, e.clientY); };
    const mais = el('button', { className: 'mais', textContent: '⋯', title: 'Opções da pasta' });
    mais.setAttribute('aria-label', 'Opções da pasta ' + p.nome);
    mais.onclick = (e) => { e.preventDefault(); const r = mais.getBoundingClientRect(); menuPasta(p, r.right, r.bottom); };
    s.append(mais);
  }
  return d;
}
const desenharItem = (i) => (i.tipo === 'pasta' ? blocoPasta(i) : linhaMusica(i));

function desenharLista() {
  const alvo = $('biblioteca'), rolagem = alvo.scrollTop;
  const termos = semAcento($('busca').value).split(/\s+/).filter(Boolean);
  let nos;
  if (termos.length) {
    const achadas = todas().filter((i) => {
      const ap = apresentar(i.arq);
      const texto = semAcento([ap.titulo, ap.artista, i.arq.rel, ap.dif && NIVEIS[ap.dif.nivel - 1]].join(' '));
      return termos.every((t) => texto.includes(t));
    });
    nos = ordenar(achadas).map(linhaMusica);
    if (!nos.length) nos = [el('p', { textContent: 'Nada encontrado.' })];
  } else {
    const favs = todas().filter((i) => dadosDe(i.arq.rel).favorita);
    nos = [...(favs.length ? [blocoPasta({ nome: 'Favoritas', filhos: favs }, true)] : []), ...ordenar(bib.itens).map(desenharItem)];
    if (!bib.itens.length) nos = [el('p', { textContent: bib.raiz ? 'Nenhuma música nesta pasta ainda.' : 'Clique em "Trocar pasta" para escolher onde ficam suas músicas.' })];
  }
  alvo.replaceChildren(...nos);
  alvo.scrollTop = rolagem;
  marcarAtual();
}
function marcarAtual() {
  document.querySelectorAll('#biblioteca [data-caminho]').forEach((b) => {
    const sim = !!atual && b.dataset.caminho === atual.caminho;
    b.setAttribute('aria-current', sim);
    if (b.classList.contains('abre')) b.parentElement.classList.toggle('atual', sim);
  });
}

async function carregarBiblioteca() {
  bib = await disco.biblioteca();
  $('pasta').title = bib.raiz || '';
  desenharLista();
  await analisarNovas();
}
let analisando = null;
function analisarNovas() {
  analisando = (analisando || Promise.resolve()).then(async () => {
    const novas = todas().filter((i) => {
      const a = analises[i.arq.rel];
      return i.tipo === 'musica' && !(a && a.v === VERSAO_ANALISE && a.mtime === i.mtime && a.tam === i.tam);
    });
    if (!novas.length) return;
    const cfg = new alphaTab.Settings();
    for (const [n, i] of novas.entries()) {
      let a;
      try { a = analisar(alphaTab.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(await disco.ler(i.arq.caminho)), cfg), i.arq.nome); }
      catch (e) { console.warn('Sem análise para', i.arq.rel, e); a = nomeDoArquivo(i.arq.nome); }
      analises[i.arq.rel] = { ...a, v: VERSAO_ANALISE, mtime: i.mtime, tam: i.tam };
      if (n % 6 === 5) desenharLista();
      await new Promise((r) => setTimeout(r)); // não trava a tela
    }
    const vivas = new Set(todas().map((i) => i.arq.rel));
    for (const k of Object.keys(analises)) if (!vivas.has(k)) delete analises[k];
    desenharLista();
    await disco.salvarAnalises(analises);
  }).catch((e) => console.error(e));
  return analisando;
}

/* ---------- Ações ---------- */
const mensagemDe = (e) => e.message.replace(/^Error invoking remote method '[^']+': (Error: )?/, '');
async function tentar(f) {
  try { avisar(''); return await f(); } catch (e) { avisar(/EPERM|EBUSY|EACCES/.test(e.message) ? 'O Windows não deixou: há algum arquivo dessa pasta aberto em outro programa.' : mensagemDe(e)); }
}
async function mudarDados(rel, m) { bib.dados[rel] = await disco.dadosMusica(rel, m); }
async function mudar(rel, m) {
  await mudarDados(rel, m);
  desenharLista();
}
function seguir({ de, para }) { // mantém a música aberta, as análises e as pastas fechadas depois de mover ou renomear
  const nova = (r) => (r === de || r.startsWith(de + '/') ? para + r.slice(de.length) : r);
  if (atual?.rel) atual = { ...atual, rel: nova(atual.rel) };
  if (estudo.rel) estudo.rel = nova(estudo.rel);
  analises = Object.fromEntries(Object.entries(analises).map(([k, v]) => [nova(k), v]));
  pref('fechadas', (pref('fechadas') || []).map(nova));
  if (pref('ultima')) pref('ultima', nova(pref('ultima')));
}
async function recarregar(troca) {
  if (troca) seguir(troca);
  await carregarBiblioteca();
  if (atual?.rel) {
    const a = todas().flatMap((i) => [i.arq, ...(i.anexos || [])]).find((x) => x.rel === atual.rel);
    if (a) atual = a;
    marcarAtual();
  }
  if (troca) disco.salvarAnalises(analises);
}
// As gravações adiadas usam o caminho atual da música, então saem antes de mudar o lugar dela
const mover = (rel, destino) => tentar(async () => { await descarregar(); await recarregar(await disco.mover(rel, destino)); });

function perguntar(titulo, ok, campos) {
  const d = $('dialogo');
  d.querySelector('h2').textContent = titulo;
  d.querySelector('.principal').textContent = ok;
  const entradas = campos.map((c) => {
    const e = c.opcoes ? el('select', {}, ...c.opcoes.map(([v, t]) => new Option(t, v))) : el('input', { type: 'text', value: c.valor || '', required: !!c.exige, maxLength: 120 });
    return e;
  });
  d.querySelector('.campos').replaceChildren(...campos.map((c, i) => el('label', {}, c.rotulo, entradas[i])));
  d.returnValue = '';
  d.showModal();
  entradas[0].focus(); entradas[0].select?.();
  return new Promise((r) => { d.onclose = () => r(d.returnValue === 'ok' ? entradas.map((e) => e.value.trim()) : null); });
}
// Enter em um campo confirma (o primeiro botão do formulário é Cancelar)
$('dialogo').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && e.target.matches('input, select')) { e.preventDefault(); $('dialogo').querySelector('.principal').click(); }
});

function abrirMenu(x, y, itens) {
  const m = $('menu'), volta = document.activeElement;
  m.replaceChildren(...itens.map(([txt, f]) => { const b = el('button', { textContent: txt }); b.setAttribute('role', 'menuitem'); b.onclick = () => { m.hidden = true; f(); }; return b; }));
  m.hidden = false;
  m.style.left = Math.max(8, Math.min(x, innerWidth - m.offsetWidth - 8)) + 'px';
  m.style.top = Math.max(8, Math.min(y, innerHeight - m.offsetHeight - 8)) + 'px';
  m.firstChild.focus();
  m.onkeydown = (e) => {
    const b = [...m.children], k = b.indexOf(document.activeElement);
    if (e.key === 'ArrowDown') { e.preventDefault(); b[(k + 1) % b.length].focus(); }
    if (e.key === 'ArrowUp') { e.preventDefault(); b[(k - 1 + b.length) % b.length].focus(); }
    if (e.key === 'Escape') { m.hidden = true; volta?.focus(); }
  };
}
addEventListener('pointerdown', (e) => { if (!e.target.closest('#menu')) $('menu').hidden = true; }, true);

async function novaPasta(pai = '') {
  const r = await perguntar('Nova pasta', 'Criar', [{ rotulo: 'Nome', exige: true }]);
  if (r?.[0]) await tentar(async () => { await disco.criarPasta(pai, r[0]); await carregarBiblioteca(); });
}
function menuPasta(p, x, y) {
  abrirMenu(x, y, [
    ['Renomear…', async () => {
      const r = await perguntar('Renomear pasta', 'Renomear', [{ rotulo: 'Nome', valor: p.nome, exige: true }]);
      if (r?.[0]) tentar(async () => { await descarregar(); await recarregar(await disco.renomearPasta(p.rel, r[0])); });
    }],
    ['Nova pasta aqui dentro…', () => novaPasta(p.rel)],
    ['Mostrar no Windows', () => tentar(() => disco.mostrar(p.rel))],
  ]);
}
function menuMusica(i, x, y) {
  const ap = apresentar(i.arq), rel = i.arq.rel;
  const destinos = [['', 'Fora das pastas'], ...pastas().map((p) => [p.rel, p.nome])];
  const itens = [
    ['Mover para…', async () => {
      const r = await perguntar('Mover "' + ap.titulo + '"', 'Mover', [{ rotulo: 'Pasta', opcoes: destinos }]);
      if (r) mover(i.mover, r[0]);
    }],
    ['Mostrar no Windows', () => tentar(() => disco.mostrar(rel))],
  ];
  if (i.tipo === 'musica') {
    itens.unshift(['Editar nome e artista…', async () => {
      const r = await perguntar('Editar nome e artista', 'Salvar', [{ rotulo: 'Nome', valor: ap.titulo }, { rotulo: 'Artista', valor: ap.artista }]);
      if (!r) return;
      await mudar(rel, { titulo: r[0], artista: r[1] });
      if (atual?.rel === rel) atualizarCabecalho();
    }]);
    if (i.pastaPropria) itens.splice(1, 0, ['Anotações', () => tentar(async () => { const a = await disco.notas(i.mover, ap.titulo); await carregarBiblioteca(); abrir(a); })]);
  }
  abrirMenu(x, y, itens);
}
function atualizarCabecalho() {
  const ap = apresentar(atual);
  $('titulo').textContent = ap.titulo;
  $('sub').textContent = [ap.artista, ...$('sub').textContent.split(' · ').slice(-2)].filter(Boolean).join(' · ');
}

/* ---------- O que lembramos de cada música ---------- */
let timerEstado = null, pendente = null;
function guardarEstado() {
  if (!carga.pronta || !atual?.rel || atual.tipo !== 'tab') return;
  const num = (id) => parseInt($(id).value, 10) || null;
  pendente = [atual.rel, { vel: +$('vel').value === 100 ? null : +$('vel').value, de: num('de'), ate: num('ate') }];
  clearTimeout(timerEstado);
  timerEstado = setTimeout(descarregar, 700);
}
async function descarregar() {
  clearTimeout(timerEstado);
  const p = pendente;
  pendente = null;
  if (p) await mudarDados(...p);
  if (estudo.novos && estudo.rel === atual?.rel) await salvarEstudo();
}

// Tempo de estudo: conta com a música tocando ou praticando (e parando depois de 1 min sem acertar nada)
const estudo = { rel: null, segundos: 0, novos: 0 };
function abrirEstudo() {
  Object.assign(estudo, { rel: atual.tipo === 'tab' ? atual.rel : null, segundos: dadosDe(atual.rel).segundos || 0, novos: 0 });
  if (atual.rel && atual.tipo === 'tab') pref('ultima', atual.rel);
  mostrarEstudo();
}
function mostrarEstudo() {
  const m = Math.floor(estudo.segundos / 60);
  $('estudo').textContent = !estudo.rel || m < 1 ? '' : 'Estudo: ' + (m < 60 ? m + ' min' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min');
}
async function salvarEstudo() {
  estudo.novos = 0;
  await mudarDados(estudo.rel, { segundos: estudo.segundos, ultima: Date.now() });
}
function fecharEstudo() {
  if (pendente) descarregar();
  if (estudo.rel && estudo.novos) salvarEstudo();
}
addEventListener('beforeunload', fecharEstudo);
setInterval(() => {
  if (!estudo.rel) return;
  if (tocando || (pratica.ativa && performance.now() - (pratica.ultimoAvanco || 0) < 60000)) {
    estudo.segundos++; estudo.novos++;
    mostrarEstudo();
    if (estudo.novos >= 15) salvarEstudo().catch((e) => console.error(e));
  }
}, 1000);

/* ---------- Aparência e preferências ---------- */
function alternarLateral(abrir = document.body.classList.contains('sem-lateral')) {
  document.body.classList.toggle('sem-lateral', !abrir);
  $('lateral').inert = !abrir;
  $('alternaLateral').setAttribute('aria-expanded', abrir);
  pref('lateral', abrir);
}
function aplicarTema(t) { document.documentElement.dataset.tema = t; pref('tema', t); }

async function iniciarExplorador() {
  aplicarTema(pref('tema') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'escuro' : 'claro'));
  alternarLateral(pref('lateral') ?? true);
  $('ordem').value = pref('ordem') || 'nome';
  for (const id of ['zoom', 'perfil', 'volume']) {
    if (pref(id) !== null) $(id).value = pref(id);
    $(id).addEventListener('change', () => pref(id, $(id).value));
  }
  if (['nada', 'numeros', 'desenhos'].includes(pref('mao'))) mao.modo = pref('mao');
  marcarModoDaMao();
  verAba(pref('aba') === 'aprender' ? 'aprender' : 'musicas');
  $('alternaLateral').onclick = () => alternarLateral();
  $('tema').onclick = () => aplicarTema(document.documentElement.dataset.tema === 'escuro' ? 'claro' : 'escuro');
  $('ordem').onchange = () => { pref('ordem', $('ordem').value); desenharLista(); };
  $('busca').oninput = desenharLista;
  $('busca').onkeydown = (e) => {
    if (e.key === 'Enter') document.querySelector('#biblioteca .abre')?.click();
    if (e.key === 'Escape') { $('busca').value = ''; desenharLista(); }
  };
  $('novaPasta').onclick = () => novaPasta();
  $('atualizar').onclick = () => tentar(() => carregarBiblioteca());
  $('pasta').onclick = () => tentar(async () => { await descarregar(); if (await disco.trocarPasta()) { analises = {}; await carregarBiblioteca(); } });
  $('guardar').onclick = () => tentar(async () => {
    const a = await disco.importar(atual.nome, bytesAtuais);
    await carregarBiblioteca();
    await abrir(a);
  });
  aceitarSolta($('biblioteca'), '');
  analises = await disco.lerAnalises();
  const pronto = carregarBiblioteca();
  const inicial = await disco.arquivoInicial();
  if (inicial) { await pronto; return abrir(inicial); }
  await pronto;
  const ultima = todas().find((i) => i.arq.rel === pref('ultima'));
  if (ultima && !atual) abrir(ultima.arq);
}
