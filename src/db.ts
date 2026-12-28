import { openDB, type DBSchema, type IDBPDatabase } from "idb";
import type { Template, Walk } from "./model";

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
