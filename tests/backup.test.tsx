import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { App } from "../src/App";
import { parseBackup, toBackup } from "../src/backup";
import { deleteTemplate, deleteWalk, listTemplates, listWalks, restore, saveTemplate, saveWalk } from "../src/db";
import { finish, newWalk, setAnswer, type Template, type Walk } from "../src/model";

const kiosk: Template = {
  id: "kiosk",
  name: "Kiosk",
  sections: [{ title: "Front", items: [{ id: "k1", text: "Lights on", required: true }] }],
};
const open = newWalk(kiosk, "Demo Store 6", "AB", new Date("2026-12-01T08:00:00"));
const done = finish(
  setAnswer(newWalk(kiosk, "Demo Store 6", "CD", new Date("2026-12-02T08:00:00")), "k1", "no", "One bulb out"),
);
const everything = { templates: [kiosk], walks: [open, done] };

beforeEach(async () => {
  for (const t of await listTemplates()) await deleteTemplate(t.id);
  for (const w of await listWalks()) await deleteWalk(w.id);
});
afterEach(cleanup);

describe("backup file", () => {
  it("comes back exactly as saved", () => {
    expect(parseBackup(toBackup(everything))).toEqual(everything);
  });

  it("refuses damaged or foreign files", () => {
    const withWalk = (change: Partial<Record<keyof Walk, unknown>>) => () =>
      parseBackup(
        JSON.stringify({
          format: "store-walk-backup",
          version: 1,
          templates: [],
          walks: [open, { ...done, ...change }],
        }),
      );
    expect(() => parseBackup(toBackup(everything).slice(0, -20))).toThrow(/not valid JSON/);
    expect(() => parseBackup(JSON.stringify(kiosk))).toThrow(/not a store-walk backup/);
    expect(() => parseBackup(toBackup(everything).replace('"version": 1', '"version": 2'))).toThrow(
      /different version/,
    );
    expect(withWalk({ store: " " })).toThrow(/^Walk 2 in the file cannot be read: it needs an id/);
    expect(withWalk({ startedAt: "yesterday" })).toThrow(/time is not valid/);
    expect(withWalk({ sections: [] })).toThrow(/no sections/);
    expect(withWalk({ answers: { other: done.answers.k1 } })).toThrow(/item "other"/);
    expect(withWalk({ answers: { k1: { ...done.answers.k1, value: "maybe" } } })).toThrow(/item "k1"/);
  });

  it("drops fields the app does not know", () => {
    const text = JSON.stringify({
      format: "store-walk-backup",
      version: 1,
      templates: [],
      walks: [{ ...done, extra: "<script>" }],
    });
    expect(parseBackup(text).walks).toEqual([done]);
  });
});

describe("restore", () => {
  it("adds only what is missing and never overwrites", async () => {
    const mine = setAnswer(open, "k1", "yes", "");
    await saveWalk(mine);
    expect(await restore(everything)).toEqual({ templates: 1, walks: 1 });
    expect(await listWalks()).toEqual([done, mine]);
    expect(await restore(everything)).toEqual({ templates: 0, walks: 0 });
  });

  it("renames a different checklist that has a name already in use", async () => {
    await saveTemplate({ ...kiosk, id: "other" });
    await restore({ templates: [kiosk], walks: [] });
    expect((await listTemplates()).map((t) => [t.id, t.name])).toEqual([
      ["other", "Kiosk"],
      ["kiosk", "Kiosk (copy)"],
    ]);
  });
});

it("restores from the home screen and reports what happened", async () => {
  const user = userEvent.setup();
  render(<App />);
  const picker = await screen.findByLabelText("Restore from a backup (JSON file)");
  const file = (text: string) => new File([text], "backup.json", { type: "application/json" });

  await user.upload(picker, file("{}"));
  expect((await screen.findByRole("alert")).textContent).toBe("backup.json: That file is not a store-walk backup.");
  await user.upload(picker, file(toBackup(everything)));
  expect((await screen.findByRole("status")).textContent).toBe("Restored 2 walks and 1 checklist.");
  expect(screen.getByRole("button", { name: "Edit Kiosk" })).toBeTruthy();
  expect(screen.getByRole("button", { name: "Continue" })).toBeTruthy();
  await user.upload(picker, file(toBackup(everything)));
  expect(
    await screen.findByText(/Restored 0 walks and 0 checklists\. Skipped 3 already on this device\./),
  ).toBeTruthy();
});
