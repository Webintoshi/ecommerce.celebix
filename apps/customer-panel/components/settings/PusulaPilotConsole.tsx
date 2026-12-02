"use client";

import { Plug } from "lucide-react";
import { useState } from "react";

import { PanelDataTable, PanelStatusBadge } from "@/components/panel/PanelPageShell";
import panelStyles from "@/components/panel/panel-shell.module.css";
import type { PusulaPreview } from "@/lib/pusula/preview";
import styles from "./pusula-pilot.module.css";

const priceFormat = new Intl.NumberFormat("tr-TR", { style: "currency", currency: "TRY" });
const countFormat = new Intl.NumberFormat("tr-TR");
const messages: Record<string, string> = {
  pusula_connection_invalid: "Pusula servisinin HTTPS adresini ve erişim ayarlarını kontrol edin.",
  pusula_credentials_rejected: "Pusula, bağlantı bilgilerini kabul etmedi.",
  pusula_invalid_response: "Pusula’dan gelen ürün listesi okunamadı.",
  pusula_response_too_large: "Pusula’dan gelen ürün listesi tek istekte okunamayacak kadar büyük.",
  unauthenticated: "Bağlantıyı test etmek için tekrar giriş yapın.",
};
const defaultError = "Pusula’ya şu anda ulaşılamıyor. Biraz sonra tekrar deneyin.";
const comparisonLabels = { matched: "Eşleşti", unmatched: "Katalogda bulunamadı", ambiguous: "Eşleşme belirsiz" };

type PreviewState =
  | { kind: "idle" | "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; preview: PusulaPreview };

function formatPrice(cents: number | null) {
  return cents === null ? "—" : priceFormat.format(cents / 100);
}

export function PusulaPilotConsole({ configured }: { configured: boolean }) {
  const [state, setState] = useState<PreviewState>({ kind: "idle" });

  async function testConnection() {
    if (!configured || state.kind === "loading") return;
    setState({ kind: "loading" });
    try {
      const response = await fetch("/api/settings/integrations/pusula/preview", {
        method: "POST",
        cache: "no-store",
        credentials: "same-origin",
      });
      if (!response.ok) {
        const data = await response.json().catch(() => null) as { error?: string } | null;
        const message = data?.error && Object.hasOwn(messages, data.error) ? messages[data.error]! : defaultError;
        setState({ kind: "error", message });
        return;
      }
      const preview = await response.json() as PusulaPreview;
      if (!Array.isArray(preview.sample) || !Number.isSafeInteger(preview.received) || !Number.isSafeInteger(preview.skipped)) {
        setState({ kind: "error", message: defaultError });
        return;
      }
      setState({ kind: "ready", preview });
    } catch {
      setState({ kind: "error", message: defaultError });
    }
  }

  return <section className={styles.card} aria-labelledby="pusula-heading">
    <header className={styles.header}>
      <div className={styles.title}>
        <span className={styles.icon}><Plug size={20} aria-hidden="true" /></span>
        <div><h2 id="pusula-heading">Pusula</h2><p>Ürün ve fiyat önizlemesi</p></div>
      </div>
      <button className={panelStyles.primaryAction} type="button" disabled={!configured || state.kind === "loading"} onClick={testConnection}>
        {state.kind === "loading" ? "Bağlantı test ediliyor…" : "Bağlantıyı test et"}
      </button>
    </header>
    {!configured ? <p className={styles.message}>Bağlantı için Pusula’nın HTTPS servis adresi ve okuma yetkisi gerekli.</p> : null}
    <div role="status" className={styles.status}>
      {state.kind === "loading" ? "Pusula kataloğu okunuyor…" : null}
      {state.kind === "ready" ? <><strong>{countFormat.format(state.preview.received)} kayıt okundu</strong>
        {state.preview.skipped > 0 ? <span>{countFormat.format(state.preview.skipped)} kayıt önizlemeye uygun değildi.</span> : null}
      </> : null}
    </div>
    {state.kind === "error" ? <p role="alert" className={styles.message}>{state.message}</p> : null}
    {state.kind === "ready" ? (
      state.preview.sample.length > 0 ? <div className={styles.results}>
        <h3>İlk {countFormat.format(state.preview.sample.length)} ürün</h3>
        <div tabIndex={0} role="region" aria-label="Pusula ürün ve fiyat önizlemesi" className={styles.resultsTable}>
          <PanelDataTable label="Pusula ürün ve fiyat önizlemesi">
            <thead><tr>
              <th scope="col">Ürün</th><th scope="col">Stok kodu</th><th scope="col">Barkod</th>
              <th scope="col">Pusula fiyatı</th><th scope="col">Mağaza fiyatı</th><th scope="col">Eşleşme</th>
            </tr></thead>
            <tbody>{state.preview.sample.map((row) => <tr key={row.externalId}>
              <th scope="row">{row.name}</th><td>{row.sku ?? "—"}</td><td>{row.barcode ?? "—"}</td>
              <td>{formatPrice(row.priceCents)}</td>
              <td>{formatPrice(row.comparison.kind === "matched" ? row.comparison.currentPriceCents : null)}</td>
              <td><PanelStatusBadge tone={row.comparison.kind === "matched" ? "success" : row.comparison.kind === "ambiguous" ? "warning" : "neutral"}>
                {comparisonLabels[row.comparison.kind]}
              </PanelStatusBadge></td>
            </tr>)}</tbody>
          </PanelDataTable>
        </div>
      </div> : <p className={styles.message}>Önizlemeye uygun ürün bulunamadı.</p>
    ) : null}
  </section>;
}
