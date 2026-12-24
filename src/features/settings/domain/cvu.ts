const FIRST_WEIGHTS = [7, 1, 3, 9, 7, 1, 3];
const SECOND_WEIGHTS = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];

/** A block ends with a digit that is calculated from the digits before it. */
function hasValidCheckDigit(block: string, weights: number[]) {
  const sum = weights.reduce((total, weight, index) => total + weight * Number(block[index]), 0);
  return (10 - (sum % 10)) % 10 === Number(block.at(-1));
}

/**
 * Reads a CVU or CBU, with or without spaces, and returns its 22 digits.
 * Returns null when the check digits do not match, which catches typing mistakes.
 */
export function parseCvu(text: string): string | null {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^\d{22}$/.test(digits)) return null;
  const valid =
    hasValidCheckDigit(digits.slice(0, 8), FIRST_WEIGHTS) &&
    hasValidCheckDigit(digits.slice(8), SECOND_WEIGHTS);
  return valid ? digits : null;
}
