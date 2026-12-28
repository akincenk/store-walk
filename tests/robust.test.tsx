import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import {
  deleteTemplate,
  deleteWalk,
  getWalk,
  listTemplates,
  listWalks,
  markExported,
  saveTemplate,
  saveWalk,
  updateWalk,
} from "../src/db";
import { draftKey } from "../src/edit";
import { parseNumber } from "../src/form";
import { applyPending, notePending, pendingWalks } from "../src/journal";
import { finish, newWalk, problems, progress, setAnswer, type Template } from "../src/model";
import { builtInTemplates, parseImport } from "../src/templates";

const list: Template = {
  id: "demo",
  name: "Demo list",
  sections: [
    {
      title: "A",
      items: [
        { id: "door", text: "Door locked" },
        { id: "milk", text: "Milk fridge", number: { min: 0, max: 4 } },
      ],
    },
  ],
};

beforeEach(async () => {
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  for (const w of await listWalks()) await deleteWalk(w.id);
  for (const t of await listTemplates()) await deleteTemplate(t.id);
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

async function openWalk() {
  const walk = newWalk(list, "Demo Store", "AB");
  await saveWalk(walk);
  history.replaceState(null, "", `/#walk/${walk.id}`);
  render(<App />);
  await screen.findByRole("group", { name: /Door locked/ });
  return walk;
}
const yes = () =>
  screen.getByRole("group", { name: /Door locked/ }).querySelector<HTMLInputElement>("input[value=yes]")!;
const reading = () => screen.getByLabelText<HTMLInputElement>("Reading");

describe("a walk open in two tabs", () => {
  it("stays finished when the other tab still shows it open", async () => {
    const walk = await openWalk();
    await updateWalk(walk, (w) => finish(w));
    await userEvent.setup().click(yes());
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not be saved/);
    const stored = await getWalk(walk.id);
    expect(stored?.finishedAt).toBeTruthy();
    expect(stored?.answers).toEqual({});
    expect(yes().disabled || yes().closest("fieldset")!.disabled).toBe(true);
  });

  it("keeps the answers of both tabs", async () => {
    const walk = await openWalk();
    await updateWalk(walk, (w) => setAnswer(w, "milk", "na", "")); // the other tab
    await userEvent.setup().click(yes());
    await waitFor(async () => expect(Object.keys((await getWalk(walk.id))!.answers).sort()).toEqual(["door", "milk"]));
  });

  it("does not bring back a deleted walk", async () => {
    const walk = await openWalk();
    await deleteWalk(walk.id);
    await userEvent.setup().click(yes());
    await screen.findByText(/This walk was not found/);
    await markExported([finish(walk)]);
    expect(await listWalks()).toEqual([]);
  });

  it("shows the stored walk when the tab comes back", async () => {
    const walk = await openWalk();
    await updateWalk(walk, (w) => setAnswer(w, "door", "yes", ""));
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(yes().checked).toBe(true));
  });
});

describe("coming back to the tab", () => {
  const comeBack = () => act(async () => void document.dispatchEvent(new Event("visibilitychange")));

  it("keeps focus, half-typed text and the note when nothing changed", async () => {
    const walk = await openWalk();
    const user = userEvent.setup();
    await user.type(reading(), "9");
    await user.type(screen.getByLabelText(/^Note/), "Door open");
    await user.clear(reading());
    await user.type(reading(), "-");
    await comeBack();
    expect(document.activeElement).toBe(reading());
    await user.keyboard("2");
    expect(reading().value).toBe("-2");
    await waitFor(async () =>
      expect((await getWalk(walk.id))?.answers.milk).toMatchObject({ reading: -2, note: "Door open" }),
    );
  });

  it("does not take back an answer given while the walk is read again", async () => {
    await openWalk();
    act(() => {
      document.dispatchEvent(new Event("visibilitychange"));
      yes().click();
    });
    await act(() => new Promise((done) => setTimeout(done, 50)));
    expect(yes().checked).toBe(true);
  });
});

it("the sign button leaves an N/A answer alone", async () => {
  await openWalk();
  const item = within(screen.getByRole("group", { name: /Milk/ }));
  await userEvent.setup().click(item.getByLabelText("N/A"));
  expect(item.getByRole<HTMLButtonElement>("button", { name: "Change the sign" }).disabled).toBe(true);
});

it("refuses an import whose name is taken in another language", () => {
  const french = { ...list, name: "Ouverture du magasin" };
  expect(() => parseImport(JSON.stringify(french), builtInTemplates)).toThrow(/"Store opening" already exists/);
  const translated = { ...list, translations: { fr: { name: "Fermeture du magasin" } } };
  expect(() => parseImport(JSON.stringify(translated), builtInTemplates)).toThrow(/"Store closing" already exists/);
});

it("says so when an answer cannot be stored, and shows what is", async () => {
  const walk = await openWalk();
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementation(() => {
    throw new DOMException("full", "QuotaExceededError");
  });
  await userEvent.setup().type(reading(), "3");
  expect((await screen.findByRole("alert")).textContent).toMatch(/could not be saved/);
  expect(reading().value).toBe("");
  expect(screen.getByText("0 of 2 answered")).toBeTruthy();
  expect((await getWalk(walk.id))?.answers).toEqual({});
});

describe("readings", () => {
  it("reads a decimal comma and refuses what is not a number", () => {
    expect(["4,5", "-1.8", "\u221218", " 3 ", "4.", ",5"].map(parseNumber)).toEqual([4.5, -1.8, -18, 3, 4, 0.5]);
    expect(["", "-", "9-", "1.2.3", "1e3", "0x10", "Infinity", "1,000"].map(parseNumber)).toEqual(Array(8).fill(null));
    expect(parseNumber("1.125")).toBe(1.125);
  });

  it("does not finish while a reading is not a number", async () => {
    const walk = await openWalk();
    const user = userEvent.setup();
    await user.type(reading(), "9-");
    expect(screen.getByText(/Enter a number/)).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Finish walk" }));
    expect((await getWalk(walk.id))?.finishedAt).toBeUndefined();
    await user.clear(reading());
    await user.type(reading(), "1,8");
    await user.click(screen.getByRole("button", { name: "Change the sign" }));
    expect(reading().value).toBe("-1,8");
    await waitFor(async () =>
      expect((await getWalk(walk.id))?.answers.milk).toMatchObject({ reading: -1.8, value: "no" }),
    );
  });
});

describe("double taps", () => {
  it("start one walk and step back once", async () => {
    await saveTemplate(list);
    render(<App />);
    await screen.findByRole("button", { name: "Edit Demo list" });
    fireEvent.change(screen.getByLabelText("Store"), { target: { value: "Demo Store" } });
    fireEvent.change(screen.getByLabelText("Your name or initials"), { target: { value: "AB" } });
    const start = screen.getByRole("button", { name: "Start" });
    fireEvent.click(start);
    fireEvent.click(start);
    await screen.findByRole("button", { name: "Finish walk" });
    expect(await listWalks()).toHaveLength(1);

    const back = vi.spyOn(history, "back");
    const button = screen.getByRole("button", { name: "Back to list" });
    fireEvent.click(button);
    fireEvent.click(button);
    await screen.findByRole("heading", { name: "In progress" });
    expect(back).toHaveBeenCalledOnce();
  });
});

it("forgets the draft of a checklist that is removed", async () => {
  await saveTemplate(list);
  sessionStorage.setItem(draftKey("edit", "demo"), JSON.stringify({ ...list, name: "Old draft" }));
  vi.stubGlobal("confirm", () => true);
  render(<App />);
  await userEvent.setup().click(await screen.findByRole("button", { name: "Remove Demo list" }));
  await waitFor(() => expect(sessionStorage.length).toBe(0));
});

it("filters by a name with two spaces in it", async () => {
  const w = newWalk(list, "Main  Street", "AB");
  await saveWalk(finish(w));
  render(<App />);
  const select = await screen.findByLabelText<HTMLSelectElement>("Store walked");
  fireEvent.change(select, { target: { value: "Main  Street" } });
  expect(screen.getByText("Showing 1 of 1 finished walks.")).toBeTruthy();
});

it("switching to another walk by address shows its own reading", async () => {
  const other = setAnswer(newWalk(list, "Other", "AB"), "milk", "na", "");
  await saveWalk(other);
  await openWalk();
  await userEvent.setup().type(reading(), "2");
  history.replaceState(null, "", `/#walk/${other.id}`);
  act(() => void window.dispatchEvent(new HashChangeEvent("hashchange")));
  await screen.findByText(/^Other,/);
  expect(
    within(await screen.findByRole("group", { name: /Milk/ })).getByLabelText<HTMLInputElement>("Reading").value,
  ).toBe("");
});

it("treats an item called constructor like any other", () => {
  const odd: Template = {
    id: "o",
    name: "Odd",
    sections: [{ title: "A", items: [{ id: "constructor", text: "X", required: true }] }],
  };
  const w = newWalk(odd, "S", "AB");
  expect(problems(w)).toHaveLength(1);
  expect(progress(w).answered).toBe(0);
  expect(problems(setAnswer(w, "constructor", "yes", ""))).toEqual([]);
});

describe("answers a closed page could not store", () => {
  it("are put in at the next start, before anything is read", async () => {
    let walk = newWalk(list, "Demo Store", "AB");
    walk = setAnswer(walk, "milk", "na", "");
    const done = finish(newWalk(list, "Demo Done", "AB"));
    await saveWalk(walk);
    await saveWalk(done);
    const cleared = setAnswer(walk, "door", "yes", "just in time");
    notePending(walk, { ...cleared, answers: { door: cleared.answers.door } }); // never settled, as when the page dies
    notePending(done, { ...done, answers: { door: cleared.answers.door } });

    vi.resetModules();
    const fresh = await import("../src/db");
    expect((await fresh.getWalk(walk.id))?.answers).toEqual({ door: cleared.answers.door });
    expect(await fresh.getWalk(done.id)).toEqual(done);
    expect(pendingWalks()).toEqual([]);
  });

  it("survive another tab storing its own answer for the same walk", async () => {
    const walk = newWalk(list, "Demo Store", "AB");
    await saveWalk(walk);
    const answered = setAnswer(walk, "door", "yes", "from the closed tab");
    notePending(walk, answered);
    vi.resetModules(); // a second tab, with its own copy of the modules
    const journal = await import("../src/journal");
    journal.notePending(walk, setAnswer(walk, "milk", "na", ""))();
    expect(pendingWalks().map((p) => p.id)).toEqual([walk.id]);

    const { key } = pendingWalks()[0];
    expect(applyPending(walk, key).answers).toEqual(answered.answers);
    const later = setAnswer(walk, "door", "no", "newer", new Date(Date.now() + 5000));
    expect(applyPending(later, key)).toEqual(later);
    localStorage.clear();
  });

  it("do not stop the app from opening when they cannot be put in", async () => {
    const walk = newWalk(list, "Demo Store", "AB");
    await saveWalk(walk);
    localStorage.setItem(`store-walk:pending:${crypto.randomUUID()}:${walk.id}`, "{ damaged");
    vi.resetModules();
    const fresh = await import("../src/db");
    expect(await fresh.getWalk(walk.id)).toEqual(walk);
    localStorage.clear();
  });

  it("leave nothing behind when they were stored after all", async () => {
    const walk = newWalk(list, "Demo Store", "AB");
    await saveWalk(walk);
    const first = updateWalk(walk, (w) => setAnswer(w, "door", "yes", ""));
    const second = updateWalk(walk, (w) => setAnswer(w, "milk", "na", ""));
    expect(pendingWalks().map((p) => p.id)).toEqual([walk.id]);
    await Promise.all([first, second]);
    expect(pendingWalks()).toEqual([]);
    expect(Object.keys((await getWalk(walk.id))!.answers)).toEqual(["door", "milk"]);
  });
});
