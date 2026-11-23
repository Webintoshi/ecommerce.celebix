import type {
  OrderAddress,
  OrderDashboardSummary,
  OrderDraftConversionResult,
  OrderDraftDetail,
  OrderDraftListItem,
  OrderDraftSaveIntent,
  OrderDetail,
  OrderEmailDeliverySummary,
  OrderListItem,
  OrderNeighbors,
  OrderPaymentStatus,
  OrderSort,
  OrderSalesChannelFilter,
  OrderSocialPlatform,
  OrderStatus,
  OrderTracking,
  PermanentDeletionCommand,
  PermanentDeletionImpact,
  PermanentDeletionResult,
  TenantContext,
} from "@celebix/saas-contracts";

import type { PostgresPoolLike, PostgresTimeoutOptions } from "../postgres/pool.ts";

export interface OrderAuthorityInput {
  readonly tenantContext: TenantContext;
  readonly now: Date;
}

export interface ListOrdersInput extends OrderAuthorityInput {
  readonly ordersVersion?: 2;
  readonly pageSize: number;
  readonly cursor?: string;
  readonly status?: OrderStatus;
  readonly search?: string;
  readonly sort?: OrderSort;
  readonly salesChannel?: OrderSalesChannelFilter;
  readonly socialPlatform?: OrderSocialPlatform;
}

export interface GetOrderInput extends OrderAuthorityInput {
  readonly ordersVersion?: 2;
  readonly orderId: string;
  readonly inStoreVersion?: 2;
  readonly checkoutDetails?: true;
}

export interface RetryOrderEmailDeliveryInput extends GetOrderInput {
  readonly deliveryId: string;
}

export interface ListOrderDraftsInput extends OrderAuthorityInput {
  readonly pageSize: number;
  readonly cursor?: string;
}

export interface GetOrderDraftInput extends OrderAuthorityInput {
  readonly draftId: string;
}

export interface CreateOrderDraftInput extends OrderAuthorityInput {
  readonly operationId: string;
  readonly intent: Readonly<OrderDraftSaveIntent>;
}

export interface OrderDraftOperationInput extends GetOrderDraftInput {
  readonly operationId: string;
  readonly expectedVersion: number;
}

export interface UpdateOrderDraftInput extends OrderDraftOperationInput {
  readonly intent: Readonly<OrderDraftSaveIntent>;
}

export interface OrderOperationInput extends GetOrderInput {
  readonly operationId: string;
}

export interface DeleteOrderInput extends GetOrderInput, PermanentDeletionCommand {}

export interface ArchiveOrderInput extends OrderOperationInput {
  readonly reason: string;
  readonly evidenceReference: string;
}

export interface OrderArchiveEligibility {
  readonly id: string;
  readonly eligible: boolean;
  readonly archived: boolean;
  readonly blockers: readonly string[];
}

export interface OrderArchiveResult {
  readonly id: string;
  readonly archived: boolean;
  readonly operationId: string;
  readonly changedAt: string;
  readonly replayed: boolean;
}

export interface TransitionOrderStatusInput extends OrderOperationInput {
  readonly expectedVersion: number;
  readonly nextStatus: OrderStatus;
}

export interface TransitionOrderPaymentInput extends OrderOperationInput {
  readonly expectedVersion: number;
  readonly nextPaymentStatus: OrderPaymentStatus;
}

export interface UpdateOrderShippingInput extends OrderOperationInput {
  readonly expectedVersion: number;
  readonly shippingAddress: Readonly<OrderAddress>;
  readonly tracking?: Readonly<OrderTracking>;
}

export interface AddOrderNoteInput extends OrderOperationInput {
  readonly body: string;
}

export interface ArchiveOrderNoteInput extends OrderOperationInput {
  readonly noteId: string;
}

export interface OrderMutationResult {
  readonly id: string;
  readonly status: OrderStatus;
  readonly paymentStatus: OrderPaymentStatus;
  readonly version: number;
  readonly updatedAt: string;
  readonly replayed: boolean;
}

export interface ListOrdersResult {
  readonly items: readonly OrderListItem[];
  readonly nextCursor?: string;
}

export interface ListOrderDraftsResult {
  readonly items: readonly OrderDraftListItem[];
  readonly nextCursor?: string;
}

export interface OrderRepository {
  getAccess?(input: OrderAuthorityInput): Promise<Readonly<{canManageOrders:boolean}>>;
  getDeletionImpact(input: GetOrderInput): Promise<PermanentDeletionImpact>;
  deleteOrder(input: DeleteOrderInput): Promise<PermanentDeletionResult>;
  getArchiveEligibility(input: GetOrderInput): Promise<OrderArchiveEligibility>;
  listArchivedOrders(input: ListOrdersInput): Promise<ListOrdersResult>;
  archiveOrder(input: ArchiveOrderInput): Promise<OrderArchiveResult>;
  restoreOrder(input: ArchiveOrderInput): Promise<OrderArchiveResult>;
  getDashboardSummary(input: OrderAuthorityInput): Promise<OrderDashboardSummary>;
  listOrders(input: ListOrdersInput): Promise<ListOrdersResult>;
  getOrder(input: GetOrderInput): Promise<OrderDetail>;
  getOrderNeighbors(input: GetOrderInput): Promise<OrderNeighbors>;
  listEmailDeliveries(input: GetOrderInput): Promise<readonly OrderEmailDeliverySummary[]>;
  retryEmailDelivery(input: RetryOrderEmailDeliveryInput): Promise<OrderEmailDeliverySummary>;
  transitionStatus(input: TransitionOrderStatusInput): Promise<OrderMutationResult>;
  transitionPayment(input: TransitionOrderPaymentInput): Promise<OrderMutationResult>;
  updateShipping(input: UpdateOrderShippingInput): Promise<OrderMutationResult>;
  addNote(input: AddOrderNoteInput): Promise<OrderMutationResult>;
  archiveNote(input: ArchiveOrderNoteInput): Promise<OrderMutationResult>;
  listDrafts(input: ListOrderDraftsInput): Promise<ListOrderDraftsResult>;
  getDraft(input: GetOrderDraftInput): Promise<OrderDraftDetail>;
  createDraft(input: CreateOrderDraftInput): Promise<OrderDraftDetail>;
  updateDraft(input: UpdateOrderDraftInput): Promise<OrderDraftDetail>;
  archiveDraft(input: OrderDraftOperationInput): Promise<OrderDraftDetail>;
  convertDraft(input: OrderDraftOperationInput): Promise<OrderDraftConversionResult>;
  applyDraft?(input: CreateOrderDraftInput & Readonly<{draftId?:string}>): Promise<OrderDraftConversionResult>;
}

export interface OrderAuditEvent {
  readonly type: "order_commit_unknown";
}

export interface PostgresOrderRepositoryOptions {
  readonly pool: PostgresPoolLike;
  readonly role: "celebix_saas_app";
  readonly timeouts: PostgresTimeoutOptions;
  readonly generateId: (kind: "note" | "draft") => string;
  readonly audit: (event: OrderAuditEvent) => void | Promise<void>;
}
