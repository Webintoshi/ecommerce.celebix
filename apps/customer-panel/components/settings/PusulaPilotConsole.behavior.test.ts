import assert from "node:assert/strict";
import test from "node:test";
import React, { type ComponentType } from "react";

import { compile, withEditor } from "./design/design-editor-test-utils.ts";

const { PusulaPilotConsole } = compile<{ PusulaPilotConsole: ComponentType<{ configured: boolean }> }>(
  new URL("./PusulaPilotConsole.tsx", import.meta.url),
);

test("the setup state keeps the preview disabled while Pusula access is missing", async () => {
  await withEditor(async ({ container, render }) => {
    await render(React.createElement(PusulaPilotConsole, { configured: false }));
    assert.match(container.textContent ?? "", /HTTPS servis adresi/);
    assert.equal(container.querySelector("button")?.disabled, true);
  });
});

test("a successful connection displays the two prices and keeps a missing amount blank", async (context) => {
  const fetchStub = context.mock.method(globalThis, "fetch", async () => Response.json({
    received: 3,
    skipped: 1,
    sample: [
      { externalId: "1", name: "Yüzük", sku: "Y-1", barcode: "0012", priceCents: 24555, comparison: { kind: "matched", currentPriceCents: 30000 } },
      { externalId: "2", name: "Küpe", sku: "K-1", barcode: null, priceCents: null, comparison: { kind: "ambiguous" } },
    ],
  }));
  await withEditor(async ({ container, render, click }) => {
    await render(React.createElement(PusulaPilotConsole, { configured: true }));
    await click(container.querySelector("button")!);
    assert.deepEqual(fetchStub.mock.calls.map(({ arguments: args }) => args), [[
      "/api/settings/integrations/pusula/preview",
      { method: "POST", cache: "no-store", credentials: "same-origin" },
    ]]);
    const rows = container.querySelectorAll("tbody tr");
    assert.match(rows[0]?.textContent ?? "", /0012.*245,55.*300,00.*Eşleşti/);
    assert.match(rows[1]?.textContent ?? "", /—.*Eşleşme belirsiz/);
    assert.match(container.querySelector('[role="status"]')?.textContent ?? "", /3 kayıt okundu.*1 kayıt/);
  });
});

test("a failed connection shows actionable feedback and permits another test", async (context) => {
  context.mock.method(globalThis, "fetch", async () =>
    Response.json({ error: "pusula_credentials_rejected" }, { status: 502 }));
  await withEditor(async ({ container, render, click }) => {
    await render(React.createElement(PusulaPilotConsole, { configured: true }));
    await click(container.querySelector("button")!);
    assert.match(container.querySelector('[role="alert"]')?.textContent ?? "", /Pusula, bağlantı bilgilerini kabul etmedi/);
    assert.equal(container.querySelector("button")?.disabled, false);
    assert.equal(container.querySelector("table"), null);
  });
});
