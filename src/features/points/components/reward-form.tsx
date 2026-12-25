"use client";

import { useActionState, useId } from "react";
import { Field } from "@/shared/components/field";
import { saveReward } from "../server/actions";
import type { Reward } from "../server/points";

export function RewardForm({ reward, name }: { reward: Reward; name: string }) {
  const id = useId();
  const [state, action, pending] = useActionState(saveReward.bind(null, reward.id), {});
  const { errors, values } = state;
  return (
    <form action={action} aria-label={name}>
      <div className="fields">
        <Field
          id={`${id}-points`}
          label="Puntos"
          name="points"
          inputMode="numeric"
          required
          defaultValue={values?.points ?? reward.points}
          errors={errors?.points}
        />
        <Field
          id={`${id}-discount`}
          label="Descuento en porcentaje"
          name="discount_percent"
          inputMode="numeric"
          required
          defaultValue={values?.discount_percent ?? reward.discount_percent}
          errors={errors?.discount_percent}
        />
      </div>
      <button disabled={pending}>Guardar cambios</button>
      {state.message && <p role={state.success ? "status" : "alert"}>{state.message}</p>}
    </form>
  );
}
