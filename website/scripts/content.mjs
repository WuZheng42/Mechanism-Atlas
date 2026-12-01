import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const websiteRoot = fileURLToPath(new URL('../', import.meta.url));
export const capsulesRoot = process.env.CAPSULES_ROOT
  ? path.resolve(process.env.CAPSULES_ROOT)
  : path.resolve(websiteRoot, '..');

const sourceGroup = /^(?:capsules-tracked|tracked-mechanisms-.+|mechanisms[-_].+|fundamentals[-_].+)$/;
const fundamentalsTopic = '机械基础篇';

function seriesOf(groupName) {
  if (groupName === 'capsules-tracked' || groupName.startsWith('tracked-')) return 'tracked';
  if (/^fundamentals[-_]/.test(groupName)) return 'fundamentals';
  return 'general';
}

function* capsuleFolders(folder) {
  if (existsSync(path.join(folder, 'meta.json')) && existsSync(path.join(folder, 'index.html'))) {
    yield folder;
    return;
  }
  for (const entry of readdirSync(folder, { withFileTypes: true })) {
    if (entry.isDirectory() && !entry.name.startsWith('.')) {
      yield* capsuleFolders(path.join(folder, entry.name));
    }
  }
}

export function readCapsules() {
  const seen = new Map();
  const capsules = [];
  for (const group of readdirSync(capsulesRoot, { withFileTypes: true })) {
    if (!group.isDirectory() || !sourceGroup.test(group.name)) continue;
    const series = seriesOf(group.name);
    for (const folder of capsuleFolders(path.join(capsulesRoot, group.name))) {
      const meta = JSON.parse(readFileSync(path.join(folder, 'meta.json'), 'utf8'));
      const number = (path.basename(folder).match(/^\d+/) || String(meta.id).match(/^\d+/))?.[0];
      const slug = String(meta.slug ?? '').trim();
      if (!number || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug) || !meta.title_zh || !meta.title_en) {
        throw new Error(`编号、slug 或标题无效：${folder}`);
      }
      const groupId = `${number.padStart(2, '0')}-${slug}`;
      const id = `${series}/${groupId}`;
      if (seen.has(id)) {
        throw new Error(`实验页路由重复：${id}\n${seen.get(id)}\n${folder}`);
      }
      seen.set(id, folder);
      let [topic, ...subcategories] = String(meta.category ?? '').trim().split(/\s+[-·]\s+/);
      if (series === 'fundamentals') {
        // Fundamentals capsules write "机械基础篇 · 子类" or just "子类".
        if (topic !== fundamentalsTopic) subcategories = [topic, ...subcategories].filter(Boolean);
        topic = fundamentalsTopic;
      }
      const category = subcategories.join(' / ') || topic || '其他';
      const assetPaths = {
        html: path.join(folder, 'index.html'),
        step: path.join(folder, 'model.step'),
        glb: path.join(folder, 'model.glb'),
      };
      for (const asset of Object.values(assetPaths)) {
        if (!existsSync(asset) || !statSync(asset).isFile()) throw new Error(`实验页素材缺失：${asset}`);
      }
      capsules.push({
        id,
        number: number.padStart(2, '0'),
        slug,
        series,
        title: meta.title_zh,
        titleEn: meta.title_en,
        tags: Array.isArray(meta.tags) ? meta.tags.map(String) : [],
        topic: topic || '其他',
        category,
        filterCategory: series === 'general' ? topic || '其他' : category,
        url: `/lab/${id}/`,
        thumbnail: `/media/capsules/${id}.webp`,
        assetPaths,
      });
    }
  }
  if (!capsules.length) throw new Error(`没有在 ${capsulesRoot} 找到任何机构。`);
  const seriesOrder = ['general', 'tracked', 'fundamentals'];
  return capsules.sort((a, b) => seriesOrder.indexOf(a.series) - seriesOrder.indexOf(b.series) ||
    Number(a.number) - Number(b.number) || a.slug.localeCompare(b.slug));
}
