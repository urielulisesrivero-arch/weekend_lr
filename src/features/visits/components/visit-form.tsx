"use client";

import { useActionState, useState } from "react";
import { BIRTHDAY_DISCOUNT_PERCENT } from "@/features/birthday-discount/domain/birthday";
import { formatPesos } from "@/features/services/domain/price";
import type { Service } from "@/features/services/server/list-services";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { Icon } from "@/shared/components/icon";
import type { FormState } from "@/shared/lib/form-state";
import { BIRTHDAY, balanceReminder, visitTotal, type VisitReward } from "../domain/visit";
import { addVisit } from "../server/actions";

type Props = {
  customerId: string;
  services: Service[];
  /** The ones that the customer has enough points for. */
  rewards: VisitReward[];
  hasBirthDate: boolean;
  /** Whether there is already a visit today, to notice when it is recorded twice. */
  cameToday: boolean;
  today: string;
  /** In cents. Below zero, the customer owes money. */
  balance: number;
};

/** Records that the customer came today and paid. */
export function VisitForm(props: Props) {
  const { customerId, services, rewards, hasBirthDate, cameToday, today, balance } = props;
  const [serviceId, setServiceId] = useState("");
  const [discountId, setDiscountId] = useState("");
  const [state, action, pending] = useActionState(async (previous: FormState, data: FormData) => {
    const result = await addVisit(customerId, previous, data);
    if (result.success) {
      setServiceId("");
      setDiscountId("");
    }
    return result;
  }, {});
  const service = services.find((item) => item.id === serviceId);
  const reward = rewards.find((item) => item.id === discountId);
  const birthday = discountId === BIRTHDAY;
  const total = service && visitTotal(service, birthday ? BIRTHDAY : (reward ?? null), today);
  const reminder = balanceReminder(balance);
  const gives = total && `suma ${total.points} puntos${reward ? ` y usa ${reward.points}` : ""}`;
  return (
    <div role="group" aria-label="Cargar una visita">
      <p>
        <label htmlFor="visit-service">Qué se hizo hoy</label>
        <br />
        <select
          id="visit-service"
          value={serviceId}
          onChange={(event) => setServiceId(event.target.value)}
        >
          <option value="">Elige el servicio</option>
          {services.map((item) => (
            <option key={item.id} value={item.id}>
              {item.name} (${formatPesos(item.price_cents)})
            </option>
          ))}
        </select>
      </p>
      {(rewards.length > 0 || hasBirthDate) && (
        <p>
          <label htmlFor="visit-discount">Descuento</label>
          <br />
          <select
            id="visit-discount"
            value={discountId}
            onChange={(event) => setDiscountId(event.target.value)}
          >
            <option value="">Ninguno</option>
            {hasBirthDate && (
              <option value={BIRTHDAY}>Cumpleaños: {BIRTHDAY_DISCOUNT_PERCENT}%</option>
            )}
            {rewards.map((item) => (
              <option key={item.id} value={item.id}>
                {item.discount_percent}% por {item.points} puntos
              </option>
            ))}
          </select>
        </p>
      )}
      {total && (
        <p>
          <strong>Total: ${formatPesos(total.price_cents)}.</strong> Con esta visita {gives}.
        </p>
      )}
      {reminder && (
        <p className="note">
          <Icon name="wallet" />
          <span>{reminder}</span>
        </p>
      )}
      {birthday && <p>Pide el DNI físico para comprobar la fecha.</p>}
      <ConfirmButton
        label="Cargar visita"
        name="Cargar visita de hoy"
        warning={
          total
            ? `${cameToday ? "Ojo: hoy ya tiene una visita cargada. " : ""}${service.name}, $${formatPesos(total.price_cents)}. Confirma solo si ya pagó: ${gives}.`
            : ""
        }
        canUndo
        icon="check"
        tone="primary"
        action={action}
        disabled={pending || !total}
      >
        <input type="hidden" name="service_id" value={serviceId} />
        <input type="hidden" name="price_cents" value={total?.price_cents ?? ""} />
        <input type="hidden" name="birthday" value={String(birthday)} />
        <input type="hidden" name="reward_id" value={reward?.id ?? ""} />
        <input type="hidden" name="reward_points" value={reward?.points ?? ""} />
        <input type="hidden" name="reward_percent" value={reward?.discount_percent ?? ""} />
      </ConfirmButton>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </div>
  );
}
