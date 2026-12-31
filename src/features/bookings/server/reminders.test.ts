import type { SupabaseClient } from "@supabase/supabase-js";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { shopToday } from "@/features/schedule/domain/closed-date";
import { alertUnanswered, sendReminders } from "./reminders";

vi.mock("@/features/schedule/server/schedule", () => ({
  getSchedule: async () => ({
    days: Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      open: true,
      first_opens: "10:30:00",
      first_closes: "13:30:00",
      second_opens: null,
      second_closes: null,
    })),
    closedDates: [],
    specialDates: [],
  }),
}));

const config = {
  key: "k",
  sender: { email: "turnos@example.com" },
  siteUrl: "https://example.com",
  apiUrl: "https://email.example",
};

/** Bookings that are taken and released like the database does, in batches of 50. */
function database(count: number) {
  let waiting = Array.from({ length: count }, (_, index) => `person${index}@example.com`);
  const supabase = {
    rpc: async () => {
      const data = waiting.slice(0, 50).map((email) => ({
        booking_id: email,
        email,
        full_name: "Ana",
        service_name: "Corte",
        companion_services: [],
        has_birthday_discount: false,
        pay_at_shop_cents: null,
      }));
      waiting = waiting.slice(50);
      return { data, error: null };
    },
    from: () => ({
      update: () => ({
        in: async (_: string, ids: string[]) => {
          waiting = [...ids, ...waiting];
          return { error: null };
        },
      }),
    }),
  };
  return { supabase: supabase as unknown as SupabaseClient, left: () => waiting.length };
}

/** Answers each email with a status, and returns who got one. */
function emailService(answer: (attempt: number) => number) {
  const sent: string[] = [];
  let attempts = 0;
  vi.stubGlobal("fetch", async (_: string, { body }: { body: string }) => {
    const status = answer(++attempts);
    if (status < 300) sent.push(JSON.parse(body).to[0].email);
    return new Response("{}", { status });
  });
  return { sent, attempts: () => attempts };
}

beforeEach(() => void vi.spyOn(console, "error").mockImplementation(() => {}));
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("sendReminders", () => {
  it("goes on with the others after one email without a clear answer", async () => {
    const { supabase, left } = database(75);
    const { sent } = emailService((attempt) => (attempt === 4 ? 500 : 201));
    // That one may have arrived, so it is not sent again, and the task says that it failed.
    expect(await sendReminders(supabase, config)).toBe(false);
    expect(sent).toHaveLength(74);
    expect(new Set(sent).size).toBe(74);
    expect(left()).toBe(0);
  });

  it("stops when the daily limit is over, and keeps the rest for later", async () => {
    const { supabase, left } = database(25);
    const { sent } = emailService((attempt) => (attempt <= 12 ? 201 : 402));
    expect(await sendReminders(supabase, config)).toBe(false);
    expect(sent).toHaveLength(12);
    expect(left()).toBe(13);
  });

  it("stops when the service is down, so most can be sent later", async () => {
    const { supabase, left } = database(75);
    const { attempts } = emailService(() => 500);
    expect(await sendReminders(supabase, config)).toBe(false);
    expect(attempts()).toBe(10);
    expect(left()).toBe(65);
  });

  it("says that it finished when everyone got theirs", async () => {
    const { supabase } = database(60);
    const { sent } = emailService(() => 201);
    expect(await sendReminders(supabase, config)).toBe(true);
    expect(sent).toHaveLength(60);
  });
});

describe("alertUnanswered", () => {
  it("names the bookings of today first, before the late ones", async () => {
    const booking = (booking_date: string, full_name: string) => ({
      booking_date,
      services: { name: "Corte" },
      booking_companions: [],
      customer: { full_name },
    });
    const late = Array.from({ length: 12 }, (_, index) =>
      booking(`2020-01-${index + 10}`, `Persona ${index}`),
    );
    let rows = [...late, booking(shopToday(), "Rosa")];
    const total = rows.length;
    const bookings = {
      select: () => bookings,
      eq: () => bookings,
      lte: () => bookings,
      order: (column: string, { ascending = true } = {}) => {
        if (column !== "booking_date") return bookings;
        const sign = ascending ? 1 : -1;
        rows.sort((a, b) => sign * a.booking_date.localeCompare(b.booking_date));
        return bookings;
      },
      limit: (count: number) => {
        rows = rows.slice(0, count);
        return bookings;
      },
      overrideTypes: async () => ({ data: rows, count: total, error: null }),
    };
    const admins = {
      select: () => admins,
      eq: () => admins,
      overrideTypes: async () => ({ data: [{ email: "admin@example.com" }], error: null }),
    };
    const supabase = { from: (table: string) => (table === "profiles" ? admins : bookings) };
    let html = "";
    vi.stubGlobal("fetch", async (_: string, { body }: { body: string }) => {
      html = JSON.parse(body).htmlContent;
      return new Response("{}", { status: 201 });
    });
    expect(await alertUnanswered(supabase as unknown as SupabaseClient, config)).toBe(true);
    expect(html).toContain("Rosa (Corte): hoy.");
    expect(html.indexOf("Rosa")).toBeLessThan(html.indexOf("Persona"));
    expect(html).toContain("Y 3 más.");
  });
});
