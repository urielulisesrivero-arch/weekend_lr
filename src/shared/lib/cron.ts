/** Whether Vercel started the task. It sends CRON_SECRET in the header. */
function isFromCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}

const PING_LIMIT_IN_MS = 5_000;

/**
 * Tells Healthchecks how a task ended, only with its name. It writes to the team after a failure,
 * and also when nothing arrives. This never throws, because the task already did its work.
 */
async function ping(name: string, ok: boolean) {
  const url = process.env.CRON_PING_URL?.replace(/\/+$/, "");
  if (!url) return;
  // Twice, so one lost request does not look like a task that did not run.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(`${url}/${name}${ok ? "" : "/fail"}`, {
        signal: AbortSignal.timeout(PING_LIMIT_IN_MS),
      });
      if (response.ok) return;
    } catch {
      // The address has a key, so it does not go to the logs.
    }
  }
  console.error("Could not tell how the task ended:", name);
}

/** Runs a daily task when Vercel asks for it. Any answer that is not a success is a failure. */
export async function runDailyTask(
  request: Request,
  name: "receipts" | "reminders" | "birthday",
  task: () => Promise<Response>,
) {
  if (!isFromCron(request)) return new Response("Unauthorized", { status: 401 });
  try {
    const response = await task();
    await ping(name, response.ok);
    return response;
  } catch (error) {
    await ping(name, false);
    throw error;
  }
}
