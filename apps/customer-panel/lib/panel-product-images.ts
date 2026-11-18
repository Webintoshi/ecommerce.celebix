const mediaOrigin = "https://media.saas-staging.celebix.site";
const uuid = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
const productRaster = new RegExp(`^/stores/(${uuid})/products/${uuid}/${uuid}\\.(?:jpg|jpeg|png|webp)$`);

export const panelProductImagePatterns = [{
  protocol: "https" as const,
  hostname: "media.saas-staging.celebix.site",
  port: "",
  pathname: "/stores/*/products/*/*",
  search: "",
}];

function publicProductStore(source: string): string | undefined {
  let url: URL;
  try { url = new URL(source); } catch { return undefined; }
  if (url.origin !== mediaOrigin || url.href !== source || source !== mediaOrigin + url.pathname
    || url.username || url.password || url.search || url.hash) return undefined;
  return productRaster.exec(url.pathname)?.[1];
}

export function panelProductImageSources(source: string, storeId: string | undefined) {
  if (!storeId || publicProductStore(source) !== storeId) return undefined;
  const resize = (width: number) => `/_next/image?url=${encodeURIComponent(source)}&w=${width}&q=75`;
  const src = resize(48);
  return { src, srcSet: `${src} 1x, ${resize(96)} 2x` };
}

export function isPanelProductImageRequest(parameters: URLSearchParams): boolean {
  if (parameters.size !== 3 || ["url", "w", "q"].some(key => parameters.getAll(key).length !== 1)) return false;
  return publicProductStore(parameters.get("url")!) !== undefined
    && ["48", "96"].includes(parameters.get("w")!) && parameters.get("q") === "75";
}
