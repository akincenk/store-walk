import { useEffect, useRef, useState, type FormEvent } from "react";
import { listTemplates, saveTemplate } from "./db";
import {
  blankTemplate,
  copyTemplate,
  editProblem,
  itemTarget,
  moveItem,
  moveSection,
  newItem,
  newSection,
  trimmed,
} from "./edit";
import { NOT_BLANK, NOT_BLANK_HINT } from "./form";
import type { Item, NumberRange, Section, Template } from "./model";
import { ScreenHeading } from "./ScreenHeading";
import { builtInTemplates, validateTemplate } from "./templates";

export type EditorMode = "new" | "copy" | "edit";

export function Editor({ mode, id, onBack }: { mode: EditorMode; id: string; onBack: () => void }) {
  // Unsaved work outlives a reload or the phone's Back button, until it is saved or discarded.
  const draftKey = `store-walk:draft:${mode}:${id}`;
  const [existing, setExisting] = useState<Template[]>([]);
  const [draft, setDraft] = useState<Template | null | undefined>(undefined);
  const [restored, setRestored] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    void listTemplates().then((own) => {
      const all = [...builtInTemplates, ...own];
      setExisting(all);
      const saved = sessionStorage.getItem(draftKey);
      setRestored(saved !== null);
      if (saved !== null) return setDraft(JSON.parse(saved) as Template);
      if (mode === "new") return setDraft(blankTemplate());
      const source = (mode === "copy" ? all : own).find((t) => t.id === id);
      setDraft(source ? (mode === "copy" ? copyTemplate(source, all) : source) : null);
    });
  }, [draftKey, mode, id]);

  // Moving or removing a row would otherwise drop keyboard focus to the top of the page.
  useEffect(() => {
    if (focusNext.current) document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [draft]);

  if (draft === undefined)
    return (
      <main>
        <p>Loading...</p>
      </main>
    );
  if (draft === null) {
    return (
      <main>
        <p role="alert">This checklist was not found. It may have been removed.</p>
        <button onClick={onBack}>Back to list</button>
      </main>
    );
  }
  const t = draft;

  function change(next: Template, focusId?: string) {
    focusNext.current = focusId ?? null;
    sessionStorage.setItem(draftKey, JSON.stringify(next));
    setDraft(next);
    setProblem(null);
  }

  const withSection = (si: number, patch: Partial<Section>): Template => ({
    ...t,
    sections: t.sections.map((s, i) => (i === si ? { ...s, ...patch } : s)),
  });
  const withItem = (si: number, ii: number, patch: Partial<Item>) =>
    withSection(si, { items: t.sections[si].items.map((it, i) => (i === ii ? { ...it, ...patch } : it)) });

  function stepSection(si: number, step: -1 | 1) {
    const to = si + step;
    const next = moveSection(t, si, to);
    const atEnd = step === -1 ? to === 0 : to === next.sections.length - 1;
    change(next, `s${to}-${(step === -1) !== atEnd ? "up" : "down"}`);
  }

  function stepItem(si: number, ii: number, step: -1 | 1) {
    const to = itemTarget(t, si, ii, step);
    if (!to) return;
    const next = moveItem(t, [si, ii], to);
    const atEnd = !itemTarget(next, ...to, step);
    change(next, `s${to[0]}i${to[1]}-${(step === -1) !== atEnd ? "up" : "down"}`);
  }

  function removeSection(si: number) {
    const { title, items } = t.sections[si];
    if (items.some((i) => i.text.trim()) && !confirm(`Remove section "${title}" and its ${items.length} items?`))
      return;
    change({ ...t, sections: t.sections.filter((_, i) => i !== si) }, "add-section");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const found = editProblem(t, existing);
    setProblem(found);
    if (found) return;
    await saveTemplate(validateTemplate(trimmed(t)));
    sessionStorage.removeItem(draftKey);
    onBack();
  }

  function cancel() {
    if (sessionStorage.getItem(draftKey) !== null && !confirm("Discard your changes to this checklist?")) return;
    sessionStorage.removeItem(draftKey);
    onBack();
  }

  return (
    <main>
      <ScreenHeading>{mode === "edit" ? "Edit checklist" : "New checklist"}</ScreenHeading>
      {restored ? <p role="status">Your unsaved changes were restored.</p> : null}
      <form onSubmit={save}>
        <label htmlFor="checklist-name">Checklist name</label>
        <input
          id="checklist-name"
          required
          pattern={NOT_BLANK}
          title={NOT_BLANK_HINT}
          value={t.name}
          onChange={(e) => change({ ...t, name: e.target.value })}
          autoComplete="off"
        />

        {t.sections.map((s, si) => (
          <fieldset key={si}>
            <legend>Section {si + 1}</legend>
            <label htmlFor={`s${si}-title`}>Section {si + 1} title</label>
            <input
              id={`s${si}-title`}
              required
              pattern={NOT_BLANK}
              title={NOT_BLANK_HINT}
              value={s.title}
              onChange={(e) => change(withSection(si, { title: e.target.value }))}
              autoComplete="off"
            />
            <button
              type="button"
              id={`s${si}-up`}
              className="secondary"
              aria-label={`Move section ${si + 1} up`}
              disabled={si === 0}
              onClick={() => stepSection(si, -1)}
            >
              Up
            </button>
            <button
              type="button"
              id={`s${si}-down`}
              className="secondary"
              aria-label={`Move section ${si + 1} down`}
              disabled={si === t.sections.length - 1}
              onClick={() => stepSection(si, 1)}
            >
              Down
            </button>
            <button
              type="button"
              className="secondary"
              aria-label={`Remove section ${si + 1}`}
              onClick={() => removeSection(si)}
            >
              Remove section
            </button>

            <ol className="walks">
              {s.items.map((item, ii) => {
                const where = `item ${ii + 1} in section ${si + 1}`;
                const dom = `s${si}i${ii}`;
                return (
                  <li key={item.id}>
                    <label htmlFor={`${dom}-text`}>
                      Item {ii + 1}
                      <span className="visually-hidden"> in section {si + 1}</span>
                    </label>
                    <input
                      id={`${dom}-text`}
                      required
                      pattern={NOT_BLANK}
                      title={NOT_BLANK_HINT}
                      value={item.text}
                      onChange={(e) => change(withItem(si, ii, { text: e.target.value }))}
                      autoComplete="off"
                    />
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={`Required, ${where}`}
                        checked={item.required ?? false}
                        onChange={(e) => change(withItem(si, ii, { required: e.target.checked }))}
                      />
                      Required
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={`Number reading, ${where}`}
                        checked={Boolean(item.number)}
                        onChange={(e) => change(withItem(si, ii, { number: e.target.checked ? {} : undefined }))}
                      />
                      Number reading, such as a temperature
                    </label>
                    {item.number ? (
                      <RangeFields
                        where={where}
                        range={item.number}
                        onChange={(number) => change(withItem(si, ii, { number }))}
                      />
                    ) : null}
                    <button
                      type="button"
                      id={`${dom}-up`}
                      className="secondary"
                      aria-label={`Move ${where} up`}
                      disabled={!itemTarget(t, si, ii, -1)}
                      onClick={() => stepItem(si, ii, -1)}
                    >
                      Up
                    </button>
                    <button
                      type="button"
                      id={`${dom}-down`}
                      className="secondary"
                      aria-label={`Move ${where} down`}
                      disabled={!itemTarget(t, si, ii, 1)}
                      onClick={() => stepItem(si, ii, 1)}
                    >
                      Down
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={`Remove ${where}`}
                      onClick={() =>
                        change(withSection(si, { items: s.items.filter((_, i) => i !== ii) }), `s${si}-add`)
                      }
                    >
                      Remove
                    </button>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              id={`s${si}-add`}
              className="secondary"
              aria-label={`Add item to section ${si + 1}`}
              onClick={() =>
                change(withSection(si, { items: [...s.items, newItem()] }), `s${si}i${s.items.length}-text`)
              }
            >
              Add item
            </button>
          </fieldset>
        ))}

        <button
          type="button"
          id="add-section"
          className="secondary"
          onClick={() => change({ ...t, sections: [...t.sections, newSection()] }, `s${t.sections.length}-title`)}
        >
          Add section
        </button>
        {problem ? (
          <p role="alert" className="problems">
            {problem}
          </p>
        ) : null}
        <p>
          <button type="submit">Save checklist</button>
          <button type="button" className="secondary" onClick={cancel}>
            Cancel
          </button>
        </p>
      </form>
    </main>
  );
}

/** Not controlled: a half-typed number such as "-" has no value yet and must stay on screen. */
function RangeFields({
  where,
  range,
  onChange,
}: {
  where: string;
  range: NumberRange;
  onChange: (r: NumberRange) => void;
}) {
  const end = (name: "min" | "max", label: string) => (
    <label>
      {label}
      <input
        type="number"
        step="any"
        aria-label={`${label}, ${where}`}
        defaultValue={range[name]}
        onChange={(e) => {
          const n = e.target.valueAsNumber;
          onChange({ ...range, [name]: Number.isNaN(n) ? undefined : n });
        }}
      />
    </label>
  );
  return (
    <div className="range">
      {end("min", "Lowest allowed")}
      {end("max", "Highest allowed")}
      <label>
        Unit
        <input
          aria-label={`Unit, ${where}`}
          value={range.unit ?? ""}
          onChange={(e) => onChange({ ...range, unit: e.target.value })}
          autoComplete="off"
        />
      </label>
    </div>
  );
}
