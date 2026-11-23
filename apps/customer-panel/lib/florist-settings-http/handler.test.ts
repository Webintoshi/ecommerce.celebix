import assert from "node:assert/strict";
import test from "node:test";
import type { TenantContext } from "@celebix/saas-contracts";
import type { ServerFloristSettingsRuntime } from "../server-florist-settings/runtime.ts";
import { FloristSettingsRepositoryError, type FloristSettingsRepository } from "../server-florist-settings/repository.ts";
import { createFloristSettingsHttpHandlers } from "./handler.ts";

const PATH = "/api/catalog/admin/florist-settings";
const ORIGIN = "https://panel.saas-staging.celebix.site";
const REQUEST_ID = "72000000-0000-4000-8000-000000000001";
const NOW = new Date("2026-11-23T12:00:00Z");
const COOKIE = `__Host-celebix_panel=v1.panel.current.${Buffer.alloc(32, 1).toString("base64url")}`;
const SETTINGS = { enabled: true, orderDays: 7, sameDayCutoff: "14:00", windows: [{ start: "09:00", end: "13:00", capacity: 10 }] };
const UPDATE = { expectedVersion: 0, settings: SETTINGS };

function tenant(role: TenantContext["membership"]["role"]): TenantContext {
  return {
    schemaVersion: 1,
    requestId: REQUEST_ID,
    principal: { id: "10000000-0000-4000-8000-000000000001", issuer: "test", subject: "reader" },
    store: { id: "20000000-0000-4000-8000-000000000001", slug: "store", status: "active" },
    membership: { id: "30000000-0000-4000-8000-000000000001", role, status: "active" },
    entitlements: {
      schemaVersion: 1, planId: "40000000-0000-4000-8000-000000000001", planCode: "growth",
      version: 1, status: "active", features: ["catalog"],
      limits: { products: 100, staff: 5, storageBytes: 100 }, validFrom: "2026-01-01T00:00:00.000Z",
    },
    locale: "tr-TR",
  };
}

function createHandlers(floristSettings: FloristSettingsRepository, role: TenantContext["membership"]["role"] = "editor") {
  return createFloristSettingsHttpHandlers({
    resolveRuntime: async () => ({
      access: {
        panelOrigin: ORIGIN,
        resolveCredential: async () => ({ kind: "authenticated", tenantContext: tenant(role) }),
      },
      floristSettings,
    }) as unknown as ServerFloristSettingsRuntime,
    now: () => NOW,
    requestId: () => REQUEST_ID,
  });
}

function request(method: "GET" | "POST", body?: unknown, extra: HeadersInit = {}) {
  const headers = new Headers({ cookie: COOKIE, origin: ORIGIN, "content-type": "application/json" });
  for (const [name, value] of new Headers(extra)) headers.set(name, value);
  return new Request(`http://customer-panel:3400${PATH}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
}

test("the florist settings API derives the store from authenticated access, rejects forged input and honors catalog roles", async () => {
  const calls: Parameters<FloristSettingsRepository["save"]>[0][] = [];
  const repository: FloristSettingsRepository = {
    get: async () => ({ ...SETTINGS, enabled: false, version: 0 }),
    save: async (command) => {
      calls.push(command);
      return { ...command.settings, version: 1 };
    },
  };

  const reader = createHandlers(repository, "analyst");
  const read = await reader.get(request("GET"));
  assert.equal(read.status, 200);
  assert.equal(read.headers.get("cache-control"), "no-store");
  assert.deepEqual(await read.json(), { ...SETTINGS, enabled: false, version: 0 });
  assert.equal((await reader.save(request("POST", UPDATE))).status, 403);

  const editor = createHandlers(repository);
  assert.equal((await editor.get(new Request(`http://customer-panel:3400${PATH}`))).status, 401);
  assert.equal((await editor.save(request("POST", UPDATE, { origin: "https://other.test" }))).status, 403);
  assert.equal((await editor.save(request("POST", UPDATE, { "x-store-id": REQUEST_ID }))).status, 400);
  assert.equal((await editor.save(request("POST", { ...UPDATE, settings: { ...SETTINGS, storeId: REQUEST_ID } }))).status, 400);
  assert.equal(calls.length, 0);

  const saved = await editor.save(request("POST", UPDATE));
  assert.equal(saved.status, 200);
  assert.deepEqual(await saved.json(), { ...SETTINGS, version: 1 });
  assert.deepEqual(calls, [{ ...UPDATE, tenantContext: tenant("editor"), now: NOW }]);
});

test("the florist settings API preserves stale-version errors without exposing SQL failures", async () => {
  const editor = createHandlers({
    get: async () => { throw new Error("private database detail"); },
    save: async () => { throw new FloristSettingsRepositoryError("version_conflict"); },
  });
  const conflict = await editor.save(request("POST", UPDATE));
  assert.equal(conflict.status, 409);
  assert.deepEqual(await conflict.json(), { code: "version_conflict" });
  const unavailable = await editor.get(request("GET"));
  assert.equal(unavailable.status, 503);
  assert.deepEqual(await unavailable.json(), { code: "unavailable" });
});
