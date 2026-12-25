import { requireAdmin } from "@/features/auth/server/session";
import { MissionRequests } from "@/features/missions/components/mission-requests";
import { MissionsEditor } from "@/features/missions/components/missions-editor";
import { listMissionRequests, listMissions } from "@/features/missions/server/list-missions";

export default async function AdminMissionsPage() {
  await requireAdmin();
  const [requests, missions] = await Promise.all([listMissionRequests(), listMissions()]);
  return (
    <>
      <h1>Misiones</h1>
      <MissionRequests requests={requests} />
      <MissionsEditor missions={missions} />
    </>
  );
}
