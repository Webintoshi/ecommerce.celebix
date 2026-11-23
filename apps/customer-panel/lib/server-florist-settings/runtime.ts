import type { ServerPanelAccessRuntime } from "../server-panel-access/runtime.ts";
import {
  resolveServerCatalogAdminRuntime,
  type ServerCatalogAdminRuntime,
} from "../server-catalog-admin/runtime.ts";
import type { FloristSettingsRepository } from "./repository.ts";

export type ServerFloristSettingsRuntime = ServerCatalogAdminRuntime & Readonly<{ floristSettings: FloristSettingsRepository }>;

const repositories = new WeakMap<ServerPanelAccessRuntime, FloristSettingsRepository>();

export function registerServerFloristSettingsRepository(access: ServerPanelAccessRuntime, repository: FloristSettingsRepository) {
  if (!resolveServerCatalogAdminRuntime(access) || repositories.has(access)) throw new Error("florist_settings_runtime_invalid");
  repositories.set(access, repository);
}

export function resolveServerFloristSettingsRuntime(access: ServerPanelAccessRuntime): ServerFloristSettingsRuntime | null {
  const catalog = resolveServerCatalogAdminRuntime(access);
  const floristSettings = repositories.get(access);
  return catalog && floristSettings ? Object.freeze({ ...catalog, floristSettings }) : null;
}
