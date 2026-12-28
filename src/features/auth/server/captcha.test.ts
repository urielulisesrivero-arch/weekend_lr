import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { CAPTCHA_FIELD, CAPTCHA_MESSAGE } from "../domain/captcha";
import { checkCaptcha } from "./captcha";

const fetchMock = vi.fn<typeof fetch>();
const form = (token?: string) => {
  const formData = new FormData();
  if (token !== undefined) formData.set(CAPTCHA_FIELD, token);
  return formData;
};

beforeEach(() => {
  fetchMock.mockReset();
  vi.stubGlobal("fetch", fetchMock);
  vi.stubEnv("TURNSTILE_SITE_KEY", "site");
  vi.stubEnv("TURNSTILE_SECRET_KEY", "secret");
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

it("accepts what Cloudflare accepts", async () => {
  fetchMock.mockResolvedValue(Response.json({ success: true }));
  expect(await checkCaptcha(form("token"))).toBeUndefined();
  const [url, request] = fetchMock.mock.lastCall!;
  expect(url).toBe("https://challenges.cloudflare.com/turnstile/v0/siteverify");
  expect(JSON.parse(request!.body as string)).toEqual({ secret: "secret", response: "token" });
});

it("refuses a form without an answer, and does not ask", async () => {
  expect(await checkCaptcha(form())).toBe(CAPTCHA_MESSAGE);
  expect(await checkCaptcha(form(""))).toBe(CAPTCHA_MESSAGE);
  expect(fetchMock).not.toHaveBeenCalled();
});

it("refuses when Cloudflare does not accept it, or does not answer", async () => {
  fetchMock.mockResolvedValueOnce(Response.json({ success: false, "error-codes": ["x"] }));
  expect(await checkCaptcha(form("token"))).toBe(CAPTCHA_MESSAGE);
  fetchMock.mockResolvedValueOnce(new Response("down", { status: 502 }));
  expect(await checkCaptcha(form("token"))).toBe(CAPTCHA_MESSAGE);
  fetchMock.mockRejectedValueOnce(new Error("timeout"));
  expect(await checkCaptcha(form("token"))).toBe(CAPTCHA_MESSAGE);
});

it("checks nobody until it is set up", async () => {
  vi.stubEnv("TURNSTILE_SITE_KEY", "");
  expect(await checkCaptcha(form())).toBeUndefined();
});
