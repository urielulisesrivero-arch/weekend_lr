import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { ServicesEditor } from "@/features/services/components/services-editor";
import { listServices } from "@/features/services/server/list-services";

export const metadata: Metadata = { title: "Servicios y precios" };

export default async function AdminServicesPage() {
  await requireAdmin();
  return (
    <>
      <h1>Servicios y precios</h1>
      <ServicesEditor services={await listServices()} />
    </>
  );
}
