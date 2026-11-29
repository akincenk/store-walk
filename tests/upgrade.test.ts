import { openDB } from "idb";
import { expect, it } from "vitest";
import { listTemplates, listWalks } from "../src/db";
import { newWalk } from "../src/model";
import { builtInTemplates } from "../src/templates";

// Runs in its own file so the app has not opened the database yet.
it("keeps walks saved by version 1 of the database", async () => {
  const walk = newWalk(builtInTemplates[0], "Demo Store 1", "CA");
  const v1 = await openDB("store-walk", 1, {
    upgrade(d) {
      d.createObjectStore("walks", { keyPath: "id" }).createIndex("startedAt", "startedAt");
    },
  });
  await v1.put("walks", walk);
  v1.close();

  expect(await listWalks()).toEqual([walk]);
  expect(await listTemplates()).toEqual([]);
});
