import type { Item, Section, Template } from "./model";

export const newItem = (): Item => ({ id: crypto.randomUUID(), text: "", required: false });
export const newSection = (): Section => ({ title: "", items: [newItem()] });
export const blankTemplate = (): Template => ({ id: crypto.randomUUID(), name: "", sections: [newSection()] });

export const sameName = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

/** A copy under a new id, with a name that is still free. */
export function copyTemplate(t: Template, existing: Template[]): Template {
  return { ...structuredClone(t), id: crypto.randomUUID(), name: copyName(t.name, existing) };
}

export function copyName(base: string, existing: Template[]): string {
  let name = `${base} (copy)`;
  for (let n = 2; existing.some((e) => sameName(e.name, name)); n++) name = `${base} (copy ${n})`;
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
  const taken = existing.find((e) => e.id !== t.id && sameName(e.name, t.name));
  if (taken) return `A checklist named "${taken.name}" already exists. Choose another name.`;
  if (t.sections.length === 0) return "Add at least one section.";
  const empty = t.sections.find((s) => s.items.length === 0);
  if (empty) return `Section "${empty.title.trim()}" has no items. Add an item or remove the section.`;
  for (const { number, text } of t.sections.flatMap((s) => s.items)) {
    if (!number) continue;
    if (number.min === undefined && number.max === undefined)
      return `Enter a lowest or highest allowed number for "${text.trim()}".`;
    if (number.min !== undefined && number.max !== undefined && number.min > number.max) {
      return `The lowest allowed number for "${text.trim()}" is larger than the highest.`;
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
