import { parsePhone } from "./phone";

export const SEARCH_MAX_LENGTH = 100;

/** Reads what the admin searched from the URL. */
export function parseSearch(value: string | string[] | undefined) {
  return typeof value === "string" ? value.trim().slice(0, SEARCH_MAX_LENGTH) : "";
}

/** The words that an account must have. Numbers that go together are one phone. */
export function searchWords(search: string) {
  const words: string[] = [];
  let phone = "";
  for (const word of [...search.split(/\s+/).filter(Boolean), ""]) {
    if (/^[\d()+.-]+$/.test(word)) {
      phone += word;
      continue;
    }
    if (phone) words.push(phoneDigits(phone));
    if (word) words.push(word);
    phone = "";
  }
  return words;
}

/** Phones are stored like +5491123456789, however people write them. */
function phoneDigits(text: string) {
  const phone = parsePhone(text);
  if (phone) return phone.e164;
  // Part of a phone. People leave out the mobile 9, or add the 0 and the 15 of local calls.
  const digits = text.replace(/^\+549?(?=\d)/, "").replace(/\D/g, "");
  return digits.replace(/^0+(?=\d)/, "").replace(/^15(?=\d)/, "") || text;
}
