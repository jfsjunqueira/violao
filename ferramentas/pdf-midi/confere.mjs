import * as at from '../../node_modules/@coderline/alphatab/dist/alphaTab.mjs';
import fs from 'node:fs'; const [gp,ref]=process.argv.slice(2);
const s=at.importer.ScoreLoader.loadScoreFromBytes(new Uint8Array(fs.readFileSync(gp)),new at.Settings()); const R=JSON.parse(fs.readFileSync(ref)),o=[];
for(const b of s.tracks[0].staves[0].bars)for(const x of b.voices[0].beats)for(const n of x.notes)if(!n.isTieDestination)o.push([x.absolutePlaybackStart/960,n.realValue,7-n.string]);
const k=a=>a.map(([t,m,c])=>`${t.toFixed(2)}:${m}:${c}`).sort(); const A=k(o),B=new Set(k(R)); console.log(gp,'notas',A.length,'esperadas',R.length,'iguais em tempo, altura e corda:',A.filter(x=>B.has(x)).length);
