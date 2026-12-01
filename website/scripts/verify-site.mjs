import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { unzipSync } from 'fflate';
import puppeteer from 'puppeteer-core';
import { readCapsules, websiteRoot } from './content.mjs';

const site = new URL(process.env.SITE_URL || 'http://127.0.0.1:4321/');
const screenshots = process.env.SITE_SCREENSHOTS;
const dist = path.join(websiteRoot, 'dist');
const capsules = readCapsules();
const maxAsset = 25 * 1024 * 1024;
const embeddedModel = /^[^\r\n]*['"]Z2xUR[A-Za-z0-9+/=]{150,}['"][^\r\n]*$/m;

function* listFiles(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) yield* listFiles(file);
    else yield file;
  }
}

for (const file of listFiles(dist)) assert.ok(statSync(file).size <= maxAsset, `超出静态资源上限：${file}`);
for (const capsule of capsules) {
  const destination = path.join(dist, 'lab', capsule.id);
  const original = readFileSync(capsule.assetPaths.html);
  const published = readFileSync(path.join(destination, 'index.html'), 'utf8');
  assert.match(published, /<style id="atlas-mobile-lab-style">/);
  assert.match(published, /<script id="atlas-mobile-lab-script">/);
  const withoutMobileInfo = published
    .replace(/<style id="atlas-mobile-lab-style">[\s\S]*?<\/style>/, '')
    .replace(/<script id="atlas-mobile-lab-script">[\s\S]*?<\/script>/, '');
  const originalEmbedded = original.toString().match(embeddedModel)?.[0];
  assert.ok(originalEmbedded, `找不到嵌入模型：${capsule.id}`);
  assert.equal(published.match(embeddedModel)?.[0], originalEmbedded);
  const originalStep = readFileSync(capsule.assetPaths.step);
  if (originalStep.length > maxAsset) {
    const zip = unzipSync(readFileSync(path.join(destination, 'model.step.zip')));
    assert.ok(Buffer.from(zip['model.step']).equals(originalStep), `ZIP 内容错误：${capsule.id}`);
    assert.ok(!existsSync(path.join(destination, 'model.step')));
    assert.match(withoutMobileInfo, /href="model\.step\.zip"/);
  } else {
    assert.ok(original.equals(Buffer.from(withoutMobileInfo)), `除手机界面外，不应改动实验页：${capsule.id}`);
    assert.ok(readFileSync(path.join(destination, 'model.step')).equals(originalStep));
  }
  assert.ok(readFileSync(path.join(destination, 'model.glb')).equals(readFileSync(capsule.assetPaths.glb)));
  assert.ok(existsSync(path.join(dist, capsule.thumbnail.slice(1))) || process.env.ALLOW_MISSING_THUMBNAILS);
}
console.log(`静态资源检查通过：${capsules.length} 个实验页，模型与下载内容一致。`);

if (screenshots) mkdirSync(screenshots, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});
const page = await browser.newPage();
await page.setCacheEnabled(false);
const runtimeErrors = [];
page.on('pageerror', err => runtimeErrors.push(err.message));
page.on('response', response => {
  if (response.status() >= 400 && response.url().startsWith(site.origin)) {
    runtimeErrors.push(`${response.status()} ${response.url()}`);
  }
});
page.on('requestfailed', request => {
  const error = request.failure()?.errorText;
  if (request.url().startsWith('file:') && error !== 'net::ERR_ABORTED') {
    runtimeErrors.push(`${error} ${request.url()}`);
  }
});

const address = href => new URL(href, site).href;
const text = selector => page.$eval(selector, node => node.textContent.trim());
const renderedCount = () => page.$$eval('[data-capsule]:not([hidden])', nodes => nodes.length);
const desktop = { width: 1440, height: 900 };
const mobile = { width: 390, height: 844, isMobile: true, hasTouch: true };
async function checkPage(href, viewport, lang, title, filename) {
  await page.setViewport(viewport);
  const response = await page.goto(address(href), { waitUntil: 'networkidle0' });
  assert.equal(response.status(), 200);
  assert.equal(await page.$eval('html', root => root.lang), lang);
  assert.match(await text('main h1'), title);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `页面横向溢出：${href} @ ${viewport.width}px`);
  if (screenshots) await page.screenshot({ path: path.join(screenshots, `${filename}.png`) });
}

async function clickAndNavigate(selector) {
  await Promise.all([page.waitForNavigation({ waitUntil: 'domcontentloaded' }), page.click(selector)]);
}

try {
  for (const [href, lang, title, name] of [
    ['', 'zh-CN', /看见机构/, 'home-zh'],
    ['en/', 'en', /Mechanisms.*in motion/s, 'home-en'],
    ['catalog/', 'zh-CN', /机构目录/, 'catalog-zh'],
    ['en/catalog/', 'en', /Catalog/, 'catalog-en'],
  ]) {
    await checkPage(href, desktop, lang, title, `${name}-desktop`);
    await checkPage(href, mobile, lang, title, `${name}-mobile`);
    assert.equal(await page.$$eval('canvas', nodes => nodes.length), 0, '主站页面不应启动 WebGL 实验');
  }
  await page.setViewport(desktop);
  await page.goto(address('en/'));
  await clickAndNavigate('.button-quiet');
  const tracked = capsules.filter(capsule => capsule.series === 'tracked').length;
  assert.equal(await renderedCount(), tracked);
  await page.select('[data-category-select]', '弹簧承压与悬挂系统');
  await page.type('[data-search-input]', 'HORSTMANN');
  assert.equal(await renderedCount(), 1);
  assert.match(await text('[data-result-count]'), /Showing\s+1\s+mechanism$/);
  await clickAndNavigate('[data-language-link][lang="zh-CN"]');
  assert.equal(new URL(page.url()).searchParams.get('series'), 'tracked');
  assert.equal(new URL(page.url()).searchParams.get('category'), '弹簧承压与悬挂系统');
  assert.equal(await page.$eval('[data-search-input]', el => el.value), 'HORSTMANN');
  assert.equal(await renderedCount(), 1);
  await clickAndNavigate('[data-language-link][lang="en"]');
  await clickAndNavigate('[data-capsule]:not([hidden]) a');
  assert.equal(new URL(page.url()).searchParams.get('lang'), 'en');
  await page.waitForSelector('#canvas-container canvas');
  assert.equal(await page.$eval('html', root => root.lang), 'en');
  await page.goto(address('catalog/?q=没有这个机构xx'), { waitUntil: 'networkidle0' });
  assert.equal(await renderedCount(), 0);
  assert.ok(await page.$('[data-empty-state]:not([hidden])'));
  await page.click('[data-reset-empty]');
  assert.equal(await renderedCount(), capsules.length);
  assert.equal(new URL(page.url()).search, '');

  const fundamentals = capsules.filter(capsule => capsule.series === 'fundamentals').length;
  if (fundamentals) {
    await page.goto(address(''), { waitUntil: 'networkidle0' });
    await clickAndNavigate('.collection-card.theme-fundamentals');
    assert.equal(new URL(page.url()).searchParams.get('series'), 'fundamentals');
    assert.equal(await renderedCount(), fundamentals);
    assert.equal(await page.$eval('[data-series-filter="fundamentals"] .filter-count', el => el.textContent.trim()), String(fundamentals));
    await page.select('[data-category-select]', '支承与旋转轴承');
    assert.ok(await renderedCount() > 0 && await renderedCount() < fundamentals);
    await clickAndNavigate('[data-language-link][lang="en"]');
    assert.equal(new URL(page.url()).searchParams.get('series'), 'fundamentals');
    assert.match(await page.$eval('[data-category-select]', el => el.selectedOptions[0].textContent), /Rotary bearings/);
    await clickAndNavigate('[data-capsule]:not([hidden]) a');
    assert.match(new URL(page.url()).pathname, /\/lab\/fundamentals\//);
    await page.waitForSelector('canvas');
  }
  await page.goto(pathToFileURL(path.join(dist, 'index.html')).href, { waitUntil: 'networkidle0' });
  assert.match(await text('main h1'), /看见机构/);
  assert.equal(await page.$eval('body', el => getComputedStyle(el).backgroundColor), 'rgb(247, 246, 242)');
  assert.equal(await page.$eval('.hero-image img', el => el.complete && el.naturalWidth > 0), true);
  await clickAndNavigate('.button-quiet');
  assert.equal(new URL(page.url()).protocol, 'file:');
  assert.match(new URL(page.url()).pathname, /\/catalog\/index\.html$/);
  assert.equal(await renderedCount(), tracked);
  await page.select('[data-category-select]', '弹簧承压与悬挂系统');
  await page.type('[data-search-input]', 'HORSTMANN');
  assert.equal(await renderedCount(), 1);
  await clickAndNavigate('[data-language-link][lang="en"]');
  assert.match(new URL(page.url()).pathname, /\/en\/catalog\/index\.html$/);
  assert.equal(new URL(page.url()).searchParams.get('q'), 'HORSTMANN');
  assert.equal(new URL(page.url()).searchParams.get('category'), '弹簧承压与悬挂系统');
  assert.equal(await renderedCount(), 1);
  await page.waitForFunction(() => {
    const thumbnail = document.querySelector('[data-capsule]:not([hidden]) img');
    return thumbnail?.complete && thumbnail.naturalWidth > 0;
  });
  await clickAndNavigate('[data-capsule]:not([hidden]) a');
  assert.match(new URL(page.url()).pathname, /\/lab\/tracked\/11-horstmann-horizontal-spring-bogie\/index\.html$/);
  await page.waitForSelector('#canvas-container canvas');
  assert.equal(await page.$eval('html', root => root.lang), 'en');
  assert.deepEqual(runtimeErrors, []);
  console.log('浏览器检查通过：HTTP 与 file:// 离线访问、中英切换、搜索与筛选、实验页直达、桌面及手机布局。');
} finally {
  await browser.close();
}
