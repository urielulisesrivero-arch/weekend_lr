import { requireAdmin } from "@/features/auth/server/session";
import { MissionsEditor } from "@/features/missions/components/missions-editor";
import { listMissions } from "@/features/missions/server/list-missions";

export default async function AdminMissionsPage() {
  await requireAdmin();
  return (
    <>
      <h1>Misiones</h1>
      <MissionsEditor missions={await listMissions()} />
    </>
  );
}
