import assert from "node:assert/strict";
import test from "node:test";
import { isPanelProductImageRequest, panelProductImageSources } from "./panel-product-images.ts";

const STORE = "ff465e64-1491-40ef-8840-c66281155a1d";
const OTHER = "89e1e15f-8282-4e9b-ae3e-f417501bd54a";
const PRODUCT = "92726f06-8871-48d6-ae09-d3f3d8aa03e6";
const FILE = "11111111-1111-4111-8111-111111111111";
const source = `https://media.saas-staging.celebix.site/stores/${STORE}/products/${PRODUCT}/${FILE}.webp`;

test("each tenant's public product raster gets small density-aware thumbnails", () => {
  for (const storeId of [STORE, OTHER]) {
    const url = source.replace(STORE, storeId);
    const rendition = panelProductImageSources(url, storeId);
    assert.ok(rendition);
    assert.equal(rendition.src, `/_next/image?url=${encodeURIComponent(url)}&w=48&q=75`);
    assert.equal(rendition.srcSet, `${rendition.src} 1x, /_next/image?url=${encodeURIComponent(url)}&w=96&q=75 2x`);
  }
});

test("gallery cards and detail covers select only their fixed density profiles", () => {
  for (const [size, low, high] of [["card", 192, 384], ["cover", 256, 512]] as const) {
    const rendition = panelProductImageSources(source, STORE, size);
    assert.ok(rendition);
    assert.equal(rendition.src, `/_next/image?url=${encodeURIComponent(source)}&w=${low}&q=75`);
    assert.equal(rendition.srcSet, `${rendition.src} 1x, /_next/image?url=${encodeURIComponent(source)}&w=${high}&q=75 2x`);
  }
  for (const size of ["1920", "toString", "__proto__", "", { width: 1920 }]) {
    assert.equal(panelProductImageSources(source, STORE, size as "card"), undefined);
  }
});

test("unknown, foreign, private, noncanonical and external sources keep their original URL", () => {
  for (const url of [source.replace(STORE, OTHER), source.replace("https:", "http:"),
    source.replace("media.saas-staging.celebix.site", "media.saas-staging.celebix.site.evil.test"),
    source.replace(".site/", ".site:443/"), source.replace("https://", "https://user:pass@"),
    source + "?download=1", source + "#image", source + "?", source + "#", source.replace(".webp", ".svg"),
    source.replace("/products/", "/private/"), source.replace(PRODUCT, "not-a-uuid"),
    source.replace("/products/", "/x/../products/"), source.replace(FILE, "%31" + FILE.slice(1)),
    "/api/private-media", "data:image/png;base64,AA", "https://127.0.0.1/file.jpg"]) {
    assert.equal(panelProductImageSources(url, STORE), undefined, url);
  }
  assert.equal(panelProductImageSources(source, undefined), undefined);
  assert.equal(panelProductImageSources(source, "not-a-store"), undefined);
});

test("the public optimizer accepts only bounded canonical raster requests", () => {
  const params = new URLSearchParams({ url: source, w: "48", q: "75" });
  assert.equal(isPanelProductImageRequest(params), true);
  for (const [key, value] of [["w", "96"], ["w", "192"], ["w", "384"], ["w", "256"], ["w", "512"], ["url", source.replace(STORE, OTHER)]]) {
    const valid = new URLSearchParams(params); valid.set(key!, value!);
    assert.equal(isPanelProductImageRequest(valid), true);
  }
  for (const [key, value] of [["w", "1920"], ["w", "640"], ["w", "193"], ["w", "0512"], ["w", "048"], ["q", "100"], ["url", "/api/private"],
    ["url", source + "?token=private"], ["url", source.replace("products", "private")]]) {
    const invalid = new URLSearchParams(params); invalid.set(key!, value!);
    assert.equal(isPanelProductImageRequest(invalid), false);
  }
  for (const extra of ["url", "w", "q", "secret"]) {
    const duplicate = new URLSearchParams(params); duplicate.append(extra, "48");
    assert.equal(isPanelProductImageRequest(duplicate), false);
  }
});
