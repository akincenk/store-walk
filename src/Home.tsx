import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { BackupSection } from "./BackupSection";
import { addTemplate, deleteTemplate, deleteWalk, listTemplates, listWalks, saveWalk } from "./db";
import { draftKey, type EditorMode } from "./edit";
import { FinishedSection } from "./FinishedSection";
import { NOT_BLANK } from "./form";
import { lang, LANGUAGES, m, setLang, type Lang } from "./i18n";
import { allItems, newWalk, progress, shortTime, type Template, type Walk } from "./model";
import { ScreenHeading } from "./ScreenHeading";
import { askToPersist, StorageWarning } from "./StorageWarning";
import { builtInTemplates, localize, parseImport } from "./templates";

const LAST = "store-walk:last";

export function Home({
  onOpen,
  onEdit,
}: {
  onOpen: (id: string) => void;
  onEdit: (mode: EditorMode, id?: string) => void;
}) {
  const last = JSON.parse(localStorage.getItem(LAST) ?? "{}") as { store?: string; by?: string };
  const [walks, setWalks] = useState<Walk[] | null>(null);
  const [templateId, setTemplateId] = useState(builtInTemplates[0].id);
  const [store, setStore] = useState(last.store ?? "");
  const [by, setBy] = useState(last.by ?? "");
  const [imported, setImported] = useState<Template[]>([]);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [startFailed, setStartFailed] = useState(false);
  const starting = useRef(false);
  const templates = [...builtInTemplates, ...imported];

  const reload = () => listWalks().then(setWalks);
  const reloadTemplates = () => listTemplates().then(setImported);
  useEffect(() => {
    void reload();
    void reloadTemplates();
  }, []);

  async function start(e: FormEvent) {
    e.preventDefault();
    if (starting.current) return; // a double tap must not start two walks
    starting.current = true;
    const template = templates.find((t) => t.id === templateId) ?? templates[0];
    const walk = newWalk(localize(template), store, by);
    localStorage.setItem(LAST, JSON.stringify({ store: walk.store, by: walk.by }));
    void askToPersist(); // not awaited: Firefox waits for the person to answer
    try {
      await saveWalk(walk);
    } catch {
      starting.current = false;
      setStartFailed(true);
      return;
    }
    onOpen(walk.id);
  }

  async function importFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      const t = parseImport(await file.text(), templates);
      await addTemplate(t);
      await reloadTemplates();
      setTemplateId(t.id);
      setImportMsg({
        ok: true,
        text: m().imported(localize(t).name, allItems(t).length),
      });
    } catch (err) {
      setImportMsg({ ok: false, text: `${file.name}: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      input.value = ""; // so picking the same file again after fixing it fires change
    }
  }

  async function removeTemplate(t: Template) {
    if (!confirm(m().confirmRemoveChecklist(localize(t).name))) return;
    await deleteTemplate(t.id);
    sessionStorage.removeItem(draftKey("edit", t.id)); // or it would replace a later import with the same id
    if (templateId === t.id) setTemplateId(builtInTemplates[0].id);
    setImportMsg(null);
    await reloadTemplates();
  }

  async function remove(w: Walk) {
    if (!confirm(m().confirmDeleteWalk(w.templateName, w.store, shortTime(w.startedAt)))) return;
    await deleteWalk(w.id);
    await reload();
  }

  const open = walks?.filter((w) => !w.finishedAt) ?? [];
  const done = walks?.filter((w) => w.finishedAt) ?? [];

  return (
    <main>
      <ScreenHeading>store-walk</ScreenHeading>
      {walks?.length ? <StorageWarning /> : null}
      <form onSubmit={start} aria-labelledby="start-heading">
        <h2 id="start-heading">{m().startHeading}</h2>
        <label htmlFor="start-checklist">{m().checklist}</label>
        <select id="start-checklist" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {localize(t).name}
            </option>
          ))}
        </select>
        <label htmlFor="start-store">{m().store}</label>
        <input
          id="start-store"
          required
          pattern={NOT_BLANK}
          title={m().notBlank}
          value={store}
          onChange={(e) => setStore(e.target.value)}
          autoComplete="off"
        />
        <label htmlFor="start-by">{m().by}</label>
        <input
          id="start-by"
          required
          pattern={NOT_BLANK}
          title={m().notBlank}
          value={by}
          onChange={(e) => setBy(e.target.value)}
          autoComplete="off"
        />
        {startFailed ? (
          <p role="alert" className="problems">
            {m().walkNotSaved}
          </p>
        ) : null}
        <button type="submit">{m().start}</button>
      </form>

      <section aria-labelledby="checklists-heading">
        <h2 id="checklists-heading">{m().checklistsHeading}</h2>
        <button onClick={() => onEdit("new")}>{m().newChecklist}</button>
        <label htmlFor="import-file">{m().importLabel}</label>
        <input id="import-file" type="file" accept=".json,application/json" onChange={importFile} />
        {importMsg ? (
          <p role={importMsg.ok ? "status" : "alert"} className={importMsg.ok ? undefined : "problems"}>
            {importMsg.text}
          </p>
        ) : null}
        <ul className="walks">
          {templates.map((t) => (
            <li key={t.id}>
              <span>{m().checklistRow(localize(t).name, allItems(t).length, !imported.includes(t))}</span>
              {imported.includes(t) ? (
                <button
                  className="secondary"
                  aria-label={m().editNamed(localize(t).name)}
                  onClick={() => onEdit("edit", t.id)}
                >
                  {m().edit}
                </button>
              ) : null}
              <button
                className="secondary"
                aria-label={m().copyNamed(localize(t).name)}
                onClick={() => onEdit("copy", t.id)}
              >
                {m().copy}
              </button>
              {imported.includes(t) ? (
                <button
                  className="secondary"
                  aria-label={m().removeNamed(localize(t).name)}
                  onClick={() => removeTemplate(t)}
                >
                  {m().remove}
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="open-heading">
        <h2 id="open-heading">{m().openHeading}</h2>
        {walks === null ? <p>{m().loading}</p> : open.length === 0 ? <p>{m().noOpen}</p> : null}
        <ul className="walks">
          {open.map((w) => {
            const p = progress(w);
            return (
              <li key={w.id}>
                <span>{m().openRow(w.templateName, w.store, shortTime(w.startedAt), p.answered, p.total)}</span>
                <button onClick={() => onOpen(w.id)}>{m().continue}</button>
                <button className="secondary" onClick={() => remove(w)}>
                  {m().delete}
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <FinishedSection walks={walks && done} onOpen={onOpen} onChanged={reload} />

      <BackupSection onChanged={() => Promise.all([reload(), reloadTemplates()])} />

      <label htmlFor="language">{m().language}</label>
      <select id="language" value={lang()} onChange={(e) => setLang(e.target.value as Lang)}>
        {Object.entries(LANGUAGES).map(([code, name]) => (
          <option key={code} value={code} lang={code}>
            {name}
          </option>
        ))}
      </select>
    </main>
  );
}
