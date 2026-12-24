const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('disco', {
  biblioteca: () => ipcRenderer.invoke('biblioteca'),
  trocarPasta: () => ipcRenderer.invoke('trocar-pasta'),
  abrirDialogo: () => ipcRenderer.invoke('abrir-dialogo'),
  ler: (p) => ipcRenderer.invoke('ler', p),
  salvarTexto: (p, t) => ipcRenderer.invoke('salvar-texto', p, t),
  dadosMusica: (rel, m) => ipcRenderer.invoke('dados-musica', rel, m),
  lerAnalises: () => ipcRenderer.invoke('analises-ler'),
  salvarAnalises: (a) => ipcRenderer.invoke('analises-salvar', a),
  criarPasta: (pai, nome) => ipcRenderer.invoke('criar-pasta', pai, nome),
  renomearPasta: (rel, nome) => ipcRenderer.invoke('renomear-pasta', rel, nome),
  mover: (rel, destino) => ipcRenderer.invoke('mover', rel, destino),
  mostrar: (rel) => ipcRenderer.invoke('mostrar', rel),
  importar: (nome, bytes) => ipcRenderer.invoke('importar', nome, bytes),
  notas: (rel, titulo) => ipcRenderer.invoke('notas', rel, titulo),
  arquivoInicial: () => ipcRenderer.invoke('arquivo-inicial'),
  aoAbrir: (f) => ipcRenderer.on('abrir', (_e, a) => f(a)),
});
