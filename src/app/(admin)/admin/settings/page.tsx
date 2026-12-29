import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { SettingsHistory } from "@/features/settings/components/settings-history";
import { listSettingsChanges } from "@/features/settings/server/changes";
import { getSettings } from "@/features/settings/server/settings";

export const metadata: Metadata = { title: "Pagos y contacto" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  const [settings, changes] = await Promise.all([getSettings(), listSettingsChanges()]);
  return (
    <>
      <h1>Pagos y contacto</h1>
      <SettingsForm settings={settings} />
      <SettingsHistory changes={changes} />
    </>
  );
}
