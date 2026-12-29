"use client";

import Image from "next/image";
import { useEffect, useRef, useState, type ChangeEvent } from "react";
import { Icon } from "@/shared/components/icon";
import { createClient } from "@/shared/lib/supabase/browser";
import { checkReceipt, receiptErrorMessage, receiptPath, RECEIPT_TYPES } from "../domain/receipt";

type Props = {
  customerId: string;
  /** Receives the path of the uploaded file, or an empty string when there is none. */
  onChange: (path: string) => void;
};

type Receipt = {
  path: string;
  name: string;
  /** The address of the image in this browser. A PDF has none. */
  preview?: string;
};

/** Uploads from the browser to the private bucket, so the file does not pass through our server. */
export function ReceiptUpload({ customerId, onChange }: Props) {
  const input = useRef<HTMLInputElement>(null);
  const [receipt, setReceipt] = useState<Receipt>();
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const preview = receipt?.preview;

  // The browser keeps the image in memory until it is released.
  useEffect(() => () => void (preview && URL.revokeObjectURL(preview)), [preview]);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    // Closing the window without choosing keeps the receipt.
    if (!file) return;
    const fail = (problem: string) =>
      setError(receipt ? `${problem} Sigue el comprobante que ya habías subido.` : problem);
    const problem = checkReceipt(file);
    if (problem) return fail(problem);

    setError("");
    setUploading(true);
    // Nobody can book with the old receipt while the new one is on its way.
    onChange("");
    const path = receiptPath(customerId, file.type);
    const { error: failure } = await createClient()
      .storage.from("receipts")
      .upload(path, file, { contentType: file.type });
    setUploading(false);
    if (failure) {
      onChange(receipt?.path ?? "");
      return fail(receiptErrorMessage(failure));
    }
    setReceipt({
      path,
      name: file.name,
      preview: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
    });
    onChange(path);
  }

  return (
    <div>
      <label htmlFor="receipt">Comprobante de la transferencia</label>
      {/* The browser would say that there is no file after closing its window, so it is hidden. */}
      <input
        ref={input}
        id="receipt"
        type="file"
        accept={RECEIPT_TYPES}
        hidden
        // Browsers ignore choosing the same file again unless the field is empty.
        onClick={(event) => {
          event.currentTarget.value = "";
        }}
        onChange={upload}
        disabled={uploading}
      />
      <button
        type="button"
        className="drop"
        disabled={uploading}
        aria-describedby="receipt-status"
        onClick={() => input.current?.click()}
      >
        <Icon name={receipt ? "receipt" : "upload"} />
        <span>
          {receipt ? "Cambiar comprobante" : "Subir comprobante"}
          <small>Imagen o PDF, hasta 5 MB</small>
        </span>
      </button>
      {error && <p role="alert">{error}</p>}
      <p id="receipt-status" role="status">
        {uploading && "Subiendo el comprobante…"}
        {!uploading && receipt && `Comprobante subido: ${receipt.name}`}
      </p>
      {preview && !uploading && (
        <Image
          className="receipt"
          src={preview}
          alt="Vista previa del comprobante"
          width={320}
          height={320}
          unoptimized
        />
      )}
    </div>
  );
}
