"use client";

import { useActionState } from "react";
import { describeStatusToAdmin } from "@/features/bookings/domain/review";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { formatPesos } from "@/features/services/domain/price";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { ResultMessage } from "@/shared/components/result-message";
import { removeVisit } from "../server/actions";
import type { Visit } from "../server/list-visits";

export function VisitList({ customerId, visits }: { customerId: string; visits: Visit[] }) {
  const [state, action, pending] = useActionState(removeVisit.bind(null, customerId), {});
  return (
    <>
      <ResultMessage state={state} />
      {visits.length === 0 && <p>Todavía no tiene visitas.</p>}
      <ul className="rows">
        {visits.map((visit) => {
          const what = `${visit.services.name} del ${formatDate(visit.booking_date)}`;
          const kept = visit.status === "confirmed";
          return (
            <li key={visit.id}>
              <span>
                {formatDate(visit.booking_date)}: <strong>{visit.services.name}</strong>, $
                {formatPesos(visit.price_cents)}
                {kept && `, sumó ${visit.points} puntos`}.
                {visit.admin && (
                  <>
                    <br />
                    {kept ? "La cargó" : "El último cambio lo hizo"} {visit.admin.full_name}.
                  </>
                )}
              </span>{" "}
              {kept ? (
                <ConfirmButton
                  label="Quitar"
                  name={`Quitar: ${what}`}
                  warning="Hazlo solo si la cargaste por error. Se quitan sus puntos y la venta, y vuelven los puntos que usó."
                  action={action}
                  disabled={pending}
                >
                  <input type="hidden" name="id" value={visit.id} />
                </ConfirmButton>
              ) : (
                <span className={`badge ${visit.status}`}>
                  {visit.status === "rejected"
                    ? "Quitada"
                    : describeStatusToAdmin({
                        status: visit.status,
                        paid_with_balance: false,
                        pay_at_shop: true,
                      })}
                </span>
              )}
            </li>
          );
        })}
      </ul>
    </>
  );
}
