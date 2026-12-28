import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Backup } from "./backup";
import { copyName, hasName } from "./edit";
import { applyPending, forgetPending, notePending, pendingWalks } from "./journal";
import { localIso, type Template, type Walk } from "./model";
import { builtInTemplates } from "./templates";

interface StoreWalkDB extends DBSchema {
  walks: { key: string; value: Walk; indexes: { startedAt: string } };
  /** Imported and edited checklists. Built-in ones live in src/templates/ and are never stored. */
  templates: { key: string; value: Template };
}

let dbPromise: Promise<IDBPDatabase<StoreWalkDB>> | undefined;

function db() {
  dbPromise ??= openDB<StoreWalkDB>("store-walk", 2, {
    upgrade(d, oldVersion) {
      if (oldVersion < 1) d.createObjectStore("walks", { keyPath: "id" }).createIndex("startedAt", "startedAt");
      if (oldVersion < 2) d.createObjectStore("templates", { keyPath: "id" });
    },
  }).then(async (d) => {
    // Before anything is read: answers a closed page could not store any more.
    for (const { key, id } of pendingWalks()) {
      try {
        const tx = d.transaction("walks", "readwrite");
        const stored = await tx.store.get(id);
        if (stored) await Promise.all([tx.store.put(applyPending(stored, key)), tx.done]);
        forgetPending(key);
      } catch {
        // Storage may be full. The app must still open; the next start tries again.
      }
    }
    return d;
  });
  return dbPromise;
}

export async function saveWalk(walk: Walk): Promise<void> {
  const tx = (await db()).transaction("walks", "readwrite", { durability: "strict" });
  const put = tx.store.put(walk);
  // Without an explicit commit a page that goes away right after the tap drops the write.
  tx.commit();
  await Promise.all([put, tx.done]);
}

/**
 * Applies a change to the walk as it is stored now, not as a screen last saw it. Another tab may have
 * answered, finished or deleted it since; a change that no longer fits throws and nothing is written.
 */
export async function updateWalk(onScreen: Walk, change: (w: Walk) => Walk): Promise<void> {
  const settled = notePending(onScreen, change(onScreen));
  try {
    const tx = (await db()).transaction("walks", "readwrite", { durability: "strict" });
    const stored = await tx.store.get(onScreen.id);
    if (!stored) throw new Error(`Walk is gone: ${onScreen.id}`);
    const put = tx.store.put(change(stored));
    tx.commit(); // as in saveWalk
    await Promise.all([put, tx.done]);
  } finally {
    settled();
  }
}

export async function getWalk(id: string): Promise<Walk | undefined> {
  return (await db()).get("walks", id);
}

/** All walks, newest first. */
export async function listWalks(): Promise<Walk[]> {
  return (await (await db()).getAllFromIndex("walks", "startedAt")).reverse();
}

export async function deleteWalk(id: string): Promise<void> {
  await (await db()).delete("walks", id);
}

export async function deleteWalks(ids: string[]): Promise<void> {
  const tx = (await db()).transaction("walks", "readwrite");
  await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
}

/** Notes that finished walks were written to a file. Open walks can still change, so they are never marked. */
export async function markExported(walks: Walk[], now = new Date()): Promise<void> {
  const tx = (await db()).transaction("walks", "readwrite");
  for (const { id } of walks) {
    // Read again: a list on screen may still show a walk that another tab has deleted.
    const stored = await tx.store.get(id);
    if (stored?.finishedAt) await tx.store.put({ ...stored, exportedAt: localIso(now) });
  }
  await tx.done;
}

/** Adds an imported checklist; fails if one with the same id is already stored. */
export async function addTemplate(template: Template): Promise<void> {
  await (await db()).add("templates", template);
}

/** Stores a checklist from the editor, replacing the earlier version. */
export async function saveTemplate(template: Template): Promise<void> {
  await (await db()).put("templates", template);
}

/** Checklists stored on this device, by name. */
export async function listTemplates(): Promise<Template[]> {
  return (await (await db()).getAll("templates")).sort((a, b) => a.name.localeCompare(b.name));
}

export async function deleteTemplate(id: string): Promise<void> {
  await (await db()).delete("templates", id);
}

/** Adds what is missing from a backup in one transaction; anything with an id already on the device is left alone. */
export async function restore({ templates, walks }: Backup): Promise<{ templates: number; walks: number }> {
  const tx = (await db()).transaction(["templates", "walks"], "readwrite");
  const known = [...builtInTemplates, ...(await tx.objectStore("templates").getAll())];
  const added = { templates: 0, walks: 0 };
  for (const t of templates) {
    if (known.some((k) => k.id === t.id)) continue;
    const next = known.some((k) => hasName(k, t.name)) ? { ...t, name: copyName(t.name, known) } : t;
    await tx.objectStore("templates").add(next);
    known.push(next);
    added.templates++;
  }
  for (const w of walks) {
    if (await tx.objectStore("walks").getKey(w.id)) continue;
    await tx.objectStore("walks").add(w);
    added.walks++;
  }
  await tx.done;
  return added;
}
