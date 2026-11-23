import { isMerchantActionAllowed } from "@celebix/saas-contracts";
import { notFound } from "next/navigation";
import { FloristSettingsConsole } from "@/components/catalog-admin/extras/FloristSettingsConsole";
import { requireServerPanelAccess } from "@/lib/server-access";

export default async function FloristSettingsPage() {
  const { tenantContext } = await requireServerPanelAccess();
  const role = tenantContext.membership.role;
  if (!isMerchantActionAllowed(role, "catalog_admin.read")) notFound();

  return <FloristSettingsConsole canManage={isMerchantActionAllowed(role, "catalog_admin.manage")} />;
}
