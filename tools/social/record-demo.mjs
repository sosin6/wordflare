// Records a real Wordflare session with Playwright (mobile viewport) and saves the exported video.
// node tools/social/record-demo.mjs <input.mp4> <words.json> <outDir>
// words.json = [{text,start,end}] (the transcript; the cloud workspace can't download Whisper,
// so the e2e mode is fed the real words of the clip instead of the default test sentence).
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, renameSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { serve } from '../../scripts/serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [input, wordsFile, outDir] = process.argv.slice(2).map((p) => path.resolve(p));
const words = readFileSync(wordsFile, 'utf8');
mkdirSync(outDir, { recursive: true });
const server = await serve(4199);
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await b.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true,
  recordVideo: { dir: outDir, size: { width: 780, height: 1688 } }, acceptDownloads: true,
});
const p = await ctx.newPage();
await p.route('**/assets/app.js*', async (route) => {
  const res = await route.fetch(); let body = await res.text();
  body = body.replace(/function fakeWords\(duration\) \{/, `function fakeWords(duration) { return ${words};`);
  await route.fulfill({ response: res, body });
});
const T0 = Date.now(); const mark = (n) => console.log(n, ((Date.now() - T0) / 1000).toFixed(2));
await p.goto('http://localhost:4199/?e2e=1'); await p.waitForTimeout(1500); mark('home');
await p.setInputFiles('#fileInput', input); mark('picked');
await p.waitForFunction(() => document.getElementById('app')?.dataset.state === 'editor', null, { timeout: 60000 }); mark('editor');
await p.waitForTimeout(600);
await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 0; v.muted = true; v.play(); }); mark('play');
for (const s of ['box', 'karaoke', 'neon', 'pop']) { await p.waitForTimeout(1500); await p.click(`.style-btn[data-style="${s}"]`); mark(s); }
await p.waitForTimeout(800);
const dl = p.waitForEvent('download', { timeout: 120000 });
await p.click('#exportBtn'); mark('export');
const d = await dl; mark('exported');
await d.saveAs(path.join(outDir, 'export-' + d.suggestedFilename()));
await p.waitForTimeout(1500);
await ctx.close(); await b.close(); server.close();
for (const f of readdirSync(outDir)) if (f.endsWith('.webm') && !f.startsWith('export')) renameSync(path.join(outDir, f), path.join(outDir, 'screen.webm'));
