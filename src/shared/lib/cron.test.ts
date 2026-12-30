import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { runDailyTask } from "./cron";

const URL = "https://ping.example/key";
const fetchMock = vi.fn<typeof fetch>();

beforeEach(() => {
  vi.stubEnv("CRON_SECRET", "secret");
  vi.stubEnv("CRON_PING_URL", URL);
  vi.stubGlobal(
    "fetch",
    fetchMock.mockReset().mockImplementation(async () => new Response("OK")),
  );
  vi.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const run = (task: () => Promise<Response>, secret = "secret") =>
  runDailyTask(
    new Request("https://example.com/api/cron/receipts", {
      headers: { authorization: `Bearer ${secret}` },
    }),
    "receipts",
    task,
  );
const pings = () => fetchMock.mock.calls.map(([url]) => url);
const done = async () => Response.json({ deleted: 3 });

it("tells that the task finished, without its result", async () => {
  const response = await run(done);
  expect(await response.json()).toEqual({ deleted: 3 });
  expect(pings()).toEqual([`${URL}/receipts`]);
  expect(fetchMock.mock.calls[0]![1]).not.toHaveProperty("body");
});

it.each([500, 503])("tells that the task failed when it answers %i", async (status) => {
  expect((await run(async () => new Response(null, { status }))).status).toBe(status);
  expect(pings()).toEqual([`${URL}/receipts/fail`]);
});

it("tells that the task failed when it throws, and keeps the error for the logs", async () => {
  const task = async () => {
    throw new Error("The database did not answer");
  };
  await expect(run(task)).rejects.toThrow("The database did not answer");
  expect(pings()).toEqual([`${URL}/receipts/fail`]);
});

it("tries again once, and the task is still done if nobody answers", async () => {
  fetchMock.mockRejectedValueOnce(new Error("lost"));
  expect((await run(done)).status).toBe(200);
  expect(pings()).toHaveLength(2);

  fetchMock.mockClear().mockRejectedValue(new Error(URL));
  expect((await run(done)).status).toBe(200);
  expect(pings()).toHaveLength(2);
  // The address has a key.
  expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain(URL);
});

it("works the same without the address", async () => {
  vi.stubEnv("CRON_PING_URL", "");
  expect((await run(done)).status).toBe(200);
  expect(pings()).toEqual([]);
});

it("does not run nor tell anything when someone else asks for it", async () => {
  const task = vi.fn(done);
  expect((await run(task, "wrong")).status).toBe(401);
  vi.stubEnv("CRON_SECRET", "");
  expect((await run(task, "")).status).toBe(401);
  expect(task).not.toHaveBeenCalled();
  expect(pings()).toEqual([]);
});
