import { whatsappUrl } from "../domain/whatsapp";

type Props = {
  customer: { full_name: string; phone: string };
  /** Already written in the chat. The admin can change it before sending it. */
  message?: string;
};

/** The phone of a customer. Opens a WhatsApp chat with them. */
export function PhoneLink({ customer: { full_name, phone }, message }: Props) {
  return (
    <a
      href={whatsappUrl(phone, message)}
      target="_blank"
      rel="noreferrer"
      aria-label={`${phone} (WhatsApp): escribir a ${full_name}`}
    >
      {phone} (WhatsApp)
    </a>
  );
}
