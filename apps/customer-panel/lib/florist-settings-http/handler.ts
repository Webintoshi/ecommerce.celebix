import { isMerchantActionAllowed } from "@celebix/saas-contracts";
import { CatalogRepositoryError } from "@celebix/saas-data";
import {
  authorizeCatalogAdminRequest,
  catalogAdminHttpError,
  readCatalogAdminJsonBody,
} from "../catalog-admin-http/handler.ts";
import { parseFloristSettings, parseFloristSettingsUpdate } from "../florist-settings.ts";
import { FloristSettingsRepositoryError } from "../server-florist-settings/repository.ts";
import type { ServerFloristSettingsRuntime } from "../server-florist-settings/runtime.ts";

const PATH = "/api/catalog/admin/florist-settings";
const STATUS: Readonly<Record<string, number>> = {
  invalid_input: 400,
  unauthenticated: 401,
  membership_denied: 403,
  store_inactive: 403,
  feature_not_enabled: 403,
  version_conflict: 409,
  durable_authority_invalid: 409,
  unavailable: 503,
};

type Dependencies = Readonly<{
  resolveRuntime(): Promise<ServerFloristSettingsRuntime | null>;
  now(): Date;
  requestId(): string;
}>;

export function createFloristSettingsHttpHandlers(deps: Dependencies) {
  async function run(request: Request, method: "GET" | "POST") {
    const authorized = await authorizeCatalogAdminRequest(deps, request, method, PATH, "forbidden");
    if (authorized instanceof Response) return authorized;
    const { tenantContext, now } = authorized;
    const action = method === "GET" ? "catalog_admin.read" : "catalog_admin.manage";
    if (!isMerchantActionAllowed(tenantContext.membership.role, action)) return catalogAdminHttpError("membership_denied", 403);

    const { floristSettings } = authorized.runtime as ServerFloristSettingsRuntime;
    let update;
    if (method === "POST") {
      try {
        update = parseFloristSettingsUpdate(await readCatalogAdminJsonBody(request, 4096));
      } catch {
        return catalogAdminHttpError("invalid_input", 400);
      }
    }
    try {
      const authority = { tenantContext, now };
      const result = update
        ? await floristSettings.save({ ...authority, ...update })
        : await floristSettings.get(authority);
      return Response.json(parseFloristSettings(result), { headers: { "cache-control": "no-store", "x-content-type-options": "nosniff" } });
    } catch (caught) {
      const code = caught instanceof FloristSettingsRepositoryError || caught instanceof CatalogRepositoryError
        ? caught.code : "unavailable";
      if (typeof code === "string" && Object.hasOwn(STATUS, code)) return catalogAdminHttpError(code, STATUS[code]!);
      return catalogAdminHttpError("unavailable", 503);
    }
  }
  return { get: (request: Request) => run(request, "GET"), save: (request: Request) => run(request, "POST") };
}
