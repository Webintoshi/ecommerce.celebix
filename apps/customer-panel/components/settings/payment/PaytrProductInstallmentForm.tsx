"use client";

import type { PaytrProductInstallmentSettings } from "@celebix/saas-data";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";

import {
  PAYTR_PRODUCT_INSTALLMENTS_PATH,
  PaymentMethodApiError,
  paymentMethodApi,
  type SavePaytrProductInstallmentsCommand,
} from "@/lib/payment-method-ui/client";

import styles from "./payment-settings.module.css";

type PendingSave = Readonly<{ key: string; command: SavePaytrProductInstallmentsCommand }>;

export function PaytrProductInstallmentForm({
  disabled,
  singlePayment,
  onBusyChange,
}: Readonly<{
  disabled: boolean;
  singlePayment: boolean;
  onBusyChange(busy: boolean): void;
}>) {
  const titleId = useId();
  const tokenHelpId = useId();
  const statusId = useId();
  const pending = useRef<PendingSave | null>(null);
  const mutationInFlight = useRef(false);
  const [settings, setSettings] = useState<PaytrProductInstallmentSettings | null>(null);
  const [enabled, setEnabled] = useState(false);
  const [token, setToken] = useState("");
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  useEffect(() => {
    const controller = new AbortController();
    void paymentMethodApi.paytrProductInstallments(controller.signal).then((result) => {
      if (controller.signal.aborted) return;
      setSettings(result);
      setEnabled(result.enabled);
    }).catch(() => {
      if (!controller.signal.aborted) setError("Ürün sayfası taksit ayarı yüklenemedi.");
    }).finally(() => {
      if (!controller.signal.aborted) setLoading(false);
    });
    return () => controller.abort();
  }, [revision]);

  function reload() {
    setSettings(null);
    setLoading(true);
    setRevision((value) => value + 1);
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (disabled || mutationInFlight.current || !settings) return;
    if (!pending.current) {
      if (enabled && !settings.eligible) return;
      pending.current = {
        key: crypto.randomUUID(),
        command: {
          expectedVersion: settings.version,
          enabled,
          token: enabled && token !== "" ? token : null,
          profileId: settings.profileId,
          credentialVersion: settings.credentialVersion,
        },
      };
    }
    const { command, key } = pending.current;
    mutationInFlight.current = true;
    setBusy(true);
    onBusyChange(true);
    setError("");
    setNotice("");
    try {
      const result = await paymentMethodApi.savePaytrProductInstallments(command, key);
      pending.current = null;
      setUncertain(false);
      setSettings(result);
      setEnabled(result.enabled);
      setToken("");
      setNotice(result.enabled ? "Taksit tablosu ürün sayfalarında açık." : "Taksit tablosu ürün sayfalarında kapalı.");
    } catch (cause) {
      if (cause instanceof PaymentMethodApiError && cause.status < 500) {
        pending.current = null;
        setUncertain(false);
        setError(cause.message);
        if (cause.code === "version_conflict" || cause.code === "paytr_ineligible" || cause.code === "operation_mismatch") {
          setToken("");
          reload();
        }
      } else {
        setUncertain(true);
        setError("Kayıt sonucu doğrulanamadı. Sonucu tekrar kontrol edin.");
      }
    } finally {
      mutationInFlight.current = false;
      setBusy(false);
      onBusyChange(false);
    }
  }

  const locked = disabled || busy || uncertain;
  const eligible = settings?.eligible === true;
  const changed = Boolean(settings && (settings.enabled !== enabled || (enabled && token !== "")));
  return <form className={`${styles.connectionForm} ${styles.productInstallmentForm}`} aria-labelledby={titleId}
    method="post" action={PAYTR_PRODUCT_INSTALLMENTS_PATH} onSubmit={submit}>
    <div className={styles.formSectionHeading}>
      <h3 id={titleId}>Ürün sayfası taksit tablosu</h3>
      <p>Müşteriler PayTR taksit seçeneklerini ürün sayfasında görebilir.</p>
    </div>
    {error ? <p className={styles.errorNotice} role="alert">{error}</p> : null}
    {notice ? <p className={styles.successNotice} role="status">{notice}</p> : null}
    {loading ? <p role="status">Taksit ayarı yükleniyor…</p> : null}
    {!loading && !settings ? <div><button className={styles.secondaryButton} type="button" disabled={disabled} onClick={() => {
      setError("");
      reload();
    }}>Tekrar yükle</button></div> : null}
    {settings ? <>
      <label className={styles.paytrModeControl}>
        <span><strong>Ürünlerde taksit tablosunu göster</strong></span>
        <input type="checkbox" role="switch" name="enabled" checked={enabled} aria-describedby={eligible ? undefined : statusId}
          disabled={locked || (!eligible && !settings.enabled)} onChange={(event) => {
            setEnabled(event.currentTarget.checked);
            setError("");
            setNotice("");
          }} />
      </label>
      {!eligible ? <p id={statusId} className={styles.providerWarning}>{singlePayment
        ? "Checkout ayarı yalnız tek çekim olduğunda ürünlerde taksit tablosu görünmez."
        : "Ürünlerde taksit tablosunu açmak için etkin bir canlı PayTR bağlantısı gerekir."}</p> : null}
      {eligible && enabled ? <label>
        <span>Taksit Tablosu Token{settings.tokenConfigured ? " (değiştirmek isteğe bağlı)" : " (zorunlu)"}</span>
        <input name="token" type="text" value={token} required={!settings.tokenConfigured} minLength={64} maxLength={64}
          pattern="[0-9A-Fa-f]{64}" autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          aria-describedby={tokenHelpId} disabled={locked} onChange={(event) => {
            setToken(event.currentTarget.value);
            setError("");
            setNotice("");
          }} />
        <small id={tokenHelpId} className={styles.productInstallmentHint}>
          PayTR panelinde Yönetim &amp; Ayarlar → Taksit Ayarları bölümündeki Taksit Tablosu Token değerini girin.
          {settings.tokenConfigured ? " Boş bırakırsanız kayıtlı token kullanılmaya devam eder." : ""}
        </small>
      </label> : null}
      <div className={styles.productInstallmentActions}>
        <button className={styles.secondaryButton} type="submit"
          disabled={disabled || busy || (!uncertain && (!changed || (enabled && !eligible)))}>
          {busy ? "Kaydediliyor…" : uncertain ? "Sonucu tekrar kontrol et" : "Taksit tablosunu kaydet"}
        </button>
      </div>
    </> : null}
  </form>;
}
