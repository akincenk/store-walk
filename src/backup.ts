import { inRange, localIso, type Answer, type AnswerRecord, type Template, type Walk } from "./model";
import { isObject, isText, validateTemplate } from "./templates";

const FORMAT = "store-walk-backup";
const VERSION = 1;
/** Far above years of daily walks; stops a wrong file from freezing the phone. */
export const MAX_BACKUP_BYTES = 100 * 1024 * 1024;

export interface Backup {
  templates: Template[];
  walks: Walk[];
}

export function toBackup({ templates, walks }: Backup, now = new Date()): string {
  return JSON.stringify({ format: FORMAT, version: VERSION, exportedAt: localIso(now), templates, walks }, null, 1);
}

const ANSWERS: unknown[] = ["yes", "no", "na"] satisfies Answer[];
const isTime = (v: unknown): v is string =>
  typeof v === "string" && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d[+-]\d\d:\d\d$/.test(v) && !Number.isNaN(Date.parse(v));

/** Checks one walk and returns a clean copy with only the known fields, since the file is untrusted. */
function validateWalk(data: unknown): Walk {
  if (!isObject(data) || !isText(data.id) || !isText(data.store) || !isText(data.by)) {
    throw new Error("it needs an id, a store and a name.");
  }
  if (!isTime(data.startedAt) || (data.finishedAt !== undefined && !isTime(data.finishedAt))) {
    throw new Error("its start or finish time is not valid.");
  }
  const {
    id: templateId,
    name: templateName,
    sections,
  } = validateTemplate({
    id: data.templateId,
    name: data.templateName,
    sections: data.sections,
  });
  if (!isObject(data.answers)) throw new Error("it has no answers list.");
  const items = new Map(sections.flatMap((s) => s.items.map((i) => [i.id, i])));
  const answers = Object.entries(data.answers).map(([itemId, a]): [string, AnswerRecord] => {
    const item = items.get(itemId);
    if (!item || !isObject(a) || !ANSWERS.includes(a.value) || typeof a.note !== "string" || !isTime(a.at)) {
      throw new Error(`its answer for item "${itemId}" is not valid.`);
    }
    const answer = { value: a.value as Answer, note: a.note, at: a.at };
    if (!item.number || answer.value === "na") return [itemId, answer];
    const reading = a.reading;
    if (
      typeof reading !== "number" ||
      !Number.isFinite(reading) ||
      inRange(reading, item.number) !== (answer.value === "yes")
    ) {
      throw new Error(`its reading for item "${itemId}" is not valid.`);
    }
    return [itemId, { ...answer, reading }];
  });
  return {
    id: data.id,
    templateId,
    templateName,
    sections,
    store: data.store,
    by: data.by,
    startedAt: data.startedAt,
    ...(data.finishedAt === undefined ? {} : { finishedAt: data.finishedAt }),
    answers: Object.fromEntries(answers),
  };
}

/** Parses a backup file. One bad entry refuses the whole file, so a restore is never half done. */
export function parseBackup(text: string): Backup {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON. It may be damaged or only partly copied.");
  }
  if (!isObject(data) || data.format !== FORMAT || !Array.isArray(data.templates) || !Array.isArray(data.walks)) {
    throw new Error("That file is not a store-walk backup.");
  }
  if (data.version !== VERSION)
    throw new Error(
      "That backup was made by a different version of store-walk. Reload the app to update it, then try again.",
    );
  return {
    templates: data.templates.map(validateTemplate),
    walks: data.walks.map((w: unknown, i) => {
      try {
        return validateWalk(w);
      } catch (err) {
        throw new Error(`Walk ${i + 1} in the file cannot be read: ${(err as Error).message}`);
      }
    }),
  };
}
