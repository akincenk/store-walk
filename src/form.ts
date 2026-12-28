// required alone lets a value of only spaces through, which is trimmed to nothing on save.
export const NOT_BLANK = ".*\\S.*";

/** A plain number with a decimal point or comma. Browsers disagree on "4,5" in number fields; Chrome in English makes it 45.
 * "1,000" is refused: it can mean a thousand or one. */
export const NUMBER = "(?!.*,\\d{3}\\s*$)\\s*[\\-\u2212]?(\\d+[.,]?\\d*|[.,]\\d+)\\s*";

export function parseNumber(text: string): number | null {
  if (!new RegExp(`^(?:${NUMBER})$`).test(text)) return null;
  return Number(text.trim().replace("\u2212", "-").replace(",", "."));
}
