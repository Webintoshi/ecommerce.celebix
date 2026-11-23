import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const config = {
  enabled: false,
  orderDays: 7,
  sameDayCutoff: "14:00",
  windows: [
    { start: "09:00", end: "13:00", capacity: 10 },
    { start: "13:00", end: "18:00", capacity: 10 },
  ],
};

test("the florist module has its own route under Extras and does not extend the catalog resource types", async () => {
  const extras = await readFile(new URL("../components/catalog-admin/extras/CatalogExtrasConsole.tsx", import.meta.url), "utf8");
  const registry = await readFile(new URL("../components/catalog-admin/extras/registry.tsx", import.meta.url), "utf8");
  assert.match(extras, /href="\/products\/extras\/cicekci"/);
  assert.doesNotMatch(registry, /florist|cicekci/);
});

test("florist settings accept an off-by-default version zero and reject unsafe drafts", async () => {
  const { parseFloristSettings, parseFloristSettingsUpdate } = await import("./florist-settings.ts");
  assert.deepEqual(parseFloristSettings({ ...config, version: 0 }), { ...config, version: 0 });
  assert.deepEqual(parseFloristSettingsUpdate({ settings: config, expectedVersion: 0 }), { settings: config, expectedVersion: 0 });

  for (const settings of [
    { ...config, storeId: "other-store" },
    { ...config, enabled: "true" },
    { ...config, orderDays: 31 },
    { ...config, sameDayCutoff: "24:00" },
    { ...config, windows: [] },
    { ...config, windows: [{ start: "09:00", end: "13:00", capacity: 0 }] },
    { ...config, windows: [{ start: "09:00", end: "13:00", capacity: 501 }] },
    { ...config, windows: [{ start: "13:00", end: "09:00", capacity: 10 }] },
    { ...config, windows: [config.windows[0], { start: "12:00", end: "18:00", capacity: 10 }] },
  ]) assert.throws(() => parseFloristSettingsUpdate({ settings, expectedVersion: 0 }));

  assert.throws(() => parseFloristSettingsUpdate({ settings: config, expectedVersion: -1 }));
  assert.throws(() => parseFloristSettingsUpdate({ settings: config, expectedVersion: 0, storeId: "other-store" }));
});

test("the florist settings screen saves edited presets and leaves a read-only role unable to save", async () => {
  const { act } = await import("react");
  const { compile, input, mounted } = await import("./mira-final-test-support.ts");
  const { FloristSettingsConsole } = compile("components/catalog-admin/extras/FloristSettingsConsole.tsx");
  const originalFetch = globalThis.fetch;
  const writes: unknown[] = [];
  globalThis.fetch = async (url, init) => {
    assert.equal(url, "/api/catalog/admin/florist-settings");
    if (init?.method !== "POST") return Response.json({ ...config, version: 0 });
    const update = JSON.parse(String(init.body));
    writes.push(update);
    return Response.json({ ...update.settings, version: update.expectedVersion + 1 });
  };
  try {
    await mounted(FloristSettingsConsole, { canManage: true }, async (host, window) => {
      assert.equal(host.querySelector('[role="switch"]').checked, false);
      assert.equal(host.querySelector('[name="orderDays"]').value, "7");
      assert.equal(host.querySelectorAll('[role="group"]').length, 2);
      assert.match(host.textContent, /Örnek saatleri/);
      assert.equal(writes.length, 0);
      await act(async () => host.querySelector('[role="switch"]').click());
      await input(window, host.querySelector('[name="orderDays"]'), "8");
      await act(async () => host.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
      assert.deepEqual(writes, [{ expectedVersion: 0, settings: { ...config, enabled: true, orderDays: 8 } }]);
      assert.match(host.textContent, /Mağazada açık/);
    });

    await mounted(FloristSettingsConsole, { canManage: false }, async (host) => {
      assert.equal(host.querySelector("fieldset").disabled, true);
      assert.equal(host.querySelector('button[type="submit"]'), null);
      assert.equal(writes.length, 1);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("a version conflict requires reloading the current revision and preserves edits", async () => {
  const { act } = await import("react");
  const { click, compile, input, mounted } = await import("./mira-final-test-support.ts");
  const { FloristSettingsConsole } = compile("components/catalog-admin/extras/FloristSettingsConsole.tsx");
  const originalFetch = globalThis.fetch;
  let version = 0;
  const expectedVersions: number[] = [];
  globalThis.fetch = async (_url, init) => {
    if (init?.method !== "POST") return Response.json({ ...config, version });
    const update = JSON.parse(String(init.body));
    expectedVersions.push(update.expectedVersion);
    if (expectedVersions.length === 1) {
      version = 1;
      return Response.json({ code: "version_conflict" }, { status: 409 });
    }
    return Response.json({ ...update.settings, version: update.expectedVersion + 1 });
  };
  try {
    await mounted(FloristSettingsConsole, { canManage: true }, async (host, window) => {
      const submit = () => act(async () => host.querySelector("form").dispatchEvent(new window.Event("submit", { bubbles: true, cancelable: true })));
      await input(window, host.querySelector('[name="orderDays"]'), "9");
      await submit();
      assert.equal(host.querySelector('button[type="submit"]').disabled, true);
      await click(host, "Güncel sürümü yükle");
      assert.equal(host.querySelector('[name="orderDays"]').value, "9");
      assert.equal(host.querySelector('button[type="submit"]').disabled, false);
      await submit();
      assert.deepEqual(expectedVersions, [0, 1]);
      assert.match(host.textContent, /Çiçekçi ayarları kaydedildi/);
    });
  } finally {
    globalThis.fetch = originalFetch;
  }
});
