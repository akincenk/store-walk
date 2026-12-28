import { useState, type ChangeEvent } from "react";
import { MAX_BACKUP_BYTES, parseBackup, toBackup } from "./backup";
import { listTemplates, listWalks, markExported, restore } from "./db";
import { downloadText } from "./download";
import { localIso } from "./model";

const count = (n: number, noun: string) => `${n} ${noun}${n === 1 ? "" : "s"}`;

export function BackupSection({ onChanged }: { onChanged: () => Promise<unknown> }) {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  async function backup() {
    const walks = await listWalks();
    const text = toBackup({ templates: await listTemplates(), walks });
    downloadText(`store-walk-backup-${localIso(new Date()).slice(0, 10)}.json`, text, "application/json");
    await markExported(walks);
    await onChanged();
  }

  async function restoreFile(e: ChangeEvent<HTMLInputElement>) {
    const input = e.currentTarget;
    const file = input.files?.[0];
    if (!file) return;
    try {
      if (file.size > MAX_BACKUP_BYTES) throw new Error("That file is too large for a backup (over 100 MB).");
      const data = parseBackup(await file.text());
      const added = await restore(data);
      await onChanged();
      const skipped = data.walks.length + data.templates.length - added.walks - added.templates;
      setMsg({
        ok: true,
        text:
          `Restored ${count(added.walks, "walk")} and ${count(added.templates, "checklist")}.` +
          (skipped ? ` Skipped ${skipped} already on this device.` : ""),
      });
    } catch (err) {
      setMsg({ ok: false, text: `${file.name}: ${err instanceof Error ? err.message : String(err)}` });
    } finally {
      input.value = ""; // so picking the same file again fires change
    }
  }

  return (
    <section aria-labelledby="backup-heading">
      <h2 id="backup-heading" tabIndex={-1}>
        Backup
      </h2>
      <p>One file with all walks and your checklists, to keep safe or to move to another device.</p>
      <button onClick={backup}>Download backup</button>
      <label htmlFor="restore-file">Restore from a backup (JSON file)</label>
      <input id="restore-file" type="file" accept=".json,application/json" onChange={restoreFile} />
      {msg ? (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? undefined : "problems"}>
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
