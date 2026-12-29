"use client";

import { useState } from "react";
import { Icon } from "./icon";

export function CopyButton({ text, label }: { text: string; label: string }) {
  const [message, setMessage] = useState("");

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      setMessage("Copiado.");
    } catch {
      setMessage("No pudimos copiarlo. Selecciona el texto y cópialo.");
    }
  }

  return (
    <>
      <button type="button" className="quiet" onClick={copy}>
        <Icon name={message === "Copiado." ? "check" : "copy"} />
        <span className="visually-hidden">{label}</span>
        <span aria-hidden>{message === "Copiado." ? "Copiado" : "Copiar"}</span>
      </button>{" "}
      <span role="status" className={message === "Copiado." ? "visually-hidden" : undefined}>
        {message}
      </span>
    </>
  );
}
