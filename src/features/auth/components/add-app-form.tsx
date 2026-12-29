"use client";

import { useActionState } from "react";
import { addApp, confirmSecondStep, type NewAppState } from "../server/second-step";
import { AppCodeForm } from "./app-code-form";

/** Shows the QR code to add the authenticator app of an admin, and asks for its first code. */
export function AddAppForm({ next }: { next?: string }) {
  const [{ app, message }, show, pending] = useActionState<NewAppState>(
    addApp.bind(null, next),
    {},
  );
  return (
    <>
      <p>
        Los admins entran con su contraseña y con un código que cambia cada 30 segundos. Lo muestra
        una aplicación gratuita en tu celular, como Google Authenticator.
      </p>
      <ol>
        <li>Instala la aplicación en tu celular.</li>
        <li>Muestra el código QR y escanéalo con ella.</li>
        <li>Escribe aquí los 6 números que muestra.</li>
      </ol>
      <form action={show}>
        <button className={app ? "secondary" : undefined} disabled={pending}>
          {app ? "Mostrar otro código QR" : "Mostrar el código QR"}
        </button>
        {message && <p role="alert">{message}</p>}
      </form>
      {app && (
        <>
          {/* Each time it is another key, and the codes of the previous one are wrong. */}
          <p>
            Solo sirve este código QR. Si antes escaneaste otro para Weekend, borra esa cuenta de la
            aplicación.
          </p>
          {/* next/image does not accept an image that is in the address. */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="qr-code" src={app.qrCode} alt="Código QR para la aplicación" />
          <p>
            ¿Estás en el celular? <a href={app.link}>Abrir la aplicación</a>, o escribe en ella esta
            clave: <code className="app-key">{app.secret}</code>
          </p>
          <p>No compartas el código QR ni la clave: con ellos se puede entrar en tu lugar.</p>
          <AppCodeForm
            action={confirmSecondStep.bind(null, next)}
            submitLabel="Activar y entrar"
            autoFocus={false}
          />
        </>
      )}
    </>
  );
}
