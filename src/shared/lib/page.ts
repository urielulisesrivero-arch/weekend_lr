/** Reads the page number of a list from the URL. Anything else opens the first page. */
export function parsePage(value: string | string[] | undefined) {
  return typeof value === "string" && /^[1-9]\d{0,3}$/.test(value) ? Number(value) : 1;
}
