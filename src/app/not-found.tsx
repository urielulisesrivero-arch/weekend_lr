import type { Metadata } from "next";
import { Link } from "@/shared/components/link";

export const metadata: Metadata = { title: "No encontramos esta página" };

export default function NotFound() {
  return (
    <>
      <h1>No encontramos esta página</h1>
      <p>Es posible que el enlace esté mal escrito o que la página ya no exista.</p>
      <Link href="/" className="button">
        Ir al inicio
      </Link>
    </>
  );
}
