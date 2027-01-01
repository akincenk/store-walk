import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it } from "vitest";
import example from "../examples/deli-closing-checklist.json";
import { App } from "../src/App";
import { parseBackup, toBackup } from "../src/backup";
import { csvField, walksToCsv } from "../src/csv";
import { getWalk, listTemplates, saveWalk } from "../src/db";
import { newWalk, problems, rangeText, setAnswer, setReading, type Template } from "../src/model";
import { validateTemplate } from "../src/templates";

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

const fridge: Template = {
  id: "cold",
  name: "Cold check",
  sections: [
    {
      title: "Cold",
      items: [{ id: "milk", text: "Milk fridge", required: true, number: { min: 0, max: 4, unit: "°C" } }],
    },
  ],
};
const withRange = (number: unknown) => () =>
  validateTemplate({ ...fridge, sections: [{ title: "Cold", items: [{ id: "milk", text: "Milk fridge", number }] }] });

it("checks the range in a checklist file", () => {
  expect(validateTemplate(example).sections[0].items[1].number).toEqual({ max: -18, unit: "°C" });
  expect(withRange({ min: 0, max: 0, color: "red" })().sections[0].items[0].number).toEqual({ min: 0, max: 0 });
  expect(withRange(4)).toThrow(/must be an object/);
  expect(withRange({ unit: "°C" })).toThrow(/needs min, max or both/);
  expect(withRange({ min: "0" })).toThrow(/must be numbers/);
  expect(withRange({ min: 5, max: 4 })).toThrow(/min is larger than max/);
});

it("needs a note only outside the range, both ends included", () => {
  const w = newWalk(fridge, "Demo", "AB");
  const messages = (reading: number, note = "") => problems(setReading(w, "milk", reading, note)).map((p) => p.message);
  expect(messages(0)).toEqual([]);
  expect(messages(4)).toEqual([]);
  expect(messages(4.1)).toEqual(["Add a note for the reading out of range: Milk fridge"]);
  expect(messages(-0.5, "Door was open")).toEqual([]);
  expect(problems(setReading(setReading(w, "milk", 3, ""), "milk", null, ""))[0].message).toMatch(/^Not answered/);
  expect(() => setAnswer(w, "milk", "yes", "")).toThrow(/needs a reading/);
  expect([{ min: 0, max: 4, unit: "°C" }, { max: -18 }, { min: 60 }].map(rangeText)).toEqual([
    "0 to 4 °C",
    "at most -18",
    "at least 60",
  ]);
});

it("writes readings to CSV as numbers and keeps them in a backup", () => {
  const w = setReading(newWalk(fridge, "Demo", "AB"), "milk", -2.5, "Thermostat reset");
  expect(walksToCsv([w]).split("\r\n")[1]).toMatch(/,no,Thermostat reset,[^,]+,-2\.5,°C,0,4$/);
  const freezer = newWalk(validateTemplate(example), "Demo", "AB");
  expect(walksToCsv([freezer])).toMatch(/,,,,,°C,,-18\r\n/); // not answered, and no lowest value
  expect(csvField("-2+3")).toBe("'-2+3");
  const text = toBackup({ templates: [fridge], walks: [w] });
  expect(parseBackup(text)).toEqual({ templates: [fridge], walks: [w] });
  expect(() => parseBackup(text.replace('"reading": -2.5', '"reading": 3'))).toThrow(/its reading for item "milk"/);
});

it("records a reading on a walk and keeps the note while the number is retyped", async () => {
  const user = userEvent.setup();
  const w = newWalk(fridge, "Demo", "AB");
  await saveWalk(w);
  history.replaceState(null, "", `/#walk/${w.id}`);
  render(<App />);
  const item = within(await screen.findByRole("group", { name: /Milk fridge/ }));
  const input = item.getByLabelText("Reading (°C)") as HTMLInputElement;
  await user.type(input, "-3");
  expect(item.getByRole("status").textContent).toBe("Allowed: 0 to 4 °C. This reading is out of range.");
  await user.type(item.getByLabelText(/^Note \(needed, out of range\)/), "Door open");
  await user.clear(input);
  expect(item.queryByLabelText(/^Note/)).toBeNull();
  await user.type(input, "3.5");
  expect((await getWalk(w.id))?.answers.milk).toMatchObject({ value: "yes", reading: 3.5, note: "Door open" });

  await user.click(item.getByLabelText("N/A"));
  expect(input.value).toBe("");
  const na = (await getWalk(w.id))?.answers.milk;
  expect(na).toMatchObject({ value: "na", note: "Door open" });
  expect(na).not.toHaveProperty("reading");
});

it("sets a range in the editor", async () => {
  const user = userEvent.setup();
  history.replaceState(null, "", "/#checklist/new");
  render(<App />);
  await user.type(await screen.findByLabelText("Checklist name"), "Freezers");
  await user.type(screen.getByLabelText("Section 1 title"), "Back");
  await user.type(screen.getByLabelText("Item 1 in section 1"), "Ice cream freezer");
  await user.click(screen.getByLabelText("Number reading, item 1 in section 1"));
  await user.click(screen.getByRole("button", { name: "Save checklist" }));
  expect(screen.getByRole("alert").textContent).toBe(
    'Enter a lowest or highest allowed number for "Ice cream freezer".',
  );
  await user.type(screen.getByLabelText("Highest allowed, item 1 in section 1"), "-18");
  await user.type(screen.getByLabelText("Unit, item 1 in section 1"), "°C");
  await user.click(screen.getByRole("button", { name: "Save checklist" }));
  await screen.findByRole("button", { name: "Edit Freezers" });
  expect((await listTemplates()).find((t) => t.name === "Freezers")?.sections[0].items[0].number).toEqual({
    max: -18,
    unit: "°C",
  });
});
