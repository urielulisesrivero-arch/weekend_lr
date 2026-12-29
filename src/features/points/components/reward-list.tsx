"use client";

import { useActionState } from "react";
import { Comb } from "@/shared/components/comb";
import { ConfirmButton } from "@/shared/components/confirm-button";
import { ResultMessage } from "@/shared/components/result-message";
import { redeemReward } from "../server/actions";
import type { Reward } from "../server/points";

export function RewardList({ rewards, balance }: { rewards: Reward[]; balance: number }) {
  const [state, redeem, pending] = useActionState(redeemReward, {});
  return (
    // The message stays in view only while this list is on the screen.
    <div>
      <ResultMessage state={state} />
      <ul className="rewards">
        {rewards.map((reward) => (
          <li key={reward.id} className={balance >= reward.points ? "ready" : undefined}>
            <span>
              <strong>{reward.discount_percent}%</strong> <span>de descuento</span>
            </span>{" "}
            <Comb value={balance} max={reward.points} teeth={16} />
            <span>{reward.points} puntos</span>{" "}
            {balance >= reward.points ? (
              <ConfirmButton
                label="Canjear"
                icon="points"
                tone="primary"
                name={`Canjear ${reward.discount_percent}% de descuento`}
                warning={`Usas ${reward.points} puntos y te quedan ${balance - reward.points}. Recibes un código para un solo turno.`}
                action={() => redeem(reward)}
                disabled={pending}
              />
            ) : (
              <span className="soft">Te faltan {reward.points - balance}</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
