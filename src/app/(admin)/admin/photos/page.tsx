import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { HomePhotosEditor } from "@/features/home-photos/components/home-photos-editor";
import { listHomePhotos } from "@/features/home-photos/server/list-home-photos";

export const metadata: Metadata = { title: "Fotos del inicio" };

export default async function AdminPhotosPage() {
  await requireAdmin();
  return (
    <>
      <h1>Fotos del inicio</h1>
      <HomePhotosEditor photos={await listHomePhotos()} />
    </>
  );
}
