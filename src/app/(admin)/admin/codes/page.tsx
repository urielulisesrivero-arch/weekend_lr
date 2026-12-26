import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { CodeActions } from "@/features/points/components/code-actions";
import { CODE_STATUS_LABELS, parseCode } from "@/features/points/domain/code";
import { getCode } from "@/features/points/server/points";
import { formatDate } from "@/features/schedule/domain/closed-date";
import { PhoneLink } from "@/features/users/components/phone-link";
import { Field } from "@/shared/components/field";

export const metadata: Metadata = { title: "Códigos de canje" };

export default async function AdminCodesPage({ searchParams }: PageProps<"/admin/codes">) {
  await requireAdmin();
  const { code: value } = await searchParams;
  const code = parseCode(value);
  const found = code && (await getCode(code));
  return (
    <>
      <h1>Códigos de canje</h1>
      <form aria-label="Comprobar un código">
        <Field
          // A new value replaces what is written in the field.
          key={String(value)}
          label="Código"
          name="code"
          required
          autoComplete="off"
          autoCapitalize="characters"
          defaultValue={code ?? value}
          errors={
            value !== undefined && !code ? ["El código tiene 5 letras o números."] : undefined
          }
        />
        <button>Comprobar</button>
      </form>
      {code && !found && <p role="alert">No existe ningún código {code}.</p>}
      {found && (
        <section key={found.code} aria-labelledby="code-title">
          <h2 id="code-title">Código {found.code}</h2>
          <p>
            Cliente: {found.customer.full_name}. Teléfono: <PhoneLink customer={found.customer} />
          </p>
          <p>
            {found.discount_percent}% de descuento, por {found.points} puntos.
          </p>
          <p>
            <strong>{CODE_STATUS_LABELS[found.status]}.</strong>
            {found.booking &&
              ` Se usó al reservar el turno del ${formatDate(found.booking.booking_date)}.`}
          </p>
          <CodeActions {...found} />
        </section>
      )}
    </>
  );
}
