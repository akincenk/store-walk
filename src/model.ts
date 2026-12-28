import { m, type Lang } from "./i18n";

export type Answer = "yes" | "no" | "na";

/** Allowed range of a reading; at least one end is set. */
export interface NumberRange {
  min?: number;
  max?: number;
  unit?: string;
}

export interface Item {
  id: string;
  text: string;
  /** Required items must be answered before a walk can be finished. */
  required?: boolean;
  /** Set for a reading such as a fridge temperature: the answer is a number, not Yes or No. */
  number?: NumberRange;
}

export interface Section {
  title: string;
  items: Item[];
}

/** The checklist's texts in another language. Anything left out is shown in the main text. */
export interface Translation {
  name?: string;
  /** Section titles, in the order of the sections. */
  sections?: string[];
  /** Item texts by item id. */
  items?: Record<string, string>;
}

export interface Template {
  id: string;
  name: string;
  sections: Section[];
  translations?: Partial<Record<Lang, Translation>>;
}

export interface AnswerRecord {
  /** For a reading: yes is inside the range, no is outside it. */
  value: Answer;
  reading?: number;
  note: string;
  /** Local time with offset, when the answer was last changed. */
  at: string;
}

export interface Walk {
  id: string;
  templateId: string;
  templateName: string;
  /** Snapshot of the template, so later template edits never change a finished walk. */
  sections: Section[];
  store: string;
  by: string;
  startedAt: string;
  finishedAt?: string;
  /** When this device last wrote the finished walk to a CSV or backup file. Not part of the audit record. */
  exportedAt?: string;
  answers: Record<string, AnswerRecord>;
}

export interface Problem {
  itemId: string;
  message: string;
}

/** ISO 8601 local time with UTC offset, e.g. 2026-11-18T06:05:09-08:00. */
export function localIso(date: Date): string {
  const pad = (n: number) => String(Math.trunc(Math.abs(n))).padStart(2, "0");
  const offset = -date.getTimezoneOffset();
  const sign = offset >= 0 ? "+" : "-";
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${pad(offset / 60)}:${pad(offset % 60)}`
  );
}

/** "2026-11-18 06:05" from a localIso string: the walker's own clock time, for the screen. */
export function shortTime(iso: string): string {
  return iso.slice(0, 16).replace("T", " ");
}

export function newWalk(template: Template, store: string, by: string, now = new Date()): Walk {
  // The CSV audit trail is only useful if it says where and who.
  if (!store.trim() || !by.trim())
    throw new Error("A walk needs a store and the name or initials of the person walking it.");
  return {
    id: crypto.randomUUID(),
    templateId: template.id,
    templateName: template.name,
    sections: structuredClone(template.sections),
    store: store.trim(),
    by: by.trim(),
    startedAt: localIso(now),
    answers: {},
  };
}

export function allItems(walk: Pick<Walk, "sections">): Item[] {
  return walk.sections.flatMap((s) => s.items);
}

/** Item ids come from imported files, so an id such as "constructor" must not find an inherited property. */
export function answerOf(walk: Walk, itemId: string): AnswerRecord | undefined {
  return Object.hasOwn(walk.answers, itemId) ? walk.answers[itemId] : undefined;
}

/** Whether two copies of a walk show the same; the time of an answer is not on the screen. */
export function sameAnswers(a: Walk, b: Walk): boolean {
  const seen = (w: Walk) =>
    JSON.stringify([
      Boolean(w.finishedAt),
      allItems(w)
        .map((i) => answerOf(w, i.id))
        .map((x) => x && [x.value, x.note, x.reading]),
    ]);
  return seen(a) === seen(b);
}

/** Returns a new walk with the answer set. A finished walk is never changed. */
export function setAnswer(walk: Walk, itemId: string, value: Answer, note: string, now = new Date()): Walk {
  if (walk.finishedAt) throw new Error("This walk is finished and can no longer be changed.");
  const item = allItems(walk).find((i) => i.id === itemId);
  if (!item) throw new Error(`Unknown item: ${itemId}`);
  if (item.number && value !== "na") throw new Error(`This item needs a reading: ${itemId}`);
  return { ...walk, answers: { ...walk.answers, [itemId]: { value, note, at: localIso(now) } } };
}

export function inRange(reading: number, { min = -Infinity, max = Infinity }: NumberRange): boolean {
  return reading >= min && reading <= max;
}

/** "0 to 4 °C", "at most -18 °C" or "at least 60 °C". */
export function rangeText({ min, max, unit }: NumberRange): string {
  const range = m().range(min, max);
  return unit ? `${range} ${unit}` : range;
}

/** Returns a new walk with the reading set, or with the answer removed when the field was emptied. */
export function setReading(walk: Walk, itemId: string, reading: number | null, note: string, now = new Date()): Walk {
  if (walk.finishedAt) throw new Error("This walk is finished and can no longer be changed.");
  const range = allItems(walk).find((i) => i.id === itemId)?.number;
  if (!range) throw new Error(`Not a reading: ${itemId}`);
  if (reading === null) {
    const { [itemId]: _removed, ...answers } = walk.answers;
    return { ...walk, answers };
  }
  const answer: AnswerRecord = { value: inRange(reading, range) ? "yes" : "no", reading, note, at: localIso(now) };
  return { ...walk, answers: { ...walk.answers, [itemId]: answer } };
}

export function progress(walk: Walk): { answered: number; total: number } {
  const items = allItems(walk);
  return { answered: items.filter((i) => answerOf(walk, i.id)).length, total: items.length };
}

/** Everything that blocks finishing: unanswered required items and "no" answers without a note. */
export function problems(walk: Walk): Problem[] {
  const out: Problem[] = [];
  for (const item of allItems(walk)) {
    const a = answerOf(walk, item.id);
    if (!a && item.required) out.push({ itemId: item.id, message: m().notAnswered(item.text) });
    if (a?.value === "no" && !a.note.trim())
      out.push({
        itemId: item.id,
        message: item.number ? m().noteForReading(item.text) : m().noteForNo(item.text),
      });
  }
  return out;
}

export function finish(walk: Walk, now = new Date()): Walk {
  if (walk.finishedAt) return walk;
  const blocking = problems(walk);
  if (blocking.length) throw new Error(blocking.map((p) => p.message).join("\n"));
  return { ...walk, finishedAt: localIso(now) };
}
