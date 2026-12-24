// Desenha o ícone e gera icone/violao.ico. Uso: npx electron ferramentas/gerar-icone.js
const { app, BrowserWindow } = require('electron'), fs = require('fs'), path = require('path');
const DIR = path.join(__dirname, '..', 'icone');
const corpo = 'M128 104 C150 104 165 113 165 131 C165 146 157 149 157 159 C157 170 179 177 179 204 C179 232 157 246 128 246 C99 246 77 232 77 204 C77 177 99 170 99 159 C99 149 91 146 91 131 C91 113 106 104 128 104Z';
function svg(simples) {
  const cordas = simples ? '' : [-7.5, -4.5, -1.5, 1.5, 4.5, 7.5].map((x) => `<path d="M${128 + x} 22V214" stroke="#fff3dc" stroke-width="1" opacity=".85"/>`).join('');
  const trastes = simples ? '' : [58, 72, 85, 97, 108, 118, 127].map((y) => `<path d="M117 ${y}h22" stroke="#d9b98c" stroke-width="1.6"/>`).join('');
  const tarraxas = [16, 27, 38].map((y) => `<path d="M106 ${y}h44" stroke="#f6e3c2" stroke-width="${simples ? 7 : 5.5}" stroke-linecap="round"/>`).join('');
  const g = simples ? 'translate(128 128) rotate(42) scale(1.12) translate(-128 -134)' : 'translate(128 128) rotate(42) scale(.98) translate(-128 -130)';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" fill="none">
<defs><linearGradient id="f" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#b94c24"/><stop offset="1" stop-color="#7d2c12"/></linearGradient>
<linearGradient id="m" x1="77" y1="0" x2="179" y2="0" gradientUnits="userSpaceOnUse"><stop stop-color="#f7c778"/><stop offset="1" stop-color="#e59a45"/></linearGradient></defs>
<rect x="6" y="6" width="244" height="244" rx="56" fill="url(#f)"/>
<g transform="${g}">
${simples ? '' : `<path d="${corpo}" fill="#3a1408" opacity=".35" transform="translate(7 5)"/>`}
<path d="${corpo}" fill="url(#m)" stroke="#4a2110" stroke-width="${simples ? 9 : 5}"/>
<circle cx="128" cy="160" r="${simples ? 20 : 18}" fill="#2f1a10"/>${simples ? '' : '<circle cx="128" cy="160" r="22.5" stroke="#8a3d1a" stroke-width="3"/>'}
<rect x="${simples ? 114 : 117}" y="46" width="${simples ? 28 : 22}" height="${simples ? 98 : 99}" fill="${simples ? '#ffe9c4' : '#3a2015'}"/>${trastes}
${tarraxas}<path d="M113 10 Q128 3 143 10 L140 47 H116Z" fill="${simples ? '#ffe9c4' : '#5b2f1a'}"/>
<rect x="${simples ? 102 : 105}" y="210" width="${simples ? 52 : 46}" height="${simples ? 12 : 9}" rx="3" fill="#4a2110"/>${cordas}
</g></svg>`;
}
app.disableHardwareAcceleration();
app.whenReady().then(async () => {
  const w = new BrowserWindow({ show: false });
  await w.loadURL('data:text/html,<p>');
  const png = (t) => w.webContents.executeJavaScript(`new Promise((ok, erro) => { const i = new Image(); i.onerror = erro; i.onload = () => {
    let c = document.createElement('canvas'); c.width = c.height = 1024; c.getContext('2d').drawImage(i, 0, 0, 1024, 1024);
    for (let n = 1024; n > ${t};) { n = Math.max(${t}, n / 2); const d = document.createElement('canvas'); d.width = d.height = n; const x = d.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(c, 0, 0, n, n); c = d; }
    ok(c.toDataURL('image/png').split(',')[1]); }; i.src = 'data:image/svg+xml,' + encodeURIComponent(${JSON.stringify(svg(t <= 48)).replace('viewBox', 'width=\\"1024\\" height=\\"1024\\" viewBox')}); })`).then((b) => Buffer.from(b, 'base64'));
  const tams = [16, 20, 24, 32, 40, 48, 64, 128, 256], imgs = [];
  for (const t of tams) imgs.push(await png(t));
  const cab = Buffer.alloc(6 + 16 * tams.length);
  cab.writeUInt16LE(1, 2); cab.writeUInt16LE(tams.length, 4);
  let pos = cab.length;
  tams.forEach((t, i) => {
    const o = 6 + 16 * i;
    cab[o] = cab[o + 1] = t % 256; cab.writeUInt16LE(1, o + 4); cab.writeUInt16LE(32, o + 6);
    cab.writeUInt32LE(imgs[i].length, o + 8); cab.writeUInt32LE(pos, o + 12);
    pos += imgs[i].length;
  });
  fs.writeFileSync(path.join(DIR, 'violao.ico'), Buffer.concat([cab, ...imgs]));
  fs.writeFileSync(path.join(DIR, 'violao.svg'), svg(false));
  if (process.env.PREVIA) { // folha de conferência: tamanho real e ampliado, sobre claro e escuro
    const uris = imgs.map((b) => 'data:image/png;base64,' + b.toString('base64'));
    const f = await w.webContents.executeJavaScript(`(async()=>{const c=document.createElement('canvas');c.width=1100;c.height=560;const x=c.getContext('2d');x.fillStyle='#f3f3f3';x.fillRect(0,0,1100,280);x.fillStyle='#1c1c1c';x.fillRect(0,280,1100,280);const T=${JSON.stringify(tams)},U=${JSON.stringify(uris)};for(const y of [0,280]){let p=10;for(const k of [8,7,5,3,1,0]){const i=new Image();i.src=U[k];await i.decode();x.imageSmoothingEnabled=true;x.drawImage(i,p,12+y);p+=T[k]+14}x.imageSmoothingEnabled=false;p=600;for(const k of [0,3]){const i=new Image();i.src=U[k];await i.decode();x.drawImage(i,p,20+y,224,224);p+=240}}return c.toDataURL().split(',')[1]})()`);
    fs.writeFileSync(process.env.PREVIA, Buffer.from(f, 'base64'));
  }
  app.exit(0);
}).catch((e) => { console.error(e); app.exit(1); });
