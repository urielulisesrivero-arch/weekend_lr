import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { authFetch } from "./auth-fetch";

const visitor = new Headers({ "x-host-ip": "203.0.113.7", "sb-forwarded-for": "198.51.100.1" });
const fetchMock = vi.fn<typeof fetch>();
/** The headers of the last request. */
const sent = () => new Headers(fetchMock.mock.lastCall![1]?.headers);

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => new Response());
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://project.supabase.co");
  vi.stubEnv("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY", "public");
  vi.stubEnv("SUPABASE_SECRET_KEY", "secret");
  vi.stubEnv("CLIENT_IP_HEADER", "x-host-ip");
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

it("says the address that the host saw, and not the one that the visitor sent", async () => {
  await authFetch(visitor)!("https://project.supabase.co/auth/v1/token?grant_type=password", {
    method: "POST",
    headers: { apikey: "public", authorization: "Bearer public" },
  });
  expect(Object.fromEntries(sent())).toEqual({
    apikey: "secret",
    authorization: "Bearer secret",
    "sb-forwarded-for": "203.0.113.7",
  });
  expect(fetchMock.mock.lastCall![1]?.method).toBe("POST");
});

it("keeps the session of a person", async () => {
  await authFetch(visitor)!("https://project.supabase.co/auth/v1/user", {
    headers: { authorization: "Bearer session" },
  });
  expect(sent().get("authorization")).toBe("Bearer session");
});

it.each([
  "https://project.supabase.co/rest/v1/profiles",
  "https://project.supabase.co/storage/v1/object/receipts/x",
  "https://other.example/auth/v1/token",
])("never sends the secret key to %s", async (address) => {
  await authFetch(visitor)!(address, {
    headers: { apikey: "public", authorization: "Bearer public" },
  });
  expect(Object.fromEntries(sent())).toEqual({ apikey: "public", authorization: "Bearer public" });
});

it.each(["CLIENT_IP_HEADER", "SUPABASE_SECRET_KEY"])("does nothing without %s", (name) => {
  vi.stubEnv(name, "");
  expect(authFetch(visitor)).toBeUndefined();
});
