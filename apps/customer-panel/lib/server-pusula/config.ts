import "server-only";

import { isMerchantActionAllowed, type TenantContext } from "@celebix/saas-contracts";
import type { PusulaConnection } from "./connector.ts";

type PusulaEnvironment = Readonly<Record<string, string | undefined>>;

export function canUsePusulaPilot(
  context: TenantContext,
  env: PusulaEnvironment = process.env,
): boolean {
  return context.store.status === "active"
    && context.store.id === env.CELEBIX_PUSULA_PILOT_STORE_ID
    && isMerchantActionAllowed(context.membership.role, "integrations.manage");
}

export function pusulaConnection(env: PusulaEnvironment = process.env): PusulaConnection | null {
  const baseUrl = env.CELEBIX_PUSULA_PILOT_BASE_URL;
  const username = env.CELEBIX_PUSULA_PILOT_USER;
  const password = env.CELEBIX_PUSULA_PILOT_PASSWORD;
  if (!baseUrl || !username || !password) return null;
  return { baseUrl, username, password };
}
