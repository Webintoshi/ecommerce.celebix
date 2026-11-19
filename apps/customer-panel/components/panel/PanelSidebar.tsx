"use client";

import { X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import {
  useEffect,
  useRef,
  useState,
  type MouseEvent,
  type TouchEvent,
} from "react";
import type { PanelClientChromeModel } from "@/lib/panel-ui/client-chrome-model";
import { LogoutButton } from "./LogoutButton";
import { PanelNavigation } from "./PanelNavigation";
import { StoreSwitcher } from "./StoreSwitcher";
import styles from "./panel-shell.module.css";

function PanelBrand({ homeHref, onClick }: { homeHref: "/" | "/orders/quick-links"; onClick?: () => void }) {
  return (
    <Link className={styles.brand} href={homeHref} aria-label="Celebix Panel ana sayfa" onClick={onClick}>
      <span className={styles.brandMark}>
        <Image src="/Logo/celebix-beyaz-logo.svg" width={1540} height={390} alt="Celebix" />
      </span>
    </Link>
  );
}

function StoreIdentity({ model }: { model: PanelClientChromeModel }) {
  const [failedLogoUrl, setFailedLogoUrl] = useState<string | null>(null);
  const displayName = model.storeDisplayName
    ?? model.storeOptions?.find((store) => store.selectionKey === model.activeStoreSelectionKey)?.displayName
    ?? model.storeSlug;
  const logoUrl = model.storeLogoUrl;
  const hasLogo = Boolean(logoUrl && logoUrl !== failedLogoUrl);
  const identity = <span className={styles.merchantIdentityDetail}>
    {hasLogo ? <span className={styles.merchantLogo}>
      <img src={logoUrl!} width={72} height={56} alt="" decoding="async" onError={() => setFailedLogoUrl(logoUrl!)} />
    </span> : null}
    <span className={styles.merchantIdentityCopy}>
      <strong>{displayName}</strong>
      <small>{model.membershipLabel}</small>
    </span>
  </span>;

  return (
    <div className={`${styles.merchantIdentity} ${hasLogo ? styles.merchantIdentityWithLogo : ""}`} aria-label="Etkin mağaza">
      {model.activeStoreSelectionKey && model.storeOptions && model.storeOptions.length > 1 ? (
        <StoreSwitcher stores={model.storeOptions} activeStoreSelectionKey={model.activeStoreSelectionKey}>{identity}</StoreSwitcher>
      ) : (
        identity
      )}
    </div>
  );
}

function SidebarFooter({ homeHref, onBrandClick }: { homeHref: "/" | "/orders/quick-links"; onBrandClick?: () => void }) {
  return (
    <div className={styles.sidebarFooter}>
      <PanelBrand homeHref={homeHref} onClick={onBrandClick} />
      <LogoutButton />
    </div>
  );
}

export function PanelSidebar({ model, mode, open = false, onClose, onRestoreFocus }: {
  model: PanelClientChromeModel;
  mode: "desktop" | "drawer";
  open?: boolean;
  onClose?: () => void;
  onRestoreFocus?: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const surfaceRef = useRef<HTMLElement>(null);
  const touchStart = useRef<number | null>(null);
  const touchCurrent = useRef<number | null>(null);
  const [drawerPresent, setDrawerPresent] = useState(open);
  const homeHref = model.navigationMode === "register" && model.cashierOverviewAvailable !== true ? "/orders/quick-links" : "/";

  useEffect(() => {
    if (mode !== "drawer") return;
    if (open) {
      setDrawerPresent(true);
      closeRef.current?.focus();
      return;
    }
    if (!drawerPresent) return;
    let active = true;
    let timer: number | undefined;
    const finish = () => {
      if (!active) return;
      active = false;
      if (timer !== undefined) window.clearTimeout(timer);
      setDrawerPresent(false);
      onRestoreFocus?.();
    };
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) finish();
    else {
      const animations = surfaceRef.current?.getAnimations?.();
      if (animations) void Promise.allSettled(animations.map(animation => animation.finished)).then(finish);
      // Hidden tabs, viewport changes and older browsers may not dispatch a transition completion.
      timer = window.setTimeout(finish, 250);
    }
    return () => { active = false; if (timer !== undefined) window.clearTimeout(timer); };
  }, [drawerPresent, mode, onRestoreFocus, open]);

  useEffect(() => {
    if (mode !== "drawer" || !drawerPresent) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose?.();
        return;
      }
      if (event.key !== "Tab") return;

      const focusable = Array.from(surfaceRef.current?.querySelectorAll<HTMLElement>(
        'summary, a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])',
      ) ?? []).filter((element) => {
        const closedDetails = element.closest("details:not([open])");
        return element.getClientRects().length > 0
          && (!closedDetails || closedDetails.querySelector("summary") === element);
      });
      if (!focusable.length) {
        event.preventDefault();
        return;
      }

      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || !surfaceRef.current?.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !surfaceRef.current?.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [drawerPresent, mode, onClose]);

  function finishSwipe() {
    if (
      touchStart.current !== null
      && touchCurrent.current !== null
      && touchCurrent.current - touchStart.current >= 64
    ) {
      onClose?.();
    }
    touchStart.current = null;
    touchCurrent.current = null;
  }

  function handleNavigationClick(event: MouseEvent<HTMLDivElement>) {
    if ((event.target as HTMLElement).closest("a")) onClose?.();
  }

  if (mode === "drawer") {
    return open || drawerPresent ? (
          <>
            <button
              data-closing={!open ? "" : undefined}
              type="button"
              className={styles.drawerBackdrop}
              aria-label="Panel menüsünü kapat"
              onClick={onClose}
            />
            <aside
              data-closing={!open ? "" : undefined}
              ref={surfaceRef}
              id="panel-mobile-drawer"
              className={styles.drawerSurface}
              role="dialog"
              aria-modal="true"
              aria-label="Mobil panel menüsü"
              onTouchStart={(event: TouchEvent<HTMLElement>) => {
                touchStart.current = event.touches[0]?.clientX ?? null;
                touchCurrent.current = touchStart.current;
              }}
              onTouchMove={(event: TouchEvent<HTMLElement>) => {
                touchCurrent.current = event.touches[0]?.clientX ?? touchCurrent.current;
              }}
              onTouchEnd={finishSwipe}
              onTouchCancel={finishSwipe}
            >
              <div className={styles.drawerHeader}>
                <StoreIdentity model={model} />
                <button
                  ref={closeRef}
                  type="button"
                  className={styles.drawerClose}
                  aria-label="Panel menüsünü kapat"
                  onClick={onClose}
                >
                  <X aria-hidden="true" />
                </button>
              </div>
              <div className={styles.drawerNavigation} onClick={handleNavigationClick}>
                <PanelNavigation mode="drawer" analyticsAvailable={model.analyticsAvailable} navigationMode={model.navigationMode} staffManagementAvailable={model.staffManagementAvailable} cashierOverviewAvailable={model.cashierOverviewAvailable} cashierOrdersAvailable={model.cashierOrdersAvailable} cashierAccountingAvailable={model.cashierAccountingAvailable} accountingCommissionsAvailable={model.accountingCommissionsAvailable} lockedNavigationHrefs={model.lockedNavigationHrefs} />
              </div>
              <SidebarFooter homeHref={homeHref} onBrandClick={onClose} />
            </aside>
          </>
    ) : null;
  }

  return (
    <aside className={styles.desktopSidebar}>
      <StoreIdentity model={model} />
      <PanelNavigation mode={mode} analyticsAvailable={model.analyticsAvailable} navigationMode={model.navigationMode} staffManagementAvailable={model.staffManagementAvailable} cashierOverviewAvailable={model.cashierOverviewAvailable} cashierOrdersAvailable={model.cashierOrdersAvailable} cashierAccountingAvailable={model.cashierAccountingAvailable} accountingCommissionsAvailable={model.accountingCommissionsAvailable} lockedNavigationHrefs={model.lockedNavigationHrefs} />
      <SidebarFooter homeHref={homeHref} />
    </aside>
  );
}
