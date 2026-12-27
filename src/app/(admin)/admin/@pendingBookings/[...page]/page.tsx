import { countPendingBookings } from "@/features/bookings/server/list-bookings-to-review";
import { PendingCount } from "@/shared/components/pending-count";

/** For the menu. Being a page, it counts again every time that the admin opens another one. */
export default async function PendingBookings() {
  return <PendingCount count={await countPendingBookings()} />;
}
