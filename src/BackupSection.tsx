import { useState, type ChangeEvent } from "react";
import { MAX_BACKUP_BYTES, parseBackup, toBackup } from "./backup";
import { listTemplates, listWalks, markExported, restore } from "./db";
import { downloadText } from "./download";
import { m } from "./i18n";
import { localIso } from "./model";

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
      if (file.size > MAX_BACKUP_BYTES) throw new Error(m().backupTooLarge);
      const data = parseBackup(await file.text());
      const added = await restore(data);
      await onChanged();
      const skipped = data.walks.length + data.templates.length - added.walks - added.templates;
      setMsg({
        ok: true,
        text: m().restored(added.walks, added.templates) + (skipped ? ` ${m().skipped(skipped)}` : ""),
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
        {m().backupHeading}
      </h2>
      <p>{m().backupAbout}</p>
      <button onClick={backup}>{m().downloadBackup}</button>
      <label htmlFor="restore-file">{m().restoreLabel}</label>
      <input id="restore-file" type="file" accept=".json,application/json" onChange={restoreFile} />
      {msg ? (
        <p role={msg.ok ? "status" : "alert"} className={msg.ok ? undefined : "problems"}>
          {msg.text}
        </p>
      ) : null}
    </section>
  );
}
