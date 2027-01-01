/** Formats an amount in öre: 109900 is "1 099 kr" and 109950 is "1 099,50 kr". */
export function formatPrice(amountOre: number, locale = "sv") {
  return new Intl.NumberFormat(locale === "sv" ? "sv-SE" : "en-SE", {
    style: "currency",
    currency: "SEK",
    minimumFractionDigits: amountOre % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(amountOre / 100);
}
