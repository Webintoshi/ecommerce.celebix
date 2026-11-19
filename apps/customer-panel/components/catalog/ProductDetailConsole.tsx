"use client";
import { PanelInitialDataGate } from "@/components/panel/PanelInitialDataGate";
import { CommercialFeatureLink } from "@/components/commercial-packages/CommercialFeatureLink";


import Link from "next/link";
import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import type { ContentAuthoringRequest, ContentAuthoringFieldOriginsInput, CatalogOnboardingOptions, CatalogProductEditorProjection, PermanentDeletionImpact, ProductVariant, CatalogVariantOrder } from "@celebix/saas-contracts";
import type {ProductTaxChoice,ProductTaxRead,ProductTaxVariantRead} from '@celebix/saas-contracts';
import {ProductTaxFields,ProductPriceBasis} from './ProductTaxFields';
import {taxChoice as choiceForTax,taxLabel,safeTaxChoice,effectiveTaxForChoice,type PriceEntryBasis} from '@/lib/catalog-ui/product-tax';
import type { ProductMediaLifecycle } from "../../../../packages/saas-contracts/src/media/index.ts";
import { Archive, ArrowLeft, GripVertical, Eye, Image as ImageIcon, MoreHorizontal, Pencil, Plus, RotateCcw, ScanBarcode, Trash2 } from "lucide-react";

import {
  CatalogApiError,
  catalogApi,
  type ProductDetailResult,
} from "@/lib/catalog-ui/client";
import {
  buildProductUpdatePayload,
  buildVariantCreatePayload,
  buildVariantBatchPayload,
  buildVariantUpdatePayload,
} from "@/lib/catalog-ui/forms";
import { formatTurkishMoney, formatTurkishMoneyInput } from "@/lib/catalog-ui/money";
import type { AuthoringMediaBridge } from "@/lib/content-authoring-ui/image-alts";
import type { ContentAuthoringBridge } from "@/components/content-authoring/ContentAuthoringPanel";
import { AttributeVariantPicker } from "@/components/catalog-onboarding/AttributeVariantPicker";
import { ProductVariantBuilder, type VariantDraft } from "@/components/catalog-onboarding/ProductVariantBuilder";
import { SkuInput } from "@/components/catalog/SkuInput";
import { BarcodeInput } from "@/components/catalog/BarcodeInput";
import { ProductMeasurementFields } from "./ProductMeasurementFields";
import { measurementsToDraft, measurementSummary, readProductMeasurementForm, parseProductMeasurements } from "@/lib/catalog-ui/product-measurements";
import { CatalogOnboardingApiError, catalogOnboardingClient } from "@/lib/catalog-onboarding-ui/client";
import { catalogAdminApi } from "@/lib/catalog-admin-ui/client";
import { assignVariantSkus, attributeChoices, deriveProductBaseSku, type CatalogAttributeChoice } from "@/lib/catalog-onboarding-ui/attribute-variants";
import { createDirtyEditorRegistry, createDirtyNavigationGuard } from "@/lib/catalog-ui/dirty-navigation";
import { ProductDescriptionPreview } from "./ProductDescriptionPreview";
import { ProductVariantGalleryEditor } from "./ProductVariantGalleryEditor";
import { ProductMediaManager, restoreArchiveFocus } from "./ProductMediaManager";
import { VariantPricingPolicyControl } from "@/components/reference-pricing/VariantPricingPolicyControl";
import { PermanentDeleteDialog } from "@/components/shared/PermanentDeleteDialog";
import { ProductThumbnailPhoto } from "@/components/shared/ProductThumbnail";
import { usePanelTopbarChrome } from "@/components/panel/PanelTopbarChrome";
import catalogStyles from "./catalog-operations.module.css";
import { CatalogWorkspaceLoading } from "./CatalogWorkspaceLoading";
import styles from "./product-detail-workspace.module.css";
import {CatalogSortArea,CatalogSortItem} from "@/components/catalog/CatalogSortArea";

const ProductDescriptionField = dynamic(
  () => import("./ProductDescriptionField").then(module => module.ProductDescriptionField),
  { ssr: false, loading: () => <div className={styles.descriptionLoading} role="status">Açıklama düzenleyicisi yükleniyor…</div> },
);
const ProductAdvancedEditor = dynamic(
  () => import("@/components/catalog-onboarding/ProductAdvancedEditor").then(module => module.ProductAdvancedEditor),
  { ssr: false, loading: () => <p role="status">Satış ayarları yükleniyor…</p> },
);

function value(data: FormData, key: string) {
  const candidate = data.get(key);
  return typeof candidate === "string" ? candidate : "";
}

function variantValues(data: FormData,productTax:ProductTaxChoice|null=null) {
  return {
    title: value(data, "title"),
    sku: value(data, "sku"),
    barcode: value(data, "barcode"),
    price: value(data, "price"),
    ...(data.has('taxChoice')?{taxChoice:value(data,'taxChoice'),productTax}:{}),
    ...(data.has('priceBasis')?{priceBasis:value(data,'priceBasis')}:{}),
    compareAt: value(data, "compareAt"),
    cost: value(data, "cost"),
    stockTracking: data.get("stockTracking") === "on",
    stockQuantity: value(data, "stockQuantity"),
    ...(data.has("measurementsPresent") ? { measurements: readProductMeasurementForm(data) } : {}),
  };
}

function safeMessage(error: unknown) {
  return error instanceof CatalogApiError || error instanceof CatalogOnboardingApiError ? error.message : "İşlem tamamlanamadı. Lütfen yeniden deneyin.";
}

function currentVariantPrice(variant: ProductVariant): number | null {
  return variant.effectivePriceCents === undefined ? variant.priceCents : variant.effectivePriceCents;
}

function displayVariantPrice(variant: ProductVariant, currency: string): string {
  const current = currentVariantPrice(variant);
  return current === null ? "Fiyat güncelleniyor" : formatTurkishMoney(current, currency);
}

function VariantFields({ variant, skuPrefix, onBarcodeGenerated, showMeasurementValidation,productTax=null,tax,taxAvailable=false }: { variant?: ProductVariant; skuPrefix?: string; onBarcodeGenerated?: () => void; showMeasurementValidation?: boolean;productTax?:ProductTaxChoice|null;tax?:ProductTaxVariantRead;taxAvailable?:boolean }) {
  const [choice,setChoice]=useState(choiceForTax(tax?.tax)),[basis,setBasis]=useState<PriceEntryBasis>('included'),[price,setPrice]=useState(variant?formatTurkishMoneyInput(variant.priceCents):'');
  const choiceDirty=useRef(false);
  useEffect(()=>{if(taxAvailable&&!choiceDirty.current)setChoice(choiceForTax(tax?.tax));},[taxAvailable,tax?.tax]);
  return (
    <div className="form-grid compact-form-grid">
      <label className="field field-wide"><span>Varyant adı <b>*</b></span><input name="title" required maxLength={200} defaultValue={variant?.title ?? ""} /></label>
      <SkuInput key={variant?.id ?? "new"} labelClassName="field" name="sku" skuPrefix={skuPrefix} value={variant?.sku ?? ""} />
      <BarcodeInput labelClassName="field" name="barcode" defaultValue={variant?.barcode ?? ""} onGenerated={onBarcodeGenerated} />
      <label className="field"><span>Satış fiyatı <b>*</b></span><div className="money-input"><input name="price" required inputMode="decimal" value={price} onChange={event=>setPrice(event.target.value)} /><span>₺</span></div></label>
      {taxAvailable?<><ProductTaxFields value={choice} onChange={next=>{choiceDirty.current=true;setChoice(next);}} productTax={productTax} variant label="Varyant KDV oranı"/><ProductPriceBasis value={basis} onChange={setBasis} price={price} tax={effectiveTaxForChoice(productTax,choice)}/></>:null}
      <label className="field"><span>Karşılaştırma fiyatı</span><div className="money-input"><input name="compareAt" inputMode="decimal" defaultValue={variant?.compareAtCents === undefined ? "" : formatTurkishMoneyInput(variant.compareAtCents)} /><span>₺</span></div></label>
      <label className="field"><span>Maliyet</span><div className="money-input"><input name="cost" inputMode="decimal" defaultValue={variant?.costCents === undefined ? "" : formatTurkishMoneyInput(variant.costCents)} /><span>₺</span></div><small>Girilen maliyete KDV eklenmez.</small></label>
      <label className="field"><span>Stok adedi <b>*</b></span><input name="stockQuantity" required inputMode="numeric" pattern="(?:0|[1-9][0-9]*)" defaultValue={String(variant?.stockQuantity ?? 0)} /></label>
      <ProductMeasurementFields defaultValue={measurementsToDraft(variant?.measurements)} showValidation={showMeasurementValidation} />
      <label className="check-field field-wide"><input name="stockTracking" type="checkbox" defaultChecked={variant?.stockTracking ?? true} /><span><strong>Stok takibi açık</strong><small>Mevcut stok adedini satışlarla birlikte izleyin.</small></span></label>
    </div>
  );
}

function ProductDetailConsoleWorkspace({
  productId,
  canManage = false,
  canArchive = false,
  canDelete = false,
  canReadPricing = false,
  canManagePricing = false,
  aiAvailable = true,
  pricingUpgradeAvailable = false,
}: Readonly<{ productId: string; canManage?: boolean; canArchive?: boolean; canDelete?: boolean; canReadPricing?: boolean; canManagePricing?: boolean; aiAvailable?: boolean; pricingUpgradeAvailable?: boolean }>) {
  const authoringIdentity = useRef<string>(crypto.randomUUID());
  const pendingOrigins = useRef<ContentAuthoringFieldOriginsInput>({});
  const savedDescriptionOrigin = useRef<ContentAuthoringFieldOriginsInput>({});
  const editedVariantFormRef = useRef<HTMLFormElement>(null);
  const newVariantFormRef = useRef<HTMLFormElement>(null);
  const variantContentRevision = useRef(0);
  const generalFormRef = useRef<HTMLFormElement>(null);
  const [detail, setDetail] = useState<ProductDetailResult>();
  const [variantOrder,setVariantOrder]=useState<CatalogVariantOrder>();
  const [variantOrderError,setVariantOrderError]=useState("");
  const variantOrderReadGenerationRef=useRef(0);
  const variantOrderIntentRef=useRef<Readonly<{operationId:string;expectedVersion:number;orderedVariantIds:readonly string[]}>|undefined>(undefined);
  const [taxRead,setTaxRead]=useState<ProductTaxRead>(),[productTaxChoice,setProductTaxChoice]=useState(''),[taxLoadError,setTaxLoadError]=useState(false);
  const taxDirty=useRef(false);
  const [onboarding, setOnboarding] = useState<Readonly<{ options: CatalogOnboardingOptions; editor: CatalogProductEditorProjection }>>();
  const [merchandisingState, setMerchandisingState] = useState<"loading" | "ready" | "error">("loading");
  const [merchandisingError, setMerchandisingError] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [conflict, setConflict] = useState(false);
  const [productDirty, setProductDirty] = useState(false);
  const [productFormRevision, setProductFormRevision] = useState(0);
  const [salesRevision, setSalesRevision] = useState(0);
  const [salesSaving, setSalesSaving] = useState(false);
  const [seoPreviewDraft, setSeoPreviewDraft] = useState<Readonly<{ title: string; description: string }>>();
  const [activeSection, setActiveSection] = useState("product-general");
  const [creatingVariant, setCreatingVariant] = useState(false);
  const [showMeasurementValidation, setShowMeasurementValidation] = useState(false);
  const [creatingAttributeVariants, setCreatingAttributeVariants] = useState(false);
  const [attributeVariants, setAttributeVariants] = useState<readonly VariantDraft[]>([]);
  const [authoringAttributeChoices, setAuthoringAttributeChoices] = useState<readonly CatalogAttributeChoice[]>([]);
  const [attributeDraftIds, setAttributeDraftIds] = useState<readonly string[]>([]);
  const [editingVariant, setEditingVariant] = useState<string>();
  const [pricingVariantId, setPricingVariantId] = useState<string>();
  const [archiveVariant, setArchiveVariant] = useState<ProductVariant>();
  const [archiveProduct, setArchiveProduct] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deletionImpact, setDeletionImpact] = useState<PermanentDeletionImpact>();
  const [activeMedia, setActiveMedia] = useState<readonly ProductMediaLifecycle[]>();
  const deletionIntentRef = useRef<Readonly<{ productId: string; expectedVersion: number; confirmation: string; operationId: string }> | undefined>(undefined);
  const archiveDialogRef = useRef<HTMLDivElement>(null);
  const actionMenuRef = useRef<HTMLDetailsElement>(null);
  const variantSectionRef = useRef<HTMLElement>(null);
  const salesSavingRef = useRef(false);
  const mutationLockedRef = useRef(false);
  const archiveCancelButtonRef = useRef<HTMLButtonElement>(null);
  const archiveTriggerRef = useRef<HTMLElement>(null);
  const variantsHeadingRef = useRef<HTMLHeadingElement>(null);
  const wasArchiveDialogOpen = useRef(false);
  const seoAuthoringBridge = useRef<ContentAuthoringBridge | null>(null);
  const mediaAuthoringBridge = useRef<AuthoringMediaBridge|null>(null);
  const receiveMediaAuthoringBridge=useCallback((bridge:AuthoringMediaBridge|null)=>{mediaAuthoringBridge.current=bridge;},[]);
  const receiveSeoAuthoringBridge = useCallback((bridge: ContentAuthoringBridge | null) => { seoAuthoringBridge.current = bridge; }, []);
  const dirtyEditorsRef = useRef(createDirtyEditorRegistry(["product", "variant-create", "variant-batch", "variant-edit", "sales"] as const));

  const needsAuthoringAttributes = Boolean(detail?.variants.some(variant => variant.status !== "archived" && Object.keys(variant.attributes).length) || attributeVariants.some(variant => Object.keys(variant.attributes).length));
  useEffect(() => {
    if (!needsAuthoringAttributes) return;
    let current = true;
    void catalogAdminApi.resources("attribute").then(resources => { if (current) setAuthoringAttributeChoices(attributeChoices(resources)); }).catch(() => { if (current) setAuthoringAttributeChoices([]); });
    return () => { current = false; };
  }, [needsAuthoringAttributes, productId]);

  function captureCurrentVariantFacts(): NonNullable<ContentAuthoringRequest["currentDraft"]["variants"]> {
    const selectedIds = [...(onboarding?.editor.resourceIds.attributes ?? []), ...(creatingAttributeVariants ? attributeDraftIds : [])];
    const attributes = (source: Readonly<Record<string,string>>) => Object.entries(source).map(([key,value]) => {
      const matches = authoringAttributeChoices.filter(choice => (choice.key === key || choice.name === key) && selectedIds.includes(choice.id) && choice.values.includes(value));
      if (matches.length !== 1) throw new Error("attribute_metadata_unavailable");
      return {attributeId:matches[0].id,value};
    });
    const fromForm = (form: HTMLFormElement | null) => {
      if (!form) throw new Error("variant_editor_unavailable");
      const data = new FormData(form);
      const title = value(data,"title").trim();
      if (!title) throw new Error("invalid_variant_draft");
      const parsed = parseProductMeasurements(readProductMeasurementForm(data));
      if (!parsed.ok) throw new Error("invalid_measurements");
      return {title,measurements:parsed.value ?? null};
    };
    const current = (detail?.variants ?? []).filter(variant => variant.status !== "archived").map(variant => ({
      id:variant.id,
      ...(editingVariant === variant.id ? fromForm(editedVariantFormRef.current) : {title:variant.title,measurements:variant.measurements ?? null}),
      attributes:attributes(variant.attributes),
    }));
    const fresh = creatingVariant ? [{...fromForm(newVariantFormRef.current),attributes:[]}] : [];
    const batch = creatingAttributeVariants ? attributeVariants.map(variant => {
      const title = variant.title.trim();if (!title) throw new Error("invalid_variant_draft");
      const parsed = parseProductMeasurements(variant.measurements);if (!parsed.ok) throw new Error("invalid_measurements");
      return {title,measurements:parsed.value ?? null,attributes:attributes(variant.attributes)};
    }) : [];
    return [...current,...fresh,...batch];
  }
  function captureCurrentProductDraft() {
    if (!detail) throw new Error("product_unavailable");
    const data = generalFormRef.current ? new FormData(generalFormRef.current) : null;
    const variants = captureCurrentVariantFacts();
    return {productVersion:detail.product.version,currentDraft:{title:data ? value(data,"title") : detail.product.title,description:data?.has("description") ? value(data,"description") : detail.product.description ?? null,variants},draftRevision:JSON.stringify([data ? [...data.entries()] : [detail.product.title,detail.product.description],variants,variantContentRevision.current])};
  }

  usePanelTopbarChrome({ title: "", hideHeading: true });
  const receiveActiveMedia = useCallback((items: readonly ProductMediaLifecycle[]) => setActiveMedia(items), []);

  useEffect(() => {
    setSeoPreviewDraft(undefined);
    authoringIdentity.current = crypto.randomUUID();
    pendingOrigins.current = {};
    savedDescriptionOrigin.current = {};
  }, [productId]);

  const load = useCallback(async () => {
    setError("");
    try {
      const current = await catalogApi.getProduct(productId);
      setDetail(current);
      return true;
    } catch (failure) {
      setError(safeMessage(failure));
      return false;
    } finally {
      setLoading(false);
    }
  }, [productId]);

  useEffect(() => { void load(); }, [load]);
  const applyVariantOrder=useCallback((orderedIds:readonly string[])=>{
    setDetail(current=>{
      if(!current)return current;
      const byId=new Map(current.variants.map(variant=>[variant.id,variant]));
      const ordered=orderedIds.flatMap(id=>{const row=byId.get(id);return row?[row]:[];});
      const selected=new Set(orderedIds);
      return {...current,variants:[...ordered,...current.variants.filter(variant=>!selected.has(variant.id))]};
    });
  },[]);
  const loadVariantOrder=useCallback(async(refreshMembership=false)=>{
    const generation=++variantOrderReadGenerationRef.current;
    setVariantOrder(undefined);variantOrderIntentRef.current=undefined;
    try {
      if(refreshMembership){
        const canonical=await catalogApi.getProduct(productId);
        if(generation!==variantOrderReadGenerationRef.current)return;
        setDetail(current=>current?{...current,variants:canonical.variants.map(row=>current.variants.find(existing=>existing.id===row.id)??row)}:canonical);
      }
      const order=await catalogApi.getVariantOrder(productId);
      if(generation!==variantOrderReadGenerationRef.current)return;
      setVariantOrder(order);applyVariantOrder(order.orderedVariantIds);return true;
    }catch {
      if(generation!==variantOrderReadGenerationRef.current)return;
      setVariantOrder(undefined);setVariantOrderError("Varyant sırası alınamadı.");return false;
    }
  },[productId,applyVariantOrder]);
  const variantMembership=detail?.variants.filter(variant=>variant.status!=="archived").map(variant=>variant.id).sort().join(",");
  useEffect(()=>{
    if(!canManage||!detail||detail.product.status==="archived")return;
    void loadVariantOrder();
  },[canManage,productId,variantMembership,loadVariantOrder]);
  async function saveVariantOrder(intent:NonNullable<typeof variantOrderIntentRef.current>){
    await mutation("variant-order",async()=>{
      ++variantOrderReadGenerationRef.current;
      setVariantOrderError("");
      try {
        const result=await catalogApi.reorderVariants(productId,intent);
        variantOrderIntentRef.current=undefined;setVariantOrder(result);applyVariantOrder(result.orderedVariantIds);
        if(result.replayed)await loadVariantOrder();
      }catch(failure){
        const code=failure instanceof CatalogApiError?failure.code:"unavailable";
        if(code==="version_conflict"||code==="order_membership_changed"){
          variantOrderIntentRef.current=undefined;
          // Refresh membership without replacing existing row objects or their edit buffers.
          setVariantOrder(undefined);
          const loaded=await loadVariantOrder(true);
          if(loaded!==undefined)setVariantOrderError(loaded?"Varyantlar değişti. Güncel sıra yüklendi; tekrar sıralayabilirsiniz.":"Güncel varyant sırası alınamadı. Yeniden yükleyebilirsiniz.");
        }else if(code==="unavailable")setVariantOrderError("Sıralamanın kaydı doğrulanamadı. Aynı işlemi güvenle tekrar deneyebilirsiniz.");
        else {variantOrderIntentRef.current=undefined;await loadVariantOrder();setVariantOrderError(safeMessage(failure));}
      }
    });
  }
  function moveVariant(source:string,target:string){
    if(!canManage||!detail||detail.product.status==="archived"||!variantOrder||mutationLockedRef.current||salesSavingRef.current||variantOrderIntentRef.current||merchandisingState!=="ready")return;
    const ids=detail.variants.filter(variant=>variant.status!=="archived").map(variant=>variant.id);
    const from=ids.indexOf(source),to=ids.indexOf(target);if(from<0||to<0||from===to)return;
    const next=[...ids];const [moved]=next.splice(from,1);next.splice(to,0,moved);
    const intent=Object.freeze({operationId:crypto.randomUUID(),expectedVersion:variantOrder.version,orderedVariantIds:Object.freeze(next)});
    variantOrderIntentRef.current=intent;applyVariantOrder(next);void saveVariantOrder(intent);
  }

  const loadTax=useCallback(async()=>{try{const next=await catalogApi.getProductTax(productId);setTaxRead(next);if(!taxDirty.current)setProductTaxChoice(choiceForTax(next.tax));setTaxLoadError(false);}catch{setTaxLoadError(true);}},[productId]);
  useEffect(()=>{void loadTax();},[loadTax]);

  useEffect(() => {
    if (loading || detail === undefined) return;
    const ids = ["product-general", "product-images", "product-variants", "product-sales"];
    const updateActiveSection = () => {
      let current = ids[0];
      for (const id of ids) {
        if (id === "product-sales" && window.innerWidth > 800) continue;
        const section = document.getElementById(id);
        if (section && section.getBoundingClientRect().top <= 150) current = id;
      }
      setActiveSection(current);
    };
    updateActiveSection();
    document.addEventListener("scroll", updateActiveSection, true);
    window.addEventListener("resize", updateActiveSection);
    return () => {
      document.removeEventListener("scroll", updateActiveSection, true);
      window.removeEventListener("resize", updateActiveSection);
    };
  }, [loading, detail]);

  const reloadMerchandising = useCallback(async (close = false) => {
    setMerchandisingState("loading");
    setMerchandisingError("");
    try {
      const [options, editor] = await Promise.all([
        catalogOnboardingClient.getOptions(),
        catalogOnboardingClient.getProductEditor(productId),
      ]);
      if (!Object.hasOwn(savedDescriptionOrigin.current, "description")) {
        savedDescriptionOrigin.current = { description: editor.contentOrigins?.description ?? null };
      }
      setOnboarding(Object.freeze({ options, editor }));
      setMerchandisingState("ready");
      if (close) {
        dirtyEditorsRef.current.clear("sales");
        setSalesRevision((current) => current + 1);
        setSeoPreviewDraft(undefined);
        setNotice("Satış ayarları güncellendi.");
      }
      return true;
    } catch (failure) {
      setMerchandisingState("error");
      setMerchandisingError(safeMessage(failure));
      return false;
    }
  }, [productId]);

  useEffect(() => { void reloadMerchandising(); }, [reloadMerchandising]);

  useEffect(() => {
    const guard = createDirtyNavigationGuard({
      isDirty: () => dirtyEditorsRef.current.anyDirty(),
      confirm: () => window.confirm("Kaydedilmemiş ürün değişiklikleriniz var. Bu düzenleyiciyi kapatmak istiyor musunuz?"),
    });
    return guard.bindBeforeUnload(window);
  }, []);

  useEffect(() => {
    const guard = createDirtyNavigationGuard({
      isDirty: () => dirtyEditorsRef.current.anyDirty(),
      confirm: () => window.confirm("Kaydedilmemiş ürün değişiklikleriniz var. Sayfadan ayrılmak istiyor musunuz?"),
    });
    return guard.bindApplicationNavigation(document, () => window.location.href);
  }, []);

  function markDetailDirty(editor: "product" | "variant-create" | "variant-batch" | "variant-edit") {
    dirtyEditorsRef.current.mark(editor);
    if (editor !== "product") variantContentRevision.current++;
    if (editor === "product") setProductDirty(true);
  }

  function resetProductDraft() {
    taxDirty.current=false;setProductTaxChoice(choiceForTax(taxRead?.tax));
    pendingOrigins.current = {};
    authoringIdentity.current = crypto.randomUUID();
    dirtyEditorsRef.current.clear("product");
    setProductDirty(false);
    setProductFormRevision((current) => current + 1);
  }

  function canDiscardDetailChanges(editor?: "product" | "variant-create" | "variant-batch" | "variant-edit" | "sales") {
    const guard = createDirtyNavigationGuard({
      isDirty: () => editor === undefined ? dirtyEditorsRef.current.anyDirty() : dirtyEditorsRef.current.isDirty(editor),
      confirm: () => window.confirm("Kaydedilmemiş ürün değişiklikleriniz var. Bu düzenleyiciyi kapatmak istiyor musunuz?"),
    });
    if (!guard.canLeave()) return false;
    if (editor === undefined) dirtyEditorsRef.current.clearAll();
    else dirtyEditorsRef.current.clear(editor);
    return true;
  }

  function canDiscardVariantChanges() {
    return canDiscardDetailChanges("variant-create")
      && canDiscardDetailChanges("variant-batch")
      && canDiscardDetailChanges("variant-edit");
  }

  function closeDetailEditors() {
    setCreatingVariant(false);
    setCreatingAttributeVariants(false);
    setAttributeVariants([]);
    setAttributeDraftIds([]);
    setEditingVariant(undefined);
    setPricingVariantId(undefined);
  }

  function openExclusiveEditor(editor: "variant-create" | "variant-edit", variantId?: string) {
    if (!canDiscardVariantChanges()) return;
    setCreatingVariant(false);
    setCreatingAttributeVariants(false);
    setAttributeVariants([]);
    setEditingVariant(undefined);
    setPricingVariantId(undefined);
    setShowMeasurementValidation(false);
    if (editor === "variant-create") setCreatingVariant(true);
    else setEditingVariant(variantId);
  }

  const archiveDialogOpen = archiveVariant !== undefined || archiveProduct;

  useEffect(() => {
    if (archiveDialogOpen) {
      wasArchiveDialogOpen.current = true;
      archiveCancelButtonRef.current?.focus();
      return;
    }
    if (!wasArchiveDialogOpen.current) return;
    wasArchiveDialogOpen.current = false;
    restoreArchiveFocus(archiveTriggerRef.current, variantsHeadingRef.current);
  }, [archiveDialogOpen]);


  useEffect(() => {
    function closeMenu(event: PointerEvent | globalThis.KeyboardEvent) {
      if (event.type === "keydown" && (event as globalThis.KeyboardEvent).key !== "Escape") return;
      const menus = [actionMenuRef.current, ...Array.from(variantSectionRef.current?.querySelectorAll<HTMLDetailsElement>("details[data-variant-menu][open]") ?? [])];
      for (const menu of menus) {
        if (!menu?.open || (event.type === "pointerdown" && menu.contains(event.target as Node))) continue;
        const restoreFocus = event.type === "keydown" || menu.contains(document.activeElement);
        menu.removeAttribute("open");
        if (restoreFocus) menu.querySelector<HTMLElement>("summary")?.focus();
      }
    }
    document.addEventListener("pointerdown", closeMenu);
    document.addEventListener("keydown", closeMenu);
    return () => {
      document.removeEventListener("pointerdown", closeMenu);
      document.removeEventListener("keydown", closeMenu);
    };
  }, []);

  function closeArchiveDialog() {
    if (busy !== "") return;
    setArchiveVariant(undefined);
    setArchiveProduct(false);
  }

  function handleArchiveDialogKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === "Escape") {
      closeArchiveDialog();
      return;
    }
    if (event.key !== "Tab") return;
    const focusable = Array.from(archiveDialogRef.current?.querySelectorAll<HTMLElement>(
      'button:not(:disabled), [href], input:not(:disabled), select:not(:disabled), textarea:not(:disabled), [tabindex]:not([tabindex="-1"])',
    ) ?? []);
    if (focusable.length === 0) {
      event.preventDefault();
      archiveDialogRef.current?.focus();
      return;
    }
    const first = focusable[0];
    const last = focusable.at(-1)!;
    if (event.shiftKey && (document.activeElement === first || !archiveDialogRef.current?.contains(document.activeElement))) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && (document.activeElement === last || !archiveDialogRef.current?.contains(document.activeElement))) {
      event.preventDefault();
      first.focus();
    }
  }

  async function mutation(name: string, action: () => Promise<void>) {
    if (mutationLockedRef.current) return;
    mutationLockedRef.current = true;
    setBusy(name);
    setError("");
    setNotice("");
    try { await action(); }
    catch (failure) {
      if (failure instanceof CatalogApiError && failure.code === "version_conflict") {
        setConflict(true);
        setError("Bu ürün sunucuda değişti. Yerel alanlarınız korunuyor; sunucu sürümünü yalnız siz seçerseniz yükleyeceğiz.");
      } else setError(safeMessage(failure));
    } finally {
      mutationLockedRef.current = false;
      setBusy("");
    }
  }

  async function loadServerSnapshot() {
    const replaced = await load();
    if (!replaced) return;
    taxDirty.current=false;
    await loadTax();
    authoringIdentity.current = crypto.randomUUID();
    pendingOrigins.current = {};
    savedDescriptionOrigin.current = {};
    await reloadMerchandising();
    dirtyEditorsRef.current.clearAll();
    setProductDirty(false);
    setProductFormRevision((current) => current + 1);
    setSalesRevision((current) => current + 1);
    setSeoPreviewDraft(undefined);
    setConflict(false);
    setError("");
    setEditingVariant(undefined);
    setArchiveVariant(undefined);
    setArchiveProduct(false);
    setNotice("Sunucudaki güncel sürüm yüklendi.");
  }

  async function updateProduct(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (detail === undefined || !canManage || detail.product.status === "archived") return;
    const data = new FormData(event.currentTarget);
    const parsed = buildProductUpdatePayload({
      title: value(data, "title"), slug: detail.product.slug,
      description: data.has("description") ? value(data, "description") : detail.product.description ?? "",
      status: detail.product.status, currency: value(data, "currency"),
      ...(taxDirty.current?{taxChoice:productTaxChoice}:{}),
    }, detail.product.version);
    if (!parsed.ok) { setError(parsed.message); return; }
    await mutation("product", async () => {
      const result = await catalogApi.updateProduct(productId, {...parsed.value,...(Object.hasOwn(pendingOrigins.current,"description") ? {contentOrigins:{description:pendingOrigins.current.description}} : {})});
      setDetail((current) => current && Object.freeze({ ...current, product: result.product }));
      taxDirty.current=false;void loadTax();
      if (Object.hasOwn(pendingOrigins.current, "description")) {
        savedDescriptionOrigin.current = { description: pendingOrigins.current.description };
      }
      dirtyEditorsRef.current.clear("product");
      pendingOrigins.current = {};
      setProductDirty(false);
      setProductFormRevision((current) => current + 1);
      setNotice("Ürün bilgileri güncellendi.");
    });
  }

  async function setProductStatus(status: "active" | "draft") {
    if (detail === undefined || !canManage || detail.product.status === "archived" || detail.product.status === status || salesSavingRef.current) return;
    if (!canDiscardDetailChanges()) return;
    resetProductDraft();
    setSalesRevision((current) => current + 1);
    setSeoPreviewDraft(undefined);
    closeDetailEditors();
    await mutation("product-status", async () => {
      const result = await catalogApi.setProductStatus(productId, detail.product.version, status);
      setDetail((current) => current && Object.freeze({ ...current, product: result.product }));
      setNotice(status === "active" ? "Ürün satışa açıldı." : "Ürün satıştan kaldırıldı.");
    });
  }

  async function createVariant(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || detail === undefined || detail.product.status === "archived") return;
    if (merchandisingState !== "ready" || !onboarding) { setError("SKU ayarı yüklenemedi. Satış ayarlarını yeniden yükleyin."); return; }
    setShowMeasurementValidation(true);
    const parsed = buildVariantCreatePayload(variantValues(new FormData(event.currentTarget),taxRead?.tax??null));
    if (!parsed.ok) { setError(parsed.message); return; }
    await mutation("new-variant", async () => {
      const result = await catalogApi.createVariant(productId, parsed.value);
      setDetail((current) => current && Object.freeze({ ...current, variants: Object.freeze([...current.variants, result.variant]) }));
      void loadTax();
      dirtyEditorsRef.current.clear("variant-create");
      setCreatingVariant(false);
      setNotice("Yeni varyant oluşturuldu.");
    });
  }

  function changeAttributeVariants(next: readonly VariantDraft[]) {
    try {
      const baseSku = deriveProductBaseSku(detail?.variants.filter(variant => variant.status !== "archived") ?? []);
      const assigned = assignVariantSkus(baseSku, next);
      markDetailDirty("variant-batch");
      setAttributeVariants(assigned);
      setError("");
    } catch {
      setError("Ürün SKU’sunu ve renk/beden adını kontrol edin; toplam en fazla 64 karakter olabilir.");
    }
  }

  async function createAttributeVariants(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canManage || detail === undefined || detail.product.status === "archived") return;
    if (merchandisingState !== "ready" || !onboarding) { setError("SKU ayarı yüklenemedi. Satış ayarlarını yeniden yükleyin."); return; }
    if (detail.variants.filter((variant) => variant.status !== "archived").length + attributeVariants.length > 100) {
      setError("Bir üründe en fazla 100 varyant olabilir."); return;
    }
    setShowMeasurementValidation(true);
    const parsed = buildVariantBatchPayload(attributeVariants.map(({localId:_localId,mediaIds:_mediaIds,...row})=>({...row,productTax:taxRead?.tax??null})));
    if (!parsed.ok) { setError(parsed.message); return; }
    await mutation("new-attribute-variants", async () => {
      await catalogApi.createVariantBatch(productId, parsed.value);
      const refreshed = await load();
      void loadTax();
      setAttributeVariants([]);
      dirtyEditorsRef.current.clear("variant-batch");
      setCreatingAttributeVariants(false);
      if (refreshed) setNotice("Seçilen varyantlar oluşturuldu.");
    });
  }

  async function updateVariant(event: FormEvent<HTMLFormElement>, variant: ProductVariant) {
    event.preventDefault();
    if (!canManage || detail?.product.status === "archived") return;
    if (merchandisingState !== "ready" || !onboarding) { setError("SKU ayarı yüklenemedi. Satış ayarlarını yeniden yükleyin."); return; }
    setShowMeasurementValidation(true);
    const parsed = buildVariantUpdatePayload(
      variantValues(new FormData(event.currentTarget),taxRead?.tax??null),
      variant.version,
      variant.attributes,
    );
    if (!parsed.ok) { setError(parsed.message); return; }
    await mutation(`variant-${variant.id}`, async () => {
      const result = await catalogApi.updateVariant(productId, variant.id, parsed.value);
      setDetail((current) => current && Object.freeze({
        ...current,
        variants: Object.freeze(current.variants.map((item) => item.id === variant.id ? result.variant : item)),
      }));
      dirtyEditorsRef.current.clear("variant-edit");
      void loadTax();
      setEditingVariant(undefined);
      setNotice("Varyant güncellendi.");
    });
  }

  async function confirmVariantArchive() {
    if (archiveVariant === undefined || !canArchive || detail?.product.status === "archived") return;
    if (!canDiscardVariantChanges()) return;
    closeDetailEditors();
    await mutation(`archive-${archiveVariant.id}`, async () => {
      await catalogApi.archiveVariant(productId, archiveVariant.id, archiveVariant.version);
      setDetail((current) => current && Object.freeze({
        ...current,
        variants: Object.freeze(current.variants.filter((item) => item.id !== archiveVariant.id)),
      }));
      setArchiveVariant(undefined);
      setNotice("Varyant arşivlendi ve aktif listeden kaldırıldı.");
    });
  }

  async function confirmProductArchive() {
    if (detail === undefined || !canArchive || detail.product.status === "archived" || salesSavingRef.current) return;
    if (!canDiscardDetailChanges()) return;
    resetProductDraft();
    setSalesRevision((current) => current + 1);
    setSeoPreviewDraft(undefined);
    closeDetailEditors();
    await mutation("archive-product", async () => {
      await catalogApi.archiveProduct(productId, detail.product.version);
      location.assign("/products");
    });
  }

  async function restoreProduct() {
    if (detail === undefined || !canArchive || detail.product.status !== "archived") return;
    await mutation("restore-product", async () => {
      await catalogApi.restoreProduct(productId, detail.product.version);
      await load();
      setNotice("Ürün geri yüklendi. Şu anda satışa kapalı.");
    });
  }

  async function openDeleteDialog() {
    if (detail === undefined || !canDelete || busy !== "" || salesSavingRef.current) return;
    setDeleteDialogOpen(true);
    setDeletionImpact(undefined);
    setError("");
    setBusy("deletion-impact");
    try {
      const impact = await catalogApi.getProductDeletionImpact(productId);
      if (impact.resourceKind !== "product" || impact.resourceId !== productId) throw new Error("invalid deletion impact");
      setDeletionImpact(impact);
      deletionIntentRef.current = undefined;
    } catch (failure) {
      setDeleteDialogOpen(false);
      setError(safeMessage(failure));
      actionMenuRef.current?.querySelector<HTMLElement>("summary")?.focus();
    } finally { setBusy(""); }
  }

  function deleteProduct(confirmation: string) {
    if (!canDelete || !deletionImpact || busy !== "") return;
    if (!canDiscardDetailChanges()) return;
    resetProductDraft();
    setSalesRevision((current) => current + 1);
    setSeoPreviewDraft(undefined);
    closeDetailEditors();
    const current = deletionIntentRef.current;
    const operationId = current?.productId === productId
      && current.expectedVersion === deletionImpact.expectedVersion
      && current.confirmation === confirmation
      ? current.operationId : crypto.randomUUID();
    deletionIntentRef.current = Object.freeze({
      productId, expectedVersion: deletionImpact.expectedVersion, confirmation, operationId,
    });
    void mutation("delete-product", async () => {
      const result = await catalogApi.deleteProduct(productId, {
        operationId, expectedVersion: deletionImpact.expectedVersion, confirmation,
      });
      if (!result.deleted || result.resourceId !== productId || result.auditId !== operationId) throw new Error("invalid deletion result");
      location.assign("/products");
    });
  }

  async function openStorefrontPreview() {
    const target=window.open("about:blank","_blank");if(target)target.opener=null;
    setBusy("preview");setError("");
    try{const response=await fetch(`/api/catalog/products/${productId}/preview`,{method:"POST",credentials:"same-origin"}),body=await response.json();if(!response.ok||typeof body.url!=="string")throw new Error();if(target)target.location.href=body.url;else window.location.assign(body.url);}
    catch{target?.close();setError("Mağaza önizlemesi oluşturulamadı. Ürünü ve mağaza alan adını kontrol edip yeniden deneyin.");}
    finally{setBusy("");}
  }

  if (loading && !detail) return <PanelInitialDataGate pending scopeKey={productId}><CatalogWorkspaceLoading layout="product" label="Ürün ayrıntıları yükleniyor…" /></PanelInitialDataGate>;
  if (detail === undefined) return <PanelInitialDataGate pending={false} scopeKey={productId}><section className={`catalog-page ${catalogStyles.catalogRoot}`}><div className="feedback feedback-error" role="alert"><div><strong>Ürün açılamadı</strong><p>{error || "Ürün bulunamadı."}</p></div><button className="button button-secondary" type="button" onClick={() => { setLoading(true); void load(); }}>Tekrar dene</button></div></section></PanelInitialDataGate>;

  const { product, variants } = detail;
  const archived = product.status === "archived";
  const statusLabel = product.status === "active" ? "Satışta" : archived ? "Arşivlenmiş" : "Satışa kapalı";
  const priceValues = variants.flatMap((variant) => {
    const current = currentVariantPrice(variant);
    return current === null ? [] : [current];
  });
  const trackedVariants = variants.filter((variant) => variant.stockTracking);
  const salePrice = priceValues.length === 0 ? variants.length ? "Fiyat güncelleniyor" : "—" : formatTurkishMoney(Math.min(...priceValues), product.currency);
  const stockValue = variants.length === 0
    ? "—"
    : trackedVariants.length === 0
      ? "Takip dışı"
      : String(trackedVariants.reduce((total, variant) => total + variant.stockQuantity, 0)) + " adet";
  const primarySku = variants.find((variant) => variant.sku)?.sku;
  const cover = activeMedia?.find((item) => item.publicUrl);
  const productType = onboarding?.editor.profile.productType === "digital" ? "Dijital ürün" : "Fiziksel ürün";
  const updatedAt = new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" }).format(new Date(product.updatedAt));
  const readOnlySalesSettings = onboarding ? (
    <section className={styles.asidePanel} aria-labelledby="read-only-sales-settings-title">
      <div className={styles.sideHeader}><h2 id="read-only-sales-settings-title">Satış ve SEO</h2></div>
      {!canManage && !archived ? <div className="feedback feedback-warning" role="status"><div><strong>Yalnızca görüntüleme</strong><p>Bu ayarları düzenlemek için yetki gerekir.</p></div></div> : null}
      <dl className={styles.asideFacts} aria-label="Satış ayarları">
        <div><dt>Ürün türü</dt><dd>{onboarding.editor.profile.productType === "physical" ? "Fiziksel" : "Dijital"}</dd></div>
        <div><dt>Satış kanalları</dt><dd>{onboarding.options.channels.filter(({ id }) => onboarding.editor.channelIds.includes(id)).map(({ name }) => name).join(", ") || "—"}</dd></div>
        <div><dt>Kategoriler</dt><dd>{onboarding.options.categories.filter(({ id }) => onboarding.editor.categoryIds.includes(id)).map(({ name }) => name).join(", ") || "—"}</dd></div>
        <div><dt>Marka</dt><dd>{onboarding.options.resources.find(({ id }) => id === onboarding.editor.resourceIds.brand)?.name ?? "—"}</dd></div>
        <div><dt>Koleksiyonlar</dt><dd>{onboarding.options.resources.filter(({ id }) => onboarding.editor.resourceIds.collections.includes(id)).map(({ name }) => name).join(", ") || "—"}</dd></div>
        <div><dt>Etiketler</dt><dd>{onboarding.options.resources.filter(({ id }) => onboarding.editor.resourceIds.tags.includes(id)).map(({ name }) => name).join(", ") || "—"}</dd></div>
        <div><dt>Minimum sipariş</dt><dd>{onboarding.editor.profile.minimumPurchaseQuantity}</dd></div>
        <div><dt>Maksimum sipariş</dt><dd>{onboarding.editor.profile.maximumPurchaseQuantity ?? "—"}</dd></div>
        <div><dt>Tedarikçi</dt><dd>{onboarding.editor.profile.supplierName ?? "—"}</dd></div>
        <div><dt>Google kategorisi</dt><dd>{onboarding.editor.profile.googleProductCategoryId ?? "—"}</dd></div>
        <div><dt>SEO başlığı</dt><dd>{onboarding.editor.profile.seoTitle ?? "—"}</dd></div>
        <div><dt>SEO açıklaması</dt><dd>{onboarding.editor.profile.seoDescription ?? "—"}</dd></div>
        <div><dt>Profil sürümü</dt><dd>v{onboarding.editor.profile.version}</dd></div>
        <div><dt>Son güncelleme</dt><dd><time dateTime={product.updatedAt}>{updatedAt}</time></dd></div>
      </dl>
    </section>
  ) : null;

  return (
    <PanelInitialDataGate pending={false} scopeKey={productId}>
    <section data-presentation="hemenaku-product-detail" className={"catalog-page product-detail-workspace " + catalogStyles.catalogRoot + " " + styles.root} aria-labelledby="product-title">
      <h1 id="product-title" className="sr-only">{product.title} ürününü düzenle</h1>
      <div className={styles.toolbar}>
        <div className={styles.path}>
          <Link className={styles.backLink} href="/products"><ArrowLeft aria-hidden="true" /> Ürünler</Link>
          <span aria-hidden="true">/</span>
          <span>{primarySku ?? product.id.slice(0, 8)}</span>
          <span className={styles.status + (product.status === "active" ? " " + styles.statusActive : "")}>{statusLabel}</span>
        </div>
        <div className={styles.heroActions}>
          {!archived ? <button className={styles.outlineButton} type="button" onClick={() => void openStorefrontPreview()} disabled={busy !== ""}><Eye aria-hidden="true" /> {busy === "preview" ? "Hazırlanıyor…" : "Mağazada gör"}</button> : null}
          {!archived ? <Link className={styles.outlineButton} href={"/products/barcode-labels?productId=" + product.id}><ScanBarcode aria-hidden="true" /> Barkod etiketi</Link> : null}
          {archived && canArchive ? <button className={styles.outlineButton} type="button" onClick={() => void restoreProduct()} disabled={busy !== ""}><RotateCcw aria-hidden="true" /> {busy === "restore-product" ? "Geri yükleniyor…" : "Geri yükle"}</button> : null}
          {(canManage || canArchive || canDelete) ? <details className={styles.more} ref={actionMenuRef}><summary aria-label="Diğer ürün işlemleri" title="Diğer ürün işlemleri"><MoreHorizontal aria-hidden="true" /></summary><div className={styles.moreMenu}>
            {!archived && canManage ? <button type="button" onClick={() => { actionMenuRef.current?.removeAttribute("open"); actionMenuRef.current?.querySelector<HTMLElement>("summary")?.focus(); void setProductStatus(product.status === "active" ? "draft" : "active"); }} disabled={busy !== "" || salesSaving}>{product.status === "active" ? "Satıştan kaldır" : "Satışa aç"}</button> : null}
            {!archived && canArchive ? <button type="button" onClick={() => { archiveTriggerRef.current = actionMenuRef.current?.querySelector("summary") ?? null; actionMenuRef.current?.removeAttribute("open"); setArchiveProduct(true); }} disabled={busy !== "" || salesSaving}><Archive aria-hidden="true" /> Arşivle</button> : null}
            {canDelete ? <button className={styles.dangerAction} type="button" onClick={() => { actionMenuRef.current?.removeAttribute("open"); void openDeleteDialog(); }} disabled={busy !== "" || salesSaving}><Trash2 aria-hidden="true" /> Kalıcı sil</button> : null}
          </div></details> : null}
        </div>
      </div>

      <nav className={styles.sectionNav} aria-label="Ürün bölümleri">
        <a href="#product-general" aria-current={activeSection === "product-general" ? "location" : undefined} onClick={() => setActiveSection("product-general")}>Bilgiler</a>
        <a href="#product-images" aria-current={activeSection === "product-images" ? "location" : undefined} onClick={() => setActiveSection("product-images")}>Görseller {activeMedia !== undefined ? <span>{activeMedia.length}</span> : null}</a>
        <a href="#product-variants" aria-current={activeSection === "product-variants" ? "location" : undefined} onClick={() => setActiveSection("product-variants")}>Varyantlar <span>{variants.length}</span></a>
        <a href="#product-sales" aria-current={activeSection === "product-sales" ? "location" : undefined} onClick={() => setActiveSection("product-sales")}>Satış ve SEO</a>
      </nav>

      {archived ? <div className="feedback feedback-warning" role="status"><div><strong>Ürün arşivlenmiş</strong><p>Mağazada görünmüyor. Sipariş geçmişi ve medya korunuyor.</p></div></div> : null}
      {error ? <div className="feedback feedback-error" role="alert"><div><strong>İşlem tamamlanamadı</strong><p>{error}</p></div>{conflict ? <button className="button button-secondary" type="button" onClick={() => void loadServerSnapshot()}>Sunucudaki sürümü yükle</button> : null}</div> : null}
      {merchandisingState === "error" ? <div className="feedback feedback-error" role="alert"><div><strong>Satış ayarları yüklenemedi</strong><p>{merchandisingError}</p></div><button className="button button-secondary" type="button" onClick={() => void reloadMerchandising()}>Tekrar dene</button></div> : null}
      {notice ? <div className="feedback feedback-success" role="status"><div><p>{notice}</p></div></div> : null}
      {taxLoadError?<p className="field-hint" role="status">KDV bilgileri yüklenemedi. Diğer ürün bilgileri korunur. <button type="button" className="button button-text" onClick={()=>void loadTax()}>KDV bilgisini yeniden yükle</button></p>:null}

      <div className={styles.workspace}>
        <div className={styles.mainColumn}>
          <section id="product-general" className={styles.general} aria-labelledby="product-fields-title">
            <div className={styles.sectionHeader}><h2 id="product-fields-title">Ürün bilgileri</h2><span className="sr-only">{productType} · {product.currency} · v{product.version}</span></div>
            <div className={styles.productCore}>
              <div className={styles.productCover}>
              <div className={styles.heroImage}>
                {cover?.publicUrl ? <ProductThumbnailPhoto key={cover.publicUrl} imageUrl={cover.publicUrl}
                  storeId={product.storeId} size="cover" alt={cover.altText || product.title} className=""
                  loading="eager" fallback={<ImageIcon aria-label="Kapak görseli yok" />} /> : <ImageIcon aria-label="Kapak görseli yok" />}
              </div>
                <a className={styles.photoAction} href="#product-images"><Pencil aria-hidden="true" /> Görselleri düzenle</a>
              </div>
              <div className={styles.productMain}>
                {canManage && !archived ? (
                  <form ref={generalFormRef} className={styles.generalForm} onSubmit={updateProduct} onChange={() => markDetailDirty("product")} key={productFormRevision}>
                    <fieldset disabled={busy !== ""}>
                      <label className="field field-wide"><span>Ürün adı <b>*</b></span><input name="title" required maxLength={200} defaultValue={product.title} /></label>
                      <input type="hidden" name="currency" value={product.currency} readOnly />
                      <ProductDescriptionField aiAvailable={aiAvailable} className="field field-wide" rows={4} defaultValue={product.description ?? ""} initialOrigin={savedDescriptionOrigin.current.description ?? null} readOnly={busy !== ""} onValueChange={() => markDetailDirty("product")} onOriginChange={(origin) => { if (origin === null && !Object.hasOwn(savedDescriptionOrigin.current, "description")) return; pendingOrigins.current = {...pendingOrigins.current,description:origin}; }} authoring={{media:{captureImages:()=>mediaAuthoringBridge.current?.captureImages()??[],canApplyImageAlts:(results,captured)=>mediaAuthoringBridge.current?.canApplyImageAlts(results,captured)??false,applyImageAlts:(results,captured,onApplied)=>mediaAuthoringBridge.current?.applyImageAlts(results,captured,onApplied)??false},fields:["description","seoTitle","seoDescription"],canApplyField:(field,generation)=>seoAuthoringBridge.current?.canApply?.(field,generation,null) ?? false,applyField:(field,generation)=>seoAuthoringBridge.current?.apply(field,generation,null) ?? false,capture:()=>{
                        const seo = seoAuthoringBridge.current?.capture();
                        const current = captureCurrentProductDraft();
                        return {sessionId:authoringIdentity.current,draftRevision:JSON.stringify([current.draftRevision,seo?.lifecycle.draftRevision]),request:{draftId:authoringIdentity.current,productId:product.id,productVersion:product.version,profileVersion:onboarding?.editor.profile.version ?? null,currentDraft:{...seo?.request.currentDraft,title:current.currentDraft.title,description:current.currentDraft.description,seoTitle:seo?.request.currentDraft.seoTitle ?? seoPreviewDraft?.title ?? onboarding?.editor.profile.seoTitle ?? null,seoDescription:seo?.request.currentDraft.seoDescription ?? seoPreviewDraft?.description ?? onboarding?.editor.profile.seoDescription ?? null,categoryIds:seo?.request.currentDraft.categoryIds ?? onboarding?.editor.categoryIds ?? [],brandId:seo ? seo.request.currentDraft.brandId : onboarding?.editor.resourceIds.brand ?? null,variants:current.currentDraft.variants},action:"improve",fields:["description","seoTitle","seoDescription"],locale:"tr-TR",tone:"neutral",length:"medium",note:"",selection:null}};
                      }}} />
                    </fieldset>
                    <div className={styles.summaryStrip}>
                      <div><small>Başlangıç fiyatı</small><strong>{salePrice}</strong></div>
                      {taxRead?<ProductTaxFields label="Ürün KDV oranı" value={productTaxChoice} allowUnspecified={taxRead.tax===null} disabled={busy!==''} onChange={value=>{setProductTaxChoice(value);taxDirty.current=true;markDetailDirty('product');}}/>:<div><small>KDV</small><strong>{taxLoadError?'Bilgi alınamadı':'Yükleniyor…'}</strong></div>}
                      <div><small>Toplam stok</small><strong>{stockValue}</strong></div>
                    </div>
                    {productDirty ? <div className={styles.formActions}><span>Kaydedilmemiş ürün bilgileri</span><button className="button button-secondary" type="button" onClick={() => { if (canDiscardDetailChanges("product")) resetProductDraft(); }}>Vazgeç</button><button className="button button-primary" type="submit" disabled={busy !== ""}>{busy === "product" ? "Kaydediliyor…" : "Bilgileri kaydet"}</button></div> : null}
                  </form>
                ) : (
                  <div>
                    <strong className={styles.readOnlyTitle}>{product.title}</strong>
                    <ProductDescriptionPreview source={product.description} emptyMessage="Bu ürün için açıklama eklenmemiş." />
                    <div className={styles.summaryStrip}>
                      <div><small>Başlangıç fiyatı</small><strong>{salePrice}</strong></div>
                      <div><small>Ürün KDV oranı</small><strong>{taxRead?taxLabel(taxRead.tax):'Bilgi alınamadı'}</strong></div>
                      <div><small>Toplam stok</small><strong>{stockValue}</strong></div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </section>

          <ProductMediaManager productId={productId} storeId={product.storeId} canManage={canManage && !archived} canArchive={canArchive} onActiveMediaChange={receiveActiveMedia} onAuthoringMediaBridgeChange={receiveMediaAuthoringBridge} />

          <section ref={variantSectionRef} id="product-variants" className={styles.variants} aria-labelledby="variants-title">
            <div className={styles.sectionHeader}>
              <h2 ref={variantsHeadingRef} tabIndex={-1} id="variants-title">Varyantlar <span className={styles.count}>{variants.length}</span></h2>
              {canManage && !archived ? <div className={styles.variantHeaderActions}>
                <button className="button button-secondary" type="button" onClick={() => { if (!canDiscardVariantChanges()) return; const opening = !creatingAttributeVariants; closeDetailEditors(); setShowMeasurementValidation(false); setCreatingAttributeVariants(opening); }} disabled={busy !== "" || merchandisingState !== "ready" || !onboarding}>Niteliklerden ekle</button>
                <button className="button button-primary" type="button" onClick={() => openExclusiveEditor("variant-create")} disabled={creatingVariant || merchandisingState !== "ready" || !onboarding}><Plus aria-hidden="true" /> Varyant ekle</button>
              </div> : null}
            </div>

            {creatingVariant && canManage && !archived ? (
              <form ref={newVariantFormRef} className="catalog-form inset-form" onSubmit={createVariant} onChange={() => markDetailDirty("variant-create")}>
                <fieldset disabled={busy !== "" || merchandisingState !== "ready"}><legend>Yeni varyant</legend><VariantFields taxAvailable={Boolean(taxRead)} productTax={taxRead?.tax??null} showMeasurementValidation={showMeasurementValidation} skuPrefix={onboarding?.options.skuPrefix} onBarcodeGenerated={() => markDetailDirty("variant-create")} /></fieldset>
                <div className="form-actions"><button className="button button-secondary" type="button" onClick={() => { if (canDiscardDetailChanges("variant-create")) setCreatingVariant(false); }}>Vazgeç</button><button className="button button-primary" type="submit" disabled={busy !== "" || merchandisingState !== "ready"}>{busy === "new-variant" ? "Oluşturuluyor…" : "Varyantı oluştur"}</button></div>
              </form>
            ) : null}

            {creatingAttributeVariants && canManage && !archived ? <form className="catalog-form inset-form" onSubmit={(event) => void createAttributeVariants(event)}>
              <AttributeVariantPicker baseSku={deriveProductBaseSku(variants.filter(variant => variant.status !== "archived"))} onAttributeIdsChange={setAttributeDraftIds} value={attributeVariants} onChange={changeAttributeVariants} existing={variants} disabled={busy !== "" || merchandisingState !== "ready"} />
              {attributeVariants.length ? <ProductVariantBuilder productTax={taxRead?.tax??null} showValidation={showMeasurementValidation} variants={attributeVariants} onChange={(next) => { markDetailDirty("variant-batch"); setAttributeVariants(next); }} allowMultiple allowManualAdd={false} skuPrefix={onboarding?.options.skuPrefix} /> : null}
              <div className="form-actions"><button className="button button-secondary" type="button" onClick={() => { if (!canDiscardDetailChanges("variant-batch")) return; setCreatingAttributeVariants(false); setAttributeVariants([]); }}>Vazgeç</button><button className="button button-primary" type="submit" disabled={busy !== "" || merchandisingState !== "ready" || !attributeVariants.length}>{busy === "new-attribute-variants" ? "Kaydediliyor…" : String(attributeVariants.length) + " varyantı oluştur"}</button></div>
            </form> : null}

            {variantOrderError&&canManage&&!archived?<div className={styles.variantOrderFeedback} role="status"><span>{variantOrderError}</span><button type="button" className="button button-secondary" disabled={busy!==""} onClick={()=>{const pending=variantOrderIntentRef.current;if(pending)void saveVariantOrder(pending);else void loadVariantOrder(true).then(ok=>{if(ok)setVariantOrderError("");});}}>{variantOrderIntentRef.current?"Sıralamayı tekrar kaydet":"Sırayı yeniden yükle"}</button></div>:null}
            {busy==="variant-order"?<p className={styles.variantOrderFeedback} role="status">Varyant sırası kaydediliyor…</p>:null}
            <ProductVariantGalleryEditor productId={productId} media={(activeMedia ?? []).filter(item => item.publicUrl).map(item => ({id:item.id,url:item.publicUrl!,altText:item.altText,variantId:item.variantId}))} variants={variants} canManage={canManage && !archived}>
            {({thumbnail}) => <CatalogSortArea ids={variants.filter(variant=>variant.status!=="archived").map(variant=>variant.id)} onMove={moveVariant} disabled={!canManage||archived||busy!==""||salesSaving||merchandisingState!=="ready"||!variantOrder||Boolean(variantOrderIntentRef.current)} layout="list" label="Varyant sırası" getLabel={id=>variants.find(variant=>variant.id===id)?.title??id}><div className={styles.variantRows} aria-label="Aktif varyantlar">
              {variants.length > 0 ? <div className={styles.variantHeader} aria-hidden="true"><span>Varyant</span><span>Fiyat</span><span>Stok</span><span>SKU / Barkod</span><span /></div> : null}
              {variants.length === 0 ? <div className="empty-variants"><strong>Aktif varyant yok</strong><p>Ürünü satışa hazırlamak için bir varyant ekleyin.</p></div> : variants.map((variant) => (
                <CatalogSortItem id={variant.id} as="article" className={styles.variantRow} key={variant.id}>{drag=><>
                  <div className={styles.variantRowSummary}>
                      <div className={styles.variantIdentity}>{canManage&&!archived?<button {...drag.handleProps} className={styles.variantSortHandle}><GripVertical aria-hidden="true" /></button>:null}{thumbnail(variant.id)}<div><strong title={variant.title}>{variant.title}</strong><span className="sr-only">Sürüm {variant.version}</span>{measurementSummary(variant.measurements).length ? <small className={styles.variantMeasurements} title={measurementSummary(variant.measurements).join(" · ")}>{measurementSummary(variant.measurements).join(" · ")}</small> : null}</div></div>
                      <div className={styles.variantPrice}>
                        <span className={styles.variantCellLabel}>Fiyat</span><strong>{displayVariantPrice(variant, product.currency)}</strong>
                        {variant.compareAtCents !== undefined && currentVariantPrice(variant) !== null && variant.compareAtCents > currentVariantPrice(variant)! ? <small><span className="sr-only">Karşılaştırma fiyatı </span><del>{formatTurkishMoney(variant.compareAtCents, product.currency)}</del></small> : null}
                        <small title={taxRead?.variants.find(item=>item.variantId===variant.id)?.taxSource==='product' ? 'Ürünün KDV oranı' : undefined}>{taxRead?taxLabel(taxRead.variants.find(item=>item.variantId===variant.id)?.effectiveTax??null):'KDV bilgisi alınamadı'}</small>
                      </div>
                      <div className={styles.variantStock}><span className={styles.variantCellLabel}>Stok</span><strong>{variant.stockTracking ? String(variant.stockQuantity) + " adet" : "Takip dışı"}</strong></div>
                      <div className={styles.variantCodes}><span title={variant.sku}><span className="sr-only">SKU </span>{variant.sku || "SKU eklenmemiş"}</span><small title={variant.barcode}><ScanBarcode aria-hidden="true" /><span className="sr-only">Barkod </span>{variant.barcode || "Barkod eklenmemiş"}</small></div>
                      <div className={styles.variantActions}>
                        {canManage && !archived ? <button className={styles.smallAction} type="button" onClick={() => openExclusiveEditor("variant-edit", variant.id)} disabled={merchandisingState !== "ready" || !onboarding} aria-label={variant.title + " varyantını düzenle"} aria-expanded={editingVariant === variant.id}>Düzenle</button> : null}
                        {(canReadPricing || pricingUpgradeAvailable || canArchive) && !archived ? <details className={`${styles.more} ${styles.variantMore}`} data-variant-menu><summary aria-label={variant.title + " varyant işlemleri"} title="Diğer işlemler"><MoreHorizontal aria-hidden="true" /></summary><div className={styles.moreMenu}>
                          {pricingUpgradeAvailable ? <CommercialFeatureLink capability="reference_pricing" /> : null}
                          {canReadPricing ? <button type="button" aria-expanded={pricingVariantId === variant.id} onClick={(event) => { if (!canDiscardVariantChanges()) return; const menu = event.currentTarget.closest("details"); menu?.removeAttribute("open"); menu?.querySelector<HTMLElement>("summary")?.focus(); closeDetailEditors(); setPricingVariantId(variant.id); }}>Fiyat yöntemi</button> : null}
                          {canArchive ? <button className={styles.dangerAction} type="button" onClick={(event) => { const menu = event.currentTarget.closest("details"); archiveTriggerRef.current = menu?.querySelector<HTMLElement>("summary") ?? event.currentTarget; menu?.removeAttribute("open"); setArchiveVariant(variant); }}>Arşivle</button> : null}
                        </div></details> : null}
                      </div>
                  </div>
                  {editingVariant === variant.id && canManage && !archived ? (
                    <form ref={editedVariantFormRef} className="catalog-form inset-form" onSubmit={(event) => void updateVariant(event, variant)} onChange={() => markDetailDirty("variant-edit")} key={variant.version}>
                      <fieldset disabled={busy !== "" || merchandisingState !== "ready"}><VariantFields taxAvailable={Boolean(taxRead?.variants.some(item=>item.variantId===variant.id))} tax={taxRead?.variants.find(item=>item.variantId===variant.id)} productTax={taxRead?.tax??null} showMeasurementValidation={showMeasurementValidation} variant={variant} skuPrefix={onboarding?.options.skuPrefix} onBarcodeGenerated={() => markDetailDirty("variant-edit")} /></fieldset>
                      <div className="form-actions"><button className="button button-secondary" type="button" onClick={() => { if (canDiscardDetailChanges("variant-edit")) setEditingVariant(undefined); }}>Vazgeç</button><button className="button button-primary" type="submit" disabled={busy !== "" || merchandisingState !== "ready"}>{busy === "variant-" + variant.id ? "Kaydediliyor…" : "Varyantı kaydet"}</button></div>
                    </form>
                  ) : null}
                  {pricingVariantId === variant.id && canReadPricing && !archived ? <VariantPricingPolicyControl variantId={variant.id} variantVersion={variant.version} fixedPriceCents={variant.priceCents} measurements={variant.measurements} canManage={canManagePricing} onSaved={() => void load()} onClose={() => setPricingVariantId(undefined)} /> : null}
                </>}</CatalogSortItem>
              ))}
            </div></CatalogSortArea>}
            </ProductVariantGalleryEditor>
          </section>
          {merchandisingState === "ready" && onboarding ? (
            <section className={styles.seoPreview} aria-label="Arama sonucu önizlemesi">
              <div className={styles.seoSnippet}>
                <span>ARAMA SONUCU ÖNİZLEMESİ</span>
                <strong>{(seoPreviewDraft?.title ?? onboarding.editor.profile.seoTitle)?.trim() || product.title}</strong>
                <p>{(seoPreviewDraft?.description ?? onboarding.editor.profile.seoDescription)?.trim() || "SEO açıklaması eklenmedi."}</p>
              </div>
            </section>
          ) : null}
        </div>
        <aside id="product-sales" className={styles.sideColumn} aria-label="Satış ve SEO">
          {merchandisingState === "loading" ? <div className={styles.asidePanel} role="status">Satış ayarları yükleniyor…</div> : null}
          {merchandisingState === "ready" && onboarding && canManage && !archived ? (
            <section className={styles.asidePanel} aria-label="Satış ve SEO">
              <ProductAdvancedEditor
                key={String(onboarding.editor.profile.version) + ":" + String(salesRevision)}
                aiAvailable={aiAvailable}
                presentation="rail"
                options={onboarding.options}
                editor={onboarding.editor}
                onCancel={() => { dirtyEditorsRef.current.clear("sales"); setSalesRevision((current) => current + 1); setSeoPreviewDraft(undefined); }}
                onUpdated={() => void reloadMerchandising(true)}
                onConflictReload={async () => { const refreshed = await reloadMerchandising(); if (refreshed) { dirtyEditorsRef.current.clear("sales"); setSalesRevision((current) => current + 1); setSeoPreviewDraft(undefined); } return refreshed; }}
                onDirtyChange={(dirty) => { if (dirty) dirtyEditorsRef.current.mark("sales"); else dirtyEditorsRef.current.clear("sales"); }}
                onBusyChange={(saving) => { salesSavingRef.current = saving; setSalesSaving(saving); }}
                onAuthoringBridgeChange={receiveSeoAuthoringBridge}
                captureProductAuthoringDraft={captureCurrentProductDraft}
                onSeoPreviewChange={setSeoPreviewDraft}
              />
              <dl className="sr-only"><div><dt>Son güncelleme</dt><dd><time dateTime={product.updatedAt}>{updatedAt}</time></dd></div></dl>
            </section>
          ) : null}
          {merchandisingState === "ready" && (!canManage || archived) ? readOnlySalesSettings : null}
        </aside>
      </div>

      {archiveDialogOpen && canArchive && !archived ? (
        <div className="archive-dialog-layer">
          <div ref={archiveDialogRef} className="archive-dialog" role="alertdialog" aria-modal="true" aria-labelledby={archiveVariant ? "archive-variant-title" : "archive-product-title"} aria-describedby={archiveVariant ? "archive-variant-description" : "archive-product-description"} tabIndex={-1} onKeyDown={handleArchiveDialogKeyDown}>
            {archiveVariant ? <div><strong id="archive-variant-title">Varyantı arşivlemeyi onayla</strong><p id="archive-variant-description"><b>{archiveVariant.title}</b> aktif varyantlardan kaldırılacak.</p></div> : <div><strong id="archive-product-title">Ürünü arşivlemeyi onayla</strong><p id="archive-product-description"><b>{product.title}</b><br />Bu ürün mağazada görünmez olacaktır.<br /><br />Sipariş geçmişi korunacaktır.<br /><br />Bu işlem daha sonra geri alınabilir.</p></div>}
            <div className="confirmation-actions"><button ref={archiveCancelButtonRef} className="button button-secondary" type="button" onClick={closeArchiveDialog} disabled={busy !== ""}>Vazgeç</button>{archiveVariant ? <button className="button button-danger" type="button" onClick={() => void confirmVariantArchive()} disabled={busy !== ""}>{busy === `archive-${archiveVariant.id}` ? "Arşivleniyor…" : "Varyantı arşivle"}</button> : <button className="button button-danger" type="button" onClick={() => void confirmProductArchive()} disabled={busy !== ""}>{busy === "archive-product" ? "Arşivleniyor…" : "Ürünü arşivle"}</button>}</div>
          </div>
        </div>
      ) : null}
      {deleteDialogOpen && canDelete ? <PermanentDeleteDialog
        impact={deletionImpact}
        resourceLabel="Ürün"
        busy={busy === "delete-product"}
        onCancel={() => { if (busy !== "delete-product") { setDeleteDialogOpen(false); setDeletionImpact(undefined); actionMenuRef.current?.querySelector<HTMLElement>("summary")?.focus(); } }}
        onConfirm={deleteProduct}
      /> : null}
    </section>
    </PanelInitialDataGate>
  );
}

export function ProductDetailConsole(props: Parameters<typeof ProductDetailConsoleWorkspace>[0]) {
  return <ProductDetailConsoleWorkspace key={props.productId} {...props} />;
}
