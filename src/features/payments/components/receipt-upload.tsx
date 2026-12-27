"use client";

import { useState, type ChangeEvent } from "react";
import { createClient } from "@/shared/lib/supabase/browser";
import { checkReceipt, receiptPath, RECEIPT_TYPES } from "../domain/receipt";

type Props = {
  customerId: string;
  /** Receives the path of the uploaded file, or an empty string when there is none. */
  onChange: (path: string) => void;
};

/** Uploads from the browser to the private bucket, so the file does not pass through our server. */
export function ReceiptUpload({ customerId, onChange }: Props) {
  const [status, setStatus] = useState<"empty" | "uploading" | "done">("empty");
  const [error, setError] = useState<string | null>(null);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.target;
    const file = input.files?.[0];
    onChange("");
    setStatus("empty");
    const problem = file ? checkReceipt(file) : null;
    setError(problem);
    if (!file || problem) return;

    setStatus("uploading");
    const path = receiptPath(customerId, file.type);
    const { error: failure } = await createClient()
      .storage.from("receipts")
      .upload(path, file, { contentType: file.type });
    if (failure) {
      input.value = "";
      setStatus("empty");
      setError("No pudimos subir el comprobante. Intenta de nuevo.");
      return;
    }
    setStatus("done");
    onChange(path);
  }

  return (
    <div>
      <label htmlFor="receipt">Comprobante (imagen o PDF, hasta 5 MB)</label>
      <br />
      <input
        id="receipt"
        type="file"
        accept={RECEIPT_TYPES}
        // Browsers ignore choosing the same file again unless the field is empty.
        onClick={(event) => {
          event.currentTarget.value = "";
        }}
        onChange={upload}
        disabled={status === "uploading"}
        aria-invalid={error ? true : undefined}
        aria-describedby="receipt-status"
      />
      <p id="receipt-status" role={error ? "alert" : "status"}>
        {error}
        {status === "uploading" && "Subiendo el comprobante…"}
        {status === "done" && "Comprobante subido."}
      </p>
    </div>
  );
}
