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

export const withAssetUrls = splats => splats.map(s => ({ ...s, path: assetUrl(s.path) }));
