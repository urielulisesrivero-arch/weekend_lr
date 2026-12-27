import { countMissionRequests } from "@/features/missions/server/list-missions";
import { PendingCount } from "@/shared/components/pending-count";

/** For the menu. Being a page, it counts again every time that the admin opens another one. */
export default async function PendingMissions() {
  return <PendingCount count={await countMissionRequests()} />;
}
