import type { Metadata } from "next";
import { requireAdmin } from "@/features/auth/server/session";
import { ComposeNews } from "@/features/news/components/compose-news";
import { SentNews } from "@/features/news/components/sent-news";
import { listNewsMessages } from "@/features/news/server/messages";
import { emailConfig } from "@/shared/lib/email";

export const metadata: Metadata = { title: "Novedades" };

/** In seconds. Sending to many people takes longer than a normal page. */
export const maxDuration = 60;

export default async function AdminNewsPage() {
  await requireAdmin();
  const messages = await listNewsMessages();
  const ready = emailConfig() !== null;
  return (
    <>
      <h1>Novedades</h1>
      {!ready && (
        <p role="status">
          El envío de correos todavía no está configurado. Puedes escribir y ver la vista previa,
          pero no enviar.
        </p>
      )}
      <ComposeNews ready={ready} />
      {messages.length > 0 && (
        <section aria-labelledby="sent-title">
          <h2 id="sent-title">Últimos mensajes</h2>
          <ul>
            {messages.map((message) => (
              <SentNews key={message.id} message={message} ready={ready} />
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
