const moment = new Intl.DateTimeFormat("es-AR", {
  timeZone: "America/Argentina/Buenos_Aires",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** Shows a timestamp with the time of the shop, for example "30/12/2026, 18:05". */
export function formatMoment(timestamp: string) {
  return moment.format(new Date(timestamp));
}
