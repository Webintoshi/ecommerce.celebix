import assert from "node:assert/strict";
import test from "node:test";
import { act } from "react";

import { compile, mounted } from "../../../lib/mira-final-test-support.ts";
import { PAYTR_PRODUCT_INSTALLMENTS_PATH, PaymentMethodApiError } from "../../../lib/payment-method-ui/client.ts";

const PROFILE = "51000000-0000-4000-8000-000000000001";
const SETTINGS = {
  enabled: false, version: 3, eligible: true, tokenConfigured: true, profileId: PROFILE, credentialVersion: 2,
};
const PROVIDER_METHOD = {
  id: "51000000-0000-4000-8000-000000000002",
  kind: "provider",
  providerCode: "paytr_iframe",
  profileId: PROFILE,
  label: "PayTR",
  state: "active",
  version: 7,
  config: { environment: "live", locale: "tr", threeDSecure: "provider_managed", installmentMode: "limited", maxInstallment: 6 },
};

test("live PayTR display uses a separate Save and reuses its operation on an uncertain result", async () => {
  const saves: unknown[][] = [];
  let checkoutWrites = 0;
  const { ProviderCheckoutSettingsDrawer } = compile("components/settings/payment/ProviderCheckoutSettingsDrawer.tsx", {
    "@/lib/payment-method-ui/client": {
      PAYTR_PRODUCT_INSTALLMENTS_PATH,
      PaymentMethodApiError,
      paymentMethodApi: {
        paytrProductInstallments: async () => SETTINGS,
        async savePaytrProductInstallments(input: unknown, key: string) {
          saves.push([input, key]);
          if (saves.length === 1) throw new Error("synthetic network failure");
          return { ...SETTINGS, enabled: true, version: SETTINGS.version + 1 };
        },
      },
    },
  });
  await mounted(ProviderCheckoutSettingsDrawer, {
    method: PROVIDER_METHOD, canManage: true, mutationAvailable: true, busy: false, submitError: null,
    openerRef: { current: null }, onSubmit() { checkoutWrites += 1; }, onClose() {},
  }, async (host, window) => {
    assert.equal(host.querySelectorAll("form").length, 2);
    const display = [...host.querySelectorAll("form")][1] as HTMLFormElement;
    const toggle = display.querySelector<HTMLInputElement>("[role=switch]")!;
    const submit = () => act(async () => display.dispatchEvent(
      new window.Event("submit", { bubbles: true, cancelable: true }) as unknown as Event,
    ));
    assert.equal(toggle.checked, false);
    assert.equal(display.querySelector("input[name=token]"), null);
    await act(async () => toggle.click());
    const token = display.querySelector<HTMLInputElement>("input[name=token]")!;
    assert.equal(token.value, "");
    assert.equal(token.required, false);
    await submit();
    assert.match(display.textContent ?? "", /Kayıt sonucu doğrulanamadı/);
    assert.equal(toggle.disabled, true);
    await submit();
    assert.deepEqual(saves[0], saves[1]);
    assert.deepEqual(saves[0]?.[0], {
      expectedVersion: 3, enabled: true, profileId: PROFILE, credentialVersion: 2, token: null,
    });
    assert.equal(checkoutWrites, 0);
    assert.equal(token.value, "");
    assert.match(display.textContent ?? "", /ürün sayfalarında açık/);
  });
});

test("an enabled product display can be turned off when checkout is single-payment only", async () => {
  const { PaytrProductInstallmentForm } = compile("components/settings/payment/PaytrProductInstallmentForm.tsx", {
    "@/lib/payment-method-ui/client": {
      PAYTR_PRODUCT_INSTALLMENTS_PATH,
      PaymentMethodApiError,
      paymentMethodApi: { paytrProductInstallments: async () => ({ ...SETTINGS, eligible: false, enabled: true }) },
    },
  });
  await mounted(PaytrProductInstallmentForm, { disabled: false, singlePayment: true, onBusyChange() {} }, async (host) => {
    const toggle = host.querySelector("[role=switch]");
    assert.equal(toggle.checked, true);
    assert.equal(toggle.disabled, false);
    assert.match(host.textContent, /yalnız tek çekim/);
    await act(async () => toggle.click());
    assert.equal(toggle.checked, false);
    assert.equal(toggle.disabled, false);
    const save = host.querySelector("button[type=submit]");
    assert.equal(save.disabled, false);
    await act(async () => toggle.click());
    assert.equal(toggle.checked, true);
    assert.equal(save.disabled, true);
  });
});
