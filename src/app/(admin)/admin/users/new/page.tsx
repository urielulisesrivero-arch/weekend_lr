import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { CustomerForm } from "@/features/users/components/customer-form";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "Agregar cliente" };

export default async function NewCustomerPage() {
  await requireAdmin();
  return (
    <>
      <h1>Agregar cliente</h1>
      <p>
        Para quien no usa la página, por ejemplo una persona mayor. Suma puntos igual, y tú los
        cargas cada vez que viene. Si ya tiene una cuenta, búscalo en{" "}
        <Link href="/admin/users">Usuarios</Link>.
      </p>
      <CustomerForm customer={null} />
    </>
  );
}
