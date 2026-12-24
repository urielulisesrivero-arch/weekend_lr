import { whatsappUrl } from "../domain/settings";

export function WhatsappLink({ number }: { number: string }) {
  if (!number) return null;
  return (
    <p>
      ¿Tienes algún inconveniente? <a href={whatsappUrl(number)}>Escríbenos por WhatsApp</a>
    </p>
  );
}
