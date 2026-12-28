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
import { finish, newWalk, problems, progress, setAnswer, type Template } from "../src/model";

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
    await updateWalk(walk.id, (w) => finish(w));
    await userEvent.setup().click(yes());
    expect((await screen.findByRole("alert")).textContent).toMatch(/could not be saved/);
    const stored = await getWalk(walk.id);
    expect(stored?.finishedAt).toBeTruthy();
    expect(stored?.answers).toEqual({});
    expect(yes().disabled || yes().closest("fieldset")!.disabled).toBe(true);
  });

  it("keeps the answers of both tabs", async () => {
    const walk = await openWalk();
    await updateWalk(walk.id, (w) => setAnswer(w, "milk", "na", "")); // the other tab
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
    await updateWalk(walk.id, (w) => setAnswer(w, "door", "yes", ""));
    act(() => void document.dispatchEvent(new Event("visibilitychange")));
    await waitFor(() => expect(yes().checked).toBe(true));
  });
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
    expect(["", "-", "9-", "1.2.3", "1e3", "0x10", "Infinity"].map(parseNumber)).toEqual(Array(7).fill(null));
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
