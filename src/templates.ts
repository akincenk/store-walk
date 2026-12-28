import closing from "./templates/closing.json";
import opening from "./templates/opening.json";
import type { Item, NumberRange, Template } from "./model";

export const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);
export const isText = (v: unknown): v is string => typeof v === "string" && v.trim() !== "";

function validateRange(n: unknown, where: string): NumberRange {
  if (!isObject(n)) throw new Error(`${where} must be an object with min, max or both.`);
  const { min, max, unit } = n;
  for (const end of [min, max]) {
    if (end !== undefined && !Number.isFinite(end)) throw new Error(`${where}: min and max must be numbers.`);
  }
  if (min === undefined && max === undefined) throw new Error(`${where} needs min, max or both.`);
  if (min !== undefined && max !== undefined && (min as number) > (max as number))
    throw new Error(`${where}: min is larger than max.`);
  if (unit !== undefined && typeof unit !== "string") throw new Error(`${where}: unit must be text.`);
  return {
    ...(min === undefined ? {} : { min: min as number }),
    ...(max === undefined ? {} : { max: max as number }),
    ...(unit ? { unit } : {}),
  };
}

/**
 * Checks a template's shape and that item ids are unique; throws with a readable message.
 * Returns a clean copy with only the known fields, since imported files are untrusted.
 */
export function validateTemplate(data: unknown): Template {
  if (!isObject(data) || !isText(data.id) || !isText(data.name)) {
    throw new Error("Template needs a non-empty id and name.");
  }
  const id = data.id;
  if (!Array.isArray(data.sections) || data.sections.length === 0) throw new Error(`Template ${id} has no sections.`);
  const seen = new Set<string>();
  const sections = data.sections.map((s: unknown) => {
    if (!isObject(s) || typeof s.title !== "string" || !Array.isArray(s.items) || s.items.length === 0) {
      throw new Error(`Template ${id}: every section needs a title and at least one item.`);
    }
    const items = s.items.map((i: unknown): Item => {
      if (!isObject(i) || !isText(i.id) || !isText(i.text)) {
        throw new Error(`Template ${id}: every item needs an id and text.`);
      }
      if (i.required !== undefined && typeof i.required !== "boolean") {
        throw new Error(`Template ${id}: "required" on item "${i.id}" must be true or false.`);
      }
      if (seen.has(i.id)) throw new Error(`Template ${id}: duplicate item id "${i.id}".`);
      seen.add(i.id);
      return {
        id: i.id,
        text: i.text,
        ...(i.required === undefined ? {} : { required: i.required }),
        ...(i.number === undefined
          ? {}
          : { number: validateRange(i.number, `Template ${id}: "number" on item "${i.id}"`) }),
      };
    });
    return { title: s.title, items };
  });
  return { id, name: data.name, sections };
}

export const builtInTemplates: Template[] = [opening, closing].map(validateTemplate);

/** Largest checklist file accepted; real checklists are a few kilobytes. */
export const MAX_IMPORT_BYTES = 256 * 1024;

/**
 * Parses an imported checklist file and checks it against the checklists already on the device.
 * Throws with a message meant for the person who picked the file.
 */
export function parseImport(text: string, existing: Template[]): Template {
  if (new TextEncoder().encode(text).length > MAX_IMPORT_BYTES)
    throw new Error("That file is too large for a checklist (over 256 KB).");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error("That file is not valid JSON. Check it in a text editor or a JSON validator.");
  }
  const t = validateTemplate(data);
  const sameId = existing.find((e) => e.id === t.id);
  if (sameId) {
    throw new Error(
      `A checklist with id "${t.id}" already exists (${sameId.name}). Change "id" in the file to import it as a new checklist.`,
    );
  }
  const sameName = existing.find((e) => e.name.trim().toLowerCase() === t.name.trim().toLowerCase());
  if (sameName) throw new Error(`A checklist named "${sameName.name}" already exists. Change "name" in the file.`);
  return t;
}
