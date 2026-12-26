"use client";

import { useActionState } from "react";
import { ResultMessage } from "@/shared/components/result-message";
import { redeemReward } from "../server/actions";
import type { Reward } from "../server/points";

export function RewardList({ rewards, balance }: { rewards: Reward[]; balance: number }) {
  const [state, redeem, pending] = useActionState(redeemReward, {});
  return (
    // The message stays in view only while this list is on the screen.
    <div>
      <ResultMessage state={state} />
      <ul className="rows">
        {rewards.map((reward) => (
          <li key={reward.id}>
            <span>
              <strong>{reward.discount_percent}%</strong> de descuento por {reward.points} puntos
            </span>{" "}
            {balance >= reward.points ? (
              <form action={() => redeem(reward)}>
                <button
                  disabled={pending}
                  aria-label={`Canjear ${reward.discount_percent}% de descuento`}
                >
                  Canjear
                </button>
              </form>
            ) : (
              <span>Te faltan {reward.points - balance} puntos</span>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
