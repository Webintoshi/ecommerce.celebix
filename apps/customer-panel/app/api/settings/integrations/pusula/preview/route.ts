import { approvedPanelMutationOrigin, approvedPanelMutationOriginForStore } from "@/lib/panel-origin-authority";
import { decideServerPanelAccess } from "@/lib/server-panel-access/decision";
import { resolveDefaultServerPanelAccessRuntime } from "@/lib/server-panel-access/default";
import { resolveServerPanelSession } from "@/lib/server-session";
import { resolveServerCatalogRuntime } from "@/lib/server-catalog/runtime";
import { canUsePusulaPilot, pusulaConnection } from "@/lib/server-pusula/config";
import { fetchPusulaCatalog, PusulaConnectionError } from "@/lib/server-pusula/connector";
import { createPusulaPreview } from "@/lib/server-pusula/preview";

const privateHeaders = { "cache-control": "private, no-store", "x-content-type-options": "nosniff" };

function errorResponse(code: string, status: number) {
  return Response.json({ error: code }, { status, headers: privateHeaders });
}

export async function POST(request: Request) {
  try {
    // Next can provide a body stream for a POST with zero bytes.
    const contentLength = request.headers.get("content-length");
    if (new URL(request.url).search || (contentLength !== null && contentLength !== "0")
      || request.headers.has("transfer-encoding")) return errorResponse("invalid_input", 400);
    const access = await resolveDefaultServerPanelAccessRuntime();
    const runtime = resolveServerCatalogRuntime(access);
    if (!runtime) return errorResponse("pusula_service_unavailable", 503);
    if (!approvedPanelMutationOrigin(request, runtime.access.panelOrigin)) return errorResponse("origin_denied", 403);
    const decision = decideServerPanelAccess(await resolveServerPanelSession());
    if (decision.kind === "redirect") return errorResponse("unauthenticated", 401);
    if (!canUsePusulaPilot(decision.tenantContext)) return errorResponse("not_found", 404);
    if (!approvedPanelMutationOriginForStore(request, runtime.access.panelOrigin, decision.tenantContext.store.slug)) {
      return errorResponse("origin_denied", 403);
    }
    const connection = pusulaConnection();
    if (!connection) return errorResponse("pusula_connection_invalid", 409);
    const catalog = await fetchPusulaCatalog(connection);
    const preview = await createPusulaPreview(catalog, runtime.catalog, decision.tenantContext, new Date());
    return Response.json(preview, { headers: privateHeaders });
  } catch (error) {
    return errorResponse(error instanceof PusulaConnectionError ? error.code : "pusula_service_unavailable", 502);
  }
}
