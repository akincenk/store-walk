import { useState } from "react";
import { CleanUp } from "./CleanUp";
import { summary, walksToCsv } from "./csv";
import { markExported } from "./db";
import { downloadText } from "./download";
import { filterWalks, NO_FILTER } from "./filter";
import { m } from "./i18n";
import { shortTime, type Walk } from "./model";

const distinct = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b));

interface Props {
  walks: Walk[] | null;
  onOpen: (id: string) => void;
  onChanged: () => Promise<unknown>;
}

export function FinishedSection({ walks, onOpen, onChanged }: Props) {
  const [filter, setFilter] = useState(NO_FILTER);
  const all = walks ?? [];
  const shown = filterWalks(all, filter);
  const filtered = Object.values(filter).some(Boolean);
  const set = (change: Partial<typeof filter>) => setFilter({ ...filter, ...change });

  async function download(filename: string, list: Walk[]) {
    downloadText(filename, walksToCsv(list));
    await markExported(list);
    await onChanged();
  }

  return (
    <section aria-labelledby="done-heading">
      <h2 id="done-heading">{m().doneHeading}</h2>
      {walks !== null && all.length === 0 ? <p>{m().noDone}</p> : null}
      {all.length > 0 ? (
        <>
          <details>
            <summary>{m().filter}</summary>
            <label htmlFor="filter-store">{m().filterStore}</label>
            <select id="filter-store" value={filter.store} onChange={(e) => set({ store: e.target.value })}>
              <option value="">{m().allStores}</option>
              {distinct(all.map((w) => w.store)).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <label htmlFor="filter-checklist">{m().filterChecklist}</label>
            <select id="filter-checklist" value={filter.checklist} onChange={(e) => set({ checklist: e.target.value })}>
              <option value="">{m().allChecklists}</option>
              {distinct(all.map((w) => w.templateName)).map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
            <label htmlFor="filter-from">{m().filterFrom}</label>
            <input id="filter-from" type="date" value={filter.from} onChange={(e) => set({ from: e.target.value })} />
            <label htmlFor="filter-to">{m().filterTo}</label>
            <input id="filter-to" type="date" value={filter.to} onChange={(e) => set({ to: e.target.value })} />
          </details>
          {filtered ? (
            <p>
              <span aria-live="polite">{m().showing(shown.length, all.length)}</span>{" "}
              <button className="secondary" onClick={() => setFilter(NO_FILTER)}>
                {m().clearFilter}
              </button>
            </p>
          ) : null}
          <button
            disabled={shown.length === 0}
            onClick={() => download(filtered ? "store-walk-filtered.csv" : "store-walk-all.csv", shown)}
          >
            {filtered ? m().downloadShown : m().downloadAll}
          </button>
        </>
      ) : null}
      <ul className="walks">
        {shown.map((w) => {
          return (
            <li key={w.id}>
              <span>{m().doneRow(w.templateName, w.store, shortTime(w.finishedAt!), w.by, summary(w))}</span>
              <button onClick={() => onOpen(w.id)}>{m().view}</button>
              <button
                className="secondary"
                onClick={() => download(`store-walk-${w.templateId}-${w.startedAt.slice(0, 10)}.csv`, [w])}
              >
                CSV
              </button>
            </li>
          );
        })}
      </ul>
      {all.length > 0 ? <CleanUp walks={all} onChanged={onChanged} /> : null}
    </section>
  );
}
