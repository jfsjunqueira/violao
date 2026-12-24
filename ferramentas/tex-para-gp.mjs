// Uso: node ferramentas/tex-para-gp.mjs entrada.alphatex saida.gp
import * as at from '@coderline/alphatab';
import fs from 'node:fs';
const [entrada, saida] = process.argv.slice(2);
const s = new at.Settings();
const imp = new at.importer.AlphaTexImporter();
imp.initFromString(fs.readFileSync(entrada, 'utf8'), s);
const score = imp.readScore();
fs.writeFileSync(saida, new at.exporter.Gp7Exporter().export(score, s));
const volta = at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(fs.readFileSync(saida)), s);
for (const b of volta.tracks[0].staves[0].bars)
  console.log(b.index + 1, b.voices[0].beats.map((x) => (x.chord?.name ?? '') + '[' + x.notes.map((n) => `c${7 - n.string}:${n.fret}`).join(' ') + ']').join(' '));
