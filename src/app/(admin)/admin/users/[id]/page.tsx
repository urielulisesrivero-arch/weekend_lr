import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { requireAdmin } from "@/features/auth/server/session";
import { BalanceHistory } from "@/features/payments/components/balance-history";
import { NoteForm } from "@/features/payments/components/note-form";
import { describeBalance } from "@/features/payments/domain/balance";
import { getAccount } from "@/features/payments/server/balance";
import { CustomerForm } from "@/features/users/components/customer-form";
import { EraseForm } from "@/features/users/components/erase-form";
import { PhoneLink } from "@/features/users/components/phone-link";
import { CustomerVisits } from "@/features/visits/components/customer-visits";
import { Link } from "@/shared/components/link";
import { OnceNotice } from "@/shared/components/once-notice";

export const metadata: Metadata = { title: "Cliente" };

export default async function CustomerAccountPage({ params }: PageProps<"/admin/users/[id]">) {
  await requireAdmin();
  const { id } = await params;
  const account = await getAccount(id);
  if (!account) notFound();
  const hasAccount = account.email !== null;
  return (
    <>
      <h1>{hasAccount ? `Saldo y notas de ${account.full_name}` : account.full_name}</h1>
      <OnceNotice name="added">Agregamos al cliente. Ya puedes cargar su visita.</OnceNotice>
      {account.phone && (
        <p>
          Teléfono: <PhoneLink customer={account} />
        </p>
      )}
      {!hasAccount && (
        <>
          <CustomerVisits customer={account} />
          <h2>Sus datos</h2>
          <CustomerForm customer={account} />
          <h2>Saldo</h2>
        </>
      )}
      <p>
        <strong>{describeBalance(account.balance)}.</strong>
      </p>
      <h2>Agregar una nota</h2>
      <p>
        El monto se suma o se resta del saldo.{" "}
        {hasAccount && "El cliente ve su saldo, pero no las notas. "}Las notas no se pueden borrar:
        para corregir un monto, agrega otra.
      </p>
      <NoteForm customerId={account.id} />
      <h2>Historial</h2>
      <BalanceHistory movements={account.movements} />
      {account.role === "customer" && (
        <>
          <h2>Eliminar sus datos</h2>
          <p>
            {hasAccount
              ? "Hazlo solo si te lo pide. Antes comprueba que la cuenta es suya, por ejemplo con un mensaje a su teléfono, y arregla su saldo si tiene."
              : "Hazlo solo si te lo pide, o si lo agregaste por error. Antes arregla su saldo si tiene."}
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
