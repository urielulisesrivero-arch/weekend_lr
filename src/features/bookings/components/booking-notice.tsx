import { OnceNotice } from "@/shared/components/once-notice";

/** Shows once what the customer has just done with a booking. */
export function BookingNotice() {
  return (
    <>
      <OnceNotice name="reserved">Reservamos tu turno. Abajo puedes ver su estado.</OnceNotice>
      <OnceNotice name="moved">Cambiamos el día de tu turno. Abajo puedes verlo.</OnceNotice>
    </>
  );
}
