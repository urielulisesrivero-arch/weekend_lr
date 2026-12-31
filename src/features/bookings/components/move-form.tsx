"use client";

import { startTransition, useActionState, useState, type FormEvent } from "react";
import type { OpenDate } from "@/features/schedule/domain/open-dates";
import { Icon } from "@/shared/components/icon";
import { describeMove, type MovableBooking } from "../domain/move";
import { moveBooking } from "../server/actions";
import { DayCalendar } from "./day-calendar";

type Props = {
  booking: MovableBooking & { id: string };
  today: string;
  /** The days of the calendar, also the ones that cannot be chosen. */
  days: string[];
  dates: OpenDate[];
  /** The days with the birthday discount, or null when the booking does not have it. */
  birthdayDates: string[] | null;
};

export function MoveForm({ booking, today, days, dates, birthdayDates }: Props) {
  const [state, action, pending] = useActionState(moveBooking, {});
  const [date, setDate] = useState("");

  function whyBlocked(value: string) {
    if (value === booking.booking_date) return "el día de tu turno";
    if (birthdayDates && !birthdayDates.includes(value)) return "sin tu descuento de cumpleaños";
    return undefined;
  }
  // Looked up on every render, because the shop can close a day.
  const day = dates.find((item) => item.date === date && !whyBlocked(item.date));

  function submit(event: FormEvent<HTMLFormElement>) {
    // Without this, React clears the form when the change is refused.
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    startTransition(() => action(formData));
  }

  return (
    <form onSubmit={submit} aria-label="Cambiar el día">
      <input type="hidden" name="id" value={booking.id} />
      <DayCalendar
        legend="Elige el día nuevo"
        days={days}
        dates={dates}
        birthdayDates={birthdayDates ?? []}
        whyBlocked={whyBlocked}
        value={day?.date ?? ""}
        onChange={setDate}
      />
      {/* Always on the page, so screen readers announce what changes with each day. */}
      <div aria-live="polite">
        {day && (
          <div className="card move-summary">
            <p>
              <strong>{day.label}.</strong> Ese día atendemos {day.hours}.
            </p>
            {describeMove(booking, day.date, today).map((line) => (
              <p key={line}>{line}</p>
            ))}
          </div>
        )}
      </div>
      <button className="wide" disabled={pending || !day}>
        <Icon name="check" />
        {pending ? "Cambiando…" : "Cambiar el día"}
      </button>
      {state.message && <p role="alert">{state.message}</p>}
    </form>
  );
}
