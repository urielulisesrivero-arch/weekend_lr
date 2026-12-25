import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailConfig, sendEmails } from "./email";

const config = {
  key: "key",
  from: "Shop <news@example.com>",
  siteUrl: "https://example.com",
  apiUrl: "https://api.example.com",
};
const emails = ["a", "b"].map((name) => ({
  to: `${name}@example.com`,
  subject: "Hola",
  text: "Hola",
  html: "<p>Hola</p>",
}));
const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status });
const fetchMock = vi.fn<typeof fetch>();
const send = () => sendEmails(config, "batch-1", emails);

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendEmails", () => {
  it("sends one email for each person, without showing the others", async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { data: [] }));
    expect(await send()).toEqual({ status: "sent", failed: [] });
    const [url, request] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.example.com/emails/batch");
    const body = JSON.parse(request!.body as string) as { to: string; from: string }[];
    expect(body.map((email) => email.to)).toEqual(["a@example.com", "b@example.com"]);
    expect(body[0]!.from).toBe(config.from);
    expect(new Headers(request!.headers).get("Idempotency-Key")).toBe("batch-1");
  });

  it("says which addresses were wrong", async () => {
    fetchMock.mockResolvedValueOnce(answer(200, { errors: [{ index: 1, message: "Invalid" }] }));
    expect(await send()).toEqual({ status: "sent", failed: [1] });
  });

  it.each([401, 422, 429])("is refused with %i, without trying again", async (status) => {
    fetchMock.mockResolvedValueOnce(answer(status));
    expect(await send()).toEqual({ status: "refused" });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("tries once more with the same id when there is no answer", async () => {
    fetchMock.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(answer(200));
    expect(await send()).toEqual({ status: "sent", failed: [] });
    const ids = fetchMock.mock.calls.map(([, request]) =>
      new Headers(request!.headers).get("Idempotency-Key"),
    );
    expect(ids).toEqual(["batch-1", "batch-1"]);
  });

  it.each([500, 429, 409])("does not know after no answer and then %i", async (status) => {
    fetchMock.mockRejectedValueOnce(new Error("timeout")).mockResolvedValueOnce(answer(status));
    expect(await send()).toEqual({ status: "unknown" });
  });
});

describe("emailConfig", () => {
  it("needs the three variables", () => {
    vi.stubEnv("RESEND_API_KEY", "key");
    vi.stubEnv("EMAIL_FROM", "news@example.com");
    vi.stubEnv("SITE_URL", "");
    expect(emailConfig()).toBeNull();
    vi.stubEnv("SITE_URL", "https://example.com/");
    expect(emailConfig()?.siteUrl).toBe("https://example.com");
  });
});
