// The site may live under a subpath (GitHub Pages: /<repo>/), so never fetch "/..." directly.
export const siteUrl = path => import.meta.env.BASE_URL + path.replace(/^\//, '');

// Splats and models can live on another host (e.g. a separate GitHub Pages assets repo).
// Build with VITE_ASSET_BASE=https://host/path and "/data/x" loads from https://host/path/data/x.
// Scene files keep the plain "/data/..." paths, so they work either way.
const assetBase = import.meta.env.VITE_ASSET_BASE?.replace(/\/$/, '');

export const assetUrl = path => {
    if (!path.startsWith('/data/')) return path;
    return assetBase ? assetBase + path : siteUrl(path);
};

// Phones and tablets (touch-first, short side under 900px) have far weaker GPUs and less memory.
// Scenes can name a lighter copy of each splat for them (`mobilePath`, made with
// scripts/decimate-ksplat.mjs); they load that instead.
// Add ?phone to a viewer URL to preview the phone versions on a desktop.
export const isPhone = typeof matchMedia !== 'undefined' && (
    new URLSearchParams(location.search).has('phone')
    || (matchMedia('(pointer: coarse)').matches && Math.min(screen.width, screen.height) < 900));

export const withAssetUrls = splats =>
    splats.map(s => ({ ...s, path: assetUrl(isPhone && s.mobilePath ? s.mobilePath : s.path) }));
