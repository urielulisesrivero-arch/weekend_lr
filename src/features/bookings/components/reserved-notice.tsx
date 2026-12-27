import { OnceNotice } from "@/shared/components/once-notice";

/** Shows once that the booking was made. */
export function ReservedNotice() {
  return (
    <OnceNotice name="reserved">
      Reservamos tu turno. Queda pendiente hasta que lo confirmemos.
    </OnceNotice>
  );
}
