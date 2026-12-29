import type { BookingStatus } from "../domain/booking";

const DAYS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MONTHS = "ene feb mar abr may jun jul ago sep oct nov dic".split(" ");

type Props = {
  date: string;
  /** The whole date, for screen readers. */
  label: string;
  status: BookingStatus;
};

/** The day of a booking, like the leaf of a calendar. */
export function DayLeaf({ date, label, status }: Props) {
  return (
    <span className={`leaf ${status}`}>
      <span className="visually-hidden">{label}: </span>
      <span aria-hidden>{DAYS[new Date(date).getUTCDay()]}</span>
      <strong aria-hidden>{Number(date.slice(8))}</strong>
      <span aria-hidden>{MONTHS[Number(date.slice(5, 7)) - 1]}</span>
    </span>
  );
}
