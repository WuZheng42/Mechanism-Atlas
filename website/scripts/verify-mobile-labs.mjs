import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import puppeteer from 'puppeteer-core';
import { readCapsules, websiteRoot } from './content.mjs';

const samples = [
  ['general/01-parallelogram-gripper', 390, 844],
  ['general/42-synchromesh-mechanism', 390, 844],
  ['tracked/01-flat-oval-rigid-track', 320, 720],
  ['tracked/04-asymmetric-right-triangle-pod', 390, 844],
  ['tracked/11-horstmann-horizontal-spring-bogie', 390, 844],
  ['tracked/19-articulated-dual-unit-track', 390, 844],
  ['tracked/24-dual-path-planetary-track-steering', 844, 390],
  ['fundamentals/01-deep-groove-ball-bearing', 390, 844],
  ['fundamentals/12-gear-types-force-comparison', 390, 844],
  ['fundamentals/23-spring-family-and-belleville', 320, 720],
];
const capsules = new Set(readCapsules().map(capsule => capsule.id));
const toggle = '#atlas-mobile-info-toggle';
const infoBar = '#atlas-mobile-info-bar';
const drawer = '[data-atlas-mobile-drawer]';
const drawerButton = '[data-atlas-mobile-drawer-toggle]';
const hud = '[data-atlas-mobile-hud]';
const phase = '[data-atlas-mobile-dock] :is(#sl-phase, #slider-phase, #sld-phase, [data-teaching-range="phase"])';
const screenshots = process.env.SITE_SCREENSHOTS;
if (screenshots) mkdirSync(screenshots, { recursive: true });

const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_PATH || '/usr/bin/google-chrome',
  headless: true,
  args: ['--no-sandbox', '--disable-gpu', '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader', '--disable-dev-shm-usage'],
});

function labUrl(id, query = '?lang=zh') {
  return pathToFileURL(path.join(websiteRoot, 'dist', 'lab', id, 'index.html')).href + query;
}

async function waitForExpanded(page, value) {
  await page.waitForFunction(
    (selector, expanded) => document.querySelector(selector).getAttribute('aria-expanded') === String(expanded),
    {}, toggle, value,
  );
}

async function checkLayout(page, expanded) {
  await page.evaluate(async () => {
    await new Promise(requestAnimationFrame);
    await new Promise(requestAnimationFrame);
  });
  const box = await page.evaluate(() => {
    const rect = selector => document.querySelector(selector).getBoundingClientRect().toJSON();
    return {
      bar: rect('#atlas-mobile-info-bar'),
      actions: rect('[data-atlas-mobile-actions]'),
      identity: rect('[data-atlas-mobile-identity]'),
      hud: rect('[data-atlas-mobile-hud]'),
      dock: rect('[data-atlas-mobile-dock]'),
      pageWidth: innerWidth,
      pageHeight: innerHeight,
    };
  });
  assert.ok(box.actions.left >= -1 && box.actions.right <= box.pageWidth + 1, JSON.stringify(box.actions));
  assert.ok(box.bar.top >= box.actions.bottom && box.bar.bottom < box.dock.top, JSON.stringify(box));
  assert.ok(box.dock.left >= 0 && box.dock.right <= box.pageWidth + 1 &&
    box.dock.bottom <= box.pageHeight, JSON.stringify(box.dock));
  assert.ok(box.dock.height < box.pageHeight / 2, '底部控件不应占据半个手机屏幕');
  if (expanded) {
    assert.ok(box.identity.top >= box.bar.bottom && box.identity.height > 0, JSON.stringify(box.identity));
    assert.ok(box.hud.top >= box.identity.bottom && box.hud.bottom <= box.dock.top &&
      box.hud.height > 0 && box.hud.right <= box.pageWidth + 1, JSON.stringify(box.hud));
  } else {
    assert.equal(box.identity.height, 0);
    assert.equal(box.hud.height, 0);
  }
}

try {
  for (const [id, width, height] of samples.filter(([id]) => capsules.has(id))) {
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    try {
      await page.setViewport({ width, height, isMobile: true, hasTouch: true });
      await page.goto(labUrl(id), { waitUntil: 'domcontentloaded' });
      await page.waitForSelector(toggle, { visible: true });
      await page.waitForSelector(`${drawer}.collapsed`);
      await waitForExpanded(page, false);
      await checkLayout(page, false);
      assert.ok(await page.$('[data-atlas-mobile-dock] #btn-play'));
      if (await page.$(phase)) {
        assert.ok(await page.$eval(phase, el => {
          const slider = el.getBoundingClientRect();
          const row = el.closest('.dock-row').getBoundingClientRect();
          return slider.width > 0 && slider.left >= row.left - 1 && slider.right <= row.right + 1;
        }), '相位滑块应直接出现在可见范围内');
      }
      if (screenshots) await page.screenshot({ path: path.join(screenshots, `${id.replace('/', '-')}-compact.png`) });

      await page.tap(toggle);
      await waitForExpanded(page, true);
      await page.waitForSelector(hud, { visible: true });
      await checkLayout(page, true);
      if (screenshots) await page.screenshot({ path: path.join(screenshots, `${id.replace('/', '-')}-expanded.png`) });

      await page.tap(drawerButton);
      await page.waitForSelector(`${drawer}:not(.collapsed)`, { visible: true });
      await page.waitForSelector(hud, { hidden: true });
      await page.tap(toggle);
      await page.waitForSelector(`${drawer}.collapsed`);
      await waitForExpanded(page, false);

      await page.tap('[data-teaching-lang="en"], [data-lang-btn="en"]');
      await page.waitForFunction(
        selector => document.querySelector(selector).textContent.includes('Show info'), {}, toggle,
      );
      await checkLayout(page, false);
      if (id === 'general/01-parallelogram-gripper' || id === 'tracked/01-flat-oval-rigid-track') {
        await page.$eval('#btn-theme', button => button.click());
        const colors = await page.$eval(infoBar, element => {
          const style = getComputedStyle(element);
          const channels = color => color.match(/\d+/g).slice(0, 3).map(Number);
          return { background: channels(style.backgroundColor), text: channels(style.color) };
        });
        assert.ok(Math.max(...colors.background) < 85 && Math.min(...colors.text) > 180,
          '切到暗房时，移动信息条文字仍要清楚可读');
      }
      assert.deepEqual(errors, []);
      console.log(`${id}：${width} × ${height}，收起、展开、原理抽屉、中英切换均通过`);
    } finally {
      await page.close();
    }
  }

  const id = samples.map(([name]) => name).find(name => capsules.has(name));
  if (id) {
    const page = await browser.newPage();
    await page.setViewport({ width: 1440, height: 900 });
    await page.goto(labUrl(id), { waitUntil: 'domcontentloaded' });
    assert.equal(await page.$eval(infoBar, el => getComputedStyle(el).display), 'none');
    assert.equal(await page.$eval(drawer, el => el.classList.contains('collapsed')), false);
    await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
    await page.goto(labUrl(id, '?lang=zh&embed=1'), { waitUntil: 'domcontentloaded' });
    assert.equal(await page.$(infoBar), null);
    console.log('桌面布局和 embed 模式的原有行为保留。');
    await page.close();
  }
} finally {
  await browser.close();
}
