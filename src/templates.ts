import closing from "./templates/closing.json";
import opening from "./templates/opening.json";
import { hasName } from "./edit";
import { lang, LANGUAGES, type Lang } from "./i18n";
import type { Item, NumberRange, Template, Translation } from "./model";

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
  const template: Template = { id, name: data.name, sections };
  if (data.translations !== undefined) template.translations = validateTranslations(data.translations, template);
  return template;
}

function validateTranslations(data: unknown, t: Template): Template["translations"] {
  const where = `Template ${t.id}: "translations"`;
  if (!isObject(data)) throw new Error(`${where} must be an object with a language such as "fr".`);
  const ids = new Set(t.sections.flatMap((s) => s.items.map((i) => i.id)));
  const out: Partial<Record<Lang, Translation>> = {};
  for (const l of Object.keys(LANGUAGES) as Lang[]) {
    if (!Object.hasOwn(data, l)) continue;
    const tr = data[l];
    if (!isObject(tr) || (tr.name !== undefined && !isText(tr.name))) throw new Error(`${where}: "${l}" is not valid.`);
    const { sections, items } = tr;
    if (
      sections !== undefined &&
      !(Array.isArray(sections) && sections.length === t.sections.length && sections.every(isText))
    ) {
      throw new Error(`${where}: "${l}" needs one title for each of the ${t.sections.length} sections.`);
    }
    if (items !== undefined && !isObject(items)) throw new Error(`${where}: "items" in "${l}" must be an object.`);
    for (const [itemId, text] of Object.entries(items ?? {})) {
      if (!ids.has(itemId) || !isText(text))
        throw new Error(`${where}: item "${itemId}" in "${l}" has no text or is not in the checklist.`);
    }
    out[l] = {
      ...(tr.name === undefined ? {} : { name: tr.name }),
      ...(sections === undefined ? {} : { sections: sections as string[] }),
      ...(items === undefined ? {} : { items: items as Record<string, string> }),
    };
  }
  return out;
}

/** The checklist in one language, without the other texts. A walk keeps this, so its record is what the person read. */
export function localize({ translations, ...t }: Template, language = lang()): Template {
  const tr = translations?.[language];
  if (!tr) return t;
  const items = tr.items ?? {};
  return {
    ...t,
    name: tr.name ?? t.name,
    sections: t.sections.map((s, i) => ({
      title: tr.sections?.[i] ?? s.title,
      items: s.items.map((it) => ({ ...it, text: Object.hasOwn(items, it.id) ? items[it.id] : it.text })),
    })),
  };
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
  const names = [t.name, ...Object.values(t.translations ?? {}).flatMap((tr) => tr.name ?? [])];
  const sameName = existing.find((e) => names.some((n) => hasName(e, n)));
  if (sameName) throw new Error(`A checklist named "${sameName.name}" already exists. Change "name" in the file.`);
  return t;
}
