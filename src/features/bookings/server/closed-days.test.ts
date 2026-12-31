import { beforeEach, expect, it, vi } from "vitest";
import { sendEmails } from "@/shared/lib/email";
import { listActiveBookings, notifyClosedDays } from "./closed-days";

const found = vi.hoisted(() => ({ data: [] as object[] }));
vi.mock("@/shared/lib/supabase/server", () => ({
  createClient: async () => {
    const query = {
      from: () => query,
      select: () => query,
      in: () => query,
      order: () => query,
      overrideTypes: async () => ({ data: found.data, error: null }),
    };
    return query;
  },
}));
vi.mock("@/shared/lib/email", async (original) => ({
  ...(await original<object>()),
  emailConfig: () => ({ siteUrl: "https://example.com" }),
  sendEmails: vi.fn(async (_config: object, emails: object[]) => emails.map(() => "sent")),
}));

const booking = (email: string | null) => ({
  id: "1",
  booking_date: "2026-12-30",
  status: "confirmed",
  paid_with_balance: false,
  pay_at_shop: true,
  moves: 0,
  services: { name: "Corte" },
  booking_companions: [],
  customer: { full_name: "Rosa Prueba", phone: null, email },
});

beforeEach(() => {
  vi.mocked(sendEmails).mockClear();
});

it("leaves out the visits without an account and the deleted customers", async () => {
  found.data = [booking(null), { ...booking("a@example.com"), customer: null }];
  expect(await listActiveBookings(["2026-12-30"])).toEqual([]);
  expect(await notifyClosedDays(["2026-12-30"])).toBe("");
  expect(sendEmails).not.toHaveBeenCalled();
});

it("tells the others by email", async () => {
  found.data = [booking(null), booking("a@example.com")];
  expect(await notifyClosedDays(["2026-12-30"])).toBe(" Les avisamos por correo.");
  expect(vi.mocked(sendEmails).mock.calls[0]![1]).toMatchObject([{ to: "a@example.com" }]);
});
