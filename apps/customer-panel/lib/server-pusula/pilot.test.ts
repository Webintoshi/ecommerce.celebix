import assert from "node:assert/strict";
import test from "node:test";
import type { TenantContext } from "@celebix/saas-contracts";
import type { CatalogRepository } from "@celebix/saas-data";

import type { CatalogFeedRawResponse, CatalogFeedRequestInput } from "../catalog-import/feed-fetcher.ts";
import { canUsePusulaPilot, pusulaConnection } from "./config.ts";
import { fetchPusulaCatalog } from "./connector.ts";
import { createPusulaPreview } from "./preview.ts";

const fixture = { baseUrl: "https://merchant.example.com/products/", username: "pilot", password: "fixture-only" };
const lookup = async () => [{ address: "1.1.1.1", family: 4 as const }];
const providerProduct = { Id: 3, adi: "Altın yüzük", stokKodu: "Y-1", barkod: "0012", fiyat: 120, paraBirimiKuru: 2 };
const tenant = (id: string, role: TenantContext["membership"]["role"], status = "active") => ({
  store: { id, status },
  membership: { role },
}) as TenantContext;

function jsonResponse(status: number, headers: HeadersInit = {}): CatalogFeedRawResponse {
  const values = new Headers(headers);
  values.set("content-type", "application/json; charset=utf-8");
  return { status, headers: values, body: (async function* () {})() };
}

test("the pilot requires the configured tenant and permission to manage integrations", () => {
  const env = { CELEBIX_PUSULA_PILOT_STORE_ID: "guzide" };
  assert.equal(canUsePusulaPilot(tenant("guzide", "store_owner"), env), true);
  assert.equal(canUsePusulaPilot(tenant("guzide", "admin"), env), true);
  assert.equal(canUsePusulaPilot(tenant("guzide", "editor"), env), false);
  assert.equal(canUsePusulaPilot(tenant("guzide", "store_owner", "suspended"), env), false);
  assert.equal(canUsePusulaPilot(tenant("another-store", "store_owner"), env), false);
  assert.equal(canUsePusulaPilot(tenant("guzide", "store_owner"), {}), false);
  assert.equal(pusulaConnection({ CELEBIX_PUSULA_PILOT_BASE_URL: fixture.baseUrl }), null);
  assert.deepEqual(pusulaConnection({
    CELEBIX_PUSULA_PILOT_BASE_URL: fixture.baseUrl,
    CELEBIX_PUSULA_PILOT_USER: fixture.username,
    CELEBIX_PUSULA_PILOT_PASSWORD: fixture.password,
  }), fixture);
});

test("uses the official product path and sends the read credential to the pinned HTTPS host", async () => {
  const requests: CatalogFeedRequestInput[] = [];
  const result = await fetchPusulaCatalog(fixture, {
    lookup: async (hostname) => { assert.equal(hostname, "merchant.example.com"); return lookup(); },
    request: async (input) => {
      requests.push(input);
      const payload = JSON.stringify({ Status: "Success", Param: [providerProduct] });
      return { ...jsonResponse(200), body: (async function* () { yield Buffer.from(payload); })() };
    },
  });
  assert.equal(requests.length, 1);
  assert.equal(requests[0]!.url, "https://merchant.example.com/products/api/Product");
  assert.equal(requests[0]!.address, "1.1.1.1");
  assert.equal(requests[0]!.headers.authorization, "Basic " + Buffer.from("pilot:fixture-only").toString("base64"));
  assert.deepEqual(result, { rows: [{ externalId: "3", name: "Altın yüzük", sku: "Y-1", barcode: "0012", priceCents: 24_000 }], skipped: 0 });
});

test("refuses plaintext, nonpublic DNS answers, redirected credentials and unbounded documents", async () => {
  let requests = 0;
  const neverRequest = async () => { requests++; throw new Error("unexpected_request"); };
  await assert.rejects(fetchPusulaCatalog({ ...fixture, baseUrl: "http://merchant.example.com" }, { lookup, request: neverRequest }), /pusula_connection_invalid/);
  await assert.rejects(fetchPusulaCatalog(fixture, {
    lookup: async () => [...await lookup(), { address: "10.0.0.10", family: 4 }],
    request: neverRequest,
  }), /pusula_connection_invalid/);
  assert.equal(requests, 0);
  const responses: [number, HeadersInit, RegExp][] = [
    [302, { location: "https://another.example.com/api/Product" }, /pusula_service_unavailable/],
    [401, {}, /pusula_credentials_rejected/],
    [200, { "content-length": "10485761" }, /pusula_response_too_large/],
  ];
  for (const [status, headers, error] of responses) {
    let called = 0, discarded = 0;
    await assert.rejects(fetchPusulaCatalog(fixture, {
      lookup,
      async request() {
        called++;
        return { ...jsonResponse(status, headers), discard: () => { discarded++; } };
      },
    }), error);
    assert.equal(called, 1);
    assert.equal(discarded, 1);
  }
});

test("uses only the pilot catalogue, comparing effective prices and rejecting duplicate identities", async () => {
  const context = tenant("guzide", "store_owner");
  const now = new Date("2026-12-02T08:00:00Z");
  const reads: string[] = [];
  const dates = { createdAt: now.toISOString(), updatedAt: now.toISOString(), version: 1 };
  const product = {
    ...dates, id: "product-1", storeId: "guzide", slug: "yuzuk", title: "Yüzük", status: "active", currency: "TRY",
  } as const;
  const variant = {
    ...dates, id: "variant-1", productId: product.id, storeId: product.storeId, title: "Yüzük",
    status: "active", sku: "Y-1", barcode: "0012", priceCents: 20_000, pricingMethod: "gold_gram",
    effectivePriceCents: 25_515, stockTracking: false, stockQuantity: 0, attributes: {},
  } as const;
  const repository: Pick<CatalogRepository, "listProducts" | "getProductDetails"> = {
    async listProducts(input) {
      assert.equal(input.tenantContext, context);
      assert.equal(input.now, now);
      assert.equal(input.status, "active");
      reads.push(input.search!);
      return { items: [product], catalogTotal: 1 };
    },
    async getProductDetails(input) {
      assert.equal(input.tenantContext, context);
      assert.equal(input.productId, "product-1");
      return { product, variants: [variant, { ...variant, id: "old-variant", status: "archived" }] };
    },
  };
  const rows = [
    { externalId: "1", name: "Yüzük", sku: "Y-1", barcode: "0012", priceCents: 24_000 },
    { externalId: "2", name: "Küpe", sku: "K-1", barcode: "0051", priceCents: 24_000 },
    { externalId: "3", name: "Başka küpe", sku: "K-2", barcode: "0051", priceCents: null },
  ];
  const result = await createPusulaPreview({ rows, skipped: 1 }, repository, context, now);
  assert.equal(result.received, 4);
  assert.equal(result.skipped, 1);
  assert.deepEqual(reads, ["Y-1", "0012"]);
  assert.deepEqual(result.sample.map(({ comparison }) => comparison), [
    { kind: "matched", currentPriceCents: 25_515 },
    { kind: "ambiguous" },
    { kind: "ambiguous" },
  ]);
});
