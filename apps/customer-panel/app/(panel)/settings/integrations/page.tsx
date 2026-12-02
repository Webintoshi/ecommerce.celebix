import { notFound } from "next/navigation";

import { PanelPageShell } from "@/components/panel/PanelPageShell";
import { PusulaPilotConsole } from "@/components/settings/PusulaPilotConsole";
import { requireServerPanelAccess } from "@/lib/server-access";
import { canUsePusulaPilot, pusulaConnection } from "@/lib/server-pusula/config";

export default async function SettingsIntegrationsPage() {
  const { tenantContext } = await requireServerPanelAccess();
  if (!canUsePusulaPilot(tenantContext)) notFound();
  return <PanelPageShell><PusulaPilotConsole configured={pusulaConnection() !== null} /></PanelPageShell>;
}
