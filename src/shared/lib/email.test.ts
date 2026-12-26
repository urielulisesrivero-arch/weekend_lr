import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { emailConfig, sendEmails } from "./email";

const config = {
  key: "key",
  sender: { name: "Shop", email: "news@example.com" },
  siteUrl: "https://example.com",
  apiUrl: "https://api.example.com",
};
const write = (name: string) => ({
  to: `${name}@example.com`,
  subject: "Hola",
  html: `<p>Hola ${name}</p>`,
});
const people = (count: number) => Array.from({ length: count }, (_, index) => write(`p${index}`));
const answer = (status: number, body: unknown = {}) =>
  new Response(JSON.stringify(body), { status });
const accepted = () => answer(201, { messageId: "1" });
const invalid = () => answer(400, { code: "invalid_parameter" });
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => accepted());
  vi.stubGlobal("fetch", fetchMock);
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("sendEmails", () => {
  it("sends one email for each person, without showing the others", async () => {
    expect(await sendEmails(config, [write("a"), write("b")])).toEqual(["sent", "sent"]);
    const [url, request] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://api.example.com/v3/smtp/email");
    expect(new Headers(request!.headers).get("api-key")).toBe("key");
    const bodies = fetchMock.mock.calls.map(([, call]) => JSON.parse(call!.body as string));
    expect(bodies).toEqual(
      ["a", "b"].map((name) => ({
        sender: config.sender,
        to: [{ email: `${name}@example.com` }],
        subject: "Hola",
        htmlContent: `<p>Hola ${name}</p>`,
      })),
    );
  });

  it("goes on after a wrong address", async () => {
    fetchMock.mockImplementationOnce(async () => invalid());
    const results = await sendEmails(config, people(25));
    expect(results[0]).toBe("invalid");
    expect(results.slice(1)).toEqual(Array(24).fill("sent"));
  });

  it("does not blame the addresses when none is accepted", async () => {
    fetchMock.mockImplementation(async () => invalid());
    expect(await sendEmails(config, people(25))).toEqual(Array(25).fill("refused"));
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });

  it.each([401, 402, 403, 429])("stops when it is refused with %i", async (status) => {
    let calls = 0;
    fetchMock.mockImplementation(async () => (++calls > 12 ? answer(status) : accepted()));
    const results = await sendEmails(config, people(35));
    expect(results).toEqual([...Array(12).fill("sent"), ...Array(23).fill("refused")]);
    expect(fetchMock).toHaveBeenCalledTimes(20);
  });

  it("is refused when the credits are over, even with the status of a wrong address", async () => {
    fetchMock.mockImplementationOnce(async () => answer(400, { code: "not_enough_credits" }));
    const results = await sendEmails(config, people(2));
    expect(results).toEqual(["refused", "sent"]);
  });

  it("does not know about the emails without a clear answer, and does not repeat them", async () => {
    fetchMock.mockRejectedValueOnce(new Error("timeout"));
    fetchMock.mockImplementationOnce(async () => answer(500));
    const results = await sendEmails(config, people(12));
    expect(results.slice(0, 2)).toEqual(["unknown", "unknown"]);
    expect(results.slice(2, 10)).toEqual(Array(8).fill("sent"));
    expect(results.slice(10)).toEqual(["refused", "refused"]);
    expect(fetchMock).toHaveBeenCalledTimes(10);
  });

  it("stops before the server runs out of time", async () => {
    vi.useFakeTimers();
    fetchMock.mockImplementation(async () => {
      vi.setSystemTime(Date.now() + 1_000);
      return accepted();
    });
    const results = await sendEmails(config, people(40));
    expect(results).toEqual([...Array(20).fill("sent"), ...Array(20).fill("refused")]);
  });
});

describe("emailConfig", () => {
  beforeEach(() => {
    vi.stubEnv("BREVO_API_KEY", "key");
    vi.stubEnv("EMAIL_FROM", "Shop <news@example.com>");
    vi.stubEnv("SITE_URL", "https://example.com/");
  });

  it.each(["BREVO_API_KEY", "EMAIL_FROM", "SITE_URL"])("needs %s", (name) => {
    vi.stubEnv(name, "");
    expect(emailConfig()).toBeNull();
  });

  it("reads the sender with and without a name", () => {
    expect(emailConfig()).toMatchObject({
      sender: { name: "Shop", email: "news@example.com" },
      siteUrl: "https://example.com",
    });
    vi.stubEnv("EMAIL_FROM", "news@example.com");
    expect(emailConfig()?.sender).toEqual({ email: "news@example.com" });
  });
});
