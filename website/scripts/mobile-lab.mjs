import { readFileSync } from 'node:fs';
import { installMobileLabInfo } from '../src/lab/mobile-info.js';

const css = readFileSync(new URL('../src/lab/mobile-info.css', import.meta.url), 'utf8');

export function addMobileLabInfo(html, capsule) {
  const title = JSON.stringify({ zh: capsule.title, en: capsule.titleEn }).replace(/</g, '\\u003c');
  if (!/<\/head\s*>/i.test(html) || !/<\/body\s*>/i.test(html)) {
    throw new Error(`实验页缺少 head 或 body 的结束标签：${capsule.id}`);
  }
  return html
    .replace(/<\/head\s*>/i, end => `<style id="atlas-mobile-lab-style">${css}</style>${end}`)
    .replace(/<\/body\s*>/i, end => `<script id="atlas-mobile-lab-script">(${installMobileLabInfo.toString()})(${title});</script>${end}`);
}
