const pesos = new Intl.NumberFormat("es-AR", { maximumFractionDigits: 0 });

/** Shows whole pesos the way people write them, for example 15.000. */
export function formatPesos(cents: number) {
  return pesos.format(cents / 100);
}

/** The same amount without dots, the way bank applications accept it. */
export function plainPesos(cents: number) {
  return formatPesos(cents).replaceAll(".", "");
}

/**
 * Reads whole pesos and returns cents, or null when the text is not a clear amount.
 * The dot only separates thousands, so "15.000" is fifteen thousand and "15.5" is refused.
 */
export function parsePesos(text: string): number | null {
  const value = text.trim().replace(/^\$\s*/, "");
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(value)) return null;
  return Number(value.replaceAll(".", "")) * 100;
}
