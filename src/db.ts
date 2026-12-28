import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Backup } from "./backup";
import { copyName, sameName } from "./edit";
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
  const finished = walks.filter((w) => w.finishedAt);
  await Promise.all([...finished.map((w) => tx.store.put({ ...w, exportedAt: localIso(now) })), tx.done]);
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
    const next = known.some((k) => sameName(k.name, t.name)) ? { ...t, name: copyName(t.name, known) } : t;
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
