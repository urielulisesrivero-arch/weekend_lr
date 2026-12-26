import { parsePhone } from "./phone";

export const SEARCH_MAX_LENGTH = 100;

/** Reads what the admin searched from the URL. */
export function parseSearch(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim().slice(0, SEARCH_MAX_LENGTH) : "";
}

/** The words that an account must have. Phones are stored like +5491123456789. */
export function searchWords(search: string) {
  if (/^[\d\s()+.-]*\d[\d\s()+.-]*$/.test(search)) {
    const phone = parsePhone(search);
    // Part of a phone: only its digits, without the 0 of long distance calls.
    return [phone?.e164 ?? search.replace(/\D/g, "").replace(/^0+(?=\d)/, "")];
  }
  return search.split(/\s+/).filter(Boolean);
}
