import type { SupabaseClient } from "@supabase/supabase-js";
import { beforeEach, expect, it, vi } from "vitest";
import { sendEmails } from "@/shared/lib/email";
import { deliver } from "./deliver";

vi.mock("@/shared/lib/email", () => ({ sendEmails: vi.fn() }));

const config = {
  key: "key",
  sender: { email: "news@example.com" },
  siteUrl: "https://example.com",
  apiUrl: "https://api.example.com",
};
const people = ["a", "b", "c", "d"].map((id) => ({
  delivery_id: id,
  email: `${id}@example.com`,
  full_name: "Ana Paz",
  unsubscribe_token: `token-${id}`,
}));
type Save = (column: string, ids: string[]) => Promise<{ error: null }>;
const saved = vi.fn<Save>(async () => ({ error: null }));
const released = vi.fn<Save>(async () => ({ error: null }));
const supabase = {
  from: () => ({ update: () => ({ in: saved }), delete: () => ({ in: released }) }),
} as unknown as SupabaseClient;
const claim = vi.fn();
const run = () => deliver(supabase, config, { subject: "Hola {nombre}", body: "Hola" }, claim);

beforeEach(() => {
  vi.clearAllMocks();
  claim.mockResolvedValueOnce({ data: people, error: null });
  claim.mockResolvedValue({ data: [], error: null });
});

it("takes again only the people who were refused", async () => {
  vi.mocked(sendEmails).mockResolvedValueOnce(["sent", "unknown", "refused", "refused"]);
  expect(await run()).toBe(false);
  expect(saved).toHaveBeenCalledExactlyOnceWith("id", ["a"]);
  expect(released).toHaveBeenCalledExactlyOnceWith("id", ["c", "d"]);
  expect(claim).toHaveBeenCalledTimes(1);
});

it("finishes when the only problem is a wrong address", async () => {
  vi.mocked(sendEmails).mockResolvedValueOnce(["sent", "invalid", "sent", "sent"]);
  expect(await run()).toBe(true);
  expect(saved).toHaveBeenCalledExactlyOnceWith("id", ["a", "c", "d"]);
  expect(released).not.toHaveBeenCalled();
});

it("writes to each person with their own link", async () => {
  vi.mocked(sendEmails).mockResolvedValueOnce(people.map(() => "sent" as const));
  await run();
  const emails = vi.mocked(sendEmails).mock.calls[0]![1];
  expect(emails.map((email) => email.to)).toEqual(people.map((person) => person.email));
  expect(emails[1]!.subject).toBe("Hola Ana");
  expect(emails[1]!.html).toContain("https://example.com/unsubscribe?token=token-b");
});
