import assert from "node:assert/strict";
import { compile as compileRealComponent } from "./mira-final-test-support.ts";
test("POS detail displays recorded card and cash while unknown methods retain manual POS", async () => {
 const Presentation=await compilePresentation("components/orders/OrderDetailConsole.tsx","OrderDetailPresentation");
 for (const [inStorePaymentMethod, expected] of [["card", "Kart"], ["cash", "Nakit"], ["bank_transfer", "Banka havalesi"], [null, "manuel POS"], [undefined, "manuel POS"]] as const) {
  const html=renderToStaticMarkup(createElement(Presentation,{detail:{...detail,source:"in_store",customerName:null,customerEmail:null,shippingAddress:null,status:"delivered",paymentStatus:"completed",...(inStorePaymentMethod===undefined?{}:{inStorePaymentMethod})},state:"loaded",error:"",notice:"",busy:"",capabilities:{fulfill:true,manage:true,payment:true,shipping:true,note:true},onRetry(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){}}));
  assert.match(html,new RegExp(`Mağazadan teslim · ${expected}`));
  assert.doesNotMatch(html,/name="nextPaymentStatus"|Durumu güncelle/);
  if (inStorePaymentMethod !== null && inStorePaymentMethod !== undefined) assert.doesNotMatch(html,/manuel POS/);
 }
});

test("order detail client requests version two and preserves persisted POS metadata", async () => {
 const {createOrderApiClient}=await import("./order-ui/client.ts");
 const requests:Array<[RequestInfo|URL,RequestInit|undefined]>=[];
 const pos={...detail,source:"in_store",inStorePaymentMethod:"cash"};
 const api=createOrderApiClient({fetch:async(url,init)=>{requests.push([url,init]);return json(pos);}});
 assert.deepEqual(await api.getOrder(ORDER_ID),pos);
 assert.equal(new Headers(requests[0][1]?.headers).get("X-Celebix-In-Store-Version"),"2");
 assert.equal(requests[0][1]?.cache,"no-store");
});

test('anonymous in-store detail shows manual payment and pickup without shipping or generic payment controls',async()=>{
 const Presentation=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation');
 const html=renderToStaticMarkup(createElement(Presentation,{detail:{...detail,source:'in_store',customerName:null,customerEmail:null,shippingAddress:null,status:'delivered',paymentStatus:'completed'},state:'loaded',error:'',notice:'',busy:'',capabilities:{fulfill:true,manage:true,payment:true,shipping:true,note:true},onRetry(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){}}));
 assert.match(html,/Mağaza müşterisi/);assert.match(html,/Mağazadan teslim/);assert.match(html,/manuel POS/);
 assert.doesNotMatch(html,/mailto:null|Kargo bilgileri|name="recipientName"|name="nextStatus"|name="nextPaymentStatus"/);
});
test('archived detail shows its real history and management restore form',async()=>{
 const Presentation=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation');
 const html=renderToStaticMarkup(createElement(Presentation,{detail:{...detail,archive:{archived:true,changedAt:NOW}},state:'loaded',error:'',notice:'',busy:'',capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false},onRestoreSubmit(){},onRetry(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){}}));
 assert.match(html,/Arşivlenmiş sipariş/); assert.match(html,/Arşivden çıkar/); assert.match(html,/Keten Gömlek/);
 assert.doesNotMatch(html,/<dialog[^>]*open|name="evidenceReference"/);
 const Restore=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation','restore');
 const opened=renderToStaticMarkup(createElement(Restore,{detail:{...detail,archive:{archived:true,changedAt:NOW}},state:'loaded',error:'',notice:'',busy:'',capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false},onRestoreSubmit(){},onRetry(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){}}));
 assert.match(opened,/<textarea[^>]*name="reason"[^>]*required=""[^>]*maxLength="500"/u);
 assert.match(opened,/<input(?=[^>]*name="evidenceReference")(?=[^>]*required="")(?=[^>]*maxLength="500")[^>]*>/u);
});
test('restore client binds exact order and explicit operation for safe retry',async()=>{
 const {createOrderApiClient}=await import('./order-ui/client.ts');
 const requests:unknown[]=[];
 const api=createOrderApiClient({fetch:async(url,init)=>{requests.push([url,init]);return json({id:ORDER_ID,archived:false,operationId:OPERATION_ID,changedAt:NOW,replayed:false});}});
 await api.restoreOrder(ORDER_ID,{operationId:OPERATION_ID,reason:'qa fixture',evidenceReference:'qa/evidence'});
 const [url,init]=requests[0] as [string,RequestInit]; assert.equal(url,`/api/orders/${ORDER_ID}/restore`);
 assert.equal(new Headers(init.headers).get('idempotency-key'),OPERATION_ID);
 assert.deepEqual(JSON.parse(init.body as string),{reason:'qa fixture',evidenceReference:'qa/evidence'});
});
test('archive client binds the explicit operation and rejects mismatched archive responses',async()=>{
 const {createOrderApiClient,OrderApiError}=await import('./order-ui/client.ts');
 const requests:Array<[RequestInfo|URL,RequestInit|undefined]>=[];
 const accepted={id:ORDER_ID,archived:true,operationId:OPERATION_ID,changedAt:NOW,replayed:false};
 const api=createOrderApiClient({fetch:async(url,init)=>{requests.push([url,init]);return json(accepted);}});
 const result=await api.archiveOrder(ORDER_ID,{operationId:OPERATION_ID,reason:'Eski QA siparişi',evidenceReference:'merchant-panel/orders/archive'});
 assert.deepEqual(result,accepted); assert.equal(Object.isFrozen(result),true);
 const [url,init]=requests[0]??[]; assert.equal(url,`/api/orders/${ORDER_ID}/archive`);
 assert.equal(init?.method,'POST'); assert.equal(init?.credentials,'same-origin');
 assert.equal(new Headers(init?.headers).get('idempotency-key'),OPERATION_ID);
 assert.deepEqual(JSON.parse(String(init?.body)),{reason:'Eski QA siparişi',evidenceReference:'merchant-panel/orders/archive'});
 for(const response of [
  {...accepted,id:ITEM_ID},
  {...accepted,operationId:EVENT_ID},
  {...accepted,archived:false},
 ]){
  const rejecting=createOrderApiClient({fetch:async()=>json(response)});
  await assert.rejects(rejecting.archiveOrder(ORDER_ID,{operationId:OPERATION_ID,reason:'Eski QA siparişi',evidenceReference:'merchant-panel/orders/archive'}),error=>error instanceof OrderApiError&&error.code==='unavailable'&&error.status===503);
 }
});
test('active archive action renders only for managers and never replaces archived restore',async()=>{
 const Presentation=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation');
 const common={detail,state:'loaded',error:'',notice:'',busy:'',onRetry(){},onArchiveSubmit(){},onRestoreSubmit(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){}};
 const capabilities={fulfill:false,manage:true,payment:false,shipping:false,note:false};
 const active=renderToStaticMarkup(createElement(Presentation,{...common,capabilities}));
 assert.match(active,/>Siparişi arşivle<\/button>/u);
 assert.doesNotMatch(active,/<dialog[^>]*open|name="reason"|evidenceReference/u);
 const Archive=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation','archive');
 const opened=renderToStaticMarkup(createElement(Archive,{...common,capabilities}));
 assert.match(opened,/<dialog[^>]*open/u);
 assert.match(opened,/<textarea[^>]*name="reason"[^>]*required=""[^>]*maxLength="500"/u);
 assert.match(opened,/>Arşivle<\/button>/u);
 assert.doesNotMatch(opened,/merchant-panel\/orders\/archive|evidenceReference/u);
 const readOnly=renderToStaticMarkup(createElement(Presentation,{...common,capabilities:{...capabilities,manage:false}}));
 assert.doesNotMatch(readOnly,/Siparişi arşivle|>Arşivle<|Arşivden çıkar/u);
 const archived=renderToStaticMarkup(createElement(Presentation,{...common,detail:{...detail,archive:{archived:true,changedAt:NOW}},capabilities}));
 assert.doesNotMatch(archived,/Siparişi arşivle|>Arşivle</u); assert.match(archived,/Arşivden çıkar/u);
});

test('permanent order deletion stays manager-only and requires the exact impact label',async()=>{
 const Presentation=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation');
 const common={detail,state:'loaded',error:'',notice:'',busy:'',onRetry(){},onArchiveSubmit(){},onRestoreSubmit(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){},onDeletionImpactRequest(){},onDeleteSubmit(){}};
 const capabilities={delete:true,fulfill:false,manage:true,payment:false,shipping:false,note:false};
 const readOnly=renderToStaticMarkup(createElement(Presentation,{...common,capabilities:{...capabilities,delete:false}}));
 assert.doesNotMatch(readOnly,/Kalıcı sil|Silme etkisi/u);
 const pending=renderToStaticMarkup(createElement(Presentation,{...common,capabilities}));
 assert.match(pending,/>Kalıcı sil<\/button>/u);
 assert.doesNotMatch(pending,/<dialog[^>]*open|name="confirmation"|name="acknowledged"/u);
 const Delete=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation','delete');
 const loading=renderToStaticMarkup(createElement(Delete,{...common,busy:'deletion-impact',capabilities}));
 assert.match(loading,/Silme etkisi yükleniyor/u);
 const impact={resourceKind:'order',resourceId:ORDER_ID,expectedVersion:4,confirmationLabel:'HMN-1001',effects:[{kind:'order_items',count:2,disposition:'delete'}]};
 const Ready=await compilePresentation('components/orders/OrderDetailConsole.tsx','OrderDetailPresentation','delete');
 const ready=renderToStaticMarkup(createElement(Ready,{...common,deletionImpact:impact,capabilities}));
 assert.match(ready,/HMN-1001/u); assert.match(ready,/name="confirmation"/u); assert.match(ready,/name="acknowledged"/u); assert.match(ready,/>Kalıcı sil</u);
});

test('uncertain archive retry reuses one operation ID until success',async()=>{
 const hooks=createHookRuntime(); let current:OrderDetail=detail; const archiveInputs:Record<string,unknown>[]=[]; let attempts=0;
 const {exports}=await compileOrderModule('components/orders/OrderDetailConsole.tsx',{react:hooks.runtime,orderApi:{
  async getOrder(){return current;},async getOrderNeighbors(){return {};},async getOrderNotifications(){return [];},
  async getArchiveEligibility(){return {id:ORDER_ID,eligible:true,archived:false,blockers:[]};},
  async archiveOrder(_orderId:string,input:Record<string,unknown>){archiveInputs.push(input);attempts+=1;if(attempts===1)throw new Error('retry fixture');current={...detail,archive:{archived:true,changedAt:NOW}};return {id:ORDER_ID,archived:true,operationId:input.operationId,changedAt:NOW,replayed:false};},
 }});
 const Console=exports.OrderDetailConsole as (props:Record<string,unknown>)=>ReactNode;
 const NativeFormData=globalThis.FormData;
 globalThis.FormData=class { value:string; constructor(form:unknown){this.value=(form as {reason:string}).reason;} get(name:string){return name==='reason'?this.value:null;} } as unknown as typeof FormData;
 try{
  let view=await hooks.flush(()=>Console({orderId:ORDER_ID,capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false}})) as React.ReactElement<Record<string,unknown>>;
  assert.equal(archiveInputs.length,0);
  const form={reason:'Eski QA siparişi'};
  const submit=()=> (view.props.onArchiveSubmit as (event:unknown)=>void)({preventDefault(){},currentTarget:form});
  submit(); view=await hooks.flush(()=>Console({orderId:ORDER_ID,capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false}})) as React.ReactElement<Record<string,unknown>>;
  submit(); view=await hooks.flush(()=>Console({orderId:ORDER_ID,capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false}})) as React.ReactElement<Record<string,unknown>>;
  assert.equal(archiveInputs.length,2); assert.equal(archiveInputs[0]?.operationId,archiveInputs[1]?.operationId);
  assert.deepEqual(archiveInputs.map(({reason,evidenceReference})=>({reason,evidenceReference})),[
   {reason:'Eski QA siparişi',evidenceReference:'merchant-panel/orders/archive'},
   {reason:'Eski QA siparişi',evidenceReference:'merchant-panel/orders/archive'},
  ]);
  assert.match(renderToStaticMarkup(view),/Arşivlenmiş sipariş|Arşivden çıkar/u);
 }finally{globalThis.FormData=NativeFormData;}
});
test('completed archive intent is retired before same-reason post-restore archive',async()=>{
 const hooks=createHookRuntime(); let current:OrderDetail=detail; const archiveOperationIds:unknown[]=[];
 const {exports}=await compileOrderModule('components/orders/OrderDetailConsole.tsx',{react:hooks.runtime,orderApi:{
  async getOrder(){return current;},async getOrderNeighbors(){return {};},async getOrderNotifications(){return [];},
  async getArchiveEligibility(){return {id:ORDER_ID,eligible:true,archived:false,blockers:[]};},
  async archiveOrder(_orderId:string,input:Record<string,unknown>){archiveOperationIds.push(input.operationId);current={...detail,archive:{archived:true,changedAt:NOW}};return {id:ORDER_ID,archived:true,operationId:input.operationId,changedAt:NOW,replayed:false};},
  async restoreOrder(_orderId:string,input:Record<string,unknown>){current=detail;return {id:ORDER_ID,archived:false,operationId:input.operationId,changedAt:NOW,replayed:false};},
 }});
 const Console=exports.OrderDetailConsole as (props:Record<string,unknown>)=>ReactNode;
 const NativeFormData=globalThis.FormData;
 globalThis.FormData=class { form:Record<string,unknown>; constructor(form:unknown){this.form=form as Record<string,unknown>;} get(name:string){return this.form[name]??null;} } as unknown as typeof FormData;
 try{
  const render=()=>Console({orderId:ORDER_ID,capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false}});
  let view=await hooks.flush(render) as React.ReactElement<Record<string,unknown>>;
  const archiveForm={reason:'Eski QA siparişi'};
  (view.props.onArchiveSubmit as (event:unknown)=>void)({preventDefault(){},currentTarget:archiveForm});
  view=await hooks.flush(render) as React.ReactElement<Record<string,unknown>>;
  assert.match(renderToStaticMarkup(view),/Arşivden çıkar/u);
  const restoreForm={reason:'Yanlış arşiv',evidenceReference:'qa/restore',dataset:{}};
  (view.props.onRestoreSubmit as (event:unknown)=>void)({preventDefault(){},currentTarget:restoreForm});
  view=await hooks.flush(render) as React.ReactElement<Record<string,unknown>>;
  assert.match(renderToStaticMarkup(view),/Siparişi arşivle/u);
  (view.props.onArchiveSubmit as (event:unknown)=>void)({preventDefault(){},currentTarget:archiveForm});
  await hooks.flush(render);
  assert.equal(archiveOperationIds.length,2);
  assert.notEqual(archiveOperationIds[0],archiveOperationIds[1]);
 }finally{globalThis.FormData=NativeFormData;}
});
test('ineligible explicit archive submit shows a concise error without mutation',async()=>{
 const hooks=createHookRuntime(); let eligibilityReads=0; let archiveWrites=0;
 const {exports}=await compileOrderModule('components/orders/OrderDetailConsole.tsx',{react:hooks.runtime,orderApi:{
  async getOrder(){return detail;},async getOrderNeighbors(){return {};},async getOrderNotifications(){return [];},
  async getArchiveEligibility(){eligibilityReads+=1;return {id:ORDER_ID,eligible:false,archived:false,blockers:['payment_dependency']};},
  async archiveOrder(){archiveWrites+=1;},
 }});
 const Console=exports.OrderDetailConsole as (props:Record<string,unknown>)=>ReactNode;
 const NativeFormData=globalThis.FormData;
 globalThis.FormData=class { get(name:string){return name==='reason'?'Bağımlı sipariş':null;} } as unknown as typeof FormData;
 try{
  let view=await hooks.flush(()=>Console({orderId:ORDER_ID,capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false}})) as React.ReactElement<Record<string,unknown>>;
  assert.equal(eligibilityReads,0); assert.equal(archiveWrites,0);
  (view.props.onArchiveSubmit as (event:unknown)=>void)({preventDefault(){},currentTarget:{}});
  view=await hooks.flush(()=>Console({orderId:ORDER_ID,capabilities:{fulfill:false,manage:true,payment:false,shipping:false,note:false}})) as React.ReactElement<Record<string,unknown>>;
  assert.equal(eligibilityReads,1); assert.equal(archiveWrites,0);
  assert.match(renderToStaticMarkup(view),/Bu sipariş şu anda arşivlenemez[.]/u);
 }finally{globalThis.FormData=NativeFormData;}
});
test("legacy delivery client retry uses unchanged ID; real HTTP and parse failures remain distinct", async () => {
  const {createOrderApiClient,OrderApiError}=await import("./order-ui/client.ts");
  const legacy="af7fb97c-bcb3-7d86-ec85-fd4f0c49d91f";
  const calls: string[]=[];
  const api=createOrderApiClient({fetch:async(input)=>{calls.push(String(input));return json({...delivery,id:legacy});}});
  assert.equal((await api.retryOrderNotification(ORDER_ID,legacy)).id,legacy);
  assert.deepEqual(calls,[`/api/orders/${ORDER_ID}/notifications/${legacy}/retry`]);
  for(const bad of ["",legacy.toUpperCase(),` ${legacy}`,`${legacy}/x`,`${legacy}\n`]) await assert.rejects(api.retryOrderNotification(ORDER_ID,bad),TypeError);
  assert.equal(calls.length,1);
  const statuses: number[]=[];
  for(const [http,payload] of [[503,{code:"unavailable"}],[200,{items:[{...delivery,id:"broken"}]}]] as const){
    const client=createOrderApiClient({fetch:async()=>{statuses.push(http);return new Response(JSON.stringify(payload),{status:http,headers:{"content-type":"application/json"}});}});
    await assert.rejects(client.getOrderNotifications(ORDER_ID),e=>e instanceof OrderApiError&&e.code==="unavailable"&&e.status===503);
  }
  assert.deepEqual(statuses,[503,200]);
});
import { readFile } from "node:fs/promises";
import test from "node:test";
import * as React from "react";
import { createElement, type ComponentType, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import * as jsxRuntime from "react/jsx-runtime";
import ts from "typescript";

import type { OrderDetail, OrderListItem } from "@celebix/saas-contracts";

const ROOT = new URL("../", import.meta.url);
const source = (path: string) => readFile(new URL(path, ROOT), "utf8");
const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const EVENT_ID = "33333333-3333-4333-8333-333333333333";
const NOTE_ID = "44444444-4444-4444-8444-444444444444";
const DELIVERY_ID = "aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee";
const OPERATION_ID = "55555555-5555-4555-8555-555555555555";
const DRAFT_ID = "66666666-6666-4666-8666-666666666666";
const DRAFT_LINE_ID = "77777777-7777-4777-8777-777777777777";
const PRODUCT_ID = "88888888-8888-4888-8888-888888888888";
const VARIANT_ID = "99999999-9999-4999-8999-999999999999";
const NOW = "2026-07-21T09:30:00.000Z";

test("order list omits the duplicate body heading", async () => {
  const text = await source("components/orders/OrderListConsole.tsx");

  assert.doesNotMatch(text, />Tüm Siparişler</);
  assert.match(text, /aria-label="Sipariş çalışma alanı"/);
});

const item = Object.freeze({
  id: ORDER_ID,
  orderNumber: "HMK-1042",
  source: "storefront" as const,
  customerName: "Ada Lovelace",
  customerEmail: "ada@example.com",
  currency: "TRY",
  totalCents: 14_990,
  status: "confirmed" as const,
  paymentStatus: "completed" as const,
  itemCount: 1,
  createdAt: NOW,
  updatedAt: NOW,
  version: 4,
}) satisfies OrderListItem;

const detail = Object.freeze({
  ...item,
  customerPhone: "+905551112233",
  subtotalCents: 13_990,
  shippingCents: 1_000,
  discountCents: 0,
  shippingAddress: Object.freeze({
    recipientName: "Ada Lovelace",
    line1: "Örnek Sokak 1",
    line2: "Daire 4",
    district: "Kadıköy",
    city: "İstanbul",
    postalCode: "34710",
    country: "TR",
  }),
  tracking: Object.freeze({
    carrier: "Yurtiçi Kargo",
    trackingNumber: "YK123",
    trackingUrl: "https://track.example/YK123",
    shippedAt: NOW,
  }),
  items: Object.freeze([Object.freeze({
    id: ITEM_ID,
    position: 0,
    productName: "Keten Gömlek",
    variantName: "Kiremit / M",
    sku: "KG-M",
    unitPriceCents: 13_990,
    quantity: 1,
    discountCents: 0,
    lineTotalCents: 13_990,
  })]),
  events: Object.freeze([Object.freeze({
    id: EVENT_ID,
    type: "status_changed",
    message: "Sipariş onaylandı",
    createdAt: NOW,
  })]),
  notes: Object.freeze([Object.freeze({
    id: NOTE_ID,
    body: "Hediye paketiyle gönderin.",
    createdAt: NOW,
    updatedAt: NOW,
  })]),
}) satisfies OrderDetail;

const delivery = Object.freeze({
  id: DELIVERY_ID,
  eventType: "order_received" as const,
  recipientKind: "customer" as const,
  recipientMask: "ada•••@example.com",
  status: "failed" as const,
  occurredAt: NOW,
  canRetry: true,
});

const draftIntent = Object.freeze({
  customerName: "Ada Lovelace",
  customerEmail: "ada@example.com",
  customerPhone: "+905551112233",
  currency: "TRY" as const,
  shippingCents: 500,
  discountCents: 100,
  shippingAddress: Object.freeze({ recipientName: "Ada Lovelace", line1: "Örnek Sokak 1", city: "İstanbul", country: "TR" }),
  billingAddress: Object.freeze({ recipientName: "Ada Lovelace", line1: "Fatura Sokak 2", city: "İstanbul", country: "TR" }),
  note: "Hediye paketi",
  adjustInventory: true,
  lines: Object.freeze([Object.freeze({
    lineId: DRAFT_LINE_ID, productId: PRODUCT_ID, variantId: VARIANT_ID, quantity: 2, discountCents: 100,
  })]),
});

const draftDetail = Object.freeze({
  id: DRAFT_ID,
  draftNumber: "TSL-a1b2c3d4e5f6a7b8c9d0",
  status: "draft" as const,
  customerName: "Ada Lovelace",
  customerEmail: "ada@example.com",
  customerPhone: "+905551112233",
  currency: "TRY" as const,
  totalCents: 2_300,
  lineCount: 1,
  adjustInventory: true,
  createdAt: NOW,
  updatedAt: NOW,
  version: 1,
  subtotalCents: 1_900,
  shippingCents: 500,
  discountCents: 100,
  shippingAddress: draftIntent.shippingAddress,
  billingAddress: draftIntent.billingAddress,
  note: "Hediye paketi",
  lines: Object.freeze([Object.freeze({
    lineId: DRAFT_LINE_ID, position: 0, productId: PRODUCT_ID, variantId: VARIANT_ID,
    productName: "Atlas Kolye", variantName: "Altın", sku: "ATL-KOL-ALT",
    unitPriceCents: 1_000, quantity: 2, discountCents: 100, lineTotalCents: 1_900,
  })]),
});

const draftListItem = Object.freeze({
  id: draftDetail.id,
  draftNumber: draftDetail.draftNumber,
  status: draftDetail.status,
  customerName: draftDetail.customerName,
  customerEmail: draftDetail.customerEmail,
  currency: draftDetail.currency,
  totalCents: draftDetail.totalCents,
  lineCount: draftDetail.lineCount,
  adjustInventory: draftDetail.adjustInventory,
  createdAt: draftDetail.createdAt,
  updatedAt: draftDetail.updatedAt,
  version: draftDetail.version,
});

function json(value: unknown, init: ResponseInit = {}) {
  return Response.json(value, { status: 200, ...init });
}

function visitElements(node: ReactNode, visitor: (element: React.ReactElement<Record<string, unknown>>) => void) {
  React.Children.forEach(node, (child) => {
    if (!React.isValidElement<Record<string, unknown>>(child)) return;
    visitor(child);
    visitElements(child.props.children as ReactNode, visitor);
  });
}

async function compileOrderModule(
  path: "components/orders/OrderListConsole.tsx" | "components/orders/OrderDetailConsole.tsx" | "components/orders/OrderPrintView.tsx" | "components/orders/OrderDraftEditor.tsx",
  overrides: Readonly<{ react?: typeof React; orderApi?: Record<string, unknown>; replace?(path: string): void }> = {},
) {
  const output = ts.transpileModule(await source(path), {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const Link = ({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) =>
    createElement("a", props, children);
  const Icon = (props: Record<string, unknown>) => createElement("svg", props);
  const shell = {
    PanelActionButton: ({ children, href }: { children?: ReactNode; href: string }) => createElement("a", { href }, children),
    PanelBadge: ({ children }: { children?: ReactNode }) => createElement("span", null, children),
    PanelDataTable: ({ children, label }: { children?: ReactNode; label: string }) => createElement("table", { "aria-label": label }, children),
    PanelEmptyState: ({ description, title }: { description: string; title: string }) => createElement("div", null, createElement("h2", null, title), createElement("p", null, description)),
    PanelLoadingState: ({ label }: { label: string }) => createElement("p", { role: "status" }, label),
    PanelPageHeader: ({ actions, description, title }: { actions?: ReactNode; description?: string; title: string }) => createElement("header", null, createElement("h1", null, title), description ? createElement("p", null, description) : null, actions),
    PanelPageShell: ({ children }: { children?: ReactNode }) => createElement("section", null, children),
    PanelPanel: ({ children, title }: { children?: ReactNode; title?: string }) => createElement("section", null, title ? createElement("h2", null, title) : null, children),
    PanelStatusBadge: ({ children }: { children?: ReactNode }) => createElement("span", null, children),
    PanelToolbar: ({ children }: { children?: ReactNode }) => createElement("div", null, children),
  };
  const styles = new Proxy({}, {
    get: (_target, property) => property === "__esModule" ? true : property === "default" ? styles : String(property),
  });
  class CompiledOrderApiError extends Error {
    constructor(readonly code: string) { super(code); }
  }
  const compiled: { exports: Record<string, unknown> } = { exports: {} };
  // The controller's deterministic hook runtime must not also own the hooks of
  // the presentation when renderToStaticMarkup renders its returned element.
  let renderingPresentation = false;
  const presentations = new WeakMap<Function, ComponentType<Record<string, unknown>>>();
  const renderJsx = (factory: typeof jsxRuntime.jsx) => (type: Parameters<typeof jsxRuntime.jsx>[0], props: Record<string, unknown>, key?: string) => {
    let selected = type;
    if (overrides.react && typeof type === "function" && /^(OrderList|OrderDetail)Presentation$/.test(type.name)) {
      let wrapper = presentations.get(type);
      if (!wrapper) {
        wrapper = (input) => {
          renderingPresentation = true;
          try { return (type as (props: Record<string, unknown>) => ReactNode)(input); } finally { renderingPresentation = false; }
        };
        presentations.set(type, wrapper);
      }
      selected = wrapper;
    }
    return factory(selected, props, key);
  };
  const controllerReact = overrides.react ? {
    ...overrides.react,
    ...Object.fromEntries(["useState", "useRef", "useCallback", "useMemo", "useEffect", "useId"].map((name) => [name, (...args: unknown[]) => {
      const hooks = renderingPresentation ? React : overrides.react!;
      return (hooks[name as keyof typeof React] as (...input: unknown[]) => unknown)(...args);
    }])),
  } : React;
  const Dialog = ({ open, title, busy, onClose, children, footer }: { open: boolean; title: string; busy?: boolean; onClose: () => void; children?: ReactNode; footer?: ReactNode }) =>
    createElement("dialog", { open: open || undefined, "aria-label": title, "aria-busy": busy || undefined },
      createElement("header", null, createElement("h2", null, title), createElement("button", { type: "button", disabled: busy, onClick: onClose, "aria-label": `${title} penceresini kapat` }, "Kapat")),
      createElement("div", null, children), footer ? createElement("footer", null, footer) : null);
  const requireModule = (specifier: string): unknown => {
    if (specifier === "@/components/panel/PanelInitialDataGate") return { PanelInitialDataGate: ({ children }: { children?: import("react").ReactNode }) => children, PanelInitialDataBoundary: ({ children }: { children?: import("react").ReactNode }) => children };
    if (specifier === "react/jsx-runtime") return { ...jsxRuntime, jsx: renderJsx(jsxRuntime.jsx), jsxs: renderJsx(jsxRuntime.jsxs) };
    if (specifier === "react") return controllerReact;
    if (specifier === "next/link") return Link;
    if (specifier === "next/navigation") return { useRouter: () => ({ replace: overrides.replace ?? (() => {}) }) };
    if (specifier === "@/lib/catalog-ui/variant-choices") return { loadCatalogVariantChoices: async () => ({ products: [], variants: [] }) };
    if (specifier === "@/lib/customer-ui/client") return { customerApi: { list: async () => ({ items: [] }) } };
    if (specifier === "lucide-react") return new Proxy({}, { get: () => Icon });
    if (specifier === "@/components/panel/PanelPageShell") return shell;
    if (specifier === "@/components/panel/PanelLayoutClient") return { usePanelChromeModel: () => ({ storeSlug: "fixture" }) };
    if (specifier === "@/components/shared/ProductThumbnail") return compileRealComponent("components/shared/ProductThumbnail.tsx");
    // Financial behavior is exercised by the real OrderFinancePanel DOM suite.
    if (specifier === "@/components/accounting/OrderFinancePanel") return { OrderFinancePanel: () => null };
    if (specifier === "@/components/shipping/OrderShipmentConsole") return {
      OrderShipmentConsole: () => createElement("div", { "data-testid": "order-shipment-console" }),
    };
    if (specifier === "@/lib/order-ui/client") return {
      OrderApiError: CompiledOrderApiError,
      orderApi: Object.freeze(overrides.orderApi ?? {}),
      scopedOrderApi: () => Object.freeze(overrides.orderApi ?? {}),
    };
    if (specifier === "@celebix/saas-contracts") return {
      ORDER_PAYMENT_STATUSES: ["pending", "processing", "completed", "failed", "refunded"],
      ORDER_STATUSES: ["pending", "confirmed", "preparing", "shipped", "delivered", "cancelled", "refunded"],
    };
    if (["./order-console.module.css", "./order-list.module.css", "./order-detail.module.css", "./order-drafts.module.css"].includes(specifier)) return styles;
    if (specifier === "./OrderActionDialog") return { OrderActionDialog: Dialog };
    throw new Error(`unexpected_order_console_import:${specifier}`);
  };
  Function("require", "module", "exports", output)(requireModule, compiled, compiled.exports);
  return { exports: compiled.exports, OrderApiError: CompiledOrderApiError };
}

async function compilePresentation(
  path: "components/orders/OrderListConsole.tsx" | "components/orders/OrderDetailConsole.tsx",
  exportName: "OrderListPresentation" | "OrderDetailPresentation",
  initialDialog?: string,
): Promise<ComponentType<Record<string, unknown>>> {
  let seeded = false;
  const react = initialDialog === undefined ? undefined : {
    ...React,
    useState<T>(initial: T | (() => T)) {
      if (!seeded) { seeded = true; return React.useState(initialDialog as T); }
      return React.useState(initial);
    },
  } as typeof React;
  const compiled = await compileOrderModule(path, react ? { react } : {});
  assert.equal(typeof compiled.exports[exportName], "function");
  return compiled.exports[exportName] as ComponentType<Record<string, unknown>>;
}

function createHookRuntime() {
  const slots: unknown[] = [];
  let cursor = 0;
  let dirty = true;
  let latest: ReactNode;
  const sameDeps = (left: readonly unknown[] | undefined, right: readonly unknown[]) =>
    left !== undefined && left.length === right.length && left.every((value, index) => Object.is(value, right[index]));
  const runtime = {
    ...React,
    useState<T>(initial: T | (() => T)) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = typeof initial === "function" ? (initial as () => T)() : initial;
      const set = (next: T | ((current: T) => T)) => {
        slots[index] = typeof next === "function" ? (next as (current: T) => T)(slots[index] as T) : next;
        dirty = true;
      };
      return [slots[index] as T, set] as const;
    },
    useRef<T>(initial: T) {
      const index = cursor++;
      if (!(index in slots)) slots[index] = { current: initial };
      return slots[index] as { current: T };
    },
    useId() { const index = cursor++; if (!(index in slots)) slots[index] = `test-order-${index}`; return slots[index] as string; },
    useCallback<T extends (...args: never[]) => unknown>(callback: T, deps: readonly unknown[]) {
      const index = cursor++;
      const prior = slots[index] as { deps: readonly unknown[]; value: T } | undefined;
      if (prior === undefined || !sameDeps(prior.deps, deps)) slots[index] = { deps: [...deps], value: callback };
      return (slots[index] as { value: T }).value;
    },
    useMemo<T>(factory: () => T, deps: readonly unknown[]) {
      const index = cursor++;
      const prior = slots[index] as { deps: readonly unknown[]; value: T } | undefined;
      if (prior === undefined || !sameDeps(prior.deps, deps)) slots[index] = { deps: [...deps], value: factory() };
      return (slots[index] as { value: T }).value;
    },
    useEffect(effect: () => void | (() => void), deps: readonly unknown[]) {
      const index = cursor++;
      const prior = slots[index] as { deps: readonly unknown[]; cleanup?: () => void } | undefined;
      if (prior !== undefined && sameDeps(prior.deps, deps)) return;
      prior?.cleanup?.();
      const cleanup = effect();
      slots[index] = { deps: [...deps], ...(typeof cleanup === "function" ? { cleanup } : {}) };
    },
  } as unknown as typeof React;
  return {
    runtime,
    async flush(component: () => ReactNode, force = false) {
      if (force) dirty = true;
      for (let pass = 0; pass < 20; pass += 1) {
        if (dirty || latest === undefined) {
          dirty = false;
          cursor = 0;
          latest = component();
        }
        await new Promise<void>((resolve) => setImmediate(resolve));
        if (!dirty) return latest;
      }
      throw new Error("order_console_hook_flush_exhausted");
    },
  };
}

async function compileDashboardPresentation(dashboardModel: Record<string, unknown>) {
  const output = ts.transpileModule(await source("components/dashboard/PanelDashboardHomeView.tsx"), {
    compilerOptions: {
      esModuleInterop: true,
      jsx: ts.JsxEmit.ReactJSX,
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
    },
  }).outputText;
  const Wrapper = ({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) => createElement("div", props, children);
  const Chart = ({ children }: { children?: ReactNode }) => createElement("div", null, children);
  const shell = {
    PanelActionButton: ({ children, href }: { children?: ReactNode; href: string }) => createElement("a", { href }, children),
    PanelMetricCard: ({ label, value, detail }: { label: string; value: string; detail: string }) => createElement("article", null, label, value, detail),
    PanelPageHeader: ({ actions, description, title }: { actions?: ReactNode; description: string; title: string }) => createElement("header", null, createElement("h1", null, title), createElement("p", null, description), actions),
    PanelPageShell: Wrapper,
    PanelPanel: ({ children, title }: { children?: ReactNode; title: string }) => createElement("section", null, createElement("h2", null, title), children),
  };
  const styles = new Proxy({}, { get: (_target, property) => property === "__esModule" ? true : property === "default" ? styles : String(property) });
  const compiled: { exports: Record<string, unknown> } = { exports: {} };
  const requireModule = (specifier: string): unknown => {
    if (specifier === "@/components/panel/PanelInitialDataGate") return { PanelInitialDataGate: ({ children }: { children?: import("react").ReactNode }) => children, PanelInitialDataBoundary: ({ children }: { children?: import("react").ReactNode }) => children };
    if (specifier === "react/jsx-runtime") return jsxRuntime;
    if (specifier === "react") return React;
    if (specifier === "next/link") return ({ children, ...props }: { children?: ReactNode } & Record<string, unknown>) => createElement("a", props, children);
    if (specifier === "lucide-react") return new Proxy({}, { get: () => Wrapper });
    if (specifier === "@celebix/saas-contracts") return { ANALYTICS_PERIODS: ["today", "week", "month", "year"] };
    if (specifier === "recharts") return new Proxy({}, { get: () => Chart });
    if (specifier === "@/components/panel/PanelPageShell") return shell;
    if (specifier === "@/components/panel/PanelLayoutClient") return { usePanelChromeModel: () => ({ storeSlug: "fixture" }) };
    if (specifier === "@/components/shared/ProductThumbnail") return compileRealComponent("components/shared/ProductThumbnail.tsx");
    if (specifier === "@/components/panel/PanelLayoutClient") return { usePanelChromeModel() { return {}; } };
    if (specifier === "@/components/panel/PanelTopbarChrome") return { PanelTopbarBridge: () => null };
    if (specifier === "@/lib/catalog-ui/client") return { catalogApi: Object.freeze({}) };
    if (specifier === "@/lib/order-ui/client") return { orderApi: Object.freeze({}) };
    if (specifier === "@/lib/abandoned-cart-ui/client") return { abandonedCartApi: Object.freeze({}) };
    if (specifier === "@/lib/customer-ui/client") return { customerApi: Object.freeze({}) };
    if (specifier === "@/lib/analytics-ui/client") return { createAnalyticsBrowserApi: () => Object.freeze({}) };
    if (specifier === "@/lib/analytics-ui/active-visitors") {
      return { createActiveVisitorPoller: () => ({ start() {}, dispose() {}, visibilityChanged() {} }) };
    }
    if (specifier === "@/lib/panel-ui/dashboard-model") return dashboardModel;
    if (specifier === "./panel-dashboard.module.css") return styles;
    throw new Error(`unexpected_dashboard_import:${specifier}`);
  };
  Function("require", "module", "exports", output)(requireModule, compiled, compiled.exports);
  assert.equal(typeof compiled.exports.PanelDashboardPresentation, "function");
  return compiled.exports.PanelDashboardPresentation as ComponentType<Record<string, unknown>>;
}

function renderProps(state: "loading" | "loaded" | "error", items: readonly OrderListItem[] = [item]) {
  return {
    state,
    items,
    error: state === "error" ? "Siparişler yüklenemedi." : "",
    search: "",
    status: "all",
    sort: "newest",
    dateRange: "all",
    payment: "all",
    fulfillment: "all",
    loadedCount: items.length,
    visibleColumns: {
      date: true,
      customer: true,
      status: true,
      payment: true,
      items: true,
      source: true,
      total: true,
    },
    nextCursor: undefined,
    loadingMore: false,
    onRetry() {},
    onSearchChange() {},
    onStatusChange() {},
    onSortChange() {},
    onDateRangeChange() {},
    onPaymentChange() {},
    onFulfillmentChange() {},
    onColumnVisibilityChange() {},
    onExport() {},
    onLoadMore() {},
  };
}

test("order client performs strict frozen same-origin summary, list, and detail reads", async () => {
  const { createOrderApiClient } = await import("./order-ui/client.ts");
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const bodies = [
    { totalOrders: 9, pendingOrders: 2, fulfilledOrders: 5, revenueCents: 48_500, currency: "TRY", asOf: NOW },
    { items: [item], nextCursor: "eyJ2IjoxfQ" },
    { items: [], nextCursor: undefined },
    { items: [] },
    detail,
    {
      previous: { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", orderNumber: "HMN-1002" },
      next: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", orderNumber: "HMN-1000" },
    },
  ];
  const api = createOrderApiClient({ fetch: async (input, init) => { calls.push([input, init]); return json(bodies.shift()); } });
  const summary = await api.getDashboardSummary();
  const list = await api.listOrders({ pageSize: 20, status: "confirmed", search: "Ada Lovelace", sort: "highest" });
  const next = await api.listOrders({ pageSize: 20, cursor: list.nextCursor, status: "confirmed", search: "Ada Lovelace", sort: "highest" });
  await api.listOrders();
  const loaded = await api.getOrder(ORDER_ID);
  const neighbors = await api.getOrderNeighbors(ORDER_ID);
  assert.deepEqual(calls.map(([path]) => path), [
    "/api/orders/summary",
    "/api/orders?pageSize=20&status=confirmed&search=Ada+Lovelace&sort=highest",
    "/api/orders?pageSize=20&cursor=eyJ2IjoxfQ&status=confirmed&search=Ada+Lovelace&sort=highest",
    "/api/orders?pageSize=20&sort=newest",
    `/api/orders/${ORDER_ID}`,
    `/api/orders/${ORDER_ID}/neighbors`,
  ]);
  assert.equal(calls.every(([, init]) => init?.credentials === "same-origin" && init.method === "GET"), true);
  assert.equal(Object.isFrozen(summary), true);
  assert.equal(Object.isFrozen(list), true);
  assert.equal(Object.isFrozen(list.items), true);
  assert.equal(next.items.length, 0);
  assert.equal("nextCursor" in next, false);
  assert.equal(Object.isFrozen(loaded.items[0]), true);
  assert.equal(Object.isFrozen(neighbors), true);
  assert.equal(Object.isFrozen(neighbors.previous), true);
});

test("order client binds permanent deletion impact and explicit one-shot command", async () => {
  const { createOrderApiClient } = await import("./order-ui/client.ts");
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const impact = {
    resourceKind: "order", resourceId: ORDER_ID, expectedVersion: 4, confirmationLabel: "HMN-1001",
    effects: [{ kind: "order_items", count: 2, disposition: "delete" }],
  };
  const deleted = {
    resourceKind: "order", resourceId: ORDER_ID, deleted: true, auditId: OPERATION_ID, replayed: false,
  };
  const bodies = [impact, deleted];
  const api = createOrderApiClient({
    fetch: async (input, init) => { calls.push([input, init]); return json(bodies.shift()); },
  });
  const loaded = await api.getDeletionImpact(ORDER_ID);
  const result = await api.deleteOrder(ORDER_ID, {
    operationId: OPERATION_ID,
    expectedVersion: 4,
    confirmation: "HMN-1001",
  });
  assert.deepEqual(calls.map(([path]) => path), [
    `/api/orders/${ORDER_ID}/deletion-impact`,
    `/api/orders/${ORDER_ID}/delete`,
  ]);
  assert.equal(calls[0]?.[1]?.method, "GET");
  assert.equal(calls[1]?.[1]?.method, "POST");
  assert.equal(new Headers(calls[1]?.[1]?.headers).get("idempotency-key"), OPERATION_ID);
  assert.deepEqual(JSON.parse(String(calls[1]?.[1]?.body)), {
    expectedVersion: 4,
    confirmation: "HMN-1001",
  });
  assert.equal(Object.isFrozen(loaded), true);
  assert.equal(Object.isFrozen(loaded.effects), true);
  assert.equal(Object.isFrozen(result), true);
});

test("order client mutations use exact relative paths, JSON, idempotency, and safe frozen results", async () => {
  const { createOrderApiClient } = await import("./order-ui/client.ts");
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const mutation = { id: ORDER_ID, status: "shipped", paymentStatus: "completed", version: 5, updatedAt: NOW, replayed: false };
  const api = createOrderApiClient({
    fetch: async (input, init) => { calls.push([input, init]); return json(mutation); },
    randomUUID: () => OPERATION_ID,
  });
  const results = await Promise.all([
    api.transitionStatus(ORDER_ID, { expectedVersion: 4, nextStatus: "shipped" }),
    api.transitionPayment(ORDER_ID, { expectedVersion: 4, nextPaymentStatus: "completed" }),
    api.updateShipping(ORDER_ID, { expectedVersion: 4, shippingAddress: detail.shippingAddress, tracking: detail.tracking }),
    api.addNote(ORDER_ID, "Hazırlandı."),
    api.archiveNote(ORDER_ID, NOTE_ID),
  ]);
  assert.deepEqual(calls.map(([path]) => path), [
    `/api/orders/${ORDER_ID}/status`,
    `/api/orders/${ORDER_ID}/payment`,
    `/api/orders/${ORDER_ID}/shipping`,
    `/api/orders/${ORDER_ID}/notes`,
    `/api/orders/${ORDER_ID}/notes/${NOTE_ID}/archive`,
  ]);
  assert.equal(calls.every(([, init]) => init?.credentials === "same-origin"), true);
  assert.equal(calls.every(([, init]) => new Headers(init?.headers).get("idempotency-key") === OPERATION_ID), true);
  assert.equal(calls.every(([, init]) => new Headers(init?.headers).get("content-type") === "application/json"), true);
  assert.deepEqual(JSON.parse(String(calls[2]?.[1]?.body)), {
    expectedVersion: 4,
    shippingAddress: {
      recipientName: "Ada Lovelace",
      line1: "Örnek Sokak 1",
      line2: "Daire 4",
      district: "Kadıköy",
      city: "İstanbul",
      postalCode: "34710",
      country: "TR",
    },
    tracking: {
      carrier: "Yurtiçi Kargo",
      trackingNumber: "YK123",
      trackingUrl: "https://track.example/YK123",
      shippedAt: NOW,
    },
  });
  assert.equal(results.every(Object.isFrozen), true);
});

test("order client reads masked notification history and retries only by strict delivery ID", async () => {
  const { createOrderApiClient } = await import("./order-ui/client.ts");
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const bodies = [{ items: [delivery] }, delivery];
  const api = createOrderApiClient({
    fetch: async (input, init) => { calls.push([input, init]); return json(bodies.shift()); },
  });
  const history = await api.getOrderNotifications(ORDER_ID);
  const retried = await api.retryOrderNotification(ORDER_ID, DELIVERY_ID);
  assert.deepEqual(calls.map(([path]) => path), [
    `/api/orders/${ORDER_ID}/notifications`,
    `/api/orders/${ORDER_ID}/notifications/${DELIVERY_ID}/retry`,
  ]);
  assert.equal(calls[0]?.[1]?.method, "GET");
  assert.equal(calls[1]?.[1]?.method, "POST");
  assert.equal(calls.every(([, init]) => init?.credentials === "same-origin"), true);
  assert.equal(Object.isFrozen(history), true);
  assert.equal(Object.isFrozen(history[0]), true);
  assert.equal(Object.isFrozen(retried), true);
  await assert.rejects(() => api.retryOrderNotification(ORDER_ID, "bad"), {
    name: "TypeError", message: "order_client_invalid",
  });
});

test("order client fails closed on unsafe payloads and contains no browser authority channel", async () => {
  const { OrderApiError, createOrderApiClient } = await import("./order-ui/client.ts");
  const api = createOrderApiClient({ fetch: async () => json({ ...item, storeId: ORDER_ID }) });
  await assert.rejects(() => api.getOrder(ORDER_ID), (error: unknown) => error instanceof OrderApiError && error.code === "unavailable");
  let fetches = 0;
  const guarded = createOrderApiClient({
    fetch: async () => { fetches += 1; return json({}); },
    randomUUID: () => OPERATION_ID,
  });
  const unsafeAddress = { ...detail.shippingAddress, privateAuthority: ORDER_ID };
  const unsafeTracking = { ...detail.tracking, trackingUrl: "javascript:alert(1)" };
  const unsafeTimestamp = { ...detail.tracking, shippedAt: "2026-07-21" };
  const getterAddress = Object.defineProperty({ ...detail.shippingAddress }, "line1", {
    enumerable: true,
    get() { throw new Error("hostile getter escaped"); },
  });
  const proxyAddress = new Proxy({ ...detail.shippingAddress }, {
    ownKeys() { throw new Error("hostile proxy escaped"); },
  });
  const badInputs: unknown[] = [
    { expectedVersion: 4, shippingAddress: unsafeAddress, tracking: detail.tracking },
    { expectedVersion: 4, shippingAddress: detail.shippingAddress, tracking: unsafeTracking },
    { expectedVersion: 4, shippingAddress: detail.shippingAddress, tracking: unsafeTimestamp },
    { expectedVersion: 4, shippingAddress: getterAddress, tracking: detail.tracking },
    { expectedVersion: 4, shippingAddress: proxyAddress, tracking: detail.tracking },
    { expectedVersion: 4, shippingAddress: { ...detail.shippingAddress, city: "İs\u0000tanbul" }, tracking: detail.tracking },
  ];
  for (const input of badInputs) {
    await assert.rejects(async () => guarded.updateShipping(ORDER_ID, input as never), {
      name: "TypeError",
      message: "order_client_invalid",
    });
  }
  const listGetter = Object.defineProperty({}, "search", { enumerable: true, get() { throw new Error("list getter escaped"); } });
  await assert.rejects(async () => guarded.listOrders(listGetter), { name: "TypeError", message: "order_client_invalid" });
  await assert.rejects(async () => guarded.listOrders({ sort: "unknown" } as never), { name: "TypeError", message: "order_client_invalid" });
  await assert.rejects(async () => guarded.transitionStatus(ORDER_ID, { expectedVersion: 4, nextStatus: "confirmed", privateAuthority: ORDER_ID } as never), { name: "TypeError", message: "order_client_invalid" });
  const paymentGetter = Object.defineProperty({ expectedVersion: 4 }, "nextPaymentStatus", { enumerable: true, get() { throw new Error("payment getter escaped"); } });
  await assert.rejects(async () => guarded.transitionPayment(ORDER_ID, paymentGetter as never), { name: "TypeError", message: "order_client_invalid" });
  await assert.rejects(async () => guarded.getOrder(new Proxy({}, {}) as never), { name: "TypeError", message: "order_client_invalid" });
  await assert.rejects(async () => guarded.getOrderNeighbors(new Proxy({}, {}) as never), { name: "TypeError", message: "order_client_invalid" });
  await assert.rejects(async () => guarded.addNote(ORDER_ID, new Proxy({}, {}) as never), { name: "TypeError", message: "order_client_invalid" });
  await assert.rejects(async () => guarded.archiveNote(ORDER_ID, new Proxy({}, {}) as never), { name: "TypeError", message: "order_client_invalid" });
  assert.equal(fetches, 0);
  assert.throws(() => createOrderApiClient(new Proxy({}, { ownKeys() { throw new Error("options proxy escaped"); } })), {
    name: "TypeError", message: "order_client_invalid",
  });
  const uuidGuarded = createOrderApiClient({ fetch: async () => { fetches += 1; return json({}); }, randomUUID() { throw new Error("uuid escaped"); } });
  await assert.rejects(async () => uuidGuarded.addNote(ORDER_ID, "Not"), { name: "TypeError", message: "order_client_invalid" });
  assert.equal(fetches, 0);
  const responseProxy = new Proxy({}, { getPrototypeOf() { throw new Error("response proxy escaped"); } });
  const responseGuarded = createOrderApiClient({
    fetch: async () => ({
      headers: new Headers({ "content-type": "application/json" }),
      status: 200,
      ok: true,
      async json() { return responseProxy; },
    }) as Response,
  });
  await assert.rejects(() => responseGuarded.getOrder(ORDER_ID), (error: unknown) => error instanceof OrderApiError && error.code === "unavailable");
  const client = await source("lib/order-ui/client.ts");
  assert.doesNotMatch(client, /localStorage|document[.]cookie|authorization|x-(?:store|tenant|principal|membership)|TenantContext|storeId|principalId|membershipId/i);
  assert.doesNotMatch(client, /https?:\/\/|\/api\/admin|supabase/i);
});

test("draft client uses exact same-origin routes strict DTOs and no private authority", async () => {
  const { createOrderApiClient } = await import("./order-ui/client.ts");
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const conversion = {
    draftId: DRAFT_ID,
    orderId: ORDER_ID,
    orderNumber: "MAN-11111111111141118111",
    draftVersion: 2,
    adjustedInventory: true,
    replayed: false,
  };
  const bodies = [
    { items: [draftListItem], nextCursor: "eyJ2IjoxfQ" },
    draftDetail,
    draftDetail,
    { ...draftDetail, version: 2 },
    { ...draftDetail, status: "archived", version: 2 },
    conversion,
  ];
  const api = createOrderApiClient({
    fetch: async (input, init) => { calls.push([input, init]); return json(bodies.shift()); },
    randomUUID: () => OPERATION_ID,
  });
  const listed = await api.listDrafts({ pageSize: 20 });
  await api.getDraft(DRAFT_ID);
  await api.createDraft(draftIntent);
  await api.updateDraft(DRAFT_ID, { ...draftIntent, expectedVersion: 1 });
  await api.archiveDraft(DRAFT_ID, { expectedVersion: 1 });
  const converted = await api.convertDraft(DRAFT_ID, { expectedVersion: 1 });
  assert.deepEqual(calls.map(([path]) => path), [
    "/api/orders/drafts?pageSize=20",
    "/api/orders/drafts/" + DRAFT_ID,
    "/api/orders/drafts",
    "/api/orders/drafts/" + DRAFT_ID,
    "/api/orders/drafts/" + DRAFT_ID + "/archive",
    "/api/orders/drafts/" + DRAFT_ID + "/convert",
  ]);
  assert.equal(calls[0]?.[1]?.method, "GET");
  assert.equal(calls[0]?.[1]?.cache, "no-store");
  assert.equal(calls.every(([, init]) => init?.credentials === "same-origin"), true);
  assert.equal(calls.slice(2).every(([, init]) => init?.method === "POST"), true);
  assert.equal(calls.slice(2).every(([, init]) => new Headers(init?.headers).get("idempotency-key") === OPERATION_ID), true);
  assert.doesNotMatch(JSON.stringify(calls.map(([, init]) => init?.body)), /storeId|tenantId|membershipId|planId|database|providerSecret/i);
  assert.equal(Object.isFrozen(listed.items[0]), true);
  assert.equal(Object.isFrozen(converted), true);

  let fetches = 0;
  const guarded = createOrderApiClient({
    fetch: async () => { fetches += 1; return json({}); },
    randomUUID: () => OPERATION_ID,
  });
  assert.throws(() => guarded.createDraft({ ...draftIntent, storeId: ORDER_ID } as never), {
    name: "TypeError", message: "order_client_invalid",
  });
  assert.throws(() => guarded.createDraft({ ...draftIntent, expectedVersion: 1 }), {
    name: "TypeError", message: "order_client_invalid",
  });
  assert.throws(() => guarded.updateDraft(DRAFT_ID, draftIntent), {
    name: "TypeError", message: "order_client_invalid",
  });
  assert.equal(fetches, 0);
});

test("manual order Save retries the identical operation after a lost response and preserves legacy APIs", async () => {
  const { createOrderApiClient, OrderApiError } = await import("./order-ui/client.ts");
  const calls: Array<[RequestInfo | URL, RequestInit | undefined]> = [];
  const conversion = { draftId: DRAFT_ID, draftVersion: 2, orderId: ORDER_ID, orderNumber: "HMN-1001", adjustedInventory: true, replayed: true };
  let generated = 0;
  const api = createOrderApiClient({ randomUUID: () => { generated++; return OPERATION_ID; }, fetch: async (url, init) => {
    calls.push([url, init]);
    if (calls.length === 1) throw new Error("response lost after native conversion");
    if (init?.method === "GET") return json({ items: [] });
    return json(conversion);
  } });
  await assert.rejects(api.applyDraft(draftIntent), error => error instanceof OrderApiError && error.code === "unavailable");
  assert.equal(api.draftApplyLocked(), true);
  await api.listDrafts();
  await assert.rejects(api.applyDraft({ ...draftIntent, note: "changed" }), error => error instanceof OrderApiError && error.code === "operation_mismatch");
  assert.equal(calls.length, 2);
  const replay = await api.retryDraftApply();
  assert.deepEqual(replay, conversion);
  assert.equal(generated, 1);
  assert.equal(calls[0]?.[0], "/api/orders/drafts");
  assert.equal(calls[2]?.[0], calls[0]?.[0]);
  assert.equal(calls[2]?.[1]?.body, calls[0]?.[1]?.body);
  assert.equal(new Headers(calls[2]?.[1]?.headers).get("idempotency-key"), OPERATION_ID);
  assert.equal(JSON.parse(String(calls[0]?.[1]?.body)).apply, true);
  assert.equal(api.draftApplyLocked(), false);
});

test("manual order editor resolves a lost Save response and disables another Save before navigation finishes", async () => {
  const { createOrderApiClient } = await import("./order-ui/client.ts");
  const hooks = createHookRuntime();
  const postBodies: string[] = [], paths: string[] = [];
  const api = createOrderApiClient({ randomUUID: () => OPERATION_ID, fetch: async (_url, init) => {
    if (init?.method === "GET") return json(draftDetail);
    postBodies.push(String(init?.body));
    if (postBodies.length === 1) throw new Error("lost reply");
    return json({ draftId: DRAFT_ID, draftVersion: 3, orderId: ORDER_ID, orderNumber: "HMN-1001", adjustedInventory: true, replayed: true });
  } });
  const compiled = await compileOrderModule("components/orders/OrderDraftEditor.tsx", { react: hooks.runtime, orderApi: api, replace: path => paths.push(path) });
  const Editor = compiled.exports.OrderDraftEditor as (props: Record<string, unknown>) => ReactNode;
  const render = () => Editor({ draftId: DRAFT_ID, canManage: true });
  const elements = (node: ReactNode) => { const result: React.ReactElement<Record<string, unknown>>[] = []; visitElements(node, item => result.push(item)); return result; };
  let node = await hooks.flush(render);
  const form = elements(node).find(element => element.type === "form")!;
  (form.props.onSubmit as (event: { preventDefault(): void }) => void)({ preventDefault() {} });
  for (let pass = 0; pass < 30 && !api.draftApplyLocked(); pass++) { await new Promise(resolve => setTimeout(resolve, 1)); node = await hooks.flush(render); }
  node = await hooks.flush(render);
  assert.equal(postBodies.length, 1);
  assert.ok(elements(node).some(element => element.type === "fieldset" && element.props.disabled === true));
  const recover = elements(node).find(element => element.type === "button" && element.props.children === "Kaydı doğrula")!;
  assert.ok(recover);
  (recover.props.onClick as () => void)();
  for (let pass = 0; pass < 30 && paths.length === 0; pass++) { await new Promise(resolve => setTimeout(resolve, 1)); node = await hooks.flush(render); }
  node = await hooks.flush(render);
  assert.deepEqual(postBodies, [postBodies[0], postBodies[0]]);
  assert.deepEqual(paths, [`/orders/${ORDER_ID}`]);
  assert.equal(elements(node).some(element => element.type === "button" && element.props.children === "Kaydet"), false);
  const completedForm = elements(node).find(element => element.type === "form")!;
  (completedForm.props.onSubmit as (event: { preventDefault(): void }) => void)({ preventDefault() {} });
  await hooks.flush(render);
  assert.equal(postBodies.length, 2);
});

test("manual order reload keeps a tenant-scoped opaque fence and replays the same canonical body", async () => {
  const { createOrderApiClient, OrderApiError } = await import("./order-ui/client.ts");
  const values = new Map<string, string>();
  const storage = { getItem: (key: string) => values.get(key) ?? null, setItem: (key: string, value: string) => { values.set(key, value); }, removeItem: (key: string) => { values.delete(key); } };
  const calls: RequestInit[] = [];
  let first = true;
  const fetcher = async (_url: RequestInfo | URL, init?: RequestInit) => {
    calls.push(init!);
    if (first) { first = false; throw new Error("commit reply lost"); }
    return json({ draftId: DRAFT_ID, draftVersion: 2, orderId: ORDER_ID, orderNumber: "HMN-1001", adjustedInventory: true, replayed: true });
  };
  const original = createOrderApiClient({ fetch: fetcher, randomUUID: () => OPERATION_ID, durableScope: "atlas", storage });
  await assert.rejects(original.applyDraft(draftIntent), error => error instanceof OrderApiError && error.code === "unavailable");
  assert.equal(values.size, 1);
  assert.doesNotMatch([...values.values()].join(""), /Ada|Lovelace|example|recipient|lineId|customer|note|shipping/i);
  const reloaded = createOrderApiClient({ fetch: fetcher, randomUUID: () => { throw new Error("must retain the key"); }, durableScope: "atlas", storage });
  assert.equal(reloaded.draftApplyLocked(), true);
  assert.equal(reloaded.draftApplyNeedsInput(), true);
  await assert.rejects(reloaded.applyDraft({ ...draftIntent, note: "new order" }), error => error instanceof OrderApiError && error.code === "operation_mismatch");
  assert.equal(calls.length, 1);
  const sameInput = { ...draftIntent, lines: draftIntent.lines.map(line => ({ ...line, lineId: EVENT_ID })) };
  await reloaded.applyDraft(sameInput);
  assert.equal(calls.length, 2);
  assert.equal(calls[0]!.body, calls[1]!.body);
  assert.equal(new Headers(calls[1]!.headers).get("idempotency-key"), OPERATION_ID);
  assert.equal(values.size, 0);
  const anotherTenant = createOrderApiClient({ fetch: fetcher, randomUUID: () => OPERATION_ID, durableScope: "other", storage });
  assert.equal(anotherTenant.draftApplyLocked(), false);
});

test("manual order storage failures fail closed before a durable write and preserve an unreadable fence", async () => {
  const { createOrderApiClient, OrderApiError } = await import("./order-ui/client.ts");
  for (const failure of ["read", "write"] as const) {
    let fetches = 0, removals = 0;
    const api = createOrderApiClient({ durableScope: "atlas", randomUUID: () => OPERATION_ID, storage: {
      getItem() { if (failure === "read") throw new Error("disabled"); return null; },
      setItem() { throw new Error("quota"); }, removeItem() { removals++; },
    }, fetch: async () => { fetches++; return json({}); } });
    await assert.rejects(api.applyDraft(draftIntent), error => error instanceof OrderApiError && error.code === "unavailable");
    assert.equal(fetches, 0);
    assert.equal(api.draftApplyLocked(), true);
    assert.equal(removals, 0);
  }
});

test("order list renders a controlled loading state without records", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, renderProps("loading")));
  assert.match(html, /role="status"/);
  assert.match(html, /Siparişler yükleniyor/);
  assert.doesNotMatch(html, /Sipariş kapsamı yükleniyor/u);
  assert.doesNotMatch(html, /HMK-1042/);
  assert.match(html, /<button class="exportButton"[^>]*disabled=""[^>]*aria-label="CSV Dışa Aktar"/u);
});

test("order list renders a truthful empty state without fake rows", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, renderProps("loaded", [])));
  assert.match(html, /Henüz sipariş bulunmuyor/);
  assert.doesNotMatch(html, /HMK-|Ada Lovelace|14[.]990/);
});

test("order list renders a controlled retryable error state", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, renderProps("error", [])));
  assert.match(html, /role="alert"/);
  assert.match(html, /Siparişler yüklenemedi/);
  assert.match(html, />Tekrar dene</);
});

test("order list renders the dense desktop order table from real DTOs", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, renderProps("loaded")));
  assert.match(html, /aria-label="Sipariş listesi"/);
  assert.match(html, /HMK-1042/);
  assert.match(html, /Ada Lovelace/);
  assert.match(html, /Onaylandı/);
  assert.match(html, /Başarılı/);
  assert.match(html, new RegExp(`/orders/${ORDER_ID}`));
  assert.match(html, /Sipariş detayını aç/);
});

test("order list exposes search, status, sort, and cursor pagination controls", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, { ...renderProps("loaded"), nextCursor: "cursor_2" }));
  assert.match(html, /Sipariş ara/);
  assert.match(html, /Tüm durumlar/);
  assert.match(html, /En yeni/);
  assert.match(html, /Daha fazla sipariş yükle/);
  const { exports } = await compileOrderModule("components/orders/OrderListConsole.tsx");
  const requestOrderListPage = exports.requestOrderListPage as (
    api: { listOrders(input: unknown): Promise<unknown> },
    input: unknown,
  ) => Promise<{ items: readonly OrderListItem[]; nextCursor?: string }>;
  const mergeOrderListPage = exports.mergeOrderListPage as (
    current: readonly OrderListItem[],
    result: { items: readonly OrderListItem[] },
    append: boolean,
  ) => readonly OrderListItem[];
  const requests: unknown[] = [];
  const listApi = {
    async listOrders(input: unknown) { requests.push(input); return { items: [item], nextCursor: "cursor_2" }; },
  };
  const result = await requestOrderListPage(listApi, { cursor: "cursor_1", status: "confirmed", search: "Ada", sort: "highest" });
  assert.deepEqual(requests, [{ pageSize: 20, cursor: "cursor_1", status: "confirmed", search: "Ada", sort: "highest" }]);
  assert.equal(result.nextCursor, "cursor_2");
  const older = Object.freeze({ ...item, id: ITEM_ID, orderNumber: "HMK-1041", totalCents: 20_000, createdAt: "2026-07-20T09:30:00.000Z" });
  const merged = mergeOrderListPage([older], result, true);
  assert.deepEqual(merged.map(({ orderNumber }) => orderNumber), ["HMK-1041", "HMK-1042"]);
  assert.deepEqual(merged.map(({ orderNumber }) => orderNumber), ["HMK-1041", "HMK-1042"], "server page order is retained without a local re-sort");
  assert.equal("sortOrderListItems" in exports, false);
  const hookRuntime = createHookRuntime();
  const statefulCalls: unknown[] = [];
  const pages = [
    { items: [item], nextCursor: "cursor_1" },
    { items: [older], nextCursor: "cursor_2" },
    { items: [older, item] },
  ];
  const stateful = await compileOrderModule("components/orders/OrderListConsole.tsx", {
    react: hookRuntime.runtime,
    orderApi: {
      async listOrders(input: unknown) {
        statefulCalls.push(input);
        const page = pages.shift();
        assert.ok(page);
        return page;
      },
    },
  });
  const Console = stateful.exports.OrderListConsole as () => ReactNode;
  let consoleView = await hookRuntime.flush(Console) as React.ReactElement<Record<string, unknown>>;
  assert.deepEqual((consoleView.props.items as OrderListItem[]).map(({ orderNumber }) => orderNumber), ["HMK-1042"]);
  (consoleView.props.onLoadMore as () => void)();
  consoleView = await hookRuntime.flush(Console) as React.ReactElement<Record<string, unknown>>;
  assert.deepEqual((consoleView.props.items as OrderListItem[]).map(({ orderNumber }) => orderNumber), ["HMK-1042", "HMK-1041"]);
  (consoleView.props.onSortChange as (value: string) => void)("lowest");
  consoleView = await hookRuntime.flush(Console) as React.ReactElement<Record<string, unknown>>;
  assert.deepEqual(statefulCalls, [
    { pageSize: 20, sort: "newest" },
    { pageSize: 20, cursor: "cursor_1", sort: "newest" },
    { pageSize: 20, sort: "lowest" },
  ]);
  assert.deepEqual((consoleView.props.items as OrderListItem[]).map(({ orderNumber }) => orderNumber), ["HMK-1041", "HMK-1042"], "sort refetch replaces accumulated pages and retains server order");
  assert.equal(consoleView.props.sort, "lowest");
  assert.equal(Object.isFrozen(merged), true);
});

test("order list filters only loaded real DTOs by date, payment, and derived fulfillment", async () => {
  const { exports } = await compileOrderModule("components/orders/OrderListConsole.tsx");
  assert.equal(typeof exports.filterOrderListItems, "function");
  const filterOrderListItems = exports.filterOrderListItems as (
    items: readonly OrderListItem[],
    filters: Readonly<{ dateRange: string; payment: string; fulfillment: string }>,
    now: Date,
  ) => readonly OrderListItem[];
  const shipped = Object.freeze({
    ...item,
    id: ITEM_ID,
    orderNumber: "HMK-1041",
    status: "shipped" as const,
    paymentStatus: "processing" as const,
    createdAt: "2026-07-15T08:00:00.000Z",
  });
  const oldRefund = Object.freeze({
    ...item,
    id: EVENT_ID,
    orderNumber: "HMK-0999",
    status: "refunded" as const,
    paymentStatus: "refunded" as const,
    createdAt: "2026-06-01T08:00:00.000Z",
  });
  const orders = Object.freeze([item, shipped, oldRefund]);
  const now = new Date("2026-07-21T12:00:00.000Z");

  assert.deepEqual(
    filterOrderListItems(orders, { dateRange: "last7", payment: "all", fulfillment: "all" }, now).map(({ orderNumber }) => orderNumber),
    ["HMK-1042", "HMK-1041"],
  );
  assert.deepEqual(
    filterOrderListItems(orders, { dateRange: "all", payment: "processing", fulfillment: "shipped" }, now).map(({ orderNumber }) => orderNumber),
    ["HMK-1041"],
  );
  assert.deepEqual(
    filterOrderListItems(orders, { dateRange: "all", payment: "refunded", fulfillment: "not_applicable" }, now).map(({ orderNumber }) => orderNumber),
    ["HMK-0999"],
  );
  assert.equal(Object.isFrozen(filterOrderListItems(orders, { dateRange: "all", payment: "all", fulfillment: "all" }, now)), true);
});

test("order list CSV export serializes filtered DTO facts and escapes spreadsheet fields", async () => {
  const { exports } = await compileOrderModule("components/orders/OrderListConsole.tsx");
  assert.equal(typeof exports.serializeOrderListCsv, "function");
  const serializeOrderListCsv = exports.serializeOrderListCsv as (items: readonly OrderListItem[]) => string;
  const csv = serializeOrderListCsv([Object.freeze({
    ...item,
    customerName: "Ada, \"Analist\"",
    customerEmail: "ada@example.com",
    source: "quick_link" as const,
  })]);

  assert.match(csv, /^\uFEFFSipariş No,Tarih,Müşteri,E-posta,Durum,Ödeme,Teslimat,Kanal,Ürün Adedi,Toplam,Para Birimi\r\n/u);
  assert.match(csv, /"Ada, ""Analist"""/u);
  assert.match(csv, /Hızlı sipariş/u);
  assert.match(csv, /Hazırlama bekliyor/u);
  assert.doesNotMatch(csv, /storeId|tenantId|membershipId|principalId/u);

  const untrustedCsv = serializeOrderListCsv([Object.freeze({
    ...item,
    customerName: "=HYPERLINK(\"https://example.invalid\")",
  })]);
  assert.match(untrustedCsv, /'=HYPERLINK/u);
});

test("order list renders usable local filters, column visibility, and truthful loaded-scope export", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, {
    ...renderProps("loaded"),
    nextCursor: "cursor_2",
    loadedCount: 7,
  }));

  assert.match(html, /Tarih aralığı/u);
  assert.match(html, /Son 7 gün/u);
  assert.match(html, /Ödeme durumu/u);
  assert.match(html, /Teslimat durumu/u);
  assert.match(html, /Sütunlar/u);
  assert.match(html, /Kanal sütununu göster/u);
  assert.match(html, /CSV Dışa Aktar/u);
  assert.doesNotMatch(html, /Filtreler yüklenen/u);
  assert.doesNotMatch(html, /Teslimat filtresi sipariş durumundan türetilir/u);
  assert.doesNotMatch(html, /Toplu durum|Seçilileri güncelle/u);
});

test("order list keeps cursor pagination usable when local filters have no loaded-page match", async () => {
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, {
    ...renderProps("loaded", []),
    loadedCount: 20,
    nextCursor: "cursor_2",
  }));

  assert.match(html, /Filtrelerle eşleşen sipariş yok/u);
  assert.match(html, /Daha fazla sipariş yükle/u);
});

test("order console switches table and mobile cards at 1024/1025 with reachable mobile controls", async () => {
  const css = await source("components/orders/order-list.module.css");
  const list = await source("components/orders/OrderListConsole.tsx");
  assert.match(css, /[.]columnPicker\s+label\s*\{[^}]*min-height:\s*44px/s);
  const Presentation = await compilePresentation("components/orders/OrderListConsole.tsx", "OrderListPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, renderProps("loaded")));
  assert.match(list, /styles[.]desktopTable/); assert.match(list, /styles[.]mobileCards/);
  assert.match(html, new RegExp(`<a class="orderLink" href="/orders/${ORDER_ID}">HMK-1042</a>`));
  assert.match(css, /@media \(max-width: 1024px\)[\s\S]*?[.]desktopTable\s*\{\s*display:\s*none/);
  assert.match(css, /@media \(min-width: 1025px\)[\s\S]*?[.]mobileCards\s*\{\s*display:\s*none/);
  assert.match(css, /[.]detailLink\s*\{[^}]*min-width:\s*44px[^}]*min-height:\s*44px/s);
  assert.match(css, /@media \(max-width: 640px\)[\s\S]*?[.]cardOrderIdentity [.]orderLink\s*\{\s*min-height:\s*44px/);
});

test("order detail renders immutable facts and keeps shipping and metadata fields in focused dialogs", async () => {
  const common={detail,state:"loaded",error:"",notice:"",busy:"",capabilities:{fulfill:true,manage:true,payment:true,shipping:true,note:true},onRetry(){},onStatusChange(){},onPaymentChange(){},onShippingSubmit(){},onNoteSubmit(){},onNoteArchive(){}};
  const Presentation=await compilePresentation("components/orders/OrderDetailConsole.tsx","OrderDetailPresentation");
  const html=renderToStaticMarkup(createElement(Presentation,common));
  for(const text of [/Keten Gömlek/,/Kiremit \/ M/,/Sipariş onaylandı/,/Hediye paketiyle gönderin/,/Daire 4/,/Online mağaza/,/mailto:ada@example[.]com/,/tel:[+]905551112233/]) assert.match(html,text);
  assert.doesNotMatch(html,/<dialog[^>]*open|name="recipientName"|name="shippedAt"/);
  const Shipping=await compilePresentation("components/orders/OrderDetailConsole.tsx","OrderDetailPresentation","shipping");
  const shipping=renderToStaticMarkup(createElement(Shipping,common));
  assert.match(shipping,/Adres devamı/); assert.match(shipping,/value="Daire 4"/);
  assert.match(shipping,/Takip bağlantısı/); assert.match(shipping,/value="https:\/\/track[.]example\/YK123"/);
  assert.match(shipping,/Gönderim zamanı/); assert.match(shipping,/<input[^>]*type="datetime-local"[^>]*name="shippedAt"/);
  const expectedLocal=new Date(new Date(NOW).getTime()-new Date(NOW).getTimezoneOffset()*60_000).toISOString().slice(0,16);
  assert.ok(shipping.includes(`value="${expectedLocal}"`));
  const Metadata=await compilePresentation("components/orders/OrderDetailConsole.tsx","OrderDetailPresentation","metadata");
  const metadata=renderToStaticMarkup(createElement(Metadata,common));
  assert.match(metadata,/Son güncelleme/); assert.match(metadata,/Kayıt sürümü/);
});

test("notification failure leaves a valid order detail visible", async () => {
  const hooks = createHookRuntime();
  const { exports } = await compileOrderModule("components/orders/OrderDetailConsole.tsx", {
    react: hooks.runtime,
    orderApi: {
      async getOrder() { return detail; },
      async getOrderNeighbors() { return {}; },
      async getOrderNotifications() { throw new Error("isolated_notification_failure"); },
    },
  });
  const Console = exports.OrderDetailConsole as (props: Record<string, unknown>) => ReactNode;
  const view = await hooks.flush(() => Console({ orderId: ORDER_ID, capabilities: {} }));
  const html = renderToStaticMarkup(view);
  assert.match(html, /HMK-1042/);
  assert.match(html, /Keten Gömlek/);
  assert.doesNotMatch(html, /isolated_notification_failure|Sipariş yüklenemedi/);
});

test("order detail shows shopper, card and courier notes separately", async () => {
  const Presentation = await compilePresentation("components/orders/OrderDetailConsole.tsx", "OrderDetailPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, {
    detail: {
      ...detail,
      customerNote: "Kapıda arayın.\nBahçe girişini kullanın.",
      floristDelivery: {
        date: "2026-11-24", start: "13:00", end: "16:00",
        recipientPhone: "+905551112233", cardMessage: "İyi ki doğdun!", hideSender: true,
        courierNote: "Resepsiyona bırakın.",
      },
    },
    state: "loaded", error: "", notice: "", busy: "",
    capabilities: { fulfill: false, manage: false, payment: false, shipping: false, note: false },
  }));
  assert.match(html, /Müşterinin sipariş notu/);
  assert.match(html, /Kapıda arayın\.\nBahçe girişini kullanın\./u);
  assert.match(html, /Dahili notlar/);
  assert.match(html, /24 Kasım 2026 Salı(?:<\/time>)?, 13:00–16:00/);
  assert.match(html, /Hediye kartı mesajı/);
  assert.match(html, /Gönderen gizli/);
  assert.match(html, /Kurye notu/);
  assert.match(html, /href="tel:\+905551112233"/);
});

test("order detail shows quiet Turkish notification history and retries only failed deliveries", async () => {
  const Presentation = await compilePresentation("components/orders/OrderDetailConsole.tsx", "OrderDetailPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, {
    detail,
    notifications: [delivery, { ...delivery, id: EVENT_ID, status: "delivered", canRetry: false }],
    state: "loaded",
    error: "",
    notice: "",
    busy: "",
    notificationBusy: "",
    capabilities: { fulfill: true, manage: true, payment: true, shipping: true, note: true },
    onRetry() {}, onNotificationRetry() {}, onStatusChange() {}, onPaymentChange() {}, onShippingSubmit() {}, onNoteSubmit() {}, onNoteArchive() {},
  }));
  assert.match(html, /Bildirimler/);
  assert.match(html, /Sipariş alındı/);
  assert.match(html, /ada•••@example[.]com/);
  assert.match(html, /Gönderilemedi/);
  assert.match(html, /Teslim edildi/);
  assert.equal((html.match(/Tekrar dene/g) ?? []).length, 1);
  assert.doesNotMatch(html, /provider|queue|outbox|Resend/i);
});

test("order detail exposes deterministic previous/next navigation in a responsive workspace", async () => {
  const Presentation = await compilePresentation("components/orders/OrderDetailConsole.tsx", "OrderDetailPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, {
    detail,
    neighbors: {
      previous: { id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc", orderNumber: "HMK-1043" },
      next: { id: "dddddddd-dddd-4ddd-8ddd-dddddddddddd", orderNumber: "HMK-1041" },
    },
    state: "loaded",
    error: "",
    notice: "",
    busy: "",
    capabilities: { fulfill: true, manage: true, payment: true, shipping: true, note: true },
    onRetry() {}, onStatusChange() {}, onPaymentChange() {}, onShippingSubmit() {}, onNoteSubmit() {}, onNoteArchive() {},
  }));
  assert.match(html, /aria-label="Siparişler arasında gezinme"/);
  assert.match(html, /href="\/orders\/cccccccc-cccc-4ccc-8ccc-cccccccccccc"/);
  assert.match(html, /Önceki/);
  assert.match(html, /href="\/orders\/dddddddd-dddd-4ddd-8ddd-dddddddddddd"/);
  assert.match(html, /Sonraki/);
  assert.match(html, /class="workspace"/);
  assert.match(html, /class="rail"/);

  const css = await source("components/orders/order-detail.module.css");
  assert.match(css, /[.]workspace\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)\s+288px/s);
  assert.match(css, /@media \(max-width: 1024px\)[\s\S]*?[.]workspace\s*\{[^}]*grid-template-columns:\s*minmax\(0,\s*1fr\)/s);
  assert.match(css, /@media \(max-width: 700px\)[\s\S]*?[.]rail\s*\{[^}]*display:\s*block/s);
});

test("order detail treats neighbor navigation as non-blocking auxiliary data", async () => {
  const component = await source("components/orders/OrderDetailConsole.tsx");
  assert.match(component, /orderApi[.]getOrderNeighbors\(orderId\)[.]catch\(\(\)\s*=>\s*undefined\)/);
  assert.match(component, /Promise[.]all\(/);
  assert.match(component, /setNeighbors\(adjacent\)/);
});

test("order detail offers only authorized SQL 023 status and payment transitions", async () => {
  const { exports } = await compileOrderModule("components/orders/OrderDetailConsole.tsx");
  const Presentation = exports.OrderDetailPresentation as ComponentType<Record<string, unknown>>;
  const statusOptions = exports.getAuthorizedOrderStatusOptions as (
    current: string,
    capabilities: { fulfill: boolean; manage: boolean },
  ) => readonly string[];
  const paymentOptions = exports.getAuthorizedOrderPaymentOptions as (current: string, allowed: boolean) => readonly string[];
  const selected: string[] = [];
  const common = {
    detail, state: "loaded", error: "", notice: "", busy: "",
    onRetry() {},
    onStatusChange(value: string) { selected.push(`status:${value}`); },
    onPaymentChange(value: string) { selected.push(`payment:${value}`); },
    onShippingSubmit() {}, onNoteSubmit() {}, onNoteArchive() {},
  };
  const values = (html: string, label: string) => {
    const select = html.match(new RegExp(`<select aria-label="${label}"[\\s\\S]*?<\\/select>`))?.[0] ?? "";
    return [...select.matchAll(/<option value="([^"]+)"/g)].map((match) => match[1]);
  };
  const orderCases = [
    ["pending", { fulfill: true, manage: false }, ["pending", "confirmed"]],
    ["pending", { fulfill: false, manage: true }, ["pending", "cancelled"]],
    ["confirmed", { fulfill: true, manage: true }, ["confirmed", "preparing", "cancelled"]],
    ["preparing", { fulfill: true, manage: true }, ["preparing", "shipped", "cancelled"]],
    ["shipped", { fulfill: true, manage: false }, ["shipped", "delivered"]],
    ["delivered", { fulfill: true, manage: false }, []],
    ["delivered", { fulfill: false, manage: true }, ["delivered", "refunded"]],
    ["cancelled", { fulfill: true, manage: true }, []],
    ["refunded", { fulfill: true, manage: true }, []],
  ] as const;
  for (const [status, capability, expected] of orderCases) {
    assert.deepEqual(statusOptions(status, capability), expected);
    const Status = await compilePresentation("components/orders/OrderDetailConsole.tsx", "OrderDetailPresentation", "status");
    const props = { ...common, detail: Object.freeze({ ...detail, status }), capabilities: { ...capability, payment: false, shipping: false, note: false } };
    const html = renderToStaticMarkup(createElement(Status, props));
    assert.deepEqual(values(html, "Sipariş durumunu güncelle"), expected.slice(1));
    const resting = renderToStaticMarkup(createElement(Presentation, props));
    assert.doesNotMatch(resting, /<select aria-label="Sipariş durumunu güncelle"/);
    if (expected.length === 0) assert.doesNotMatch(resting, />Sipariş durumu</);
  }
  const paymentCases = [
    ["pending", ["pending", "processing", "failed"]],
    ["processing", ["processing", "completed", "failed"]],
    ["failed", ["failed", "processing"]],
    ["completed", ["completed", "refunded"]],
    ["refunded", []],
  ] as const;
  for (const [paymentStatus, expected] of paymentCases) {
    assert.deepEqual(paymentOptions(paymentStatus, true), expected);
    const Payment = await compilePresentation("components/orders/OrderDetailConsole.tsx", "OrderDetailPresentation", "payment");
    const props = { ...common, detail: Object.freeze({ ...detail, paymentStatus }), capabilities: { fulfill: false, manage: false, payment: true, shipping: false, note: false } };
    const html = renderToStaticMarkup(createElement(Payment, props));
    assert.deepEqual(values(html, "Ödeme durumunu güncelle"), expected.slice(1));
    const resting = renderToStaticMarkup(createElement(Presentation, props));
    assert.doesNotMatch(resting, /<select aria-label="Ödeme durumunu güncelle"/);
    if (expected.length === 0) assert.doesNotMatch(resting, />Durumu güncelle /);
  }
  assert.deepEqual(paymentOptions("pending", false), []);
  const interactionHooks=createHookRuntime();
  const interactive=await compileOrderModule("components/orders/OrderDetailConsole.tsx",{react:interactionHooks.runtime});
  const Interactive=interactive.exports.OrderDetailPresentation as (props:Record<string,unknown>)=>ReactNode;
  const editorProps={...common,capabilities:{fulfill:true,manage:false,payment:true,shipping:true,note:true}};
  const find=(tree:ReactNode,predicate:(element:React.ReactElement<Record<string,unknown>>)=>boolean)=>{
    let match:React.ReactElement<Record<string,unknown>>|undefined;
    visitElements(tree,element=>{if(predicate(element))match=element;});
    assert.ok(match);return match;
  };
  const text=(element:React.ReactElement<Record<string,unknown>>)=>React.Children.toArray(element.props.children as ReactNode).filter(value=>typeof value==='string').join('').trim();
  let tree=await interactionHooks.flush(()=>Interactive(editorProps));
  assert.equal(selected.length,0);
  const openStatus=find(tree,element=>element.type==='button'&&text(element)==='Sipariş durumu');
  (openStatus.props.onClick as ()=>void)();
  tree=await interactionHooks.flush(()=>Interactive(editorProps));
  const statusSelect=find(tree,element=>element.props['aria-label']==='Sipariş durumunu güncelle');
  (statusSelect.props.onChange as (event:unknown)=>void)({target:{value:'preparing'}});
  tree=await interactionHooks.flush(()=>Interactive(editorProps));
  assert.equal(selected.length,0,'selection alone does not mutate the order');
  const statusForm=find(tree,element=>element.type==='form'&&Boolean(element.props.id));
  (statusForm.props.onSubmit as (event:unknown)=>void)({preventDefault(){}});
  const statusDialog=find(tree,element=>element.props.title==='Sipariş durumunu güncelle'&&element.props.open===true);
  (statusDialog.props.onClose as ()=>void)();
  tree=await interactionHooks.flush(()=>Interactive(editorProps));
  const openPayment=find(tree,element=>element.type==='button'&&text(element)==='Durumu güncelle');
  (openPayment.props.onClick as ()=>void)();
  tree=await interactionHooks.flush(()=>Interactive(editorProps));
  const paymentSelect=find(tree,element=>element.props['aria-label']==='Ödeme durumunu güncelle');
  (paymentSelect.props.onChange as (event:unknown)=>void)({target:{value:'refunded'}});
  tree=await interactionHooks.flush(()=>Interactive(editorProps));
  const paymentForm=find(tree,element=>element.type==='form'&&Boolean(element.props.id));
  (paymentForm.props.onSubmit as (event:unknown)=>void)({preventDefault(){}});
  assert.deepEqual(selected,['status:preparing','payment:refunded']);
  const executeOrderMutation = exports.executeOrderMutation as (
    operation: () => Promise<unknown>,
    reload: (conflict: boolean) => Promise<unknown>,
  ) => Promise<{ state: string }>;
  const calls: string[] = [];
  const outcome = await executeOrderMutation(
    async () => { calls.push("transition"); },
    async (conflict) => { calls.push(`reload:${conflict}`); },
  );
  assert.deepEqual(calls, ["transition", "reload:false"]);
  assert.equal(outcome.state, "success");
  const detailPage = await source("app/(panel)/orders/[orderId]/page.tsx");
  assert.match(detailPage, /manage:\s*isMerchantActionAllowed\(role,\s*"orders[.]manage"\)/);
});

test("order detail wires shipping and note add/archive controls to safe mutations", async () => {
  const { exports } = await compileOrderModule("components/orders/OrderDetailConsole.tsx");
  const buildOrderShippingUpdate = exports.buildOrderShippingUpdate as (order: OrderDetail, data: FormData) => unknown;
  const data = new FormData();
  for (const [name, value] of Object.entries({
    recipientName: "Ada Lovelace", line1: "Örnek Sokak 1", line2: "Daire 4", district: "Kadıköy",
    city: "İstanbul", postalCode: "34710", country: "tr", carrier: "Yurtiçi Kargo", trackingNumber: "YK123",
    trackingUrl: "https://track.example/YK123", shippedAt: NOW,
  })) data.set(name, value);
  assert.deepEqual(buildOrderShippingUpdate(detail, data), {
    expectedVersion: 4,
    shippingAddress: {
      recipientName: "Ada Lovelace", line1: "Örnek Sokak 1", line2: "Daire 4", district: "Kadıköy",
      city: "İstanbul", postalCode: "34710", country: "TR",
    },
    tracking: {
      carrier: "Yurtiçi Kargo", trackingNumber: "YK123", trackingUrl: "https://track.example/YK123", shippedAt: NOW,
    },
  });
  const component = await source("components/orders/OrderDetailConsole.tsx");
  assert.match(component, /orderApi[.]updateShipping\(orderId/);
  assert.match(component, /orderApi[.]addNote\(orderId/);
  assert.match(component, /orderApi[.]archiveNote\(orderId/);
});

test("order detail reloads durable state after an optimistic version conflict", async () => {
  const { exports, OrderApiError } = await compileOrderModule("components/orders/OrderDetailConsole.tsx");
  const executeOrderMutation = exports.executeOrderMutation as (
    operation: () => Promise<unknown>,
    reload: (conflict: boolean) => Promise<unknown>,
  ) => Promise<{ state: string }>;
  const resetNoteFormAfterSuccess = exports.resetNoteFormAfterSuccess as (
    outcome: { state: string },
    form: { reset(): void },
  ) => void;
  const reloads: boolean[] = [];
  const conflict = await executeOrderMutation(
    async () => { throw new OrderApiError("version_conflict"); },
    async (value) => { reloads.push(value); },
  );
  assert.equal(conflict.state, "conflict");
  assert.deepEqual(reloads, [true]);
  let resets = 0;
  resetNoteFormAfterSuccess(conflict, { reset() { resets += 1; } });
  resetNoteFormAfterSuccess({ state: "error" }, { reset() { resets += 1; } });
  assert.equal(resets, 0);
  resetNoteFormAfterSuccess({ state: "success" }, { reset() { resets += 1; } });
  assert.equal(resets, 1);
});

test("order detail hides every mutation control when server-projected capabilities deny it", async () => {
  const Presentation = await compilePresentation("components/orders/OrderDetailConsole.tsx", "OrderDetailPresentation");
  const html = renderToStaticMarkup(createElement(Presentation, {
    detail,
    state: "loaded",
    error: "",
    notice: "",
    busy: "",
    capabilities: { fulfill: false, manage: false, payment: false, shipping: false, note: false },
    onRetry() {}, onStatusChange() {}, onPaymentChange() {}, onShippingSubmit() {}, onNoteSubmit() {}, onNoteArchive() {},
  }));
  assert.doesNotMatch(html, /Sipariş durumunu güncelle|Ödeme durumunu güncelle|Kargo bilgilerini kaydet|Not ekle|Notu arşivle/);
  assert.match(html, /Keten Gömlek/);
});

test("order print route projects immutable order snapshots without panel authority", async () => {
  const view = await source("components/orders/OrderPrintView.tsx");
  const page = await source("app/orders/[orderId]/print/page.tsx");
  assert.match(view, /export function OrderPrintView/);
  assert.match(view, /orderApi[.]getOrder\(orderId\)/);
  assert.match(view, /Sipariş #\{order[.]orderNumber\}/);
  assert.match(view, /window[.]print\(\)/);
  assert.match(view, /function OrderSnapshotTable/);
  assert.match(page, /requireServerPanelAccess\(\)/);
  assert.match(page, /<OrderPrintView orderId=\{orderId\} \/>/);
  assert.doesNotMatch(
    view,
    /tenantId|storeId|principalId|membershipId|planId|__Host-celebix_panel|document[.]cookie|localStorage|sessionStorage/i,
  );
});

test("order print clears the previously loaded snapshot while a new route is loading", async () => {
  const orderB = Object.freeze({ ...detail, id: ITEM_ID, orderNumber: "HMK-1043", customerName: "Grace Hopper" });
  let selectedOrderId = ORDER_ID;
  let resolveOrderB: ((value: OrderDetail) => void) | undefined;
  const hookRuntime = createHookRuntime();
  const { exports } = await compileOrderModule("components/orders/OrderPrintView.tsx", {
    react: hookRuntime.runtime,
    orderApi: {
      async getOrder(id: string) {
        if (id === ORDER_ID) return detail;
        return new Promise<OrderDetail>((resolve) => { resolveOrderB = resolve; });
      },
    },
  });
  const View = exports.OrderPrintView as (props: { orderId: string }) => ReactNode;
  const Console = () => View({ orderId: selectedOrderId });
  let view = await hookRuntime.flush(Console);
  assert.match(renderToStaticMarkup(view), /HMK-1042/);

  selectedOrderId = ITEM_ID;
  view = await hookRuntime.flush(Console, true);
  assert.doesNotMatch(renderToStaticMarkup(view), /HMK-1042|Ada Lovelace/);
  assert.match(renderToStaticMarkup(view), /Sipariş hazırlanıyor/);

  resolveOrderB?.(orderB);
  view = await hookRuntime.flush(Console);
  const html = renderToStaticMarkup(view);
  assert.match(html, /HMK-1043|Grace Hopper/);
  assert.doesNotMatch(html, /tenantId|storeId|principalId|membershipId|planId|__Host-celebix_panel/i);
});

test("print uses the current profile contact and historic delivery/billing addresses", async () => {
  const hooks = createHookRuntime();
  const loaded = { ...detail, currentCustomer: { id: ORDER_ID, name: "Corrected printed customer", email: null, phone: "+905552190222", archived: true }, billingAddress: { ...detail.shippingAddress, recipientName: "Historic invoice recipient" } };
  const { exports } = await compileOrderModule("components/orders/OrderPrintView.tsx", { react: hooks.runtime, orderApi: { getOrder: async () => loaded } });
  const View = exports.OrderPrintView as (props: { orderId: string }) => ReactNode;
  const markup = renderToStaticMarkup(await hooks.flush(() => View({ orderId: ORDER_ID })));
  assert.match(markup, /Corrected printed customer/);
  assert.match(markup, /905552190222/);
  assert.match(markup, /Historic invoice recipient/);
  assert.doesNotMatch(markup, /ada@example.com/);
});

test("orders navigation exposes every genuine child with exact activation and safe route titles", async () => {
  const navigation = await import("./panel-ui/navigation.ts");
  const orders = navigation.PANEL_NAVIGATION.find(({ key }) => key === "orders");
  assert.deepEqual(orders?.children?.map(({ label, href }) => [label, href]), [
    ["Tüm Siparişler", "/orders"],
    ["Manuel satış", "/orders/quick-links"],
    ["Ödeme bağlantıları", "/orders/payment-links"],
    ["Terk Edilen Sepetler", "/orders/abandoned-carts"],
  ]);
  assert.equal(navigation.isPanelNavigationPathActive("/orders", "/orders"), true);
  assert.equal(navigation.isPanelNavigationPathActive(`/orders/${ORDER_ID}`, "/orders"), true);
  for (const unsafe of ["/orders-evil", "/orders%2Fevil", "/orders?x=1", "/orders#x", "/orders//evil"]) {
    assert.equal(navigation.isPanelNavigationPathActive(unsafe, "/orders"), false);
  }
  assert.equal(navigation.getPanelRoutePresentation("/orders").title, "Siparişler");
  assert.equal(navigation.getPanelRoutePresentation("/orders/drafts").title, "Manuel satış");
  assert.equal(navigation.getPanelRoutePresentation("/orders/drafts/new").title, "Manuel satış");
  assert.equal(navigation.getPanelRoutePresentation(`/orders/drafts/${DRAFT_ID}`).title, "Geçmiş manuel satış");
  assert.equal(navigation.getPanelRoutePresentation("/orders/quick-links").title, "Manuel satış");
  assert.equal(navigation.getPanelRoutePresentation("/orders/abandoned-carts").title, "Terk Edilen Sepetler");
  assert.equal(navigation.getPanelRoutePresentation(`/orders/${ORDER_ID}`).title, "Sipariş ayrıntısı");
});

test("legacy manual draft routes redirect creation and preserve a read-only historic detail", async () => {
  const list = await source("components/orders/OrderDraftListConsole.tsx");
  const editor = await source("components/orders/OrderDraftEditor.tsx");
  const styles = await source("components/orders/order-drafts.module.css");
  const listPage = await source("app/(panel)/orders/drafts/page.tsx");
  const newPage = await source("app/(panel)/orders/drafts/new/page.tsx");
  const detailPage = await source("app/(panel)/orders/drafts/[draftId]/page.tsx");
  const orderList = await source("components/orders/OrderListConsole.tsx");
  const combined = [list, editor, listPage, newPage, detailPage].join("\n");

  assert.match(list, /orderApi[.]listDrafts/);
  assert.match(list, /href=\{`\/orders\/drafts\/\$\{draft[.]id\}`\}/);
  assert.match(editor, /loadCatalogVariantChoices/);
  assert.match(editor, /customerApi[.]list/);
  assert.match(editor, /orderApi[.]applyDraft/);
  assert.match(editor, /orderApi[.]archiveDraft/);
  assert.doesNotMatch(editor, /orderApi[.]convertDraft|Siparişe dönüştür/);
  assert.match(editor, /router[.]replace\(`\/orders\/\$\{result[.]orderId\}`\)/);
  assert.match(editor, /expectedVersion/);
  assert.match(listPage, /redirect\("\/orders\/quick-links"\)/);
  assert.match(newPage, /redirect\("\/orders\/quick-links"\)/);
  assert.match(detailPage, /canManage=\{false\} legacyReadOnly/);
  assert.match(editor, /props[.]legacyReadOnly && draft[.]status === "converted"/);
  assert.match(orderList, /href="\/orders\/quick-links"/);
  assert.match(styles, /position:\s*sticky/);
  assert.match(styles, /@media\s*\(max-width:\s*1024px\)/);
  assert.match(styles, /@media\s*\(max-width:\s*640px\)/);
  assert.doesNotMatch(combined, /storeId|tenantId|principalId|membershipId|planId|authorization|document[.]cookie|localStorage|sessionStorage/i);
});

test("dashboard and order pages expose only durable order facts without private authority or fake routes", async () => {
  const dashboardModel = await import("./panel-ui/dashboard-model.ts");
  const { readyAuthority } = await import("./panel-ui/authority-slice.ts");
  const dashboard = await source("components/dashboard/PanelDashboardHomeView.tsx");
  const model = await source("lib/panel-ui/dashboard-model.ts");
  const listPage = await source("app/(panel)/orders/page.tsx");
  const detailPage = await source("app/(panel)/orders/[orderId]/page.tsx");
  const combined = [dashboard, model, listPage, detailPage].join("\n");
  const catalogSummary = Object.freeze({
    totalProducts: 4, activeProducts: 3, draftProducts: 1, productLimit: 10, activeVariants: 6,
    outOfStockVariants: 2, productsWithoutMedia: 1, activeMedia: 7,
  });
  const orderSummary = Object.freeze({
    totalOrders: 9, pendingOrders: 2, fulfilledOrders: 5, revenueCents: 48_500, currency: "TRY", asOf: NOW,
  });
  const requests: string[] = [];
  const [catalogResult, orderResult] = await dashboardModel.loadMerchantDashboardSummaries(
    { async getDashboardSummary() { requests.push("catalog"); return catalogSummary; } },
    { async getDashboardSummary() { requests.push("orders"); return orderSummary; } },
  );
  assert.deepEqual(requests.sort(), ["catalog", "orders"]);
  assert.equal(catalogResult.status, "fulfilled");
  assert.equal(orderResult.status, "fulfilled");
  const chrome = Object.freeze({
    storeSlug: "atlas-store", membershipLabel: "Mağaza sahibi", planCode: "free_starter", planVersion: 3,
    entitlementStatus: "active" as const, storefrontHostname: "atlas-store.celebix.site", locale: "tr-TR",
    analyticsAvailable: false,
  });
  const view = dashboardModel.createMerchantDashboardViewModel(
    chrome,
    readyAuthority(catalogSummary, NOW),
    readyAuthority(orderSummary, NOW),
  );
  const Presentation = await compileDashboardPresentation(dashboardModel);
  const html = renderToStaticMarkup(createElement(Presentation, { dashboard: view, onRefresh() {}, state: "loaded", ordersState: "loaded" }));
  assert.match(html, /2 sipariş işlem bekliyor/);
  assert.match(html, /href="\/orders"/);
  assert.doesNotMatch(html, /48[,.]500|Doğrulanmış gelir/);
  assert.match(model, /loadMerchantDashboardSummaries/);
  assert.match(model, /totalOrders/);
  assert.match(model, /pendingOrders/);
  assert.match(model, /fulfilledOrders/);
  assert.match(model, /revenueCents/);
  assert.match(model, /unsupportedAuthority\(\s*"analytics"/);
  assert.match(model, /unsupportedAuthority\(\s*"customers"/);
  assert.match(model, /unsupportedAuthority\(\s*"carts"/);
  assert.match(listPage, /OrderListConsole/);
  assert.match(detailPage, /OrderDetailConsole/);
  assert.doesNotMatch(combined, /TenantContext[^\n]*(?:prop|client)|storeId|principalId|membershipId|\/api\/admin/i);
});

test("focus refresh preserves a loaded order table while a changed query hides prior rows", async () => {
  const priorWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
  const priorDocument = Object.getOwnPropertyDescriptor(globalThis, "document");
  const target = new EventTarget();
  Object.defineProperty(globalThis, "window", { configurable: true, value: target });
  Object.defineProperty(globalThis, "document", { configurable: true, value: { querySelector: () => null } });
  try {
    const hooks = createHookRuntime();
    const requests: { resolve: (page: { items: readonly OrderListItem[] }) => void; reject: (error: Error) => void }[] = [];
    const compiled = await compileOrderModule("components/orders/OrderListConsole.tsx", {
      react: hooks.runtime,
      orderApi: { listOrders: () => new Promise((resolve, reject) => requests.push({ resolve, reject })) },
    });
    const Console = compiled.exports.OrderListConsole as () => ReactNode;
    const paint = () => hooks.flush(Console) as Promise<React.ReactElement<Record<string, unknown>>>;
    assert.equal((await paint()).props.state, "loading");
    requests[0]!.resolve({ items: [item] });
    let view = await paint();
    assert.equal(view.props.state, "loaded");
    target.dispatchEvent(new Event("focus"));
    view = await paint();
    assert.equal(requests.length, 2);
    assert.equal(view.props.state, "loaded", "background refresh must not replace existing rows with a skeleton");
    assert.deepEqual(view.props.items, [item]);
    requests[1]!.resolve({ items: [item] });
    view = await paint();
    const restored = new Event("pageshow");
    Object.defineProperty(restored, "persisted", { value: true });
    target.dispatchEvent(restored);
    view = await paint();
    assert.equal(view.props.state, "loading", "history cache restoration must revalidate authority before showing private rows");
    requests[2]!.resolve({ items: [item] });
    view = await paint();
    (view.props.onSortChange as (sort: string) => void)("lowest");
    view = await paint();
    assert.equal(view.props.state, "loading", "a different server query must not expose old rows");
    requests[3]!.resolve({ items: [] });
    view = await paint();
    assert.equal(view.props.state, "loaded");
    assert.deepEqual(view.props.items, []);
    target.dispatchEvent(new Event("focus"));
    requests[4]!.reject(new Error("request failed"));
    view = await paint();
    assert.equal(view.props.state, "error", "refresh failure keeps the existing fail-closed error behavior");
  } finally {
    for (const [key, descriptor] of [["window", priorWindow], ["document", priorDocument]] as const) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  }
});
