import type { PusulaPriceComparison, PusulaProduct } from "./catalog.ts";

export type PusulaPreviewRow = PusulaProduct & Readonly<{ comparison: PusulaPriceComparison }>;
export type PusulaPreview = Readonly<{
  received: number;
  skipped: number;
  sample: readonly PusulaPreviewRow[];
}>;
