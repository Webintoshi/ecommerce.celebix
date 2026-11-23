import {
  parseOrderDashboardSummary,
  parseOrderArchiveResult,
  parseOrderArchiveEligibility,
  parseOrderDetail,
  parseOrderDetailV2,
  parseOrderListItemV2,
  parseOrderDraftConversionResult,
  parseOrderDraftDetail,
  parseOrderDraftListItem,
  parseOrderEmailDeliverySummary,
  parseOrderDeliveryId,
  parseOrderListItem,
  parseOrderNeighbors,
  parsePermanentDeletionImpact,
  parsePermanentDeletionResult,
  type TenantContext,
} from "@celebix/saas-contracts";
import {
  OrderRepositoryError,
  type OrderErrorCode,
  type OrderMutationResult,
} from "@celebix/saas-data";

import { approvedPanelMutationOriginForStore } from "../panel-origin-authority.ts";
import type { ServerPanelAccessResult } from "../server-panel-access/access.ts";
import type { ServerOrdersRuntime } from "../server-orders/runtime.ts";
import {
  createOrderRequestAuthorityValidator,
  type OrderRequestExpectation,
} from "./request-authority.ts";
import {
  readOrderListInput,
  readOrderArchiveInput,
  readOrderDraftListInput,
  readOrderDraftMutationInput,
  readOrderDeletionInput,
  readOrderMutationInput,
  readOrderPanelSessionCookie,
  readOrderPathId,
} from "./request-input.ts";

const ORDERS_PATH = "/api/orders";
const DRAFTS_PATH = "/api/orders/drafts";
const SUMMARY_PATH = "/api/orders/summary";
const REQUEST_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

type AuthenticatedAccess = Extract<ServerPanelAccessResult, { kind: "authenticated" }>;
type Dependencies = Readonly<{
  resolveRuntime(): Promise<ServerOrdersRuntime | null>;
  now(): Date;
  requestId(): string;
}>;
type AuthorizedRequest<R extends Pick<ServerOrdersRuntime, "access"> = ServerOrdersRuntime> = Readonly<{
  runtime: R;
  tenantContext: TenantContext;
  now: Date;
}>;

const ERROR_STATUS: Readonly<Record<OrderErrorCode, number>> = Object.freeze({
  invalid_input: 400,
  unauthenticated: 401,
  membership_denied: 403,
  store_inactive: 403,
  feature_not_enabled: 403,
  order_not_found: 404,
  note_not_found: 404,
  draft_not_found: 404,
  draft_not_editable: 409,
  inventory_conflict: 409,
  catalog_conflict: 409,
  customer_conflict: 409,
  invalid_transition: 409,
  version_conflict: 409,
  operation_replayed: 409,
  operation_mismatch: 409,
  durable_authority_invalid: 409,
  invalid_confirmation: 409,
  unavailable: 503,
});

function json(value: unknown, status: number, headers?: HeadersInit): Response {
  return Response.json(value, {
    status,
    headers: {
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
      ...(headers ?? {}),
    },
  });
}

function error(code: string, status: number, headers?: HeadersInit): Response {
  return json({ code }, status, headers);
}

function repositoryError(value: unknown): Response {
  try {
    if (!(value instanceof OrderRepositoryError)) return error("unavailable", 503);
    const code = value.code;
    if (typeof code !== "string" || !Object.hasOwn(ERROR_STATUS, code)) return error("unavailable", 503);
    return error(code, ERROR_STATUS[code as OrderErrorCode]);
  } catch { return error("unavailable", 503); }
}

function privateAuthorityPresent(request: Request, allowInStoreVersion: boolean, allowOrdersVersion: boolean, allowCheckoutDetails: boolean): boolean {
  try {
    for (const [name] of request.headers) {
      if (allowInStoreVersion && name === "x-celebix-in-store-version") continue;
      if (allowOrdersVersion && name === "x-celebix-orders-version") continue;
      if (allowCheckoutDetails && name === "x-celebix-order-checkout-details") continue;
      if (
        name === "authorization" || name.startsWith("x-celebix") ||
        [
          "x-panel-session-credential", "x-store-id", "x-tenant-id", "x-principal-id",
          "x-membership-id", "x-plan-id", "x-database-role", "x-database-url",
        ].includes(name)
      ) return true;
    }
    return false;
  } catch { return true; }
}

function authorityFailure(
  decision: ReturnType<ReturnType<typeof createOrderRequestAuthorityValidator>["validate"]>,
  method: OrderRequestExpectation["method"],
): Response | null {
  if (decision === "approved") return null;
  if (decision === "method_not_allowed") return error("method_not_allowed", 405, { allow: method });
  if (decision === "origin_denied") return error("origin_denied", 403);
  return error("invalid_input", 400);
}

async function authorize<R extends Pick<ServerOrdersRuntime, "access">>(
  dependencies: Omit<Dependencies,"resolveRuntime"> & Readonly<{resolveRuntime():Promise<R|null>}>,
  request: Request,
  expectation: OrderRequestExpectation,
  allowInStoreVersion = false,
  allowOrdersVersion = false,
  allowCheckoutDetails = false,
): Promise<Response | AuthorizedRequest<R>> {
  let runtime: R | null;
  try { runtime = await dependencies.resolveRuntime(); }
  catch { return error("unavailable", 503); }
  if (runtime === null) return error("unavailable", 503);
  let decision;
  try {
    const validator = createOrderRequestAuthorityValidator({ panelOrigin: runtime.access.panelOrigin });
    decision = validator.validate(request, expectation);
  } catch { return error("unavailable", 503); }
  const denied = authorityFailure(decision, expectation.method);
  if (denied) return denied;
  if (privateAuthorityPresent(request, allowInStoreVersion, allowOrdersVersion, allowCheckoutDetails)) return error("invalid_input", 400);
  let cookie;
  try { cookie = readOrderPanelSessionCookie(request); }
  catch { return error("unauthenticated", 401); }
  if (cookie.kind !== "present") return error("unauthenticated", 401);
  let now: Date;
  let requestId: string;
  try {
    now = dependencies.now();
    requestId = dependencies.requestId();
  } catch { return error("unavailable", 503); }
  if (!(now instanceof Date) || !Number.isFinite(now.getTime()) || !REQUEST_ID.test(requestId)) {
    return error("unavailable", 503);
  }
  let access: ServerPanelAccessResult;
  try {
    access = await runtime.access.resolveCredential({
      hostname: request.headers.get("host"),
      credential: cookie.credential,
      requestId,
      now: new Date(now),
    });
  } catch { return error("unavailable", 503); }
  try {
    const kind = access.kind;
    if (kind === "unauthenticated") return error("unauthenticated", 401);
    if (kind === "unauthorized") return error("membership_denied", 403);
    if (kind !== "authenticated") return error("unavailable", 503);
    const tenantContext = (access as AuthenticatedAccess).tenantContext;
    if (
      expectation.method !== "GET" &&
      !approvedPanelMutationOriginForStore(request, runtime.access.panelOrigin, tenantContext.store.slug)
    ) return error("origin_denied", 403);
    return Object.freeze({ runtime, tenantContext, now: new Date(now) });
  } catch { return error("unavailable", 503); }
}

function isResponse(value: unknown): value is Response {
  return value instanceof Response;
}

function pathId(value: unknown): string | Response {
  return readOrderPathId(value) ?? error("invalid_input", 400);
}

function deliveryPathId(value: unknown): string | Response {
  try { return parseOrderDeliveryId(value); } catch { return error("invalid_input", 400); }
}

function ordersReaderVersion(request: Request): 1 | 2 | Response {
  const value = request.headers.get("x-celebix-orders-version");
  return value === null || value === "1" ? 1 : value === "2" ? 2 : error("invalid_input", 400);
}

function mutationResult(value: unknown): Readonly<OrderMutationResult> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) throw new TypeError("invalid");
  const parsed = value as Record<string, unknown>;
  if (Object.keys(parsed).sort().join(",") !== "id,paymentStatus,replayed,status,updatedAt,version") {
    throw new TypeError("invalid");
  }
  const projected = parseOrderListItem({
    id: parsed.id,
    orderNumber: "synthetic",
    source: "manual_import",
    customerName: "Synthetic Customer",
    customerEmail: "synthetic@example.com",
    currency: "TRY",
    totalCents: 0,
    status: parsed.status,
    paymentStatus: parsed.paymentStatus,
    itemCount: 0,
    createdAt: parsed.updatedAt,
    updatedAt: parsed.updatedAt,
    version: parsed.version,
  });
  if (typeof parsed.replayed !== "boolean") throw new TypeError("invalid");
  return Object.freeze({
    id: projected.id,
    status: projected.status,
    paymentStatus: projected.paymentStatus,
    version: projected.version,
    updatedAt: projected.updatedAt,
    replayed: parsed.replayed,
  });
}

async function execute<T>(operation: () => Promise<T>, safe: (value: T) => unknown): Promise<Response> {
  try { return json(safe(await operation()), 200); }
  catch (caught) { return repositoryError(caught); }
}

export function createOrderHttpHandlers(dependencies: Dependencies) {
  try {
    if (
      !dependencies || typeof dependencies.resolveRuntime !== "function" ||
      typeof dependencies.now !== "function" || typeof dependencies.requestId !== "function"
    ) throw new Error("invalid");
  } catch { throw new Error("order_http_handler_invalid"); }

  async function archiveChange(request: Request, rawId: unknown, action: "archive"|"restore") {
    const orderId=pathId(rawId); if(isResponse(orderId)) return orderId;
    const authorized=await authorize(dependencies,request,{method:"POST",pathname:`${ORDERS_PATH}/${orderId}/${action}`,query:"forbidden"});
    if(isResponse(authorized)) return authorized;
    const input=await readOrderArchiveInput(request); if(input.kind!=="valid") return error("invalid_input",400);
    return execute(()=>authorized.runtime.orders[action==="archive"?"archiveOrder":"restoreOrder"]({tenantContext:authorized.tenantContext,now:authorized.now,orderId,operationId:input.operationId,reason:input.reason,evidenceReference:input.evidenceReference}),parseOrderArchiveResult);
  }

  return Object.freeze({
    async getDeletionImpact(request: Request, rawId: unknown) {
      const orderId = pathId(rawId); if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: `${ORDERS_PATH}/${orderId}/deletion-impact`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      return execute(
        () => authorized.runtime.orders.getDeletionImpact({
          tenantContext: authorized.tenantContext, now: authorized.now, orderId,
        }),
        (value) => {
          const parsed = parsePermanentDeletionImpact(value);
          if (parsed.resourceKind !== "order" || parsed.resourceId !== orderId) throw new TypeError("invalid");
          return parsed;
        },
      );
    },
    async deleteOrder(request: Request, rawId: unknown) {
      const orderId = pathId(rawId); if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: `${ORDERS_PATH}/${orderId}/delete`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderDeletionInput(request);
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.deleteOrder({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          orderId,
          ...input.value,
        }),
        (value) => {
          const parsed = parsePermanentDeletionResult(value);
          if (
            parsed.resourceKind !== "order" || parsed.resourceId !== orderId ||
            parsed.auditId !== input.value.operationId
          ) throw new TypeError("invalid");
          return parsed;
        },
      );
    },
    archiveOrder:(request:Request,orderId:unknown)=>archiveChange(request,orderId,"archive"),
    restoreOrder:(request:Request,orderId:unknown)=>archiveChange(request,orderId,"restore"),
    async getArchiveEligibility(request:Request,rawId:unknown) {
      const orderId=pathId(rawId); if(isResponse(orderId)) return orderId;
      const authorized=await authorize(dependencies,request,{method:"GET",pathname:`${ORDERS_PATH}/${orderId}/archive`,query:"forbidden"});
      if(isResponse(authorized)) return authorized;
      return execute(()=>authorized.runtime.orders.getArchiveEligibility({tenantContext:authorized.tenantContext,now:authorized.now,orderId}),parseOrderArchiveEligibility);
    },
    async listArchivedOrders(request:Request) {
      const version=ordersReaderVersion(request); if(isResponse(version)) return version;
      const authorized=await authorize(dependencies,request,{method:"GET",pathname:`${ORDERS_PATH}/archive`,query:"allowed"},false,true);
      if(isResponse(authorized)) return authorized;
      const input=readOrderListInput(request);if(input.kind!=="valid")return error("invalid_input",400);
      return execute(()=>authorized.runtime.orders.listArchivedOrders({tenantContext:authorized.tenantContext,now:authorized.now,...input.value,...(version===2?{ordersVersion:2 as const}:{})}),result=>{
        if(Object.keys(result).sort().join(",")!=="items"&&Object.keys(result).sort().join(",")!=="items,nextCursor") throw new TypeError("invalid");
        if(result.nextCursor!==undefined&&!/^[A-Za-z0-9_-]{1,1024}$/.test(result.nextCursor)) throw new TypeError("invalid");
        return {...result,items:result.items.map(version===2?parseOrderListItemV2:parseOrderListItem)};
      });
    },
    async getDashboardSummary(request: Request): Promise<Response> {
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: SUMMARY_PATH, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      return execute(
        () => authorized.runtime.orders.getDashboardSummary({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
        }),
        parseOrderDashboardSummary,
      );
    },

    async listOrders(request: Request): Promise<Response> {
      const version=ordersReaderVersion(request); if(isResponse(version)) return version;
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: ORDERS_PATH, query: "allowed",
      }, false, true);
      if (isResponse(authorized)) return authorized;
      const input = readOrderListInput(request);
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.listOrders({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          ...input.value,
          ...(version===2?{ordersVersion:2 as const}:{}),
        }),
        (result) => {
          if (
            typeof result !== "object" || result === null || Array.isArray(result) ||
            (Object.keys(result).sort().join(",") !== "items" && Object.keys(result).sort().join(",") !== "items,nextCursor") ||
            !Array.isArray(result.items) ||
            (result.nextCursor !== undefined && (
              typeof result.nextCursor !== "string" || !/^[A-Za-z0-9_-]{1,1024}$/.test(result.nextCursor)
            ))
          ) throw new TypeError("invalid");
          return Object.freeze({
            items: Object.freeze(result.items.map(version===2?parseOrderListItemV2:parseOrderListItem)),
            ...(result.nextCursor === undefined ? {} : { nextCursor: result.nextCursor }),
          });
        },
      );
    },

    async listDrafts(request: Request): Promise<Response> {
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: DRAFTS_PATH, query: "allowed",
      });
      if (isResponse(authorized)) return authorized;
      const input = readOrderDraftListInput(request);
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.listDrafts({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          ...input.value,
        }),
        (result) => {
          if (
            typeof result !== "object" || result === null || Array.isArray(result) ||
            (Object.keys(result).sort().join(",") !== "items" && Object.keys(result).sort().join(",") !== "items,nextCursor") ||
            !Array.isArray(result.items) ||
            (result.nextCursor !== undefined && (
              typeof result.nextCursor !== "string" || !/^[A-Za-z0-9_-]{1,1024}$/.test(result.nextCursor)
            ))
          ) throw new TypeError("invalid");
          return Object.freeze({
            items: Object.freeze(result.items.map(parseOrderDraftListItem)),
            ...(result.nextCursor === undefined ? {} : { nextCursor: result.nextCursor }),
          });
        },
      );
    },

    async createDraft(request: Request): Promise<Response> {
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: DRAFTS_PATH, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderDraftMutationInput(request, "create");
      if (input.kind !== "valid") return error("invalid_input", 400);
      if(input.apply){if(!authorized.runtime.orders.applyDraft)return error("unavailable",503);return execute(()=>authorized.runtime.orders.applyDraft!({tenantContext:authorized.tenantContext,now:authorized.now,operationId:input.operationId,intent:input.value}),parseOrderDraftConversionResult);}
      return execute(
        () => authorized.runtime.orders.createDraft({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          intent: input.value,
        }),
        parseOrderDraftDetail,
      );
    },

    async getDraft(request: Request, rawDraftId: unknown): Promise<Response> {
      const draftId = pathId(rawDraftId);
      if (isResponse(draftId)) return draftId;
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: DRAFTS_PATH + "/" + draftId, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      return execute(
        () => authorized.runtime.orders.getDraft({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          draftId,
        }),
        parseOrderDraftDetail,
      );
    },

    async updateDraft(request: Request, rawDraftId: unknown): Promise<Response> {
      const draftId = pathId(rawDraftId);
      if (isResponse(draftId)) return draftId;
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: DRAFTS_PATH + "/" + draftId, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderDraftMutationInput(request, "update");
      if (input.kind !== "valid" || input.value.expectedVersion === undefined) return error("invalid_input", 400);
      if(input.apply){if(!authorized.runtime.orders.applyDraft)return error("unavailable",503);return execute(()=>authorized.runtime.orders.applyDraft!({tenantContext:authorized.tenantContext,now:authorized.now,operationId:input.operationId,draftId,intent:input.value}),parseOrderDraftConversionResult);}
      return execute(
        () => authorized.runtime.orders.updateDraft({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          draftId,
          expectedVersion: input.value.expectedVersion!,
          intent: input.value,
        }),
        parseOrderDraftDetail,
      );
    },

    async archiveDraft(request: Request, rawDraftId: unknown): Promise<Response> {
      const draftId = pathId(rawDraftId);
      if (isResponse(draftId)) return draftId;
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: DRAFTS_PATH + "/" + draftId + "/archive", query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderDraftMutationInput(request, "archive");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.archiveDraft({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          draftId,
          expectedVersion: input.value.expectedVersion,
        }),
        parseOrderDraftDetail,
      );
    },

    async convertDraft(request: Request, rawDraftId: unknown): Promise<Response> {
      const draftId = pathId(rawDraftId);
      if (isResponse(draftId)) return draftId;
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: DRAFTS_PATH + "/" + draftId + "/convert", query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderDraftMutationInput(request, "convert");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.convertDraft({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          draftId,
          expectedVersion: input.value.expectedVersion,
        }),
        parseOrderDraftConversionResult,
      );
    },

    async getOrder(request: Request, rawOrderId: unknown): Promise<Response> {
      const version=ordersReaderVersion(request); if(isResponse(version)) return version;
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: `${ORDERS_PATH}/${orderId}`, query: "forbidden",
      }, true, true, true);
      if (isResponse(authorized)) return authorized;
      const inStoreVersion = request.headers.get("x-celebix-in-store-version");
      if (inStoreVersion !== null && inStoreVersion !== "1" && inStoreVersion !== "2") return error("invalid_input", 400);
      const checkoutDetails = request.headers.get("x-celebix-order-checkout-details");
      if (checkoutDetails !== null && checkoutDetails !== "1") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.getOrder({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          orderId,
          ...(inStoreVersion === "2" ? { inStoreVersion: 2 as const } : {}),
          ...(version===2?{ordersVersion:2 as const}:{}),
          ...(checkoutDetails === "1" ? { checkoutDetails: true as const } : {}),
        }),
        (value) => {
          if(version===2) return parseOrderDetailV2(value);
          const detail = parseOrderDetail(value);
          if (inStoreVersion === "2") return detail;
          const { inStorePaymentMethod: _method, ...legacy } = detail;
          return legacy;
        },
      );
    },

    async getOrderNeighbors(request: Request, rawOrderId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: `${ORDERS_PATH}/${orderId}/neighbors`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      return execute(
        () => authorized.runtime.orders.getOrderNeighbors({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          orderId,
        }),
        parseOrderNeighbors,
      );
    },

    async listEmailDeliveries(request: Request, rawOrderId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "GET", pathname: `${ORDERS_PATH}/${orderId}/notifications`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      return execute(
        () => authorized.runtime.orders.listEmailDeliveries({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          orderId,
        }),
        (result) => {
          if (!Array.isArray(result) || result.length > 16) throw new TypeError("invalid");
          return Object.freeze({ items: Object.freeze(result.map(parseOrderEmailDeliverySummary)) });
        },
      );
    },

    async retryEmailDelivery(
      request: Request,
      rawOrderId: unknown,
      rawDeliveryId: unknown,
    ): Promise<Response> {
      const orderId = pathId(rawOrderId);
      const deliveryId = deliveryPathId(rawDeliveryId);
      if (isResponse(orderId)) return orderId;
      if (isResponse(deliveryId)) return deliveryId;
      const authorized = await authorize(dependencies, request, {
        method: "POST",
        pathname: `${ORDERS_PATH}/${orderId}/notifications/${deliveryId}/retry`,
        query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      return execute(
        () => authorized.runtime.orders.retryEmailDelivery({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          orderId,
          deliveryId,
        }),
        parseOrderEmailDeliverySummary,
      );
    },

    async transitionStatus(request: Request, rawOrderId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "PATCH", pathname: `${ORDERS_PATH}/${orderId}/status`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderMutationInput(request, "transition_status");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.transitionStatus({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          orderId,
          ...input.value,
        }),
        mutationResult,
      );
    },

    async transitionPayment(request: Request, rawOrderId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "PATCH", pathname: `${ORDERS_PATH}/${orderId}/payment`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderMutationInput(request, "transition_payment");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.transitionPayment({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          orderId,
          ...input.value,
        }),
        mutationResult,
      );
    },

    async updateShipping(request: Request, rawOrderId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "PATCH", pathname: `${ORDERS_PATH}/${orderId}/shipping`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderMutationInput(request, "update_shipping");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.updateShipping({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          orderId,
          ...input.value,
        }),
        mutationResult,
      );
    },

    async addNote(request: Request, rawOrderId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      if (isResponse(orderId)) return orderId;
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: `${ORDERS_PATH}/${orderId}/notes`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderMutationInput(request, "add_note");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.addNote({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          orderId,
          ...input.value,
        }),
        mutationResult,
      );
    },

    async archiveNote(request: Request, rawOrderId: unknown, rawNoteId: unknown): Promise<Response> {
      const orderId = pathId(rawOrderId);
      const noteId = pathId(rawNoteId);
      if (isResponse(orderId)) return orderId;
      if (isResponse(noteId)) return noteId;
      const authorized = await authorize(dependencies, request, {
        method: "POST", pathname: `${ORDERS_PATH}/${orderId}/notes/${noteId}/archive`, query: "forbidden",
      });
      if (isResponse(authorized)) return authorized;
      const input = await readOrderMutationInput(request, "archive_note");
      if (input.kind !== "valid") return error("invalid_input", 400);
      return execute(
        () => authorized.runtime.orders.archiveNote({
          tenantContext: authorized.tenantContext,
          now: authorized.now,
          operationId: input.operationId,
          orderId,
          noteId,
        }),
        mutationResult,
      );
    },
  });
}

export {authorize as authorizeOrderRequest};
