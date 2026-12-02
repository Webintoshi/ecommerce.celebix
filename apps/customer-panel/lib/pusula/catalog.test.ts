import assert from "node:assert/strict";
import test from "node:test";
import { comparePusulaVariant, parsePusulaCatalog } from "./catalog.ts";

const source = { Id: 7, adi: "Örnek yüzük", stokKodu: "YZ-7", barkod: "000736", fiyat: "125.20", paraBirimiKuru: "3.25" };

test("reads the Pusula success envelope and multiplies the provided exchange rate exactly", () => {
  const { rows, skipped } = parsePusulaCatalog({ Status: "Success", Param: [source] });
  assert.equal(skipped, 0);
  assert.deepEqual(rows, [{ externalId: "7", name: "Örnek yüzük", sku: "YZ-7", barcode: "000736", priceCents: 40690 }]);
});

test("unverifiable price is retained as unknown and repeated provider IDs are excluded", () => {
  const { rows, skipped } = parsePusulaCatalog({
    Status: "Success",
    Param: [source, source, { ...source, Id: 8, fiyat: "0" }, { ...source, Id: 9, paraBirimiKuru: null }, { Id: 10 }],
  });
  assert.equal(skipped, 3);
  assert.deepEqual(rows.map((row) => [row.externalId, row.priceCents]), [["8", null], ["9", null]]);
  assert.throws(() => parsePusulaCatalog({ Status: "Error", Param: [] }), /pusula_invalid_response/);
});

test("a leading-zero barcode and a matching SKU identify the same variant without merging conflicts", () => {
  const { rows: [product] } = parsePusulaCatalog({ Status: "Success", Param: [source] });
  const variant = { id: "variant", sku: "YZ-7", barcode: "000736", effectivePriceCents: 42750 };
  assert.deepEqual(comparePusulaVariant(product!, [variant]), { kind: "matched", currentPriceCents: 42750 });
  assert.deepEqual(comparePusulaVariant(product!, [{ ...variant, sku: "YZ-70", barcode: "736" }]), { kind: "unmatched" });
  assert.deepEqual(comparePusulaVariant(product!, [variant, { ...variant, id: "other", sku: "YZ-70" }]), { kind: "ambiguous" });
  assert.deepEqual(comparePusulaVariant(product!, [{ ...variant, barcode: "736" }]), { kind: "ambiguous" });
});
