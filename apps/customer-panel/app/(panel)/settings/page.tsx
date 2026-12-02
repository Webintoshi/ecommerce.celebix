import { commercialNavigationLocks } from "@/lib/commercial-packages/route-model";

import { SettingsOverview } from "@/components/settings/SettingsOverview";
import { requireServerPanelAccess } from "@/lib/server-access";
import { canUsePusulaPilot } from "@/lib/server-pusula/config";

export default async function SettingsPage() {
  const { tenantContext } = await requireServerPanelAccess();
  return <SettingsOverview lockedNavigationHrefs={commercialNavigationLocks(tenantContext)} showPusula={canUsePusulaPilot(tenantContext)} />;
}
