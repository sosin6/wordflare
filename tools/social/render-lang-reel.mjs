// w8 "any language" Reel: real Wordflare export in Spanish -> real app screen (Portuguese UI) -> real export in Portuguese -> end card.
// node tools/social/render-lang-reel.mjs <recEs> <recPt> <out.mp4> "<t_home>,<t_lang>,<t_export>,<t_exported>"
// recEs / recPt come from: PAGE=/es/ SPOKEN=spanish STYLE=pop node tools/social/record-w7.mjs lang ...  (and /pt/ portuguese box)
// marks = the Portuguese recording's times printed by record-w7.mjs.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [es, pt, out] = process.argv.slice(2, 5).map((p) => path.resolve(p));
const [tHome, tLang, tExport, tDone] = process.argv[5].split(',').map(Number);
const L = path.join(path.dirname(out), 'lang-layers'); mkdirSync(L, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto('file://' + path.join(path.dirname(new URL(import.meta.url).pathname), 'lang-reel-w8.html'));
await p.evaluate(() => document.fonts.ready);
for (const id of ['top-es', 'frame-app', 'top-pt', 'endcard']) await (await p.$('#' + id)).screenshot({ path: `${L}/${id}.png`, omitBackground: true });
await b.close();
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' });
const enc = ['-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000'];
const dir = path.dirname(out); const parts = [];
// full-screen export with its text layer
const result = (rec, layer, o) => { parts.push(o); ff('-i', `${rec}/export-lang.webm`, '-i', `${L}/${layer}.png`, '-filter_complex',
  `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30[v];[v][1:v]overlay=0:0,format=yuv420p[o];[0:a]aresample=48000,loudnorm=I=-14:TP=-1.5[a]`,
  '-map', '[o]', '-map', '[a]', ...enc, o); };
result(es, 'top-es', `${dir}/l0.mp4`);
// app screen: language pick at 1x, editor at 1.6x, export at 4x
[[tLang - 1.2, tLang + 0.6, 1], [tLang + 0.6, tExport - 0.2, 1.6], [tExport - 0.2, tDone + 0.2, 4]].forEach(([s, e, sp], i) => {
  const o = `${dir}/l1-${i}.mp4`; parts.push(o);
  ff('-ss', String(s), '-to', String(e), '-i', `${pt}/screen.webm`, '-i', `${L}/frame-app.png`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', `[0:v]crop=390:844:0:0,setpts=(PTS-STARTPTS)/${sp},scale=656:1420:flags=lanczos,fps=30,pad=1080:1920:212:372:black[v];[v][1:v]overlay=0:0,format=yuv420p[o]`,
    '-map', '[o]', '-map', '2:a', '-shortest', ...enc, o);
});
result(pt, 'top-pt', `${dir}/l2.mp4`);
const e = `${dir}/l3.mp4`; parts.push(e);
ff('-loop', '1', '-t', '2.2', '-i', `${L}/endcard.png`, '-f', 'lavfi', '-t', '2.2', '-i', 'anullsrc=r=48000:cl=stereo', '-vf', 'fps=30,format=yuv420p', ...enc, '-shortest', e);
ff(...parts.flatMap((x) => ['-i', x]), '-filter_complex', parts.map((_, i) => `[${i}:v]setsar=1[v${i}];`).join('') + parts.map((_, i) => `[v${i}][${i}:a]`).join('') + `concat=n=${parts.length}:v=1:a=1[v][a]`,
  '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
console.log('ok', out);
