import assert from "node:assert/strict";
test('archive metadata round trips while old detail remains compatible', () => {
  const old = detail();
  assert.deepEqual(parseOrderDetail(old),old);
  const archived = {...old, archive:{archived:true,changedAt:'2026-09-09T12:00:00.000Z'}};
  assert.deepEqual(parseOrderDetail(archived),archived);
  assert.throws(()=>parseOrderDetail({...old,archive:{archived:'true',changedAt:'2026-09-09T12:00:00.000Z'}}));
});
// Regression: persisted PostgreSQL UUIDs are not necessarily RFC-versioned IDs.
const legacyRecordIds = [
  "42a0cbea-a3da-e403-8c64-37ec56bcaedc",
  "af7fb97c-bcb3-7d86-ec85-fd4f0c49d91f",
  "97df041f-b7a2-b551-7458-0cf0694045d6",
];
for (const legacyId of legacyRecordIds) {
  test(`legacy event identity survives detail unchanged: ${legacyId}`, () => {
    const value = detail(); value.events[0].id = legacyId;
    assert.deepEqual(parseOrderDetail(value), value);
  });
  test(`legacy delivery identity survives notifications unchanged: ${legacyId}`, () => {
    const value = { id: legacyId, eventType: "order_received", recipientKind: "customer", recipientMask: "•••", status: "pending", occurredAt: "2026-09-02T17:32:43.805Z", canRetry: false };
    assert.deepEqual(parseOrderEmailDeliverySummary(value), value);
  });
}
import test from "node:test";

import {
  ORDER_DRAFT_STATUSES,
  ORDER_PAYMENT_STATUSES,
  ORDER_EMAIL_DELIVERY_STATUSES,
  ORDER_EMAIL_EVENT_TYPES,
  ORDER_SOURCES,
  ORDER_STATUSES,
  ORDER_SORTS,
  parseOrderDraftConversionResult,
  parseOrderDraftDetail,
  parseOrderDraftListItem,
  parseOrderDraftSaveIntent,
  parseOrderDashboardSummary,
  parseOrderDetail,
  parseOrderEmailDeliverySummary,
  parseOrderListItem,
  parseOrderNeighbors,
} from "./index.ts";

const ORDER_ID = "11111111-1111-4111-8111-111111111111";
const ITEM_ID = "22222222-2222-4222-8222-222222222222";
const EVENT_ID = "33333333-3333-4333-8333-333333333333";
const NOTE_ID = "44444444-4444-4444-8444-444444444444";
const PREVIOUS_ORDER_ID = "55555555-5555-4555-8555-555555555555";
const NEXT_ORDER_ID = "66666666-6666-4666-8666-666666666666";
const CREATED_AT = "2026-07-21T08:00:00.000Z";
const UPDATED_AT = "2026-07-21T09:00:00.000Z";
const DRAFT_ID = "77777777-7777-4777-8777-777777777777";
const LINE_ID = "88888888-8888-4888-8888-888888888888";
const PRODUCT_ID = "99999999-9999-4999-8999-999999999999";
const VARIANT_ID = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const CUSTOMER_ID = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const DELIVERY_ID = "cccccccc-cccc-4ccc-8ccc-cccccccccccc";

function listItem(overrides: Record<string, unknown> = {}) {
  return {
    id: ORDER_ID,
    orderNumber: "HMN-1001",
    source: "storefront",
    customerName: "Ada Lovelace",
    customerEmail: "ada@example.com",
    currency: "TRY",
    totalCents: 12_500,
    status: "confirmed",
    paymentStatus: "completed",
    itemCount: 1,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    version: 2,
    ...overrides,
  };
}

test('only in-store orders accept anonymous customer and no delivery address', () => {
  const anonymous = detail({source:'in_store',customerName:null,customerEmail:null,shippingAddress:null,shippingCents:0,subtotalCents:13000});
  assert.equal(parseOrderDetail(anonymous).customerEmail,null);
  assert.equal(parseOrderDetail(anonymous).shippingAddress,null);
  for(const source of ['storefront','quick_link','manual']) {
    assert.throws(()=>parseOrderDetail({...anonymous,source}));
  }
});

function detail(overrides: Record<string, unknown> = {}) {
  return {
    ...listItem(),
    customerPhone: "+905551112233",
    subtotalCents: 12_000,
    shippingCents: 1_000,
    discountCents: 500,
    shippingAddress: {
      recipientName: "Ada Lovelace",
      line1: "Ada Sokak 1",
      line2: "Kat 2",
      district: "Kadikoy",
      city: "Istanbul",
      postalCode: "34710",
      country: "TR",
    },
    tracking: {
      carrier: "HemenKargo",
      trackingNumber: "HMN-TRACK-1001",
      trackingUrl: "https://tracking.example.com/HMN-TRACK-1001",
      shippedAt: UPDATED_AT,
    },
    items: [{
      id: ITEM_ID,
      position: 0,
      productName: "Atlas Mug",
      variantName: "Black",
      sku: "ATLAS-MUG-BLK",
      unitPriceCents: 12_000,
      quantity: 1,
      discountCents: 500,
      lineTotalCents: 11_500,
    }],
    events: [{
      id: EVENT_ID,
      type: "status_changed",
      message: "Order confirmed",
      createdAt: UPDATED_AT,
    }],
    notes: [{
      id: NOTE_ID,
      body: "Pack with care",
      createdAt: UPDATED_AT,
      updatedAt: UPDATED_AT,
    }],
    ...overrides,
  };
}

test("customer checkout notes and florist details stay separate from staff notes", () => {
  const customerNote = "Kapıda arayın.\nBahçe girişini kullanın.";
  const floristDelivery = { date: "2026-11-24", start: "13:00", end: "16:00", cardMessage: "İyi ki doğdun!\nSeni seviyoruz." };
  const value = detail({ customerNote, floristDelivery });
  const parsed = parseOrderDetail(value);
  assert.equal(parsed.customerNote, customerNote);
  assert.deepEqual(parsed.floristDelivery, floristDelivery);
  assert.deepEqual(parsed.notes, value.notes);
  assert.equal(Object.isFrozen(parsed.floristDelivery), true);
  assert.throws(() => parseOrderDetail({ ...value, customerNote: "" }));
  assert.throws(() => parseOrderDetail({ ...value, customerNote: "Kapıda\u0000arayın." }));
  assert.throws(() => parseOrderDetail({ ...value, floristDelivery: { ...floristDelivery, end: "12:00" } }));
});

test("order item images preserve frozen historical money and optional missing-image compatibility", () => {
  const old = detail();
  assert.equal(Object.hasOwn(parseOrderDetail(old).items[0]!, "imageUrl"), false);
  for (const imageUrl of ["https://media.example.test/stores/atlas/product.jpg", null]) {
    const value = { ...old, items: [{ ...old.items[0]!, imageUrl }] };
    const parsed = parseOrderDetail(value);
    assert.deepEqual(parsed, value);
    assert.equal(Object.isFrozen(parsed.items[0]), true);
    assert.equal(parsed.items[0]!.unitPriceCents, 12_000);
    assert.equal(parsed.items[0]!.lineTotalCents, 11_500);
  }
});

test("order item images reject malformed or unsafe media URLs", () => {
  const old = detail();
  for (const imageUrl of [undefined, "", 1, "javascript:alert(1)", "//media.example.test/product.jpg", "http://media.example.test/product.jpg", "https://user:secret@media.example.test/product.jpg", "https://media.example.test/product.jpg#private", " https://media.example.test/product.jpg"]) {
    assert.throws(() => parseOrderDetail({ ...old, items: [{ ...old.items[0]!, imageUrl }] }), /order_contract_invalid/);
  }
});

function draftListItem(overrides: Record<string, unknown> = {}) {
  return {
    id: DRAFT_ID,
    draftNumber: "TSL-777777777777",
    status: "draft",
    customerName: "Ada Lovelace",
    customerEmail: "ada@example.com",
    currency: "TRY",
    totalCents: 23_500,
    lineCount: 1,
    adjustInventory: true,
    createdAt: CREATED_AT,
    updatedAt: UPDATED_AT,
    version: 2,
    ...overrides,
  };
}

function draftDetail(overrides: Record<string, unknown> = {}) {
  return {
    ...draftListItem(),
    customerId: CUSTOMER_ID,
    customerPhone: "+905551112233",
    subtotalCents: 23_000,
    shippingCents: 1_000,
    discountCents: 500,
    shippingAddress: {
      recipientName: "Ada Lovelace",
      line1: "Ada Sokak 1",
      district: "Kadikoy",
      city: "Istanbul",
      postalCode: "34710",
      country: "TR",
    },
    billingAddress: {
      recipientName: "Ada Lovelace",
      line1: "Ada Sokak 1",
      line2: "Kat 2",
      district: "Kadikoy",
      city: "Istanbul",
      postalCode: "34710",
      country: "TR",
    },
    note: "Hediye paketi",
    lines: [{
      lineId: LINE_ID,
      position: 0,
      productId: PRODUCT_ID,
      variantId: VARIANT_ID,
      productName: "Atlas Kolye",
      variantName: "Altın",
      sku: "ATL-KOL-ALT",
      unitPriceCents: 12_000,
      quantity: 2,
      discountCents: 1_000,
      lineTotalCents: 23_000,
    }],
    ...overrides,
  };
}

function draftSaveIntent(overrides: Record<string, unknown> = {}) {
  return {
    customerId: CUSTOMER_ID,
    customerName: "Ada Lovelace",
    customerEmail: "ada@example.com",
    customerPhone: "+905551112233",
    currency: "TRY",
    shippingCents: 1_000,
    discountCents: 500,
    shippingAddress: draftDetail().shippingAddress,
    billingAddress: draftDetail().billingAddress,
    note: "Hediye paketi",
    adjustInventory: true,
    lines: [{
      lineId: LINE_ID,
      productId: PRODUCT_ID,
      variantId: VARIANT_ID,
      quantity: 2,
      discountCents: 1_000,
    }],
    expectedVersion: 2,
    ...overrides,
  };
}

test("parses a valid order list item", () => {
  assert.deepEqual(parseOrderListItem(listItem()), listItem());
});

test("parses a valid order detail", () => {
  assert.deepEqual(parseOrderDetail(detail()), detail());
});

test("POS detail accepts persisted card cash bank transfer or unknown payment metadata", () => {
  const pos = detail({ source: "in_store" });
  for (const inStorePaymentMethod of ["card", "cash", "bank_transfer", null]) {
    const value = { ...pos, inStorePaymentMethod };
    assert.deepEqual(parseOrderDetail(value), value);
  }
  assert.equal(Object.hasOwn(parseOrderDetail(pos), "inStorePaymentMethod"), false);
  for (const inStorePaymentMethod of ["manual", "", undefined, 0]) {
    assert.throws(() => parseOrderDetail({ ...pos, inStorePaymentMethod }), /order_contract_invalid/);
  }
  for (const source of ["storefront", "quick_link", "manual"]) {
    assert.throws(() => parseOrderDetail(detail({ source, inStorePaymentMethod: "card" })), /order_contract_invalid/);
    assert.throws(() => parseOrderDetail(detail({ source, inStorePaymentMethod: null })), /order_contract_invalid/);
  }
});

test("parses valid nested order items, events, and notes", () => {
  const parsed = parseOrderDetail(detail());
  assert.deepEqual(parsed.items, detail().items);
  assert.deepEqual(parsed.events, detail().events);
  assert.deepEqual(parsed.notes, detail().notes);
});

test("deeply freezes every parsed order value", () => {
  const list = parseOrderListItem(listItem());
  const parsed = parseOrderDetail(detail());
  const summary = parseOrderDashboardSummary({
    totalOrders: 7,
    pendingOrders: 2,
    fulfilledOrders: 3,
    revenueCents: 12_500,
    currency: "TRY",
    asOf: UPDATED_AT,
  });
  for (const value of [
    list,
    parsed,
    parsed.shippingAddress,
    parsed.tracking!,
    parsed.items,
    parsed.items[0],
    parsed.events,
    parsed.events[0],
    parsed.notes,
    parsed.notes[0],
    summary,
    ORDER_STATUSES,
    ORDER_PAYMENT_STATUSES,
    ORDER_SOURCES,
    ORDER_SORTS,
  ]) {
    assert.equal(Object.isFrozen(value), true);
  }
  assert.deepEqual(ORDER_SORTS, ["newest", "oldest", "highest", "lowest"]);
});

test("rejects unknown order keys", () => {
  assert.throws(() => parseOrderListItem(listItem({ unexpected: true })), /order_contract_invalid/);
});

test("rejects invalid order statuses", () => {
  assert.throws(() => parseOrderListItem(listItem({ status: "unknown" })), /order_contract_invalid/);
  assert.throws(() => parseOrderListItem(listItem({ paymentStatus: "unknown" })), /order_contract_invalid/);
});

test("rejects invalid currencies", () => {
  assert.throws(() => parseOrderListItem(listItem({ currency: "try" })), /order_contract_invalid/);
});

test("rejects negative and unsafe order money", () => {
  assert.throws(() => parseOrderListItem(listItem({ totalCents: -1 })), /order_contract_invalid/);
  assert.throws(() => parseOrderDetail(detail({ subtotalCents: Number.MAX_SAFE_INTEGER + 1 })), /order_contract_invalid/);
});

test("rejects invalid order timestamps", () => {
  const microsecond = listItem({
    createdAt: "2026-07-21T08:00:00.000900Z",
    updatedAt: "2026-07-21T09:00:00.000001Z",
  });
  assert.equal(parseOrderListItem(microsecond).createdAt, "2026-07-21T08:00:00.000900Z");
  assert.throws(() => parseOrderListItem(listItem({ updatedAt: "2026-07-21T09:00:00Z" })), /order_contract_invalid/);
  assert.throws(() => parseOrderListItem(listItem({ updatedAt: "2026-07-21T09:00:00.0000Z" })), /order_contract_invalid/);
});

test("rejects private authority keys", () => {
  assert.throws(() => parseOrderDetail(detail({ storeId: ORDER_ID })), /order_contract_invalid/);
});

test("parses exact deeply frozen order neighbors with either side optional", () => {
  const both = parseOrderNeighbors({
    previous: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002" },
    next: { id: NEXT_ORDER_ID, orderNumber: "HMN-1000" },
  });
  assert.deepEqual(both, {
    previous: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002" },
    next: { id: NEXT_ORDER_ID, orderNumber: "HMN-1000" },
  });
  assert.equal(Object.isFrozen(both), true);
  assert.equal(Object.isFrozen(both.previous), true);
  assert.equal(Object.isFrozen(both.next), true);
  assert.deepEqual(parseOrderNeighbors({ previous: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002" } }), {
    previous: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002" },
  });
  assert.deepEqual(parseOrderNeighbors({ next: { id: NEXT_ORDER_ID, orderNumber: "HMN-1000" } }), {
    next: { id: NEXT_ORDER_ID, orderNumber: "HMN-1000" },
  });
  assert.deepEqual(parseOrderNeighbors({}), {});
});

test("rejects malformed duplicate private and unexpected neighbor values", () => {
  assert.throws(() => parseOrderNeighbors({ previous: { id: "not-a-uuid", orderNumber: "HMN-1002" } }), /order_contract_invalid/);
  assert.throws(() => parseOrderNeighbors({ previous: { id: PREVIOUS_ORDER_ID, orderNumber: "" } }), /order_contract_invalid/);
  assert.throws(() => parseOrderNeighbors({
    previous: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002" },
    next: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002" },
  }), /order_contract_invalid/);
  assert.throws(() => parseOrderNeighbors({ storeId: ORDER_ID }), /order_contract_invalid/);
  assert.throws(() => parseOrderNeighbors({ previous: { id: PREVIOUS_ORDER_ID, orderNumber: "HMN-1002", storeId: ORDER_ID } }), /order_contract_invalid/);
  assert.throws(() => parseOrderNeighbors({ previous: null }), /order_contract_invalid/);
});

test("parses exact deeply frozen order draft projections and merchant intent", () => {
  const list = parseOrderDraftListItem(draftListItem());
  const parsed = parseOrderDraftDetail(draftDetail());
  const intent = parseOrderDraftSaveIntent(draftSaveIntent());
  const conversion = parseOrderDraftConversionResult({
    draftId: DRAFT_ID,
    orderId: ORDER_ID,
    orderNumber: "MAN-11111111111141118111",
    draftVersion: 3,
    adjustedInventory: true,
    replayed: false,
  });

  assert.deepEqual(list, draftListItem());
  assert.deepEqual(parsed, draftDetail());
  assert.deepEqual(intent, draftSaveIntent());
  assert.deepEqual(conversion, {
    draftId: DRAFT_ID,
    orderId: ORDER_ID,
    orderNumber: "MAN-11111111111141118111",
    draftVersion: 3,
    adjustedInventory: true,
    replayed: false,
  });
  for (const value of [
    ORDER_DRAFT_STATUSES,
    list,
    parsed,
    parsed.shippingAddress,
    parsed.billingAddress,
    parsed.lines,
    parsed.lines[0],
    intent,
    intent.lines,
    intent.lines[0],
    conversion,
  ]) assert.equal(Object.isFrozen(value), true);
  assert.deepEqual(ORDER_DRAFT_STATUSES, ["draft", "converted", "archived"]);
  assert.equal(ORDER_SOURCES.includes("manual"), true);
});

test("rejects order draft authority, arithmetic, lifecycle, identity, and array ambiguity", () => {
  assert.throws(() => parseOrderDraftDetail(draftDetail({ storeId: ORDER_ID })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftSaveIntent(draftSaveIntent({ tenantId: ORDER_ID })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftDetail(draftDetail({ totalCents: 23_499 })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftDetail(draftDetail({ subtotalCents: 22_999 })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftDetail(draftDetail({ currency: "USD" })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftSaveIntent(draftSaveIntent({ currency: "USD" })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftDetail(draftDetail({ status: "converted" })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftDetail(draftDetail({
    status: "converted",
    convertedOrderId: ORDER_ID,
  })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftDetail(draftDetail({ lines: [
    draftDetail().lines[0],
    { ...draftDetail().lines[0], lineId: ITEM_ID, position: 1 },
  ] })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftSaveIntent(draftSaveIntent({ lines: [
    draftSaveIntent().lines[0],
    { ...draftSaveIntent().lines[0], lineId: ITEM_ID },
  ] })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftSaveIntent(draftSaveIntent({ lines: new Array(1) })), /order_contract_invalid/);
  assert.throws(() => parseOrderDraftSaveIntent(draftSaveIntent({ lines: Array.from({ length: 101 }, (_, index) => ({
    ...draftSaveIntent().lines[0],
    lineId: `${index.toString(16).padStart(8, "0")}-0000-4000-8000-000000000001`,
  })) })), /order_contract_invalid/);
});

test("requires converted order identity only for converted drafts", () => {
  const converted = parseOrderDraftDetail(draftDetail({
    status: "converted",
    convertedOrderId: ORDER_ID,
    convertedOrderNumber: "MAN-11111111111141118111",
  }));
  assert.equal(converted.convertedOrderId, ORDER_ID);
  assert.equal(converted.convertedOrderNumber, "MAN-11111111111141118111");
  assert.throws(() => parseOrderDraftDetail(draftDetail({ convertedOrderId: ORDER_ID, convertedOrderNumber: "MAN-11111111111141118111" })), /order_contract_invalid/);
});

test("parses exact frozen masked order email delivery summaries", () => {
  const value = {
    id: DELIVERY_ID,
    eventType: "order_shipped",
    recipientKind: "customer",
    recipientMask: "a•••@example.com",
    status: "delivered",
    occurredAt: UPDATED_AT,
    canRetry: false,
  };
  const parsed = parseOrderEmailDeliverySummary(value);
  assert.deepEqual(parsed, value);
  assert.equal(Object.isFrozen(parsed), true);
  assert.deepEqual(ORDER_EMAIL_EVENT_TYPES, [
    "order_received", "payment_completed", "order_shipped", "order_delivered",
    "order_cancelled", "refund_completed", "merchant_new_order",
  ]);
  assert.deepEqual(ORDER_EMAIL_DELIVERY_STATUSES, [
    "pending", "leased", "accepted", "delivered", "delayed", "failed",
    "bounced", "complained", "suppressed",
  ]);
});

test("rejects unmasked, cross-tenant, impossible, and extended email summaries", () => {
  const valid = {
    id: DELIVERY_ID,
    eventType: "order_received",
    recipientKind: "customer",
    recipientMask: "a•••@example.com",
    status: "failed",
    occurredAt: UPDATED_AT,
    canRetry: true,
  };
  assert.throws(() => parseOrderEmailDeliverySummary({ ...valid, recipientMask: "ada@example.com" }), /order_contract_invalid/);
  assert.throws(() => parseOrderEmailDeliverySummary({ ...valid, storeId: ORDER_ID }), /order_contract_invalid/);
  assert.throws(() => parseOrderEmailDeliverySummary({ ...valid, status: "delivered", canRetry: true }), /order_contract_invalid/);
  assert.throws(() => parseOrderEmailDeliverySummary({ ...valid, eventType: "order_preparing" }), /order_contract_invalid/);
});

test('POS order reader preserves two maximum CRM names joined with a space',()=>{
 const customerName='A'.repeat(100)+' '+'B'.repeat(100);
 assert.equal(parseOrderDetail(detail({source:'in_store',customerName})).customerName,customerName);
});
