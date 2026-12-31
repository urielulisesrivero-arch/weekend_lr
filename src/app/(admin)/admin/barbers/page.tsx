import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { BarbersEditor } from "@/features/barbers/components/barbers-editor";
import { listBarbers } from "@/features/barbers/server/list-barbers";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { OnceNotice } from "@/shared/components/once-notice";

export const metadata: Metadata = { title: "Barberos" };

export default async function AdminBarbersPage() {
  await requireAdmin();
  return (
    <>
      <h1>Barberos</h1>
      <OnceNotice name="saved">Guardamos el barbero.</OnceNotice>
      <BarbersEditor barbers={await listBarbers()} thisYear={Number(shopToday().slice(0, 4))} />
    </>
  );
}
