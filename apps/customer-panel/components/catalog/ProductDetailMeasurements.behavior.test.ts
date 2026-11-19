import { compile as compileTaxFields, resolveDynamicTestComponent } from "../../lib/mira-final-test-support.ts";
import * as productTax from "../../lib/catalog-ui/product-tax.ts";
import { compile as compileCatalogLoading } from "../../lib/mira-final-test-support.ts";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as React from "react";
import { act, createElement } from "react";
import * as jsxRuntime from "react/jsx-runtime";
import { Window } from "happy-dom";
import ts from "typescript";
import * as measurementForms from "../../lib/catalog-ui/product-measurements.ts";
import * as forms from "../../lib/catalog-ui/forms.ts";
import * as onboardingForms from "../../lib/catalog-onboarding-ui/forms.ts";
import * as money from "../../lib/catalog-ui/money.ts";
import * as dirtyNavigation from "../../lib/catalog-ui/dirty-navigation.ts";
import * as attributeVariants from "../../lib/catalog-onboarding-ui/attribute-variants.ts";
import * as attributeResources from "../../lib/catalog-onboarding-ui/attribute-resource.ts";
import * as variantMatrix from "../../lib/catalog-onboarding-ui/variant-matrix.ts";
import * as pricingModel from "../../lib/reference-pricing-ui/model.ts";
import { ReferencePricingApiError, referencePricingErrorState } from "../../lib/reference-pricing-ui/client.ts";

async function compile(file: string, imports: Record<string, unknown>) {
  const source = await readFile(new URL(file, import.meta.url), "utf8");
  const output = ts.transpileModule(source, { compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const module: { exports: Record<string, unknown> } = { exports: {} };
  Function("require", "module", "exports", output)((name: string) => {if(name==="@/components/panel/PanelInitialDataGate")return{PanelInitialDataGate:({children}:any)=>children,PanelInitialDataBoundary:({children}:any)=>children};
    if (name.endsWith("/CatalogWorkspaceLoading")) return compileCatalogLoading("components/catalog/CatalogWorkspaceLoading.tsx");if (name === "@/components/catalog/ProductTaxFields" || name === "./ProductTaxFields") return compileTaxFields("components/catalog/ProductTaxFields.tsx");
    if (name === "@/lib/catalog-ui/product-tax") return productTax;
    if (name === "@/components/catalog/CatalogSortArea") return compileCatalogLoading("components/catalog/CatalogSortArea.tsx");
    if (name === "react") return React;
    if (name === "react/jsx-runtime") return jsxRuntime;
    if (name.includes("CommercialFeatureLink")) return {CommercialFeatureLink:()=>null};
    if (name === "lucide-react") return new Proxy({}, { get: () => () => createElement("svg", { "aria-hidden": true }) });
    if (name.endsWith(".module.css")) return { __esModule: true, default: new Proxy({}, { get: (_target, key) => String(key) }) };
    if (Object.hasOwn(imports, name)) return imports[name];
    throw new Error(`unexpected_import:${name}`);
  }, module, module.exports);
  return module.exports;
}

test("detail batch derives the product SKU and validates optional measurements before the atomic request", async () => {
  const browser = new Window({ url: "https://panel.example.test/products/product-test" });
  Reflect.set(browser, "confirm", () => true);
  const globals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({ window: browser, document: browser.document, navigator: browser.navigator, HTMLElement: browser.HTMLElement, HTMLInputElement: browser.HTMLInputElement, HTMLButtonElement: browser.HTMLButtonElement, Event: browser.Event, FormData: browser.FormData, IS_REACT_ACT_ENVIRONMENT: true })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const fields = await compile("./ProductMeasurementFields.tsx", { "@/lib/catalog-ui/product-measurements": measurementForms });
  const identifier = (props: { value?: string; defaultValue?: string; onChange?(value: string): void }) => createElement("input", { value: props.value, defaultValue: props.defaultValue, onChange: (event: React.ChangeEvent<HTMLInputElement>) => props.onChange?.(event.currentTarget.value) });
  const builder = await compile("../catalog-onboarding/ProductVariantBuilder.tsx", {
    "@/components/catalog/ProductMeasurementFields": fields,
    "@/lib/catalog-onboarding-ui/forms": onboardingForms,
    "@/lib/catalog-onboarding-ui/attribute-variants": attributeVariants,
    "@/components/catalog/SkuInput": { SkuInput: identifier },
    "@/components/catalog/BarcodeInput": { BarcodeInput: identifier },
  });
  const product = { id: "product-test", title: "Bilezik", slug: "bilezik", status: "active", currency: "TRY", version: 1, updatedAt: "2026-09-26T00:00:00Z" };
  const existing = { id: "existing-variant", productId: product.id, title: "Standart", sku: "SRA-1341", attributes: {}, priceCents: 10000, stockQuantity: 3, stockTracking: true, version: 1, status: "active" };
  const archived = { ...existing, id: "archived-variant", sku: "SRA-999", status: "archived" };
  const row = { title: "Beyaz", sku: "", barcode: "", price: "100,00", compareAt: "", cost: "", stockQuantity: "7", continueSellingWhenOutOfStock: false, shippingDesi: "", hsCode: "", attributes: { Renk: "Beyaz" }, measurements: { weight: "14,8912" } };
  const requests: unknown[] = [];
  class ApiError extends Error {}
  const weightResource = { id: "30000000-0000-4000-8000-000000000001", kind: "attribute", name: "Gramaj", slug: "gramaj", status: "active", config: { key: "net_weight", measurementField: "weight", values: ["250 g"] } };
  const picker = await compile("../catalog-onboarding/AttributeVariantPicker.tsx", {
    "@/lib/catalog-admin-ui/client": { catalogAdminApi: { resources: async () => [weightResource] }, CatalogAdminApiError: ApiError },
    "@/lib/catalog-onboarding-ui/attribute-resource": attributeResources,
    "@/lib/catalog-onboarding-ui/attribute-variants": attributeVariants,
    "@/lib/catalog-onboarding-ui/variant-matrix": variantMatrix,
  });
  const detail = await compile("./ProductDetailConsole.tsx", {
    "next/dynamic": resolveDynamicTestComponent,
    "next/link": ({ children, ...props }: Record<string, unknown>) => createElement("a", props, children as React.ReactNode),
    "@/lib/catalog-admin-ui/client": { catalogAdminApi: { resources: async () => [] } },
    "@/lib/catalog-onboarding-ui/attribute-variants": attributeVariants,
    "@/lib/catalog-ui/client": { CatalogApiError: ApiError, catalogApi: { getProduct: async () => ({ product, variants: [archived, existing] }), createVariantBatch: async (_id: string, payload: unknown) => { requests.push(payload); return {}; } } },
    "@/lib/catalog-ui/forms": forms,
    "@/lib/catalog-ui/money": money,
    "@/lib/catalog-ui/dirty-navigation": dirtyNavigation,
    "@/lib/catalog-ui/product-measurements": measurementForms,
    "./ProductMeasurementFields": fields,
    "@/components/catalog-onboarding/ProductVariantBuilder": builder,
    "@/components/catalog/SkuInput": { SkuInput: identifier },
    "@/components/catalog/BarcodeInput": { BarcodeInput: identifier },
    "@/components/catalog-onboarding/ProductAdvancedEditor": { ProductAdvancedEditor: () => null },
    "@/components/catalog-onboarding/AttributeVariantPicker": { AttributeVariantPicker: (props: { onChange(rows: unknown[]): void }) => createElement(React.Fragment, {}, createElement(picker.AttributeVariantPicker as React.ComponentType<any>, props), createElement("button", { type: "button", onClick: () => props.onChange([row]) }, "Test kombinasyonu")) },
    "@/lib/catalog-onboarding-ui/client": { CatalogOnboardingApiError: ApiError, catalogOnboardingClient: { getOptions: async () => ({ categories: [], channels: [], resources: [] }), getProductEditor: async () => ({ product, variants: [], profile: { productType: "physical", minimumPurchaseQuantity: 1, version: 1 }, channelIds: [], categoryIds: [], resourceIds: { collections: [], tags: [] } }) } },
    "./ProductDescriptionField": { ProductDescriptionField: () => createElement("textarea", { name: "description" }) },
    "./ProductDescriptionPreview": { ProductDescriptionPreview: () => null },
    "@/components/shared/ProductThumbnail": { ProductThumbnailPhoto: () => null },
    "./ProductVariantGalleryEditor": {ProductVariantGalleryEditor:({children}:any)=>children({thumbnail:()=>null})},
    "./ProductMediaManager": { ProductMediaManager: () => null, restoreArchiveFocus() {} },
    "@/components/reference-pricing/VariantPricingPolicyControl": { VariantPricingPolicyControl: () => null },
    "@/components/shared/PermanentDeleteDialog": { PermanentDeleteDialog: () => null },
    "@/components/panel/PanelTopbarChrome": { usePanelTopbarChrome() {} },
  });
  const Component = detail.ProductDetailConsole as React.ComponentType<Record<string, unknown>>;
  const { createRoot } = await import("react-dom/client");
  const container = browser.document.createElement("div"); browser.document.body.append(container);
  const root = createRoot(container as unknown as Parameters<typeof createRoot>[0]);
  const button = (text: string) => [...container.querySelectorAll("button")].find((button) => button.textContent === text)!;
  const submit = async () => { const target = button("1 varyantı oluştur"); await act(async () => { target.closest("form")!.dispatchEvent(new browser.SubmitEvent("submit", { bubbles: true, cancelable: true, submitter: target })); }); };
  try {
    await act(async () => root.render(createElement(Component, { productId: product.id, canManage: true })));
    await act(async () => button("Niteliklerden ekle").click());
    await act(async () => button("Test kombinasyonu").click());
    const weight = container.querySelector('input[name="measurement-weight"]')!;
    assert.equal(weight.closest("details")?.hasAttribute("open"), false);
    await submit();
    assert.equal(requests.length, 0);
    assert.equal(weight.getAttribute("aria-invalid"), "true");
    assert.equal(weight.closest("details")?.hasAttribute("open"), true);
    assert.match(weight.closest("details")?.textContent ?? "", /üç ondalık/);
    await act(async () => {
      Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, "value")!.set!.call(weight, "");
      weight.dispatchEvent(new browser.Event("input", { bubbles: true }));
    });
    await submit();
    assert.equal(requests.length, 1, container.querySelector('[role="alert"]')?.textContent);
    const payload = requests[0] as { variants: Record<string, unknown>[] };
    assert.equal(Object.hasOwn(payload.variants[0]!, "measurements"), false);
    assert.equal(payload.variants[0]!.stockQuantity, 7);
    assert.equal(payload.variants[0]!.priceCents, 10000);
    assert.equal(payload.variants[0]!.sku, "SRA-1341-BEYAZ");
    await act(async () => button("Niteliklerden ekle").click());
    await act(async () => button("Test kombinasyonu").click());
    const reopened = container.querySelector('input[name="measurement-weight"]')!;
    assert.equal(reopened.getAttribute("aria-invalid"), null, "opening a fresh batch resets submitted validation");
    assert.equal(reopened.closest("details")?.hasAttribute("open"), false);
    for (const [key, value] of Object.entries({ weight: "14.89", volume: "250,125", length: "3", width: "2,1", depth: "4.2", height: "0,001", area: "5.55", packageCount: "4" })) {
      const field = container.querySelector(`input[name="measurement-${key}"]`)!;
      await act(async () => {
        Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, "value")!.set!.call(field, value);
        field.dispatchEvent(new browser.Event("input", { bubbles: true }));
      });
    }
    await submit();
    assert.equal(requests.length, 2);
    const filled = requests[1] as { variants: Record<string, unknown>[] };
    assert.deepEqual(filled.variants[0]!.measurements, {
      weight: { valueMilli: 14890, unit: "g" }, volume: { valueMilli: 250125, unit: "ml" },
      length: { valueMilli: 3000, unit: "cm" }, width: { valueMilli: 2100, unit: "cm" }, depth: { valueMilli: 4200, unit: "cm" },
      height: { valueMilli: 1, unit: "cm" }, area: { valueMilli: 5550, unit: "m2" }, packageCount: 4,
    });
    await act(async () => button("Niteliklerden ekle").click());
    const choose = async (label: string, combination = false) => {
      const scope = combination ? container.querySelector('[aria-label="Satılacak kombinasyonlar"]')! : container;
      const input = [...scope.querySelectorAll("label")].find(node => node.textContent?.trim() === label)?.querySelector("input"); assert.ok(input, label); await act(async () => input.click());
    };
    await choose("Gramaj"); await choose("250 g"); await choose("250 g", true);
    assert.equal((container.querySelector('input[name="measurement-weight"]') as unknown as HTMLInputElement).value, "250", "add-variant UI receives the mapped physical weight without re-entry");
    const price = [...container.querySelectorAll("label")].find(node => node.textContent?.trim() === "Satış fiyatı *")?.querySelector("input"); assert.ok(price);
    await act(async () => { Object.getOwnPropertyDescriptor(browser.HTMLInputElement.prototype, "value")!.set!.call(price, "100,00"); price.dispatchEvent(new browser.Event("input", { bubbles: true })); });
    await submit(); assert.equal(requests.length, 3);
    const mapped = requests[2] as { attributeIds: string[]; variants: Record<string, unknown>[] };
    assert.deepEqual(mapped.variants[0]!.measurements, { weight: { valueMilli: 250000, unit: "g" } });
    assert.deepEqual(mapped.variants[0]!.attributes, { net_weight: "250 g" }); assert.equal(Object.hasOwn(mapped.variants[0]!, "shippingDesiMilli"), false);
  } finally {
    await act(async () => root.unmount());
    for (const [key, descriptor] of globals) descriptor ? Object.defineProperty(globalThis, key, descriptor) : Reflect.deleteProperty(globalThis, key);
    await browser.happyDOM.close();
  }
});

test("product detail passes native measurements to the real gram pricing editor", async () => {
  const browser = new Window({ url: "https://panel.example.test/products/product-test" });
  Reflect.set(browser, "confirm", () => true);
  const globals = new Map<string, PropertyDescriptor | undefined>();
  for (const [key, value] of Object.entries({ window: browser, document: browser.document, navigator: browser.navigator, HTMLElement: browser.HTMLElement, HTMLInputElement: browser.HTMLInputElement, HTMLButtonElement: browser.HTMLButtonElement, Event: browser.Event, FormData: browser.FormData, IS_REACT_ACT_ENVIRONMENT: true })) {
    globals.set(key, Object.getOwnPropertyDescriptor(globalThis, key));
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
  }
  const gold = "30000000-0000-4000-8000-000000000002";
  const link = ({ children, ...props }: Record<string, unknown>) => createElement("a", props, children as React.ReactNode);
  const policy = await compile("../reference-pricing/VariantPricingPolicyControl.tsx", {
    "next/link": link,
    "@/lib/reference-pricing-ui/model": pricingModel,
    "@/lib/reference-pricing-ui/client": { ReferencePricingApiError, referencePricingErrorState, referencePricingApi: { getPolicy: async () => { throw new ReferencePricingApiError("not_found", 404); }, listDefinitions: async () => ({ items: [{ id: gold, kind: "gold_gram", label: "Gram satış", createdAt: "2026-09-20T12:00:00.000000Z" }] }) } },
  });
  const product = { id: "product-test", title: "Bilezik", slug: "bilezik", status: "active", currency: "TRY", version: 1, updatedAt: "2026-09-26T00:00:00Z" };
  const variant = { id: "existing-variant", productId: product.id, title: "Standart", sku: "SRA-1341", attributes: {}, priceCents: 10000, stockQuantity: 3, stockTracking: true, version: 1, status: "active", measurements: { weight: { valueMilli: 14890, unit: "g" } } };
  class ApiError extends Error {}
  const detail = await compile("./ProductDetailConsole.tsx", {
    "next/dynamic": resolveDynamicTestComponent,
    "next/link": link,
    "@/lib/catalog-admin-ui/client": { catalogAdminApi: { resources: async () => [] } },
    "@/lib/catalog-onboarding-ui/attribute-variants": attributeVariants,
    "@/lib/catalog-ui/client": { CatalogApiError: ApiError, catalogApi: { getProduct: async () => ({ product, variants: [variant] }) } },
    "@/lib/catalog-ui/forms": forms,
    "@/lib/catalog-ui/money": money,
    "@/lib/catalog-ui/dirty-navigation": dirtyNavigation,
    "@/lib/catalog-ui/product-measurements": measurementForms,
    "./ProductMeasurementFields": { ProductMeasurementFields: () => null },
    "@/components/catalog-onboarding/ProductVariantBuilder": { ProductVariantBuilder: () => null },
    "@/components/catalog/SkuInput": { SkuInput: () => null },
    "@/components/catalog/BarcodeInput": { BarcodeInput: () => null },
    "@/components/catalog-onboarding/ProductAdvancedEditor": { ProductAdvancedEditor: () => null },
    "@/components/catalog-onboarding/AttributeVariantPicker": { AttributeVariantPicker: () => null },
    "@/lib/catalog-onboarding-ui/client": { CatalogOnboardingApiError: ApiError, catalogOnboardingClient: { getOptions: async () => ({ categories: [], channels: [], resources: [] }), getProductEditor: async () => ({ product, variants: [], profile: { productType: "physical", minimumPurchaseQuantity: 1, version: 1 }, channelIds: [], categoryIds: [], resourceIds: { collections: [], tags: [] } }) } },
    "./ProductDescriptionField": { ProductDescriptionField: () => null },
    "./ProductDescriptionPreview": { ProductDescriptionPreview: () => null },
    "@/components/shared/ProductThumbnail": { ProductThumbnailPhoto: () => null },
    "./ProductVariantGalleryEditor": { ProductVariantGalleryEditor: ({ children }: { children(props: unknown): React.ReactNode }) => children({ thumbnail: () => null }) },
    "./ProductMediaManager": { ProductMediaManager: () => null, restoreArchiveFocus() {} },
    "@/components/reference-pricing/VariantPricingPolicyControl": policy,
    "@/components/shared/PermanentDeleteDialog": { PermanentDeleteDialog: () => null },
    "@/components/panel/PanelTopbarChrome": { usePanelTopbarChrome() {} },
  });
  const Component = detail.ProductDetailConsole as React.ComponentType<Record<string, unknown>>;
  const { createRoot } = await import("react-dom/client");
  const container = browser.document.createElement("div"); browser.document.body.append(container);
  const root = createRoot(container as unknown as Parameters<typeof createRoot>[0]);
  try {
    await act(async () => root.render(createElement(Component, { productId: product.id, canReadPricing: true, canManagePricing: true })));
    await act(async () => [...container.querySelectorAll("button")].find((button) => button.textContent === "Fiyat yöntemi")!.click());
    const method = [...container.querySelectorAll("label")].find((label) => label.textContent?.startsWith("Yöntem"))!.querySelector("select")!;
    await act(async () => { method.value = "gold_gram"; method.dispatchEvent(new browser.Event("change", { bubbles: true })); });
    const grams = [...container.querySelectorAll("label")].find((label) => label.textContent?.includes("Fiyatlandırma gramı"))!.querySelector("input")!;
    assert.equal(grams.value, "14,89");
  } finally {
    await act(async () => root.unmount());
    for (const [key, descriptor] of globals) descriptor ? Object.defineProperty(globalThis, key, descriptor) : Reflect.deleteProperty(globalThis, key);
    await browser.happyDOM.close();
  }
});
