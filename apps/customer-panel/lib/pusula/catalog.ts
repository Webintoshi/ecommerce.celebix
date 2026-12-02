export type PusulaProduct = Readonly<{
  externalId: string;
  name: string;
  sku: string | null;
  barcode: string | null;
  priceCents: number | null;
}>;

export type PusulaCatalog = Readonly<{
  rows: readonly PusulaProduct[];
  skipped: number;
}>;

export type PusulaVariantMatch = Readonly<{
  id: string;
  sku?: string;
  barcode?: string;
  effectivePriceCents: number | null;
}>;

export type PusulaPriceComparison =
  | { kind: "matched"; currentPriceCents: number | null }
  | { kind: "unmatched" | "ambiguous" };

const MAX_ROWS = 10_000;
const IDENTIFIER = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/u;
const CONTROL = /[\u0000-\u001f\u007f-\u009f]/u;

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function identifier(value: unknown): string | null {
  return typeof value === "string" && IDENTIFIER.test(value.trim()) ? value.trim() : null;
}

function decimal(value: unknown): { units: bigint; scale: bigint } | null {
  const text = typeof value === "number" && Number.isFinite(value) ? String(value)
    : typeof value === "string" ? value.trim() : "";
  const parts = /^(0|[1-9]\d{0,11})(?:\.(\d{1,8}))?$/u.exec(text);
  if (!parts) return null;
  const fraction = parts[2] ?? "";
  return { units: BigInt(parts[1]! + fraction), scale: 10n ** BigInt(fraction.length) };
}

function salePriceCents(amount: unknown, exchangeRate: unknown): number | null {
  const price = decimal(amount);
  const rate = decimal(exchangeRate);
  if (!price || !rate || price.units === 0n || rate.units === 0n) return null;
  const scale = price.scale * rate.scale;
  const cents = (price.units * rate.units * 100n + scale / 2n) / scale;
  return cents > 0n && cents <= BigInt(Number.MAX_SAFE_INTEGER) ? Number(cents) : null;
}

function readProduct(value: unknown): PusulaProduct | null {
  const row = record(value);
  if (!row) return null;
  const externalId = identifier(typeof row.Id === "number" && Number.isSafeInteger(row.Id) && row.Id > 0 ? String(row.Id) : row.Id);
  const name = typeof row.adi === "string" ? row.adi.trim() : "";
  const sku = identifier(row.stokKodu);
  const barcode = identifier(row.barkod);
  if (!externalId || !name || name.length > 300 || CONTROL.test(name) || (!sku && !barcode)) return null;
  return { externalId, name, sku, barcode, priceCents: salePriceCents(row.fiyat, row.paraBirimiKuru) };
}

export function parsePusulaCatalog(value: unknown): PusulaCatalog {
  const envelope = record(value);
  if (!envelope || envelope.Status !== "Success" || !Array.isArray(envelope.Param) || envelope.Param.length > MAX_ROWS) {
    throw new Error("pusula_invalid_response");
  }
  const byId = new Map<string, PusulaProduct>();
  const duplicatedIds = new Set<string>();
  for (const entry of envelope.Param) {
    const row = readProduct(entry);
    if (!row) continue;
    if (byId.has(row.externalId)) duplicatedIds.add(row.externalId);
    byId.set(row.externalId, row);
  }
  for (const id of duplicatedIds) byId.delete(id);
  const rows = [...byId.values()];
  return { rows, skipped: envelope.Param.length - rows.length };
}

export function comparePusulaVariant(
  product: PusulaProduct,
  variants: readonly PusulaVariantMatch[],
): PusulaPriceComparison {
  const matches = variants.filter((variant) =>
    (product.sku !== null && variant.sku === product.sku)
    || (product.barcode !== null && variant.barcode === product.barcode));
  if (matches.length === 0) return { kind: "unmatched" };
  if (matches.length !== 1) return { kind: "ambiguous" };
  const match = matches[0]!;
  if ((product.sku && match.sku && product.sku !== match.sku)
    || (product.barcode && match.barcode && product.barcode !== match.barcode)) {
    return { kind: "ambiguous" };
  }
  return { kind: "matched", currentPriceCents: match.effectivePriceCents };
}
