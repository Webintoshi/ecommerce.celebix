"use client";

import Link from "next/link";
import { Plus, Trash2 } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { PanelPageHeader, PanelPageShell, PanelStatusBadge } from "@/components/panel/PanelPageShell";
import {
  FLORIST_MAX_CAPACITY,
  FLORIST_MAX_ORDER_DAYS,
  FLORIST_MAX_WINDOWS,
  FLORIST_MIN_ORDER_DAYS,
  FloristSettingsError,
  parseFloristSettings,
  parseFloristSettingsUpdate,
  type FloristSettingsUpdate,
  type StoredFloristSettings,
} from "@/lib/florist-settings";
import styles from "./extras.module.css";
import floristStyles from "./florist-settings.module.css";

type WindowDraft = { id: number; start: string; end: string; capacity: string };
type Draft = {
  enabled: boolean;
  orderDays: string;
  sameDayCutoff: string;
  windows: WindowDraft[];
};

const ENDPOINT = "/api/catalog/admin/florist-settings";
const VALIDATION_MESSAGES: Record<FloristSettingsError["code"], string> = {
  enabled: "Modül durumunu kontrol edin.",
  order_days: "Teslimat gün sayısı 1 ile 30 arasında olmalı.",
  cutoff: "Aynı gün için geçerli bir son sipariş saati girin.",
  windows: "Her saat aralığı için başlangıç ve bitiş saatini kontrol edin.",
  capacity: "Her saat aralığı için 1 ile 500 arasında bir sipariş sınırı girin.",
  overlap: "Teslimat aralıkları birbiriyle çakışamaz.",
  shape: "Teslimat ayarlarını kontrol edin.",
};

function makeDraft(settings: StoredFloristSettings): Draft {
  return {
    enabled: settings.enabled,
    orderDays: String(settings.orderDays),
    sameDayCutoff: settings.sameDayCutoff,
    windows: settings.windows.map(({ start, end, capacity }, id) => ({ id, start, end, capacity: String(capacity) })),
  };
}

class SettingsRequestError extends Error {
  constructor(readonly status: number) {
    super("florist_settings_request_failed");
  }
}

async function requestSettings(update?: FloristSettingsUpdate, signal?: AbortSignal) {
  const response = await fetch(ENDPOINT, {
    credentials: "same-origin",
    cache: "no-store",
    ...(signal ? { signal } : {}),
    ...(update ? { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(update) } : {}),
  });
  if (!response.ok) throw new SettingsRequestError(response.status);
  return parseFloristSettings(await response.json());
}

export function FloristSettingsConsole({ canManage }: { canManage: boolean }) {
  const [saved, setSaved] = useState<StoredFloristSettings | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [conflict, setConflict] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [error, setError] = useState("");
  const nextId = useRef(0);
  const saveInFlight = useRef(false);

  const load = useCallback(async (preserveDraft = false, signal?: AbortSignal) => {
    setLoading(true);
    setError("");
    setFeedback("");
    try {
      const result = await requestSettings(undefined, signal);
      if (signal?.aborted) return;
      setSaved(result);
      if (!preserveDraft) {
        nextId.current = result.windows.length;
        setDraft(makeDraft(result));
      }
      setConflict(false);
      if (preserveDraft) setFeedback("Güncel sürüm alındı. Düzenlediğiniz ayarları kontrol edip kaydedebilirsiniz.");
    } catch (caught) {
      if (signal?.aborted) return;
      setError(caught instanceof SettingsRequestError && caught.status === 403
        ? "Bu mağazanın çiçekçi ayarlarını görüntüleme yetkiniz yok."
        : "Çiçekçi ayarları yüklenemedi.");
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void load(false, controller.signal);
    return () => controller.abort();
  }, [load]);

  function updateDraft(change: Partial<Draft>) {
    setFeedback("");
    setDraft((current) => current ? { ...current, ...change } : current);
  }

  function updateWindow(id: number, change: Partial<Omit<WindowDraft, "id">>) {
    if (draft) updateDraft({ windows: draft.windows.map((entry) => entry.id === id ? { ...entry, ...change } : entry) });
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!draft || !saved || !canManage || loading || saveInFlight.current || conflict) return;
    setError("");
    setFeedback("");
    let update: FloristSettingsUpdate;
    try {
      update = parseFloristSettingsUpdate({
        expectedVersion: saved.version,
        settings: {
          enabled: draft.enabled,
          orderDays: Number(draft.orderDays),
          sameDayCutoff: draft.sameDayCutoff,
          windows: draft.windows
            .map(({ start, end, capacity }) => ({ start, end, capacity: Number(capacity) }))
            .sort((left, right) => left.start.localeCompare(right.start)),
        },
      });
    } catch (caught) {
      if (caught instanceof FloristSettingsError) setError(VALIDATION_MESSAGES[caught.code]);
      return;
    }

    saveInFlight.current = true;
    setSaving(true);
    try {
      const result = await requestSettings(update);
      setSaved(result);
      nextId.current = result.windows.length;
      setDraft(makeDraft(result));
      setFeedback("Çiçekçi ayarları kaydedildi.");
    } catch (caught) {
      if (caught instanceof SettingsRequestError && caught.status === 409) {
        setConflict(true);
        setError("Ayarlar başka bir oturumda değişti. Düzenlemelerinizi kaydetmeden önce güncel sürümü yükleyin.");
      } else {
        setError(caught instanceof SettingsRequestError && caught.status === 403
          ? "Bu mağazanın çiçekçi ayarlarını değiştirme yetkiniz yok."
          : "Çiçekçi ayarları kaydedilemedi. Değişiklikleriniz bu sayfada duruyor.");
      }
    } finally {
      saveInFlight.current = false;
      setSaving(false);
    }
  }

  const disabled = !canManage || loading || saving;
  return (
    <PanelPageShell>
      <PanelPageHeader title="Çiçekçi Modülü" />
      <h1 className={styles.srOnly}>Çiçekçi Modülü</h1>
      <Link className={styles.backLink} href="/products/extras">Ekstralara dön</Link>
      {!draft && loading ? <p className={styles.muted} role="status">Çiçekçi ayarları yükleniyor…</p> : null}
      {!draft && error ? <p className={styles.error} role="alert">
        {error} <button className="button button-secondary" type="button" onClick={() => void load()}>Tekrar dene</button>
      </p> : null}
      {draft && saved ? (
        <form className={styles.form} onSubmit={save}>
          <fieldset className={styles.formSection} disabled={disabled}>
            <legend>Teslimat ayarları</legend>
            <div className={floristStyles.activation}>
              <label className={styles.toggle}>
                <span>Çiçek teslimatını etkinleştir
                  <small>Müşteri ödeme adımında gün ve saat seçebilir, alıcı bilgilerini ve kart notunu ekleyebilir.</small>
                </span>
                <input type="checkbox" role="switch" checked={draft.enabled} onChange={(event) => updateDraft({ enabled: event.currentTarget.checked })} />
              </label>
              <PanelStatusBadge tone={saved.enabled ? "success" : "neutral"}>{saved.enabled ? "Mağazada açık" : "Mağazada kapalı"}</PanelStatusBadge>
            </div>
            <div className={styles.fieldGrid}>
              <label>
                Seçilebilir teslimat günleri
                <input name="orderDays" type="number" min={FLORIST_MIN_ORDER_DAYS} max={FLORIST_MAX_ORDER_DAYS} step={1} required value={draft.orderDays} onChange={(event) => updateDraft({ orderDays: event.currentTarget.value })} />
                <small>Bugün dahil.</small>
              </label>
              <label>
                Aynı gün için son sipariş saati
                <input name="sameDayCutoff" type="time" required value={draft.sameDayCutoff} onChange={(event) => updateDraft({ sameDayCutoff: event.currentTarget.value })} />
                <small>Türkiye saati.</small>
              </label>
            </div>
          </fieldset>

          <fieldset className={styles.formSection} disabled={disabled}>
            <legend>Teslimat aralıkları</legend>
            <p className={styles.help}>{saved.version === 0 ? "Örnek saatleri ve sipariş sınırlarını kaydetmeden önce düzenleyin. " : ""}Sınır, her teslimat günü için saat aralığı başına uygulanır.</p>
            <div className={floristStyles.windows}>
              {draft.windows.map((entry, index) => (
                <div className={floristStyles.window} key={entry.id} role="group" aria-label={`Teslimat aralığı ${index + 1}`}>
                  <div className={`${styles.fieldGrid} ${floristStyles.windowFields}`}>
                    <label>Başlangıç
                      <input type="time" required value={entry.start} onChange={(event) => updateWindow(entry.id, { start: event.currentTarget.value })} />
                    </label>
                    <label>Bitiş
                      <input type="time" required value={entry.end} onChange={(event) => updateWindow(entry.id, { end: event.currentTarget.value })} />
                    </label>
                    <label>Sipariş sınırı
                      <input type="number" min={1} max={FLORIST_MAX_CAPACITY} step={1} required value={entry.capacity} onChange={(event) => updateWindow(entry.id, { capacity: event.currentTarget.value })} />
                    </label>
                  </div>
                  {canManage ? <button className={styles.danger} type="button" aria-label={`${index + 1}. aralığı kaldır`} disabled={draft.windows.length === 1} onClick={() => updateDraft({ windows: draft.windows.filter(({ id }) => id !== entry.id) })}>
                    <Trash2 size={16} aria-hidden="true" /><span>Kaldır</span>
                  </button> : null}
                </div>
              ))}
            </div>
            {canManage ? <button className={`button button-secondary ${floristStyles.add}`} type="button" disabled={draft.windows.length >= FLORIST_MAX_WINDOWS} onClick={() => updateDraft({ windows: [...draft.windows, { id: nextId.current++, start: "", end: "", capacity: "10" }] })}>
              <Plus aria-hidden="true" />Saat aralığı ekle
            </button> : null}
          </fieldset>

          {error ? <p className={styles.error} role="alert">{error}</p> : null}
          {feedback ? <p className={styles.muted} role="status">{feedback}</p> : null}
          {canManage ? <div className={`${styles.formActions} ${floristStyles.actions}`}>
            {conflict ? <button className="button button-secondary" type="button" disabled={loading} onClick={() => void load(true)}>Güncel sürümü yükle</button> : null}
            <button className="button button-primary" type="submit" disabled={disabled || conflict}>{saving ? "Kaydediliyor…" : "Kaydet"}</button>
          </div> : null}
        </form>
      ) : null}
    </PanelPageShell>
  );
}
