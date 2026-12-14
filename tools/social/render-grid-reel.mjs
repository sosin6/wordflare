// "Which one would you post?" Reel (w7): 2x2 grid of 4 real Wordflare exports of the same clip.
// node tools/social/render-grid-reel.mjs <dir with export-pop|box|karaoke|neon.webm> <out.mp4>
import { createRequire } from 'node:module';
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [dir, out] = [path.resolve(process.argv[2]), path.resolve(process.argv[3])];
const L = path.join(dir, 'layers'); mkdirSync(L, { recursive: true });
const b = await chromium.launch(); const p = await b.newPage({ viewport: { width: 1080, height: 1920 } });
await p.goto('file://' + path.join(path.dirname(new URL(import.meta.url).pathname), 'grid-reel.html'));
await p.evaluate(() => document.fonts.ready);
for (const id of ['intro', 'labels', 'ask', 'endcard']) await (await p.$('#' + id)).screenshot({ path: `${L}/${id}.png`, omitBackground: true });
await b.close();
const ff = (...a) => execFileSync('ffmpeg', ['-v', 'error', '-y', ...a], { stdio: 'inherit' });
const enc = ['-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ar', '48000'];
const still = (img, t, o) => ff('-loop', '1', '-t', String(t), '-i', img, '-f', 'lavfi', '-t', String(t), '-i', 'anullsrc=r=48000:cl=stereo', '-vf', 'fps=30,format=yuv420p', ...enc, '-shortest', o);
still(`${L}/intro.png`, 1.3, `${dir}/g0.mp4`);
// grid: plays once, then the ask card appears over the last loop (second play from the start)
const ins = ['pop', 'box', 'karaoke', 'neon'].flatMap((s) => ['-i', `${dir}/export-${s}.webm`]);
const cell = (i) => `[${i}:v]fps=30,scale=540:958:force_original_aspect_ratio=increase,crop=540:958,setsar=1[c${i}]`;
ff(...ins, '-i', `${L}/labels.png`, '-i', `${L}/ask.png`, '-filter_complex',
  `${[0, 1, 2, 3].map(cell).join(';')};[c0][c1]hstack[top];[c2][c3]hstack[bot];[top][bot]vstack,pad=1080:1920:0:2[g];` +
  `[g][4:v]overlay=0:0[gl];[gl][5:v]overlay=0:0:enable='gte(t,5.2)',format=yuv420p[v];[0:a]aresample=48000,loudnorm=I=-14:TP=-1.5[a]`,
  '-map', '[v]', '-map', '[a]', ...enc, `${dir}/g1.mp4`);
still(`${L}/endcard.png`, 2.2, `${dir}/g2.mp4`);
const parts = [0, 1, 2].map((i) => `${dir}/g${i}.mp4`);
ff(...parts.flatMap((x) => ['-i', x]), '-filter_complex', parts.map((_, i) => `[${i}:v]setsar=1[v${i}];`).join('') + parts.map((_, i) => `[v${i}][${i}:a]`).join('') + `concat=n=3:v=1:a=1[v][a]`,
  '-map', '[v]', '-map', '[a]', '-c:v', 'libx264', '-crf', '19', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '160k', '-movflags', '+faststart', out);
console.log('ok', out);
