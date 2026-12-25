"use client";

/** Replaces the page when something fails, such as sending a form without a connection. */
export default function ErrorPage() {
  return (
    <>
      <h1>Algo salió mal</h1>
      <p>
        Revisa tu conexión e intenta de nuevo. Si estabas enviando algo, comprueba si se guardó
        antes de repetirlo.
      </p>
      <button onClick={() => location.reload()}>Volver a cargar</button>
    </>
  );
}
