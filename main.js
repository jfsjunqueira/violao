const { app, BrowserWindow, protocol, ipcMain, dialog, shell, Menu, session } = require('electron');
const fs = require('fs/promises');
const fsSync = require('fs');
const path = require('path');

const EXT = {
  tab: ['.gp', '.gp3', '.gp4', '.gp5', '.gpx', '.musicxml', '.mxl', '.xml', '.cap', '.capx', '.alphatex'],
  pdf: ['.pdf'],
  texto: ['.txt'],
  audio: ['.mp3', '.wav', '.ogg', '.m4a', '.flac'],
};
const TODAS = Object.values(EXT).flat().map((e) => e.slice(1));
const tipoDe = (p) => Object.keys(EXT).find((k) => EXT[k].includes(path.extname(p).toLowerCase()));

const ALPHATAB = path.join(__dirname, 'node_modules', '@coderline', 'alphatab', 'dist');
const UI = path.join(__dirname, 'ui');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.otf': 'font/otf', '.svg': 'image/svg+xml',
};

// Esquema próprio: permite workers, áudio e fontes sem precisar de servidor.
protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } },
]);

let win;
let raiz = null;
const liberados = new Set(); // arquivos fora da pasta que o usuário abriu explicitamente
const arqConfig = () => path.join(app.getPath('userData'), 'config.json');

function dentroDe(base, alvo) {
  const r = path.relative(base, alvo);
  return r !== '' && !r.startsWith('..') && !path.isAbsolute(r);
}
function permitido(p) {
  const alvo = path.resolve(p);
  if (!tipoDe(alvo)) throw new Error('Formato não reconhecido.');
  if (!liberados.has(alvo) && !(raiz && dentroDe(raiz, alvo))) throw new Error('Arquivo fora da pasta de músicas.');
  return alvo;
}
const relDe = (p) => path.relative(raiz, p).split(path.sep).join('/');
function info(p) {
  const a = { caminho: p, nome: path.basename(p), tipo: tipoDe(p) };
  if (raiz && dentroDe(raiz, p)) a.rel = relDe(p);
  return a;
}

async function gravarJson(arq, obj) {
  await fs.writeFile(arq + '.tmp', JSON.stringify(obj, null, 1));
  await fs.rename(arq + '.tmp', arq); // troca de uma vez: não deixa arquivo pela metade
}

async function carregarConfig() {
  try { raiz = JSON.parse(await fs.readFile(arqConfig(), 'utf8')).raiz; } catch {}
  if (!raiz || !fsSync.existsSync(raiz)) {
    const padrao = path.join(app.getPath('music'), 'violao');
    raiz = fsSync.existsSync(padrao) ? padrao : null;
  }
  await carregarDados();
}

/* Dados do usuário sobre cada música (nome editado, favorita, velocidade...), guardados junto das músicas */
let dados = {};
let fila = Promise.resolve();
const arqDados = () => path.join(raiz, 'biblioteca.json');
async function carregarDados() {
  dados = {};
  if (!raiz || !fsSync.existsSync(arqDados())) return;
  try { dados = JSON.parse(await fs.readFile(arqDados(), 'utf8')).musicas || {}; }
  catch { await fs.rename(arqDados(), arqDados() + '.com-defeito').catch(() => {}); }
}
function salvarDados() {
  const arq = arqDados();
  fila = fila.catch(() => {}).then(() => gravarJson(arq, { versao: 1, musicas: dados }));
  return fila;
}
function trocarChaves(de, para) {
  for (const k of Object.keys(dados)) {
    if (k === de || k.startsWith(de + '/')) { dados[para + k.slice(de.length)] = dados[k]; delete dados[k]; }
  }
}

const porNome = (a, b) => a.localeCompare(b, 'pt-BR', { numeric: true });
// Uma pasta com uma única tablatura é uma música, e o resto dela (PDF, notas, áudio) são anexos.
async function listar(dir, nivel = 0) {
  if (nivel > 6) return null;
  const itens = await fs.readdir(dir, { withFileTypes: true }).catch(() => []);
  if (nivel > 0 && itens.some((i) => i.name === 'package.json')) return null; // este programa e outros projetos
  const pastas = [], arquivos = [];
  for (const i of itens.sort((a, b) => porNome(a.name, b.name))) {
    if (i.name.startsWith('.') || i.name === 'node_modules') continue;
    const p = path.join(dir, i.name);
    if (i.isDirectory()) { const f = await listar(p, nivel + 1); if (f) pastas.push(f); }
    else if (i.isFile() && tipoDe(p)) arquivos.push(info(p));
  }
  const tabs = arquivos.filter((a) => a.tipo === 'tab');
  const musica = async (arq, mover, anexos) => {
    const st = await fs.stat(arq.caminho);
    return { tipo: 'musica', arq, mover, anexos, pastaPropria: mover !== arq.rel, mtime: st.mtimeMs, tam: st.size };
  };
  if (nivel > 0 && !pastas.length && tabs.length === 1) return musica(tabs[0], relDe(dir), arquivos.filter((a) => a !== tabs[0]));
  const filhos = [...pastas];
  for (const a of arquivos) filhos.push(a.tipo === 'tab' ? await musica(a, a.rel, []) : { tipo: 'solto', arq: a, mover: a.rel });
  return { tipo: 'pasta', nome: path.basename(dir), rel: nivel ? relDe(dir) : '', filhos };
}

function caminhoNaRaiz(rel, aceitaRaiz = false) {
  if (!raiz) throw new Error('Escolha primeiro a pasta das músicas.');
  const alvo = path.resolve(raiz, String(rel));
  if (!(aceitaRaiz && alvo === path.resolve(raiz)) && !dentroDe(raiz, alvo)) throw new Error('Caminho fora da pasta de músicas.');
  return alvo;
}
function pastaDestino(rel) {
  const p = caminhoNaRaiz(rel, true);
  if (!fsSync.statSync(p).isDirectory() || (p !== path.resolve(raiz) && fsSync.existsSync(path.join(p, 'package.json')))) throw new Error('Pasta inválida.');
  return p;
}
function nomeValido(nome) {
  const n = String(nome).replace(/[<>:"/\\|?*\x00-\x1f]/g, '').trim().replace(/[. ]+$/, '').slice(0, 80);
  if (!n || n.startsWith('.') || /^(con|prn|aux|nul|com\d|lpt\d)$/i.test(n)) throw new Error('Esse nome não pode ser usado.');
  return n;
}
async function moverPara(de, para) {
  if (de === para) return { de: relDe(de), para: relDe(para) };
  if (para.startsWith(de + path.sep)) throw new Error('Não dá para mover uma pasta para dentro dela mesma.');
  if (fsSync.existsSync(para) && de.toLowerCase() !== para.toLowerCase()) throw new Error('Já existe algo com esse nome lá.');
  const r = { de: relDe(de), para: relDe(para) };
  await fs.rename(de, para);
  trocarChaves(r.de, r.para);
  await salvarDados();
  return r;
}

function arquivoDosArgumentos(argv) {
  const p = argv.slice(1).find((a) => !a.startsWith('-') && tipoDe(a) && fsSync.existsSync(a));
  if (!p) return null;
  const alvo = path.resolve(p);
  liberados.add(alvo);
  return info(alvo);
}

ipcMain.handle('biblioteca', async () => {
  if (!raiz) return { raiz, itens: [], dados: {} };
  const itens = (await listar(raiz)).filhos;
  // Música movida pelo Explorador do Windows: reencontra os dados dela pelo nome do arquivo
  const rels = [];
  (function anda(l) { for (const i of l) i.tipo === 'pasta' ? anda(i.filhos) : i.tipo === 'musica' && rels.push(i.arq.rel); })(itens);
  let mudou = false;
  for (const k of Object.keys(dados).filter((k) => !rels.includes(k))) {
    const iguais = rels.filter((r) => path.posix.basename(r) === path.posix.basename(k) && !dados[r]);
    if (iguais.length === 1) { dados[iguais[0]] = dados[k]; delete dados[k]; mudou = true; }
  }
  if (mudou) await salvarDados();
  return { raiz, itens, dados };
});
// dedos: nota -> dedo escolhido pelo usuário. aprendido: etapa do roteiro -> quando foi concluída
const CAMPOS = { titulo: 'string', artista: 'string', favorita: 'boolean', vel: 'number', de: 'number', ate: 'number', segundos: 'number', ultima: 'number', dedos: 'object', aprendido: 'object' };
const soNumeros = (o) => Object.fromEntries(Object.entries(o).filter(([k, v]) => k.length < 60 && Number.isFinite(v)).slice(0, 20000));
ipcMain.handle('dados-musica', async (_e, rel, mudancas) => {
  caminhoNaRaiz(rel);
  const d = { ...(dados[rel] || {}) };
  for (const [k, v] of Object.entries(mudancas)) {
    if (!(k in CAMPOS)) continue;
    if (v === null || v === '' || v === false) delete d[k];
    else if (typeof v === CAMPOS[k]) d[k] = typeof v === 'string' ? v.slice(0, 200) : typeof v === 'object' ? soNumeros(v) : v;
  }
  if (Object.keys(d).length) dados[rel] = d; else delete dados[rel];
  await salvarDados();
  return d;
});
const arqAnalises = () => path.join(app.getPath('userData'), 'analises.json');
ipcMain.handle('analises-ler', async () => { try { return JSON.parse(await fs.readFile(arqAnalises(), 'utf8')); } catch { return {}; } });
ipcMain.handle('analises-salvar', (_e, a) => gravarJson(arqAnalises(), a));
ipcMain.handle('criar-pasta', async (_e, pai, nome) => { await fs.mkdir(path.join(pastaDestino(pai), nomeValido(nome))); });
ipcMain.handle('renomear-pasta', async (_e, rel, nome) => { const p = caminhoNaRaiz(rel); pastaDestino(rel); return moverPara(p, path.join(path.dirname(p), nomeValido(nome))); });
ipcMain.handle('mover', async (_e, rel, destino) => { const p = caminhoNaRaiz(rel); return moverPara(p, path.join(pastaDestino(destino), path.basename(p))); });
ipcMain.handle('mostrar', (_e, rel) => { const p = caminhoNaRaiz(rel, true); if (p === path.resolve(raiz)) shell.openPath(p); else shell.showItemInFolder(p); });
ipcMain.handle('importar', async (_e, nome, bytes) => {
  const arq = path.basename(String(nome));
  if (!tipoDe(arq)) throw new Error('Formato não reconhecido.');
  const ext = path.extname(arq), base = nomeValido(path.basename(arq, ext));
  const pasta = path.join(caminhoNaRaiz('', true), base);
  await fs.mkdir(pasta).catch((e) => { throw e.code === 'EEXIST' ? new Error('Já existe uma música com esse nome.') : e; });
  await fs.writeFile(path.join(pasta, base + ext), Buffer.from(bytes), { flag: 'wx' });
  return info(path.join(pasta, base + ext));
});
ipcMain.handle('notas', async (_e, relPasta, titulo) => {
  const p = path.join(pastaDestino(relPasta), 'notas.txt');
  await fs.writeFile(p, `${titulo}\n\nONDE PAREI\n\n\nTRECHOS DIFÍCEIS\n\n\nDIÁRIO\n`, { flag: 'wx' }).catch((e) => { if (e.code !== 'EEXIST') throw e; });
  return info(p);
});
ipcMain.handle('trocar-pasta', async () => {
  const r = await dialog.showOpenDialog(win, { title: 'Pasta das músicas', properties: ['openDirectory'], defaultPath: raiz || undefined });
  if (r.canceled) return false;
  await fila.catch(() => {});
  raiz = r.filePaths[0];
  await carregarDados();
  await fs.writeFile(arqConfig(), JSON.stringify({ raiz }));
  return true;
});
ipcMain.handle('abrir-dialogo', async () => {
  const r = await dialog.showOpenDialog(win, {
    title: 'Abrir tablatura', defaultPath: raiz || undefined, properties: ['openFile'],
    filters: [{ name: 'Tablaturas, PDF, texto e áudio', extensions: TODAS }],
  });
  if (r.canceled) return null;
  liberados.add(path.resolve(r.filePaths[0]));
  return info(path.resolve(r.filePaths[0]));
});
ipcMain.handle('ler', async (_e, p) => fs.readFile(permitido(p)));
ipcMain.handle('salvar-texto', async (_e, p, texto) => {
  const alvo = permitido(p);
  if (tipoDe(alvo) !== 'texto') throw new Error('Só arquivos .txt podem ser salvos.');
  await fs.writeFile(alvo, String(texto), 'utf8');
});
ipcMain.handle('arquivo-inicial', () => arquivoDosArgumentos(process.argv));

function criarJanela() {
  win = new BrowserWindow({
    width: 1280, height: 820, minWidth: 820, minHeight: 520, backgroundColor: '#f4efe6', title: 'Violão',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), plugins: true, backgroundThrottling: false },
  });
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) shell.openExternal(url);
    return { action: 'deny' };
  });
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  win.loadURL('app://violao/ui/index.html');
}

if (!app.requestSingleInstanceLock()) app.quit();
else {
  app.on('second-instance', (_e, argv) => {
    if (!win) return;
    if (win.isMinimized()) win.restore();
    win.focus();
    const a = arquivoDosArgumentos(argv);
    if (a) win.webContents.send('abrir', a);
  });
  app.whenReady().then(async () => {
    Menu.setApplicationMenu(null);
    protocol.handle('app', async (req) => {
      const partes = decodeURIComponent(new URL(req.url).pathname).split('/').filter(Boolean);
      const base = { ui: UI, alphatab: ALPHATAB }[partes.shift()];
      const alvo = base && path.join(base, ...partes);
      if (!alvo || !dentroDe(base, alvo)) return new Response('', { status: 404 });
      try {
        return new Response(await fs.readFile(alvo), {
          headers: { 'content-type': MIME[path.extname(alvo)] || 'application/octet-stream' },
        });
      } catch { return new Response('', { status: 404 }); }
    });
    // Só o microfone, e só para a própria interface
    session.defaultSession.setPermissionRequestHandler((wc, tipo, responder, d) => {
      responder(tipo === 'media' && d.requestingUrl.startsWith('app://violao/') && !(d.mediaTypes || []).includes('video'));
    });
    await carregarConfig();
    criarJanela();
  });
  app.on('window-all-closed', () => fila.catch(() => {}).then(() => app.quit()));
}
