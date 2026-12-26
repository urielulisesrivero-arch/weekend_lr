/** The link that opens a WhatsApp chat with this number. The message can be changed before sending. */
export function whatsappUrl(e164: string, message?: string) {
  const url = `https://wa.me/${e164.replace(/\D/g, "")}`;
  return message ? `${url}?text=${encodeURIComponent(message)}` : url;
}
