import { allItems, answerOf, type Walk } from "./model";

export const CSV_HEADER = [
  "walk_id",
  "checklist",
  "store",
  "by",
  "started_at",
  "finished_at",
  "section",
  "item_id",
  "item",
  "required",
  "answer",
  "note",
  "answered_at",
  "value",
  "unit",
  "min",
  "max",
];

/**
 * One CSV field. Quotes when needed, and prefixes text that a spreadsheet would run as a
 * formula (= + - @ tab CR) with an apostrophe, so a note like "=HYPERLINK(...)" stays text.
 * A plain negative number such as a freezer reading of -18 is left alone.
 */
export function csvField(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) && !/^-\d+(\.\d+)?$/.test(value) ? `'${value}` : value;
  return /[",\r\n]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}

/** Excel reads a CSV as UTF-8 only when it starts with this; without it "é" and "°C" are garbled. */
const BOM = "\uFEFF";

/** Audit trail: one row per checklist item per walk, unanswered items included. */
export function walksToCsv(walks: Walk[]): string {
  const rows = [CSV_HEADER];
  for (const w of walks) {
    for (const section of w.sections) {
      for (const item of section.items) {
        const a = answerOf(w, item.id);
        const { unit = "", min = "", max = "" } = item.number ?? {};
        rows.push([
          w.id,
          w.templateName,
          w.store,
          w.by,
          w.startedAt,
          w.finishedAt ?? "",
          section.title,
          item.id,
          item.text,
          item.required ? "yes" : "no",
          a?.value ?? "",
          a?.note ?? "",
          a?.at ?? "",
          a?.reading === undefined ? "" : String(a.reading),
          unit,
          String(min),
          String(max),
        ]);
      }
    }
  }
  return BOM + rows.map((r) => r.map(csvField).join(",")).join("\r\n") + "\r\n";
}

/** "store-walk-deli-closing-2026-11-18.csv". The checklist's id would be a random code for one written in the app. */
export function csvFilename(walk: Walk): string {
  const words = walk.templateName.toLowerCase().match(/[\p{L}\p{M}\p{N}]+/gu) ?? [];
  const name = [...words.join("-")].slice(0, 60).join("");
  return `${["store-walk", name, walk.startedAt.slice(0, 10)].filter(Boolean).join("-")}.csv`;
}

/** Counts per walk, used in the walk list. */
export function summary(walk: Walk): { yes: number; no: number; na: number; open: number } {
  const s = { yes: 0, no: 0, na: 0, open: 0 };
  for (const item of allItems(walk)) {
    const a = answerOf(walk, item.id);
    if (a) s[a.value]++;
    else s.open++;
  }
  return s;
}
