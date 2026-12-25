import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { RewardForm } from "@/features/points/components/reward-form";
import { listRewards } from "@/features/points/server/points";

export const metadata: Metadata = { title: "Beneficios" };

export default async function AdminPointsPage() {
  await requireAdmin();
  const rewards = await listRewards();
  return (
    <>
      <h1>Beneficios</h1>
      <p>Los cambios valen para los canjes nuevos. Los códigos ya entregados no cambian.</p>
      <ul>
        {rewards.map((reward, index) => (
          <li key={reward.id}>
            <h2>Beneficio {index + 1}</h2>
            <RewardForm reward={reward} name={`Beneficio ${index + 1}`} />
          </li>
        ))}
      </ul>
    </>
  );
}
