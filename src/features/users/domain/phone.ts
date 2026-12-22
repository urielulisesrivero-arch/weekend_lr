import { parsePhoneNumberFromString } from "libphonenumber-js";

export type Phone = { e164: string; display: string };

/**
 * Parses a mobile number. Numbers without an international prefix are Argentine.
 * Returns null when the number cannot exist. It does not prove who owns it.
 */
export function parsePhone(input: string): Phone | null {
  let phone = parsePhoneNumberFromString(input, "AR");
  if (phone?.country === "AR" && !phone.nationalNumber.startsWith("9")) {
    // WhatsApp needs the mobile 9, which people usually leave out.
    phone = parsePhoneNumberFromString(`+549${phone.nationalNumber}`);
  }
  // No area code starts with 15: it is the old mobile prefix without the area code.
  if (phone?.country === "AR" && phone.nationalNumber.startsWith("915")) return null;
  if (!phone?.isValid()) return null;
  return { e164: phone.number, display: phone.formatInternational() };
}
