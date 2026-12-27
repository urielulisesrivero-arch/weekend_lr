import { expect, it } from "vitest";
import type { BookingStatus } from "./booking";
import { splitBookings } from "./upcoming";

const booking = (status: BookingStatus, booking_date: string) => ({ status, booking_date });

it("puts the bookings to come first, from the soonest", () => {
  // As the database returns them, latest day first.
  const later = booking("pending", "2027-01-05");
  const cancelled = booking("cancelled", "2027-01-02");
  const rejected = booking("rejected", "2026-12-30");
  const soon = booking("confirmed", "2026-12-28");
  const today = booking("confirmed", "2026-12-26");
  const past = booking("confirmed", "2026-12-25");
  const forgotten = booking("pending", "2026-12-24");
  const missed = booking("no_show", "2026-12-23");
  const all = [later, cancelled, rejected, soon, today, past, forgotten, missed];
  expect(splitBookings(all, "2026-12-26")).toEqual({
    upcoming: [today, soon, later],
    past: [cancelled, rejected, past, forgotten, missed],
  });
});

it("accepts a customer without bookings", () => {
  expect(splitBookings([], "2026-12-26")).toEqual({ upcoming: [], past: [] });
});
