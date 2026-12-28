import { useState } from "react";
import { deleteWalks } from "./db";
import { olderThan } from "./filter";
import type { Walk } from "./model";

const DAYS = "store-walk:clean-up-days";

export function CleanUp({ walks, onChanged }: { walks: Walk[]; onChanged: () => Promise<unknown> }) {
  const [days, setDays] = useState(localStorage.getItem(DAYS) ?? "90");
  const old = olderThan(walks, Number(days));
  const ready = old.filter((w) => w.exportedAt);
  const waiting = old.length - ready.length;

  async function remove() {
    if (
      !confirm(
        `Delete ${ready.length} finished walks older than ${days} days from this device? Check first that you still have the downloaded file.`,
      )
    )
      return;
    await deleteWalks(ready.map((w) => w.id));
    await onChanged();
  }

  return (
    <details>
      <summary>Clean up old walks</summary>
      <label htmlFor="clean-days">Older than (days)</label>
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
        {old.length === 0 ? "No finished walks are that old." : `${ready.length} can be deleted.`}
        {waiting > 0 ? ` ${waiting} not downloaded yet: download the CSV or a backup first.` : ""}
      </p>
      <button className="secondary" disabled={ready.length === 0} onClick={remove}>
        Delete old walks
      </button>
    </details>
  );
}
