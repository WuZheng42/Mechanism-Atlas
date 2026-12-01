import catalog from '../../.generated/catalog.json';

export const { capsules, featuredImages } = catalog;

export const seriesCounts = {
  general: capsules.filter(capsule => capsule.series === 'general').length,
  tracked: capsules.filter(capsule => capsule.series === 'tracked').length,
  fundamentals: capsules.filter(capsule => capsule.series === 'fundamentals').length,
};

export const countLabel = count => String(count).padStart(2, '0');
export const findCapsule = (series, slug) => capsules.find(item => item.series === series && item.slug === slug);

const base = import.meta.env.BASE_URL.replace(/\/+$/, '');

export function createSiteUrl(pathname) {
  if (import.meta.env.DEV) return url => `${base}/${url.replace(/^\/+/, '')}`;

  // The published site can also be opened from dist on disk. Paths are
  // relative to the current page, and links address the actual HTML files
  // rather than relying on a server to serve a directory's index.
  const localPath = base && pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : pathname;
  const directory = localPath.endsWith('/') ? localPath : localPath.replace(/[^/]+$/, '');
  const prefix = '../'.repeat(directory.split('/').filter(Boolean).length) || './';
  return url => {
    const [, target, suffix] = /^([^?#]*)(.*)$/.exec(url);
    return `${prefix}${target.replace(/^\/+/, '')}${target.endsWith('/') ? 'index.html' : ''}${suffix}`;
  };
}

export function capsuleImage(capsule, featuredKey) {
  return (featuredKey && featuredImages[featuredKey]) || capsule?.thumbnail || null;
}
