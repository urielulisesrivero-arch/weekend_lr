import { getBalance, listRewards } from "@/features/points/server/points";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { listServices } from "@/features/services/server/list-services";
import { listVisits } from "../server/list-visits";
import { VisitForm } from "./visit-form";
import { VisitList } from "./visit-list";

/** The points of a customer without an account, and what gives them. */
export async function CustomerVisits({
  customer,
}: {
  customer: { id: string; birth_date: string | null; balance: number };
}) {
  const [points, rewards, services, visits] = await Promise.all([
    getBalance(customer.id),
    listRewards(),
    listServices(),
    listVisits(customer.id),
  ]);
  const today = shopToday();
  return (
    <>
      <p>
        <strong>Tiene {points} puntos.</strong> No usa la página, así que los cargas tú.
      </p>
      <h2>Cargar una visita</h2>
      <VisitForm
        customerId={customer.id}
        services={services.filter(({ active }) => active)}
        rewards={rewards.filter((reward) => reward.points <= points)}
        hasBirthDate={customer.birth_date !== null}
        cameToday={visits.some(
          (visit) => visit.status === "confirmed" && visit.booking_date === today,
        )}
        today={today}
        balance={customer.balance}
      />
      <h2>Últimas visitas</h2>
      <VisitList customerId={customer.id} visits={visits} />
    </>
  );
}
