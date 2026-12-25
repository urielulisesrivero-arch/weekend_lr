import Link from "next/link";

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
