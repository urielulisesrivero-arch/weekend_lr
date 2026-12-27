import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/session";
import { BalanceHistory } from "@/features/payments/components/balance-history";
import { NoteForm } from "@/features/payments/components/note-form";
import { describeBalance } from "@/features/payments/domain/balance";
import { getAccount } from "@/features/payments/server/balance";
import { EraseForm } from "@/features/users/components/erase-form";
import { PhoneLink } from "@/features/users/components/phone-link";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Saldo y notas" };

export default async function CustomerAccountPage({ params }: PageProps<"/admin/users/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const account = await getAccount(id);
  if (!account) notFound();
  return (
    <>
      <h1>Saldo y notas de {account.full_name}</h1>
      <p>
        Teléfono: <PhoneLink customer={account} />
      </p>
      <p>
        <strong>{describeBalance(account.balance)}.</strong>
      </p>
      <h2>Agregar una nota</h2>
      <p>
        El monto se suma o se resta del saldo. El cliente ve su saldo, pero no las notas. No se
        pueden borrar: para corregir un monto, agrega otra nota.
      </p>
      <NoteForm customerId={account.id} />
      <h2>Historial</h2>
      <BalanceHistory movements={account.movements} />
      {account.role === "customer" && (
        <>
          <h2>Eliminar sus datos</h2>
          <p>
            Hazlo solo si te lo pide. Antes comprueba que la cuenta es suya, por ejemplo con un
            mensaje a su teléfono, y arregla su saldo si tiene.
          </p>
          <EraseForm customer={account} />
        </>
      )}
      <p>
        <Link href="/admin/users">Usuarios</Link>
      </p>
    </>
  );
}
