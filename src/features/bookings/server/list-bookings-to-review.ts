import { shopToday } from "@/features/schedule/domain/closed-date";
import { createClient } from "@/shared/lib/supabase/server";
import { amountToCollect } from "@/features/payments/domain/balance";
import { isReceiptDeleted } from "@/features/payments/domain/receipt";
import { listBalances } from "@/features/payments/server/balance";
import { isActive, isUnpaid, type BookedServices } from "../domain/booking";
import type { MovableBooking } from "../domain/move";
import type { RepeatedReceipt } from "../domain/repeated-receipt";
import type { ReviewView } from "../domain/review";
import { withPayment, type BookingRow, type CustomerBooking } from "./list-bookings";

export type BookingToReview = CustomerBooking & {
  points: number;
  /** Null when their data was deleted. */
  customer: {
    id: string;
    full_name: string;
    phone: string | null;
    /** Null without an account. Their bookings are visits that an admin recorded. */
    email: string | null;
    birth_date: string | null;
  } | null;
  /** The balance of the customer today, in cents. Below zero, they owe money. */
  balance: number;
  /** Other bookings with the same file as receipt. Only looked for while it is pending. */
  repeated: RepeatedReceipt[];
  /** The daily task deletes the ones of the old cancelled and rejected bookings. */
  receipt_deleted: boolean;
  /** What the customer still has to pay at the shop, in cents: the whole price, or the difference. */
  to_collect: number;
};

type Row = Omit<
  BookingRow<BookingToReview>,
  "balance" | "repeated" | "receipt_deleted" | "to_collect"
> & {
  reviewed_at: string | null;
};

const PAGE_SIZE = 50;

/** The ones to pay at the shop have nothing to answer until their day passes. */
const needsAnswer = (today: string) => `pay_at_shop.is.false,booking_date.lt.${today}`;

/** The ones that customers are coming for: an unanswered transfer is not one yet. */
const IS_EXPECTED = "status.eq.confirmed,and(status.eq.pending,pay_at_shop.is.true)";

/** How many bookings wait for an answer. Zero if it fails, because the menu works without it. */
export async function countPendingBookings() {
  const supabase = await createClient();
  const { count } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("status", "pending")
    .or(needsAnswer(shopToday()));
  return count ?? 0;
}

/** How many bookings of a day are in the list of the ones to come. */
export async function countBookingsOn(date: string) {
  const supabase = await createClient();
  const { count, error } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("booking_date", date)
    .or(IS_EXPECTED);
  if (error) throw new Error("Could not count the bookings", { cause: error });
  return count ?? 0;
}

/** The database compares the files, and answers only to admins. */
async function listRepeatedReceipts(bookingIds: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("list_repeated_receipts", {
    p_booking_ids: bookingIds,
  });
  if (error) throw new Error("Could not look for repeated receipts", { cause: error });
  return data as (RepeatedReceipt & { booking_id: string })[];
}

function toCollect(
  row: Pick<Row, "status" | "pay_at_shop" | "price_cents" | "balance_due_cents">,
  balance: number,
) {
  if (isUnpaid(row)) return row.price_cents;
  return isActive(row.status) ? amountToCollect(row.balance_due_cents, balance) : 0;
}

/**
 * One page of bookings. Row-level security returns every booking only to admins.
 * Confirmed bookings move to the history the day after. The ones to come include the ones to pay at
 * the shop, and in each day the ones paid by transfer go first, because they have priority.
 */
export async function listBookingsToReview(view: ReviewView, page: number, today: string) {
  const supabase = await createClient();
  const table = supabase.from("bookings").select(
    `id, booking_date, price_cents, points, status, birthday_year, paid_with_balance, pay_at_shop, rejection_reason, reviewed_at, balance_due_cents, services(name), booking_companions(services(name)), point_movements(kind),
       customer:profiles!bookings_customer_id_fkey(id, full_name, phone, email, birth_date)`,
  );
  const filtered = {
    pending: () => table.eq("status", "pending").or(needsAnswer(today)),
    upcoming: () => table.gte("booking_date", today).or(IS_EXPECTED),
    history: () =>
      table.or(
        `status.in.(rejected,cancelled,no_show),and(status.eq.confirmed,booking_date.lt.${today})`,
      ),
  }[view]();
  const first = (page - 1) * PAGE_SIZE;
  const ascending = view !== "history";
  const byDay = filtered.order("booking_date", { ascending });
  const { data, error } = await (view === "upcoming" ? byDay.order("pay_at_shop") : byDay)
    .order("created_at", { ascending })
    .order("id")
    .order("position", { referencedTable: "booking_companions" })
    // One more than the page, to know whether there is another one.
    .range(first, first + PAGE_SIZE)
    .overrideTypes<Row[], { merge: false }>();
  if (error) throw new Error("Could not load the bookings", { cause: error });
  const rows = data.slice(0, PAGE_SIZE);
  const [balances, repeated] = await Promise.all([
    listBalances([...new Set(rows.flatMap((row) => row.customer?.id ?? []))]),
    view === "pending" ? listRepeatedReceipts(rows.map(({ id }) => id)) : [],
  ]);
  return {
    hasMore: data.length > PAGE_SIZE,
    bookings: rows.map((row): BookingToReview => {
      const balance = (row.customer && balances.get(row.customer.id)) ?? 0;
      return {
        ...withPayment(row),
        balance,
        to_collect: toCollect(row, balance),
        repeated: repeated.filter(({ booking_id }) => booking_id === row.id),
        receipt_deleted: isReceiptDeleted(row, Date.now()),
      };
    }),
  };
}

export type BookingToReschedule = MovableBooking &
  BookedServices & {
    id: string;
    paid_with_balance: boolean;
    pay_at_shop: boolean;
    customer: { full_name: string };
  };

/** One booking, for the page that passes it to another day. Null when there is none to answer. */
export async function getBookingToReschedule(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("bookings")
    .select(
      `id, booking_date, points, moves, status, birthday_year, paid_with_balance, pay_at_shop, services(name), booking_companions(services(name)),
       customer:profiles!bookings_customer_id_fkey!inner(full_name)`,
    )
    .eq("id", id)
    .order("position", { referencedTable: "booking_companions" })
    .maybeSingle()
    .overrideTypes<BookingToReschedule, { merge: false }>();
  // The address can have anything in the place of the id.
  if (error?.code === "22P02") return null;
  if (error) throw new Error("Could not load the booking", { cause: error });
  return data;
}
