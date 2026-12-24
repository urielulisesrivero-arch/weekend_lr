import Link from "next/link";
import { requireProfile } from "@/features/auth/server/session";
import { MovementList, RedemptionList } from "@/features/points/components/points-history";
import { RewardList } from "@/features/points/components/reward-list";
import {
  getBalance,
  listMovements,
  listRedemptions,
  listRewards,
} from "@/features/points/server/points";

export default async function PointsPage() {
  const profile = await requireProfile();
  const [balance, rewards, redemptions, movements] = await Promise.all([
    getBalance(profile.id),
    listRewards(),
    listRedemptions(profile.id),
    listMovements(profile.id),
  ]);
  return (
    <>
      <h1>Mis puntos</h1>
      <p>
        <strong>Tienes {balance} puntos.</strong>
      </p>
      <p>
        Sumas puntos con cada turno confirmado. Si el turno es un jueves, sumas el doble. Los turnos
        con el descuento de cumpleaños no suman.
      </p>
      <h2>Beneficios</h2>
      <p>Puedes usar un solo descuento por turno. No se suma a otras promociones.</p>
      <RewardList rewards={rewards} balance={balance} />
      <h2>Mis códigos</h2>
      <RedemptionList redemptions={redemptions} />
      <h2>Movimientos</h2>
      <MovementList movements={movements} />
      <Link href="/bookings/new">Reservar un turno</Link> <Link href="/profile">Mi perfil</Link>
    </>
  );
}
