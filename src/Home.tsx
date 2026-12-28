import { useEffect, useState, type ChangeEvent, type FormEvent } from "react";
import { BackupSection } from "./BackupSection";
import { summary, walksToCsv } from "./csv";
import { addTemplate, deleteTemplate, deleteWalk, listTemplates, listWalks, saveWalk } from "./db";
import { downloadText } from "./download";
import type { EditorMode } from "./Editor";
import { NOT_BLANK, NOT_BLANK_HINT } from "./form";
import { allItems, newWalk, progress, shortTime, type Template, type Walk } from "./model";
import { builtInTemplates, parseImport } from "./templates";

const LAST = "store-walk:last";

export function Home({ onOpen, onEdit }: { onOpen: (id: string) => void; onEdit: (mode: EditorMode, id?: string) => void }) {
  const last = JSON.parse(localStorage.getItem(LAST) ?? "{}") as { store?: string; by?: string };
  const [walks, setWalks] = useState<Walk[] | null>(null);
  const [templateId, setTemplateId] = useState(builtInTemplates[0].id);
  const [store, setStore] = useState(last.store ?? "");
  const [by, setBy] = useState(last.by ?? "");
  const [imported, setImported] = useState<Template[]>([]);
  const [importMsg, setImportMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const templates = [...builtInTemplates, ...imported];

  const reload = () => listWalks().then(setWalks);
  const reloadTemplates = () => listTemplates().then(setImported);
  useEffect(() => {
    void reload();
    void reloadTemplates();
  }, []);

  async function start(e: FormEvent) {
    e.preventDefault();
    const template = templates.find((t) => t.id === templateId) ?? templates[0];
    const walk = newWalk(template, store, by);
    localStorage.setItem(LAST, JSON.stringify({ store: walk.store, by: walk.by }));
    await saveWalk(walk);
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
      setImportMsg({ ok: true, text: `Imported "${t.name}" with ${allItems(t).length} items. It is now selected above.` });
    } catch (err) {
      setImportMsg({ ok: false, text: `${file.name}: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      input.value = ""; // so picking the same file again after fixing it fires change
    }
  }

  async function removeTemplate(t: Template) {
    if (!confirm(`Remove the checklist "${t.name}"? Walks already started with it keep their copy.`)) return;
    await deleteTemplate(t.id);
    if (templateId === t.id) setTemplateId(builtInTemplates[0].id);
    setImportMsg(null);
    await reloadTemplates();
  }

  async function remove(w: Walk) {
    if (!confirm(`Delete the ${w.templateName} walk for ${w.store} started ${shortTime(w.startedAt)}?`)) return;
    await deleteWalk(w.id);
    await reload();
  }

  const open = walks?.filter((w) => !w.finishedAt) ?? [];
  const done = walks?.filter((w) => w.finishedAt) ?? [];

  return (
    <main>
      <h1>store-walk</h1>
      <form onSubmit={start} aria-labelledby="start-heading">
        <h2 id="start-heading">Start a walk</h2>
        <label htmlFor="start-checklist">Checklist</label>
        <select id="start-checklist" value={templateId} onChange={(e) => setTemplateId(e.target.value)}>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.name}
            </option>
          ))}
        </select>
        <label htmlFor="start-store">Store</label>
        <input id="start-store" required pattern={NOT_BLANK} title={NOT_BLANK_HINT} value={store} onChange={(e) => setStore(e.target.value)} autoComplete="off" />
        <label htmlFor="start-by">Your name or initials</label>
        <input id="start-by" required pattern={NOT_BLANK} title={NOT_BLANK_HINT} value={by} onChange={(e) => setBy(e.target.value)} autoComplete="off" />
        <button type="submit">Start</button>
      </form>

      <section aria-labelledby="checklists-heading">
        <h2 id="checklists-heading">Your checklists</h2>
        <button onClick={() => onEdit("new")}>New checklist</button>
        <label htmlFor="import-file">Import a checklist (JSON file)</label>
        <input id="import-file" type="file" accept=".json,application/json" onChange={importFile} />
        {importMsg ? (
          <p role={importMsg.ok ? "status" : "alert"} className={importMsg.ok ? undefined : "problems"}>
            {importMsg.text}
          </p>
        ) : null}
        <ul className="walks">
          {templates.map((t) => (
            <li key={t.id}>
              <span>
                {t.name}, {allItems(t).length} items{imported.includes(t) ? "" : ", built in"}.
              </span>
              {imported.includes(t) ? (
                <button className="secondary" aria-label={`Edit ${t.name}`} onClick={() => onEdit("edit", t.id)}>
                  Edit
                </button>
              ) : null}
              <button className="secondary" aria-label={`Copy ${t.name}`} onClick={() => onEdit("copy", t.id)}>
                Copy
              </button>
              {imported.includes(t) ? (
                <button className="secondary" aria-label={`Remove ${t.name}`} onClick={() => removeTemplate(t)}>
                  Remove
                </button>
              ) : null}
            </li>
          ))}
        </ul>
      </section>

      <section aria-labelledby="open-heading">
        <h2 id="open-heading">In progress</h2>
        {walks === null ? <p>Loading...</p> : open.length === 0 ? <p>No walks in progress.</p> : null}
        <ul className="walks">
          {open.map((w) => {
            const p = progress(w);
            return (
              <li key={w.id}>
                <span>
                  {w.templateName}, {w.store}, started {shortTime(w.startedAt)}. {p.answered} of {p.total} answered.
                </span>
                <button onClick={() => onOpen(w.id)}>Continue</button>
                <button className="secondary" onClick={() => remove(w)}>
                  Delete
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <section aria-labelledby="done-heading">
        <h2 id="done-heading">Finished</h2>
        {walks !== null && done.length === 0 ? <p>No finished walks yet.</p> : null}
        {done.length > 0 ? (
          <button onClick={() => downloadText("store-walk-all.csv", walksToCsv(done))}>
            Download all finished as CSV
          </button>
        ) : null}
        <ul className="walks">
          {done.map((w) => {
            const s = summary(w);
            return (
              <li key={w.id}>
                <span>
                  {w.templateName}, {w.store}, finished {shortTime(w.finishedAt!)} by {w.by}. {s.yes} Yes, {s.no} No, {s.na} N/A
                  {s.open ? `, ${s.open} not answered` : ""}.
                </span>
                <button onClick={() => onOpen(w.id)}>View</button>
                <button
                  className="secondary"
                  onClick={() => downloadText(`store-walk-${w.templateId}-${w.startedAt.slice(0, 10)}.csv`, walksToCsv([w]))}
                >
                  CSV
                </button>
              </li>
            );
          })}
        </ul>
      </section>

      <BackupSection onRestored={() => Promise.all([reload(), reloadTemplates()])} />
    </main>
  );
}
