import { access, mkdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { readCapsules, websiteRoot } from './content.mjs';

const force = process.argv.includes('--force');
const selection = process.argv.slice(2).filter(arg => !arg.startsWith('--'));
const threeCdn = /^https:\/\/cdn\.jsdelivr\.net\/npm\/three@[\d.]+\//;
const exists = file => access(file).then(() => true, () => false);
const assets = readCapsules().filter(capsule => !selection.length ||
  selection.some(name => capsule.id.includes(name)));
const queue = [];
for (const capsule of assets) {
  const output = path.join(websiteRoot, 'public', capsule.thumbnail.slice(1));
  if (force || !(await exists(output))) queue.push({ ...capsule, output });
}
if (!queue.length) {
  console.log('无缺失的缩略图。');
  process.exit(0);
}

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: [
    '--no-sandbox', '--disable-gpu', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-dev-shm-usage',
    '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
    '--disable-backgrounding-occluded-windows', '--disable-background-networking',
  ],
});
const errors = [];
const target = queue.length;
let completed = 0;

async function capture(capsule) {
  const page = await browser.newPage();
  try {
    await page.setViewport({ width: 896, height: 560, deviceScaleFactor: 1 });
    const pageErrors = [];
    page.on('pageerror', error => pageErrors.push(error.message));
    await page.setRequestInterception(true);
    page.on('request', request => {
      // Fundamentals capsules load three.js from its pinned CDN build; block
      // every other network request so captures stay deterministic.
      if (/^https?:/i.test(request.url()) && !threeCdn.test(request.url())) request.abort();
      else request.continue();
    });
    const html = await readFile(capsule.assetPaths.html, 'utf8');
    const flags = [...new Set(html.match(/__(?:MODEL|MECHANISM|APP)_READY__|__CAPSULE_READY\b/g) ?? [])];
    await page.goto(`${pathToFileURL(capsule.assetPaths.html).href}?lang=zh`, { waitUntil: 'load' });
    await page.waitForFunction(
      ready => (!ready.length || ready.some(flag => window[flag])) &&
        [...document.querySelectorAll('canvas')].some(c => c.clientWidth >= innerWidth * 0.8 && c.clientHeight >= innerHeight * 0.8),
      { timeout: 20000 },
      flags,
    );
    await page.evaluate(async () => {
      const canvas = [...document.querySelectorAll('canvas')]
        .find(c => c.clientWidth >= innerWidth * 0.8 && c.clientHeight >= innerHeight * 0.8);
      const playButton = document.querySelector('#btn-play');
      if (playButton?.classList.contains('active') || /暂停/.test(playButton?.textContent ?? '')) playButton.click();
      document.querySelector('#btn-traj.active, #btn-traj.subtle-active')?.click();
      const xray = document.querySelector('#btn-xray:not(.active)');
      if (xray && /减速器|行星齿轮/.test(document.title)) xray.click();
      for (let i = 0; i < 4; i++) await new Promise(requestAnimationFrame);
      window.__FREEZE_LOOP__?.(true);
      // Hide production UI only in the disposable browser page; keep the model
      // canvas, and leave the source HTML and embedded model untouched.
      for (let current = canvas; current && current !== document.body; current = current.parentElement) {
        const siblings = current.parentElement?.children ?? [];
        for (const sibling of siblings) {
          if (sibling !== current && !sibling.matches('script, style, link')) {
            sibling.style.setProperty('display', 'none', 'important');
          }
        }
      }
      for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
    });
    if (pageErrors.length) throw new Error(pageErrors.join('; '));
    await mkdir(path.dirname(capsule.output), { recursive: true });
    await page.screenshot({ path: capsule.output, type: 'webp', quality: 84 });
  } finally {
    await page.close();
  }
}

try {
  const workers = Math.min(4, Math.max(1, Number(process.env.CAPTURE_JOBS) || 3), queue.length);
  await Promise.all(Array.from({ length: workers }, async () => {
    for (let item = queue.shift(); item; item = queue.shift()) {
      try {
        await capture(item);
        completed++;
        if (completed % 10 === 0 || completed === target) console.log(`已截图 ${completed}/${target}`);
      } catch (error) {
        errors.push(`${item.id}: ${error.message}`);
      }
    }
  }));
} finally {
  await browser.close();
}
if (errors.length) {
  console.error(errors.join('\n'));
  process.exitCode = 1;
}
