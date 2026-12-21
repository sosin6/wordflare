// Builds the "real app demo" Reel from a Playwright recording (record-demo.mjs) + overlays (demo-reel.html).
// node tools/social/render-demo-reel.mjs <recDir> <out.mp4> "<t_pick>,<t_editor>,<t_export>,<t_exported>"
// recDir must hold screen.webm and export-*.webm; times are the marks printed by record-demo.mjs (seconds).
// EXTRA=<section>:<seconds> adds that layer as a still card before the end card (w8 .srt Reel).
// OVERLAY=<file.html in tools/social> swaps the text layers (default demo-reel.html); HOOK=<seconds> = length of the hook shot.
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { readdirSync, mkdirSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [recDir, out, marks] = [path.resolve(process.argv[2]), path.resolve(process.argv[3]), process.argv[4]];
const [tPick, tEditor, tExport, tDone] = marks.split(',').map(Number);
const L = path.join(recDir, 'layers'); mkdirSync(L, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto('file://' + path.join(path.dirname(new URL(import.meta.url).pathname), process.env.OVERLAY || 'demo-reel.html'));
await p.evaluate(() => document.fonts.ready);
for (const id of await p.$$eval('section', (s) => s.map((x) => x.id))) await (await p.$('#' + id)).screenshot({ path: `${L}/${id}.png`, omitBackground: true });
await b.close();
const screen = path.join(recDir, 'screen.webm');
const exp = path.join(recDir, readdirSync(recDir).find((f) => f.startsWith('export-')));
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' });
// segment = [start, end, speed, layer]
const hook = +(process.env.HOOK || 0.8);
const segs = [[tPick - 0.1 - hook, tPick - 0.1, 1, 'frame-hook'], [tPick - 0.1, tEditor + 0.3, 1, 'frame-1'], [tEditor + 0.3, tExport - 0.2, 1.6, 'frame-2'], [tExport - 0.2, tDone + 0.3, 4, 'frame-3']];
const parts = [];
segs.forEach(([s, e, sp, layer], i) => {
  const o = path.join(recDir, `seg${i}.mp4`); parts.push(o);
  ff('-ss', String(s), '-to', String(e), '-i', screen, '-i', `${L}/${layer}.png`, '-f', 'lavfi', '-i', 'anullsrc=r=48000:cl=stereo',
    '-filter_complex', `[0:v]crop=390:844:0:0,setpts=(PTS-STARTPTS)/${sp},scale=656:1420:flags=lanczos,fps=30,pad=1080:1920:212:372:black[v];[v][1:v]overlay=0:0,format=yuv420p[o]`,
    '-map', '[o]', '-map', '2:a', '-shortest', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-c:a', 'aac', '-ar', '48000', o);
});
const r = path.join(recDir, 'seg-result.mp4'); parts.push(r);
ff('-i', exp, '-i', `${L}/result.png`, '-i', `${L}/ailabel.png`,
  '-filter_complex', `[0:v]scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30[v];[v][1:v]overlay=0:0:enable='lt(t,1.4)'[a];[a][2:v]overlay=0:0:enable='gte(t,1.4)',format=yuv420p[o];[0:a]aresample=48000,loudnorm=I=-14:TP=-1.5[au]`,
  '-map', '[o]', '-map', '[au]', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-c:a', 'aac', '-ar', '48000', r);
if (process.env.EXTRA) {
  const [id, t] = process.env.EXTRA.split(':'); const x = path.join(recDir, 'seg-extra.mp4'); parts.push(x);
  ff('-loop', '1', '-t', t, '-i', `${L}/${id}.png`, '-f', 'lavfi', '-t', t, '-i', 'anullsrc=r=48000:cl=stereo',
    '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-c:a', 'aac', '-ar', '48000', '-shortest', x);
}
const e = path.join(recDir, 'seg-end.mp4'); parts.push(e);
ff('-loop', '1', '-t', '2.2', '-i', `${L}/endcard.png`, '-f', 'lavfi', '-t', '2.2', '-i', 'anullsrc=r=48000:cl=stereo',
  '-vf', 'fps=30,format=yuv420p', '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-c:a', 'aac', '-ar', '48000', '-shortest', e);
const inputs = parts.flatMap((x) => ['-i', x]);
const fc = parts.map((_, i) => `[${i}:v]setsar=1[v${i}];`).join('') + parts.map((_, i) => `[v${i}][${i}:a]`).join('') + `concat=n=${parts.length}:v=1:a=1[v][a]`;
ff(...inputs, '-filter_complex', fc, '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
console.log('ok', out);
