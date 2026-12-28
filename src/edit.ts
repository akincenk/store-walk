import { m } from "./i18n";
import type { Item, Section, Template } from "./model";

export type EditorMode = "new" | "copy" | "edit";
/** Where the editor keeps unsaved work, in sessionStorage. */
export const draftKey = (mode: EditorMode, id: string) => `store-walk:draft:${mode}:${id}`;

export const newItem = (): Item => ({ id: crypto.randomUUID(), text: "", required: false });
export const newSection = (): Section => ({ title: "", items: [newItem()] });
export const blankTemplate = (): Template => ({ id: crypto.randomUUID(), name: "", sections: [newSection()] });

/** Whether the checklist goes by this name in any language, so no two look the same after a language switch. */
export function hasName(t: Template, name: string): boolean {
  const names = [t.name, ...Object.values(t.translations ?? {}).map((tr) => tr.name ?? "")];
  return names.some((n) => n.trim().toLowerCase() === name.trim().toLowerCase());
}

/** A copy under a new id, with a name that is still free. */
export function copyTemplate(t: Template, existing: Template[]): Template {
  return { ...structuredClone(t), id: crypto.randomUUID(), name: copyName(t.name, existing) };
}

export function copyName(base: string, existing: Template[]): string {
  let name = m().copyOf(base, 1);
  for (let n = 2; existing.some((e) => hasName(e, name)); n++) name = m().copyOf(base, n);
  return name;
}

export function moveSection(t: Template, from: number, to: number): Template {
  const sections = [...t.sections];
  sections.splice(to, 0, ...sections.splice(from, 1));
  return { ...t, sections };
}

/** Where an item lands one step up or down; past the end of its section it enters the next one. Null at the very top or bottom. */
export function itemTarget(t: Template, section: number, item: number, step: -1 | 1): [number, number] | null {
  const to = item + step;
  if (to >= 0 && to < t.sections[section].items.length) return [section, to];
  const next = t.sections[section + step];
  if (!next) return null;
  return [section + step, step === 1 ? 0 : next.items.length];
}

export function moveItem(
  t: Template,
  [fromSection, fromItem]: [number, number],
  [toSection, toItem]: [number, number],
): Template {
  const sections = t.sections.map((s) => ({ ...s, items: [...s.items] }));
  sections[toSection].items.splice(toItem, 0, ...sections[fromSection].items.splice(fromItem, 1));
  return { ...t, sections };
}

/** What the browser's own required-field check cannot see. Null when the checklist can be saved. */
export function editProblem(t: Template, existing: Template[]): string | null {
  const taken = existing.find((e) => e.id !== t.id && hasName(e, t.name));
  if (taken) return m().nameTaken(taken.name);
  if (t.sections.length === 0) return m().needsSection;
  const empty = t.sections.find((s) => s.items.length === 0);
  if (empty) return m().emptySection(empty.title.trim());
  for (const { number, text } of t.sections.flatMap((s) => s.items)) {
    if (!number) continue;
    if (number.min === undefined && number.max === undefined) return m().needsRange(text.trim());
    if (number.min !== undefined && number.max !== undefined && number.min > number.max) {
      return m().rangeReversed(text.trim());
    }
  }
  return null;
}

export function trimmed(t: Template): Template {
  return {
    ...t,
    name: t.name.trim(),
    sections: t.sections.map((s) => ({
      title: s.title.trim(),
      items: s.items.map((i) => ({
        ...i,
        text: i.text.trim(),
        ...(i.number ? { number: { ...i.number, unit: i.number.unit?.trim() } } : {}),
      })),
    })),
  };
}
