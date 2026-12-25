import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { SettingsForm } from "@/features/settings/components/settings-form";
import { getSettings } from "@/features/settings/server/settings";

export const metadata: Metadata = { title: "Pagos y contacto" };

export default async function AdminSettingsPage() {
  await requireAdmin();
  return (
    <>
      <h1>Pagos y contacto</h1>
      <SettingsForm settings={await getSettings()} />
    </>
  );
}
