import {
  copyFileSync, cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import path from 'node:path';
import { zipSync } from 'fflate';
import { readCapsules, websiteRoot } from './content.mjs';
import { addMobileLabInfo } from './mobile-lab.mjs';

const maxAsset = 25 * 1024 * 1024;
const generated = path.join(websiteRoot, '.generated');
const publish = path.join(generated, 'public');
const publicSource = path.join(websiteRoot, 'public');
const capsules = readCapsules();

// Rebuild only the site's disposable staging directory. Capsule sources are
// opened read-only and do not have to live inside the Astro project.
if (existsSync(publish)) rmSync(publish, { recursive: true });
mkdirSync(publish, { recursive: true });
if (existsSync(publicSource)) cpSync(publicSource, publish, { recursive: true });

const featured = {
  planetary: 'general-09-planetary-gear-reducer.webp',
  gripper: 'general-01-parallelogram-gripper.webp',
  delta: 'general-17-delta-parallel.webp',
  track: 'tracked-01-flat-oval.webp',
  bogie: 'tracked-11-horstmann-bogie.webp',
  rescue: 'tracked-18-rescue-chassis.webp',
};
const featuredImages = {};
for (const [key, file] of Object.entries(featured)) {
  if (existsSync(path.join(publish, 'media', 'featured', file))) featuredImages[key] = `/media/featured/${file}`;
}

function checkSize(file) {
  if (statSync(file).size > maxAsset) {
    throw new Error(`Cloudflare Pages 的单文件限制为 25 MiB：${file}`);
  }
}

function pointStepDownloadAtZip(html, id, slug) {
  let found = false;
  const patched = html.replace(/<a\b[^>]*>/gi, tag => {
    const href = /\bhref\s*=\s*(["'])(?:\.\/)?model\.step\1/i;
    if (!href.test(tag)) return tag;
    found = true;
    let output = tag.replace(href, 'href="model.step.zip"');
    const download = /\sdownload\b(?:\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+))?/i;
    const filename = ` download="${slug}.step.zip"`;
    output = download.test(output) ? output.replace(download, filename) : output.replace(/>$/, `${filename}>`);
    return output.replace(/>$/, ' title="STEP (ZIP)">');
  });
  if (!found) throw new Error(`找不到需要指向 ZIP 的 STEP 下载链接：${id}`);
  return patched;
}

const archives = [];
for (const capsule of capsules) {
  const { id, assetPaths } = capsule;
  const destination = path.join(publish, 'lab', id);
  mkdirSync(destination, { recursive: true });
  checkSize(assetPaths.html);
  checkSize(assetPaths.glb);
  copyFileSync(assetPaths.glb, path.join(destination, 'model.glb'));
  let page = readFileSync(assetPaths.html, 'utf8');
  if (statSync(assetPaths.step).size <= maxAsset) {
    copyFileSync(assetPaths.step, path.join(destination, 'model.step'));
  } else {
    const step = readFileSync(assetPaths.step);
    const archive = path.join(destination, 'model.step.zip');
    writeFileSync(archive, zipSync({ 'model.step': step }, { level: 6 }));
    checkSize(archive);
    page = pointStepDownloadAtZip(page, id, capsule.slug);
    archives.push(id);
  }
  const outputHtml = path.join(destination, 'index.html');
  writeFileSync(outputHtml, addMobileLabInfo(page, capsule));
  checkSize(outputHtml);
}

const published = capsules.map(({ assetPaths: _, thumbnail, ...capsule }) => ({
  ...capsule,
  thumbnail: existsSync(path.join(publish, thumbnail.slice(1))) ? thumbnail : null,
}));
writeFileSync(path.join(generated, 'catalog.json'),
  JSON.stringify({ capsules: published, featuredImages }, null, 2));

console.log(`目录：${published.length} 个机构，${published.filter(c => c.thumbnail).length} 张缩略图。`);
for (const id of archives) console.log(`STEP 下载已打包为 ZIP：${id}`);
