import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import test from "node:test";
import { fileURLToPath } from "node:url";

test("layout and page share access within an RSC request while subsequent requests recheck authority", () => {
  const result = spawnSync(process.execPath, ["--conditions=react-server", "--input-type=module", "-e", String.raw`
    import assert from "node:assert/strict";
    import { AsyncLocalStorage } from "node:async_hooks";
    import { readFileSync } from "node:fs";
    import { createRequire } from "node:module";
    import { pathToFileURL } from "node:url";

    const source = pathToFileURL(process.argv[1]);
    const require = createRequire(source);
    const React = require("react");
    const { renderToReadableStream } = require("next/dist/compiled/react-server-dom-webpack/server.node");
    const ts = require("typescript");
    const request = new AsyncLocalStorage();
    const reads = [];
    const grants = [];
    const redirects = [];
    const overrides = {
      "server-only": {},
      "next/headers": {
        cookies: async () => ({ get: name => name === "__Host-celebix_panel" ? { value: request.getStore().credential } : undefined }),
        headers: async () => new Headers({ host: request.getStore().host, "x-celebix-panel-pathname": request.getStore().path }),
      },
      "next/navigation": { redirect: (path) => { redirects.push(path); throw new Error("redirect:" + path); } },
      "@/lib/server-panel-access/default": { resolveDefaultServerPanelAccess: async (input) => {
        reads.push(input);
        const state = request.getStore();
        if (input.credential === "expired") return { kind: "unauthenticated" };
        if (input.hostname !== state.expectedHost) return { kind: "unauthorized" };
        return { kind: "authenticated", session: { id: state.credential }, tenantContext: state.context };
      } },
      "@/lib/server-accounting/access": { resolvePanelAccountingAccess: async () => ({ canManageAccounting: false, canCollectReceivables: false }) },
      "@/lib/server-orders/access": { resolvePanelOrdersAccess: async (context) => { grants.push(context); return { canManageOrders: false }; } },
      "@/lib/server-overview/access": { resolvePanelOverviewAccess: async () => ({ canViewOverview: false }) },
      "./commercial-packages/route-model.ts": { commercialRouteDecision: () => ({ kind: "allowed" }) },
    };
    function compile(url) {
      const output = ts.transpileModule(readFileSync(url, "utf8"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
      const module = { exports: {} };
      const load = (id) => {
        if (id in overrides) return overrides[id];
        if (id.startsWith("@/")) return compile(new URL(id.slice(2) + ".ts", new URL("../", source)));
        if (id.startsWith(".")) return compile(new URL(/\.ts$/.test(id) ? id : id + ".ts", url));
        return require(id);
      };
      new Function("require", "module", "exports", output)(load, module, module.exports);
      return module.exports;
    }
    const access = compile(source);
    assert.equal(access.requireServerPanelAccess, access.resolveServerPanelAccess);
    async function render(state, read) {
      return request.run(state, async () => {
        const errors = [];
        async function Page() { await read(); return "ready"; }
        const stream = await renderToReadableStream(React.createElement(Page), {}, { onError: error => { errors.push(error); return "fixture-error"; } });
        await new Response(stream).text();
        if (errors.length) throw errors[0];
      });
    }
    function state(store, role = "store_owner", path = "/products", credential = "session-" + store) {
      return { credential, host: "admin." + store + ".test", expectedHost: "admin." + store + ".test", path,
        context: { principal: { id: "person-" + store }, store: { id: store }, membership: { role } } };
    }
    await render(state("first"), async () => {
      const [layout, page] = await Promise.all([access.requireServerPanelAccess(), access.requireServerPanelAccess()]);
      assert.equal(layout, page, "layout and page must receive one resolved authority projection");
      assert.equal(reads.length, 1, "one durable session/host lookup per render");
      assert.equal(grants.length, 1, "one permission projection per render");
      assert.equal(reads[0].hostname, "admin.first.test");
    });
    await render(state("second"), async () => {
      const value = await access.requireServerPanelAccess();
      assert.equal(value.tenantContext.store.id, "second");
      assert.equal(reads.length, 2, "a new request must reread durable authority");
      assert.notEqual(reads[1].requestId, reads[0].requestId);
    });
    await render(state("first", "cashier", "/customers"), async () => {
      await assert.rejects(access.requireServerPanelAccess(), /redirect:\/orders\/quick-links/);
    });
    const wrongHost = state("first");
    wrongHost.host = "admin.other.test";
    await render(wrongHost, async () => { await assert.rejects(access.requireServerPanelAccess(), /redirect:/); });
    await render(state("first", "store_owner", "/products", "expired"), async () => {
      await assert.rejects(access.requireServerPanelAccess(), /redirect:\/login/);
    });
    assert.equal(reads.length, 5, "host, role and revoked-session changes must each be checked anew");
    assert.equal(redirects.length, 3);
    await Promise.all(["concurrent-a", "concurrent-b"].map(store => render(state(store), async () => {
      const values = await Promise.all([access.requireServerPanelAccess(), access.requireServerPanelAccess()]);
      assert.equal(values[0], values[1]);
      assert.equal(values[0].tenantContext.store.id, store);
    })));
    assert.equal(reads.length, 7, "simultaneous server renders must never share a tenant projection");
    await request.run(state("http"), async () => {
      const first = await access.requireServerPanelAccess();
      const second = await access.requireServerPanelAccess();
      assert.notEqual(first, second, "calls outside an RSC render must not use a persistent private cache");
    });
    assert.equal(reads.length, 9);
  `, fileURLToPath(new URL("./server-access.ts", import.meta.url))], { encoding: "utf8", timeout: 30_000 });
  assert.equal(result.status, 0, result.stderr || result.stdout);
});
