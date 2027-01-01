// Amounts are integers in öre. Text becomes öre digit by digit, never through a decimal number.

/** The largest value of an integer column in Postgres. */
const MAX_ORE = 2147483647;

// 1099 | 1 099 | 1099,5 | 1099,50 | 1099.50. Not 1.099 or 1,099: that could be a thousand or one.
const KRONOR = /^(\d+|\d{1,3}(?: \d{3})+)(?:[.,](\d{1,2}))?$/;

/** Empty text is null. Throws when the text is not a price above zero. */
export function parseKronor(text: string): number | null {
  const trimmed = text.replace(/\s/g, " ").trim(); // \s covers the no-break spaces Excel writes
  if (trimmed === "") return null;

  const match = KRONOR.exec(trimmed);
  if (!match) throw new Error(`"${trimmed}" is not a price. Write 1099 or 1099,50`);

  const [, kronor, decimals = ""] = match;
  const ore = Number(kronor.replaceAll(" ", "") + decimals.padEnd(2, "0"));
  if (ore === 0) throw new Error("the price is 0. Leave it empty if there is no price");
  if (ore > MAX_ORE) throw new Error(`"${trimmed}" is too large`);
  return ore;
}

/** 109900 → "1099", 109950 → "1099,50". The form that parseKronor reads. */
export function formatKronor(ore: number | null): string {
  if (ore === null) return "";
  const digits = String(ore).padStart(3, "0");
  const decimals = digits.slice(-2);
  return digits.slice(0, -2) + (decimals === "00" ? "" : `,${decimals}`);
}
