import { useEffect, useRef, useState, type FormEvent } from "react";
import { listTemplates, saveTemplate } from "./db";
import {
  blankTemplate,
  copyTemplate,
  draftKey,
  editProblem,
  itemTarget,
  moveItem,
  moveSection,
  newItem,
  newSection,
  trimmed,
  type EditorMode,
} from "./edit";
import { NOT_BLANK, NUMBER, parseNumber } from "./form";
import { m } from "./i18n";
import type { Item, NumberRange, Section, Template } from "./model";
import { ScreenHeading } from "./ScreenHeading";
import { builtInTemplates, localize, validateTemplate } from "./templates";

export function Editor({ mode, id, onBack }: { mode: EditorMode; id: string; onBack: () => void }) {
  // Unsaved work outlives a reload or the phone's Back button, until it is saved or discarded.
  const key = draftKey(mode, id);
  const [existing, setExisting] = useState<Template[]>([]);
  const [draft, setDraft] = useState<Template | null | undefined>(undefined);
  const [manyLanguages, setManyLanguages] = useState(false);
  const [restored, setRestored] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const focusNext = useRef<string | null>(null);

  useEffect(() => {
    void listTemplates().then((own) => {
      const all = [...builtInTemplates, ...own];
      setExisting(all.map((t) => localize(t)));
      setManyLanguages(mode === "edit" && Object.keys(own.find((t) => t.id === id)?.translations ?? {}).length > 0);
      const saved = sessionStorage.getItem(key);
      setRestored(saved !== null);
      if (saved !== null) return setDraft(JSON.parse(saved) as Template);
      if (mode === "new") return setDraft(blankTemplate());
      const source = (mode === "copy" ? all : own).find((t) => t.id === id);
      setDraft(source ? (mode === "copy" ? copyTemplate(localize(source), all) : localize(source)) : null);
    });
  }, [key, mode, id]);

  // Moving or removing a row would otherwise drop keyboard focus to the top of the page.
  useEffect(() => {
    if (focusNext.current) document.getElementById(focusNext.current)?.focus();
    focusNext.current = null;
  }, [draft]);

  if (draft === undefined)
    return (
      <main>
        <p>{m().loading}</p>
      </main>
    );
  if (draft === null) {
    return (
      <main>
        <p role="alert">{m().checklistMissing}</p>
        <button onClick={onBack}>{m().backToList}</button>
      </main>
    );
  }
  const t = draft;

  function change(next: Template, focusId?: string) {
    focusNext.current = focusId ?? null;
    sessionStorage.setItem(key, JSON.stringify(next));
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
    if (items.some((i) => i.text.trim()) && !confirm(m().confirmRemoveSection(title, items.length))) return;
    change({ ...t, sections: t.sections.filter((_, i) => i !== si) }, "add-section");
  }

  async function save(e: FormEvent) {
    e.preventDefault();
    const found = editProblem(t, existing);
    setProblem(found);
    if (found) return;
    try {
      await saveTemplate(validateTemplate(trimmed(t)));
    } catch {
      setProblem(m().checklistNotSaved);
      return;
    }
    sessionStorage.removeItem(key);
    onBack();
  }

  function cancel() {
    if (sessionStorage.getItem(key) !== null && !confirm(m().confirmDiscard)) return;
    sessionStorage.removeItem(key);
    onBack();
  }

  return (
    <main>
      <ScreenHeading>{mode === "edit" ? m().editHeading : m().newChecklist}</ScreenHeading>
      {manyLanguages ? <p>{m().oneLanguage}</p> : null}
      {restored ? <p role="status">{m().draftRestored}</p> : null}
      <form onSubmit={save}>
        <label htmlFor="checklist-name">{m().checklistName}</label>
        <input
          id="checklist-name"
          required
          pattern={NOT_BLANK}
          title={m().notBlank}
          value={t.name}
          onChange={(e) => change({ ...t, name: e.target.value })}
          autoComplete="off"
        />

        {t.sections.map((s, si) => (
          <fieldset key={si}>
            <legend>{m().section(si + 1)}</legend>
            <label htmlFor={`s${si}-title`}>{m().sectionTitle(si + 1)}</label>
            <input
              id={`s${si}-title`}
              required
              pattern={NOT_BLANK}
              title={m().notBlank}
              value={s.title}
              onChange={(e) => change(withSection(si, { title: e.target.value }))}
              autoComplete="off"
            />
            <button
              type="button"
              id={`s${si}-up`}
              className="secondary"
              aria-label={m().moveSectionUp(si + 1)}
              disabled={si === 0}
              onClick={() => stepSection(si, -1)}
            >
              {m().up}
            </button>
            <button
              type="button"
              id={`s${si}-down`}
              className="secondary"
              aria-label={m().moveSectionDown(si + 1)}
              disabled={si === t.sections.length - 1}
              onClick={() => stepSection(si, 1)}
            >
              {m().down}
            </button>
            <button
              type="button"
              className="secondary"
              aria-label={m().removeSectionNumber(si + 1)}
              onClick={() => removeSection(si)}
            >
              {m().removeSection}
            </button>

            <ol className="walks">
              {s.items.map((item, ii) => {
                const at = [ii + 1, si + 1] as const;
                const dom = `s${si}i${ii}`;
                return (
                  <li key={item.id}>
                    <label htmlFor={`${dom}-text`}>
                      {m().item(ii + 1)}
                      <span className="visually-hidden"> {m().inSection(si + 1)}</span>
                    </label>
                    <input
                      id={`${dom}-text`}
                      required
                      pattern={NOT_BLANK}
                      title={m().notBlank}
                      value={item.text}
                      onChange={(e) => change(withItem(si, ii, { text: e.target.value }))}
                      autoComplete="off"
                    />
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={m().requiredItem(...at)}
                        checked={item.required ?? false}
                        onChange={(e) => change(withItem(si, ii, { required: e.target.checked }))}
                      />
                      {m().required}
                    </label>
                    <label className="check">
                      <input
                        type="checkbox"
                        aria-label={m().numberItem(...at)}
                        checked={Boolean(item.number)}
                        onChange={(e) => change(withItem(si, ii, { number: e.target.checked ? {} : undefined }))}
                      />
                      {m().number}
                    </label>
                    {item.number ? (
                      <RangeFields
                        at={at}
                        range={item.number}
                        onChange={(number) => change(withItem(si, ii, { number }))}
                      />
                    ) : null}
                    <button
                      type="button"
                      id={`${dom}-up`}
                      className="secondary"
                      aria-label={m().moveItemUp(...at)}
                      disabled={!itemTarget(t, si, ii, -1)}
                      onClick={() => stepItem(si, ii, -1)}
                    >
                      {m().up}
                    </button>
                    <button
                      type="button"
                      id={`${dom}-down`}
                      className="secondary"
                      aria-label={m().moveItemDown(...at)}
                      disabled={!itemTarget(t, si, ii, 1)}
                      onClick={() => stepItem(si, ii, 1)}
                    >
                      {m().down}
                    </button>
                    <button
                      type="button"
                      className="secondary"
                      aria-label={m().removeItem(...at)}
                      onClick={() =>
                        change(withSection(si, { items: s.items.filter((_, i) => i !== ii) }), `s${si}-add`)
                      }
                    >
                      {m().remove}
                    </button>
                  </li>
                );
              })}
            </ol>
            <button
              type="button"
              id={`s${si}-add`}
              className="secondary"
              aria-label={m().addItemTo(si + 1)}
              onClick={() =>
                change(withSection(si, { items: [...s.items, newItem()] }), `s${si}i${s.items.length}-text`)
              }
            >
              {m().addItem}
            </button>
          </fieldset>
        ))}

        <button
          type="button"
          id="add-section"
          className="secondary"
          onClick={() => change({ ...t, sections: [...t.sections, newSection()] }, `s${t.sections.length}-title`)}
        >
          {m().addSection}
        </button>
        {problem ? (
          <p role="alert" className="problems">
            {problem}
          </p>
        ) : null}
        <p>
          <button type="submit">{m().save}</button>
          <button type="button" className="secondary" onClick={cancel}>
            {m().cancel}
          </button>
        </p>
      </form>
    </main>
  );
}

/** Not controlled: a half-typed number such as "-" has no value yet and must stay on screen. */
function RangeFields({
  at,
  range,
  onChange,
}: {
  at: readonly [item: number, section: number];
  range: NumberRange;
  onChange: (r: NumberRange) => void;
}) {
  const end = (name: "min" | "max", label: string) => (
    <label>
      {label}
      <input
        inputMode="text"
        pattern={NUMBER}
        title={m().notNumber}
        autoComplete="off"
        aria-label={m().fieldOfItem(label, ...at)}
        defaultValue={range[name]}
        onChange={(e) => {
          onChange({ ...range, [name]: parseNumber(e.target.value) ?? undefined });
        }}
      />
    </label>
  );
  return (
    <div className="range">
      {end("min", m().lowest)}
      {end("max", m().highest)}
      <label>
        {m().unit}
        <input
          aria-label={m().fieldOfItem(m().unit, ...at)}
          value={range.unit ?? ""}
          onChange={(e) => onChange({ ...range, unit: e.target.value })}
          autoComplete="off"
        />
      </label>
    </div>
  );
}
