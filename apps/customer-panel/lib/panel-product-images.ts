const mediaOrigin = "https://media.saas-staging.celebix.site";
const uuid = "[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}";
const productRaster = new RegExp(`^/stores/(${uuid})/products/${uuid}/${uuid}\\.(?:jpg|jpeg|png|webp)$`);
const profiles = { thumbnail: [48, 96], card: [192, 384], cover: [256, 512] } as const;
export type PanelProductImageSize = keyof typeof profiles;
export const panelProductImageWidths = [48, 96, 192, 256, 384, 512] as const;
const allowedWidths = new Set(panelProductImageWidths.map(String));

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

export function panelProductImageSources(source: string, storeId: string | undefined, size: PanelProductImageSize = "thumbnail") {
  if (!storeId || publicProductStore(source) !== storeId || !Object.hasOwn(profiles, size)) return undefined;
  const [low, high] = profiles[size];
  const resize = (width: number) => `/_next/image?url=${encodeURIComponent(source)}&w=${width}&q=75`;
  const src = resize(low);
  return { src, srcSet: `${src} 1x, ${resize(high)} 2x` };
}

export function isPanelProductImageRequest(parameters: URLSearchParams): boolean {
  if (parameters.size !== 3 || ["url", "w", "q"].some(key => parameters.getAll(key).length !== 1)) return false;
  return publicProductStore(parameters.get("url")!) !== undefined
    && allowedWidths.has(parameters.get("w")!) && parameters.get("q") === "75";
}
