/** Whether Vercel started the task. It sends CRON_SECRET in the header. */
export function isFromCron(request: Request) {
  const secret = process.env.CRON_SECRET;
  return Boolean(secret) && request.headers.get("authorization") === `Bearer ${secret}`;
}
