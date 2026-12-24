const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
};
const MAX_BYTES = 5 * 1024 * 1024;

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
