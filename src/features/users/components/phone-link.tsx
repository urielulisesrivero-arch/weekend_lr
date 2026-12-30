import { Icon } from "@/shared/components/icon";
import { whatsappUrl } from "../domain/whatsapp";

type Props = {
  customer: { full_name: string; phone: string | null };
  /** Already written in the chat. The admin can change it before sending it. */
  message?: string;
};

/** The phone of a customer, if there is one. Opens a WhatsApp chat with them. */
export function PhoneLink({ customer: { full_name, phone }, message }: Props) {
  if (!phone) return null;
  return (
    <a
      className="button quiet"
      href={whatsappUrl(phone, message)}
      target="_blank"
      rel="noreferrer"
      aria-label={`${phone} (WhatsApp): escribir a ${full_name}`}
    >
      <Icon name="whatsapp" />
      {phone}
    </a>
  );
}
