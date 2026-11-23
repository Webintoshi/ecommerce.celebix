import type { FloristCheckoutSelection } from "../storefront/florist-checkout.ts";

export const ORDER_STATUSES = Object.freeze([
  "pending", "confirmed", "preparing", "shipped", "delivered", "cancelled", "refunded",
] as const);
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const ORDER_PAYMENT_STATUSES = Object.freeze([
  "pending", "processing", "completed", "failed", "refunded",
] as const);
export type OrderPaymentStatus = (typeof ORDER_PAYMENT_STATUSES)[number];

export const ORDER_SOURCES = Object.freeze(["storefront", "quick_link", "marketplace", "manual_import", "manual", "in_store"] as const);
export type OrderSource = (typeof ORDER_SOURCES)[number];

export const ORDER_SALES_CHANNEL_FILTERS = Object.freeze(["manual", "social", "storefront", "quick_link", "marketplace", "manual_import"] as const);
export type OrderSalesChannelFilter = (typeof ORDER_SALES_CHANNEL_FILTERS)[number];
export const ORDER_SOCIAL_PLATFORMS = Object.freeze(["instagram", "facebook", "x", "pinterest", "tiktok", "whatsapp", "other"] as const);
export type OrderSalesFilters = Readonly<{ salesChannel?: OrderSalesChannelFilter; socialPlatform?: OrderSocialPlatform }>;

export const ORDER_EMAIL_EVENT_TYPES = Object.freeze([
  "order_received", "payment_completed", "order_shipped", "order_delivered",
  "order_cancelled", "refund_completed", "merchant_new_order",
] as const);
export type OrderEmailEventType = (typeof ORDER_EMAIL_EVENT_TYPES)[number];

export const ORDER_EMAIL_DELIVERY_STATUSES = Object.freeze([
  "pending", "leased", "accepted", "delivered", "delayed", "failed",
  "bounced", "complained", "suppressed",
] as const);
export type OrderEmailDeliveryStatus = (typeof ORDER_EMAIL_DELIVERY_STATUSES)[number];
export type OrderEmailRecipientKind = "customer" | "merchant";

export interface OrderEmailDeliverySummary {
  readonly id: string;
  readonly eventType: OrderEmailEventType;
  readonly recipientKind: OrderEmailRecipientKind;
  readonly recipientMask: string;
  readonly status: OrderEmailDeliveryStatus;
  readonly occurredAt: string;
  readonly canRetry: boolean;
}

export const ORDER_DRAFT_STATUSES = Object.freeze(["draft", "converted", "archived"] as const);
export type OrderDraftStatus = (typeof ORDER_DRAFT_STATUSES)[number];

export const ORDER_SORTS = Object.freeze(["newest", "oldest", "highest", "lowest"] as const);
export type OrderSort = (typeof ORDER_SORTS)[number];

export interface OrderAddress {
  readonly recipientName: string;
  readonly line1: string;
  readonly line2?: string;
  readonly district?: string;
  readonly city: string;
  readonly postalCode?: string;
  readonly country: string;
}

export interface OrderTracking {
  readonly carrier: string;
  readonly trackingNumber: string;
  readonly trackingUrl?: string;
  readonly shippedAt?: string;
}

export interface OrderItem {
  readonly id: string;
  readonly position: number;
  readonly productName: string;
  readonly imageUrl?: string | null;
  readonly variantName?: string;
  readonly sku?: string;
  readonly unitPriceCents: number;
  readonly quantity: number;
  readonly discountCents: number;
  readonly lineTotalCents: number;
}

export interface OrderEvent {
  readonly id: string;
  readonly type: string;
  readonly message: string;
  readonly createdAt: string;
}

export interface OrderNote {
  readonly id: string;
  readonly body: string;
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface OrderListItem {
  readonly customerId?: string | null;
  readonly currentCustomer?: Readonly<OrderCurrentCustomer> | null;
  readonly salesChannel?: "manual" | "social" | null;
  readonly socialPlatform?: OrderSocialPlatform | null;
  readonly socialReference?: string | null;
  readonly fulfillmentMethod?: "pickup" | "shipping" | null;
  readonly id: string;
  readonly orderNumber: string;
  readonly source: OrderSource;
  readonly customerName: string | null;
  readonly customerEmail: string | null;
  readonly currency: string;
  readonly totalCents: number;
  readonly status: OrderStatus;
  readonly paymentStatus: OrderPaymentStatus;
  readonly itemCount: number;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

export interface OrderDetail extends OrderListItem {
  readonly billingAddress?: Readonly<OrderAddress> | null;
  readonly inStorePaymentMethod?: "card" | "cash" | "bank_transfer" | null;
  readonly archive?: Readonly<{ archived: boolean; changedAt: string }>;
  readonly customerPhone?: string;
  readonly customerNote?: string;
  readonly floristDelivery?: FloristCheckoutSelection;
  readonly subtotalCents: number;
  readonly shippingCents: number;
  readonly discountCents: number;
  readonly shippingAddress: Readonly<OrderAddress> | null;
  readonly tracking?: Readonly<OrderTracking>;
  readonly items: readonly OrderItem[];
  readonly events: readonly OrderEvent[];
  readonly notes: readonly OrderNote[];
}

export type OrderSocialPlatform = (typeof ORDER_SOCIAL_PLATFORMS)[number];
export interface OrderCurrentCustomer {
  readonly id: string;
  readonly name: string;
  readonly email: string | null;
  readonly phone: string | null;
  readonly archived: boolean;
}
export interface OrderListItemV2 extends OrderListItem {
  readonly customerId: string | null;
  readonly currentCustomer: Readonly<OrderCurrentCustomer> | null;
  readonly salesChannel: "manual" | "social" | null;
  readonly socialPlatform: OrderSocialPlatform | null;
  readonly socialReference: string | null;
  readonly fulfillmentMethod: "pickup" | "shipping" | null;
}
export type OrderDetailV2 = OrderDetail & OrderListItemV2 & {
  readonly billingAddress: Readonly<OrderAddress> | null;
};

export interface OrderNeighbor {
  readonly id: string;
  readonly orderNumber: string;
}

export interface OrderNeighbors {
  readonly previous?: Readonly<OrderNeighbor>;
  readonly next?: Readonly<OrderNeighbor>;
}

export interface OrderDashboardSummary {
  readonly totalOrders: number;
  readonly pendingOrders: number;
  readonly fulfilledOrders: number;
  readonly revenueCents: number;
  readonly currency: string;
  readonly asOf: string;
}

export interface OrderDraftLine {
  readonly lineId: string;
  readonly position: number;
  readonly productId: string;
  readonly variantId: string;
  readonly productName: string;
  readonly variantName?: string;
  readonly sku?: string;
  readonly unitPriceCents: number;
  readonly quantity: number;
  readonly discountCents: number;
  readonly lineTotalCents: number;
}

export interface OrderDraftListItem {
  readonly id: string;
  readonly draftNumber: string;
  readonly status: OrderDraftStatus;
  readonly customerName: string;
  readonly customerEmail: string;
  readonly currency: "TRY";
  readonly totalCents: number;
  readonly lineCount: number;
  readonly adjustInventory: boolean;
  readonly convertedOrderId?: string;
  readonly convertedOrderNumber?: string;
  readonly createdAt: string;
  readonly updatedAt: string;
  readonly version: number;
}

export interface OrderDraftDetail extends OrderDraftListItem {
  readonly customerId?: string;
  readonly customerPhone?: string;
  readonly subtotalCents: number;
  readonly shippingCents: number;
  readonly discountCents: number;
  readonly shippingAddress: Readonly<OrderAddress>;
  readonly billingAddress: Readonly<OrderAddress>;
  readonly note?: string;
  readonly lines: readonly OrderDraftLine[];
}

export interface OrderDraftSaveLineIntent {
  readonly lineId: string;
  readonly productId: string;
  readonly variantId: string;
  readonly quantity: number;
  readonly discountCents: number;
}

export interface OrderDraftSaveIntent {
  readonly customerId?: string;
  readonly customerName: string;
  readonly customerEmail: string;
  readonly customerPhone?: string;
  readonly currency: "TRY";
  readonly shippingCents: number;
  readonly discountCents: number;
  readonly shippingAddress: Readonly<OrderAddress>;
  readonly billingAddress: Readonly<OrderAddress>;
  readonly note?: string;
  readonly adjustInventory: boolean;
  readonly lines: readonly OrderDraftSaveLineIntent[];
  readonly expectedVersion?: number;
}

export interface OrderDraftConversionResult {
  readonly draftId: string;
  readonly orderId: string;
  readonly orderNumber: string;
  readonly draftVersion: number;
  readonly adjustedInventory: boolean;
  readonly replayed: boolean;
}
