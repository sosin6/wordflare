// Records real Wordflare sessions with Playwright (mobile viewport) for the week-7 Reels.
// node tools/social/record-w7.mjs <scenario> <input.mp4> <words.json> <outDir>
//   sample  : home -> tap "Try a sample" -> editor -> 2 styles -> export      (screen.webm + export-*.webm)
//   styles  : exports the same clip in pop, box, karaoke and neon              (export-<style>.webm, no screen)
//   lang    : (w8) env PAGE=/es/ SPOKEN=spanish STYLE=box: localized home -> pick spoken language -> clip -> editor -> export
//   privacy : (w8) clip -> editor -> export, counting every byte the page sends (prints uploaded=<bytes>)
//   srt     : (w8) clip -> editor -> 'Download .srt' (saves export-*.webm too, for the result shot)
//   custom  : clip -> editor -> colors, size, position, words per line -> export (screen.webm + export-*.webm)
// words.json = [{text,start,end}] (the cloud workspace can't download Whisper, so e2e mode gets the clip's real words).
// For "sample" the clip is the one the app itself loads (public/sample/wordflare-sample.mp4); <input.mp4> is ignored.
import { createRequire } from 'node:module';
import { readFileSync, mkdirSync, renameSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { serve } from '../../scripts/serve.mjs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const scenario = process.argv[2];
const [input, wordsFile, outDir] = process.argv.slice(3).map((p) => path.resolve(p));
const words = readFileSync(wordsFile, 'utf8');
mkdirSync(outDir, { recursive: true });
const server = await serve(4199);
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
let sent = 0; const T0 = Date.now(); const mark = (n) => console.log(n, ((Date.now() - T0) / 1000).toFixed(2));

async function session(record) {
  const ctx = await b.newContext({
    viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true,
    ...(record ? { recordVideo: { dir: outDir, size: { width: 780, height: 1688 } } } : {}),
  });
  const p = await ctx.newPage();
  p.on('request', (r) => { sent += (r.postDataBuffer()?.length || 0); });
  await p.route('**/assets/app.js*', async (route) => {
    const res = await route.fetch(); let body = await res.text();
    body = body.replace(/function fakeWords\(duration\) \{/, `function fakeWords(duration) { return ${words};`);
    await route.fulfill({ response: res, body });
  });
  await p.goto(`http://localhost:4199${process.env.PAGE || '/'}?e2e=1`); await p.waitForTimeout(1500);
  return { ctx, p };
}
const toEditor = (p) => p.waitForFunction(() => document.getElementById('app')?.dataset.state === 'editor', null, { timeout: 60000 });
const playFromStart = (p) => p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = 0; v.muted = true; v.play(); });
async function exportTo(p, name) {
  const dl = p.waitForEvent('download', { timeout: 120000 });
  await p.click('#exportBtn'); mark('export');
  const d = await dl; mark('exported');
  await d.saveAs(path.join(outDir, `export-${name}${path.extname(d.suggestedFilename())}`));
}
// moves a range input smoothly so the change is visible in the recording
async function slide(p, id, to, steps = 14) {
  await p.locator('#' + id).scrollIntoViewIfNeeded();
  const from = +(await p.inputValue('#' + id));
  for (let i = 1; i <= steps; i++) {
    const v = Math.round(from + ((to - from) * i) / steps);
    await p.evaluate(([id, v]) => { const r = document.getElementById(id); r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); }, [id, v]);
    await p.waitForTimeout(70);
  }
}

if (scenario === 'sample') {
  const { ctx, p } = await session(true); mark('home');
  await p.waitForTimeout(1200);
  await p.click('#sampleBtn'); mark('picked');
  await toEditor(p); mark('editor');
  await p.waitForTimeout(600); await playFromStart(p); mark('play');
  for (const s of ['karaoke', 'neon']) { await p.waitForTimeout(1600); await p.click(`.style-btn[data-style="${s}"]`); mark(s); }
  await p.waitForTimeout(900);
  await exportTo(p, 'sample');
  await p.waitForTimeout(1500); await ctx.close();
} else if (scenario === 'styles') {
  for (const s of ['pop', 'box', 'karaoke', 'neon']) {
    const { ctx, p } = await session(false);
    await p.setInputFiles('#fileInput', input); await toEditor(p);
    await p.click(`.style-btn[data-style="${s}"]`); await p.waitForTimeout(300);
    await exportTo(p, s); await ctx.close();
  }
} else if (scenario === 'custom') {
  const { ctx, p } = await session(true); mark('home');
  await p.setInputFiles('#fileInput', input); mark('picked');
  await toEditor(p); mark('editor');
  await p.waitForTimeout(600); await playFromStart(p); mark('play');
  await p.click('.style-btn[data-style="box"]'); await p.waitForTimeout(900); mark('box');
  // keep the lower half of the video (where the captions are) and the controls on screen together
  await p.evaluate(() => { document.querySelector('video').loop = true; const f = document.getElementById('frame').getBoundingClientRect();
    window.scrollTo({ top: scrollY + f.top + f.height * 0.42, behavior: 'smooth' }); });
  await p.waitForTimeout(900); mark('scrolled');
  for (const i of [3, 1, 4]) { await p.locator('.swatch').nth(i).click(); await p.waitForTimeout(800); } mark('colors');
  await slide(p, 'sizeRange', 135); await p.waitForTimeout(700); mark('size');
  await slide(p, 'posRange', 80); await p.waitForTimeout(700); mark('pos');
  await slide(p, 'wordsRange', 2, 4); await p.waitForTimeout(900); mark('words');
  await p.evaluate(() => window.scrollTo({ top: 0, behavior: 'smooth' })); await p.waitForTimeout(800);
  await playFromStart(p); await p.waitForTimeout(1500);
  await exportTo(p, 'custom');
  await p.waitForTimeout(1500); await ctx.close();
} else if (scenario === 'privacy' || scenario === 'srt') {
  const { ctx, p } = await session(true); mark('home');
  await p.waitForTimeout(1200);
  await p.setInputFiles('#fileInput', input); mark('picked');
  await toEditor(p); mark('editor');
  await p.waitForTimeout(500); await playFromStart(p); mark('play');
  await p.waitForTimeout(1400); await p.click(`.style-btn[data-style="${process.env.STYLE || 'clean'}"]`); mark('style');
  await p.waitForTimeout(1800);
  await exportTo(p, scenario);
  if (scenario === 'srt') {
    await p.waitForTimeout(800);
    const dl = p.waitForEvent('download'); await p.locator('#srtBtn').scrollIntoViewIfNeeded(); await p.click('#srtBtn'); mark('srt');
    await (await dl).saveAs(path.join(outDir, 'captions.srt'));
  }
  await p.waitForTimeout(1500); await ctx.close();
  console.log('uploaded', sent);
} else if (scenario === 'lang') {
  const { ctx, p } = await session(true); mark('home');
  await p.waitForTimeout(900);
  await p.locator('#spokenLang').scrollIntoViewIfNeeded();
  await p.selectOption('#spokenLang', process.env.SPOKEN || 'spanish'); await p.waitForTimeout(900); mark('lang');
  await p.setInputFiles('#fileInput', input); mark('picked');
  await toEditor(p); mark('editor');
  await p.waitForTimeout(500); await playFromStart(p); mark('play');
  await p.waitForTimeout(1400); await p.click(`.style-btn[data-style="${process.env.STYLE || 'box'}"]`); mark('style');
  await p.waitForTimeout(1600);
  await exportTo(p, 'lang');
  await p.waitForTimeout(1200); await ctx.close();
} else { console.error('scenario: sample | styles | custom | lang'); process.exit(1); }
await b.close(); server.close();
for (const f of readdirSync(outDir)) if (f.endsWith('.webm') && !f.startsWith('export')) renameSync(path.join(outDir, f), path.join(outDir, 'screen.webm'));
