"use client";

import { useState } from "react";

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
      <button type="button" onClick={copy}>
        {label}
      </button>{" "}
      <span role="status">{message}</span>
    </>
  );
}
