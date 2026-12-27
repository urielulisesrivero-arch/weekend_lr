"use client";

import { useActionState } from "react";
import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { describeDelivery } from "../domain/message";
import type { NewsMessage } from "../server/messages";
import { continueNews } from "../server/send-actions";
import { NewsPhoto } from "./news-photo";

export function SentNews({ message, ready }: { message: NewsMessage; ready: boolean }) {
  const [state, action, pending] = useActionState(continueNews.bind(null, message.id), {});
  return (
    <li>
      <h3>{message.subject}</h3>
      <p>
        {formatDate(shopToday(new Date(message.created_at)))}. {describeDelivery(message)}
      </p>
      <details>
        <summary>Ver el mensaje</summary>
        <p style={{ whiteSpace: "pre-line", overflowWrap: "anywhere" }}>{message.body}</p>
        {message.photo && <NewsPhoto {...message.photo} />}
      </details>
      {ready && message.pending > 0 && (
        <form action={action}>
          <button disabled={pending} aria-label={`Seguir enviando: ${message.subject}`}>
            Seguir enviando
          </button>
        </form>
      )}
      {state.message && !state.success && message.pending > 0 && (
        <p role="alert">No pudimos enviarlo a todos. Intenta de nuevo más tarde.</p>
      )}
    </li>
  );
}
