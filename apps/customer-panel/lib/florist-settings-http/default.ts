import "server-only";
import { randomUUID } from "node:crypto";
import { resolveDefaultServerPanelAccessRuntime } from "../server-panel-access/default.ts";
import { resolveServerFloristSettingsRuntime } from "../server-florist-settings/runtime.ts";
import { createFloristSettingsHttpHandlers } from "./handler.ts";

const handlers = createFloristSettingsHttpHandlers({
  resolveRuntime: async () => resolveServerFloristSettingsRuntime(await resolveDefaultServerPanelAccessRuntime()),
  now: () => new Date(),
  requestId: randomUUID,
});

export const handleFloristSettingsGet = handlers.get;
export const handleFloristSettingsSave = handlers.save;
