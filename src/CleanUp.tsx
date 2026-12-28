import { useState } from "react";
import { deleteWalks } from "./db";
import { olderThan } from "./filter";
import { m } from "./i18n";
import type { Walk } from "./model";

const DAYS = "store-walk:clean-up-days";

export function CleanUp({ walks, onChanged }: { walks: Walk[]; onChanged: () => Promise<unknown> }) {
  const [days, setDays] = useState(localStorage.getItem(DAYS) ?? "90");
  const old = olderThan(walks, Number(days));
  const ready = old.filter((w) => w.exportedAt);
  const waiting = old.length - ready.length;

  async function remove() {
    if (!confirm(m().confirmDeleteOld(ready.length, days))) return;
    await deleteWalks(ready.map((w) => w.id));
    await onChanged();
  }

  return (
    <details>
      <summary>{m().cleanUp}</summary>
      <label htmlFor="clean-days">{m().olderThan}</label>
      <input
        id="clean-days"
        type="number"
        min={1}
        step={1}
        inputMode="numeric"
        value={days}
        onChange={(e) => {
          setDays(e.target.value);
          localStorage.setItem(DAYS, e.target.value);
        }}
      />
      <p aria-live="polite">
        {old.length === 0 ? m().noneOld : m().canDelete(ready.length)}
        {waiting > 0 ? ` ${m().notDownloaded(waiting)}` : ""}
      </p>
      <button className="secondary" disabled={ready.length === 0} onClick={remove}>
        {m().deleteOld}
      </button>
    </details>
  );
}
