import "server-only";

import type { TenantContext } from "@celebix/saas-contracts";
import type { CatalogRepository } from "@celebix/saas-data";
import {
  comparePusulaVariant,
  type PusulaCatalog,
  type PusulaProduct,
  type PusulaVariantMatch,
} from "../pusula/catalog.ts";
import type { PusulaPreview } from "../pusula/preview.ts";

const SAMPLE_SIZE = 6;
const SEARCH_LIMIT = 20;
const DETAIL_LIMIT = 10;

type CatalogRead = Pick<CatalogRepository, "listProducts" | "getProductDetails">;

function duplicateIdentities(rows: readonly PusulaProduct[], field: "sku" | "barcode"): ReadonlySet<string> {
  const seen = new Set<string>();
  const duplicates = new Set<string>();
  for (const row of rows) {
    const value = row[field];
    if (value === null) continue;
    if (seen.has(value)) duplicates.add(value);
    seen.add(value);
  }
  return duplicates;
}

async function readCandidates(
  repository: CatalogRead,
  context: TenantContext,
  now: Date,
  row: PusulaProduct,
): Promise<readonly PusulaVariantMatch[] | null> {
  const searches = [...new Set([row.sku, row.barcode].filter((value): value is string => value !== null))];
  const pages = await Promise.all(searches.map((search) =>
    repository.listProducts({ tenantContext: context, now, search, pageSize: SEARCH_LIMIT, status: "active" })));
  const productIds = [...new Set(pages.flatMap((page) => page.items.map(({ id }) => id)))];
  if (pages.some((page) => page.nextCursor) || productIds.length > DETAIL_LIMIT) return null;

  const details = await Promise.all(productIds.map((productId) =>
    repository.getProductDetails({ tenantContext: context, now, productId })));
  return details.flatMap(({ product, variants }) => {
    if (product.status !== "active") return [];
    return variants.filter((variant) => variant.status === "active").map((variant) => {
      const fixedPrice = !variant.pricingMethod || variant.pricingMethod === "fixed_try" ? variant.priceCents : null;
      const price = variant.effectivePriceCents === undefined ? fixedPrice : variant.effectivePriceCents;
      return { id: variant.id, sku: variant.sku, barcode: variant.barcode, effectivePriceCents: product.currency === "TRY" ? price : null };
    });
  });
}

export async function createPusulaPreview(
  source: PusulaCatalog,
  repository: CatalogRead,
  context: TenantContext,
  now: Date,
): Promise<PusulaPreview> {
  const duplicateSkus = duplicateIdentities(source.rows, "sku");
  const duplicateBarcodes = duplicateIdentities(source.rows, "barcode");
  const sample: PusulaPreview["sample"][number][] = [];
  for (const row of source.rows.slice(0, SAMPLE_SIZE)) {
    const duplicate = (row.sku !== null && duplicateSkus.has(row.sku))
      || (row.barcode !== null && duplicateBarcodes.has(row.barcode));
    const candidates = duplicate ? null : await readCandidates(repository, context, now, row);
    sample.push({ ...row, comparison: candidates === null
      ? { kind: "ambiguous" } : comparePusulaVariant(row, candidates) });
  }
  return { received: source.rows.length + source.skipped, skipped: source.skipped, sample };
}
