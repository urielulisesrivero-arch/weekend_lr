"use client";

import { useActionState } from "react";
import { formatDate, shopToday } from "@/features/schedule/domain/closed-date";
import { setOwnNews } from "../server/actions";

export function NewsForm({ acceptedAt }: { acceptedAt: string | null }) {
  const [state, action, pending] = useActionState(setOwnNews.bind(null, !acceptedAt), {});
  return (
    <form action={action} aria-labelledby="news-title">
      <h2 id="news-title">Novedades y promociones</h2>
      <p role="status">
        {acceptedAt
          ? `Las recibes por correo desde el ${formatDate(shopToday(new Date(acceptedAt)))}.`
          : "No las recibes."}
      </p>
      <button disabled={pending}>
        {acceptedAt ? "Dejar de recibir novedades" : "Quiero recibir novedades y promociones"}
      </button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
