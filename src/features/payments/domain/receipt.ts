const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_BYTES = 5 * 1024 * 1024;
/** How many receipts without a booking a customer can have. A trigger has the same number. */
export const MAX_UNUSED_RECEIPTS = 10;

export const RECEIPT_TYPES = Object.keys(EXTENSIONS).join(",");

/** Returns what is wrong with the file, or null. The storage bucket enforces the same limits. */
export function checkReceipt({ type, size }: { type: string; size: number }): string | null {
  if (!(type in EXTENSIONS)) return "Sube una imagen o un PDF.";
  if (size === 0) return "El archivo está vacío.";
  if (size > MAX_BYTES) return "El archivo pesa más de 5 MB.";
  return null;
}

/** Customers can only upload to the folder named after their id. */
export function receiptPath(customerId: string, type: string) {
  return `${customerId}/${crypto.randomUUID()}.${EXTENSIONS[type]}`;
}

/** Explains why the storage refused a receipt. It only passes on the code of the database. */
export function receiptErrorMessage({ message }: { message: string }) {
  return message.includes("WR001")
    ? "Subiste muchos comprobantes sin reservar. Prueba de nuevo mañana, o escríbenos."
    : "No pudimos subir el comprobante. Intenta de nuevo.";
}
