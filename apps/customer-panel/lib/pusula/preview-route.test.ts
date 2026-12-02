import assert from "node:assert/strict";
import { once } from "node:events";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import test from "node:test";
import { NodeNextRequest } from "next/dist/server/base-http/node.js";
import { NextRequestAdapter } from "next/dist/server/web/spec-extension/adapters/next-request.js";

import { compile } from "../../components/settings/design/design-editor-test-utils.ts";

const panelOrigin = "https://guzide.example.com";
const path = "/api/settings/integrations/pusula/preview";

test("a real empty panel POST reaches the preview and outsider requests never call Pusula", async () => {
  let store = { id: "guzide", slug: "guzide" };
  let vendorCalls = 0;
  const preview = { received: 1, skipped: 0, sample: [] };
  const { POST } = compile<{ POST: (request: Request) => Promise<Response> }>(
    new URL("../../app/api/settings/integrations/pusula/preview/route.ts", import.meta.url),
    {
      "@/lib/panel-origin-authority": {
        approvedPanelMutationOrigin: (request: Request) => request.headers.get("origin") === panelOrigin,
        approvedPanelMutationOriginForStore: (_request: Request, _origin: string, slug: string) => slug === "guzide",
      },
      "@/lib/server-panel-access/decision": { decideServerPanelAccess: () => ({ kind: "render", tenantContext: { store } }) },
      "@/lib/server-panel-access/default": { resolveDefaultServerPanelAccessRuntime: async () => ({}) },
      "@/lib/server-session": { resolveServerPanelSession: async () => ({}) },
      "@/lib/server-catalog/runtime": { resolveServerCatalogRuntime: () => ({ access: { panelOrigin }, catalog: {} }) },
      "@/lib/server-pusula/config": {
        canUsePusulaPilot: (context: { store: { id: string } }) => context.store.id === "guzide",
        pusulaConnection: () => ({ baseUrl: "https://service.example.com" }),
      },
      "@/lib/server-pusula/connector": {
        fetchPusulaCatalog: async () => { vendorCalls++; return { rows: [], skipped: 0 }; },
        PusulaConnectionError: class extends Error {},
      },
      "@/lib/server-pusula/preview": { createPusulaPreview: async () => preview },
    },
  );
  const server = createServer((incoming, outgoing) => {
    const request = NextRequestAdapter.fromNodeNextRequest(new NodeNextRequest(incoming), new AbortController().signal);
    void POST(request).then(async (response) => {
      outgoing.writeHead(response.status, Object.fromEntries(response.headers));
      outgoing.end(await response.text());
    }).catch(() => {
      outgoing.writeHead(500).end();
    });
  });
  server.listen(0, "127.0.0.1");
  try {
    await once(server, "listening");
    const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
    const init = { method: "POST", headers: { origin: panelOrigin } } as const;

    const success = await fetch(url, init);
    assert.equal(success.status, 200);
    assert.equal(success.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await success.json(), preview);
    assert.equal(vendorCalls, 1);

    assert.equal((await fetch(url, { ...init, body: "{}" })).status, 400);
    assert.equal((await fetch(url, { ...init, headers: { origin: "https://unrelated.example.com" } })).status, 403);
    store = { id: "another-store", slug: "another-store" };
    assert.equal((await fetch(url, init)).status, 404);
    assert.equal(vendorCalls, 1);
  } finally {
    server.close();
  }
});
