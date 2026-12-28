import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { deleteTemplate, listTemplates, listWalks, saveTemplate, saveWalk } from "../src/db";
import { copyTemplate, editProblem, itemTarget, moveItem, moveSection } from "../src/edit";
import { newWalk, type Template } from "../src/model";
import { builtInTemplates } from "../src/templates";

const garden: Template = {
  id: "garden",
  name: "Garden centre",
  sections: [
    {
      title: "Yard",
      items: [
        { id: "a", text: "Gate locked", required: true },
        { id: "b", text: "Hoses off" },
      ],
    },
    { title: "Till", items: [{ id: "c", text: "Till counted" }] },
  ],
};
const layout = (t: Template) => t.sections.map((s) => `${s.title}:${s.items.map((i) => i.text).join("|")}`);
const value = (label: string) => (screen.getByLabelText(label) as HTMLInputElement).value;

beforeEach(async () => {
  sessionStorage.clear();
  history.replaceState(null, "", "/");
  for (const t of await listTemplates()) await deleteTemplate(t.id);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("edit", () => {
  it("moves items inside and across sections, and stops at both ends", () => {
    expect(itemTarget(garden, 0, 0, -1)).toBeNull();
    expect(itemTarget(garden, 1, 0, 1)).toBeNull();
    expect(itemTarget(garden, 0, 1, 1)).toEqual([1, 0]);
    expect(itemTarget(garden, 1, 0, -1)).toEqual([0, 2]);
    expect(layout(moveItem(garden, [0, 0], [0, 1]))).toEqual(["Yard:Hoses off|Gate locked", "Till:Till counted"]);
    expect(layout(moveItem(garden, [0, 1], [1, 0]))).toEqual(["Yard:Gate locked", "Till:Hoses off|Till counted"]);
    expect(layout(moveSection(garden, 1, 0))).toEqual(["Till:Till counted", "Yard:Gate locked|Hoses off"]);
    expect(layout(garden)).toEqual(["Yard:Gate locked|Hoses off", "Till:Till counted"]);
  });

  it("finds a free name for a copy", () => {
    const first = copyTemplate(garden, [garden]);
    expect(first.name).toBe("Garden centre (copy)");
    expect(first.id).not.toBe("garden");
    expect(copyTemplate(garden, [garden, first]).name).toBe("Garden centre (copy 2)");
  });

  it("explains what stops a save", () => {
    expect(editProblem(garden, [garden])).toBeNull();
    expect(editProblem({ ...garden, name: " store OPENING " }, builtInTemplates)).toMatch(
      /"Store opening" already exists/,
    );
    expect(editProblem({ ...garden, sections: [] }, [])).toMatch(/at least one section/);
    expect(editProblem({ ...garden, sections: [{ title: "Yard", items: [] }] }, [])).toMatch(/"Yard" has no items/);
  });
});

describe("editor in the app", () => {
  it("creates a checklist and refuses blank fields and taken names", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "New checklist" }));
    await user.type(await screen.findByLabelText("Checklist name"), "Store opening");
    await user.type(screen.getByLabelText("Section 1 title"), " Front ");
    await user.click(screen.getByRole("button", { name: "Save checklist" }));
    expect(await listTemplates()).toEqual([]); // the item text is still blank

    await user.type(screen.getByLabelText("Item 1 in section 1"), "Lights on");
    await user.click(screen.getByLabelText("Required, item 1 in section 1"));
    await user.click(screen.getByRole("button", { name: "Add item to section 1" }));
    expect(document.activeElement).toBe(screen.getByLabelText("Item 2 in section 1"));
    await user.keyboard("Radio on");
    await user.click(screen.getByRole("button", { name: "Save checklist" }));
    expect(screen.getByRole("alert").textContent).toMatch(/"Store opening" already exists/);

    await user.clear(screen.getByLabelText("Checklist name"));
    await user.type(screen.getByLabelText("Checklist name"), "Kiosk");
    await user.click(screen.getByRole("button", { name: "Save checklist" }));
    await screen.findByRole("button", { name: "Edit Kiosk" });
    const [saved] = await listTemplates();
    expect(layout(saved)).toEqual(["Front:Lights on|Radio on"]);
    expect(saved.sections[0].items.map((i) => i.required)).toEqual([true, false]);
    expect(sessionStorage.length).toBe(0);
  });

  it("edits a checklist without changing walks already started", async () => {
    const user = userEvent.setup();
    await saveTemplate(garden);
    const walk = newWalk(garden, "Demo Store 5", "AB");
    await saveWalk(walk);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Edit Garden centre" }));

    await user.click(await screen.findByRole("button", { name: "Move item 2 in section 1 up" }));
    expect(value("Item 1 in section 1")).toBe("Hoses off");
    // Now first, so "up" is disabled and focus goes to the button that still works.
    expect(document.activeElement).toBe(screen.getByRole("button", { name: "Move item 1 in section 1 down" }));
    await user.click(screen.getByRole("button", { name: "Move section 2 up" }));
    await user.click(screen.getByRole("button", { name: "Remove item 2 in section 2" }));
    await user.click(screen.getByRole("button", { name: "Save checklist" }));

    await screen.findByRole("button", { name: "Edit Garden centre" });
    expect((await listTemplates()).map(layout)).toEqual([["Till:Till counted", "Yard:Hoses off"]]);
    expect((await listWalks()).find((w) => w.id === walk.id)).toEqual(walk);
  });

  it("keeps unsaved changes over a reload and drops them on Cancel", async () => {
    const user = userEvent.setup();
    await saveTemplate(garden);
    const confirm = vi.fn(() => false);
    vi.stubGlobal("confirm", confirm);
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Edit Garden centre" }));
    await user.type(await screen.findByLabelText("Checklist name"), " 2");

    cleanup();
    render(<App />);
    expect((await screen.findByRole("status")).textContent).toMatch(/unsaved changes were restored/);
    expect(value("Checklist name")).toBe("Garden centre 2");

    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(value("Checklist name")).toBe("Garden centre 2");
    confirm.mockReturnValue(true);
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await screen.findByRole("button", { name: "Edit Garden centre" });
    expect(sessionStorage.length).toBe(0);
    expect(await listTemplates()).toEqual([garden]);
  });

  it("copies a built-in checklist, which itself cannot be edited", async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(await screen.findByRole("button", { name: "Copy Store closing" }));
    await waitFor(() => expect(value("Checklist name")).toBe("Store closing (copy)"));
    await user.click(screen.getByRole("button", { name: "Save checklist" }));
    await screen.findByRole("button", { name: "Edit Store closing (copy)" });
    expect(screen.queryByRole("button", { name: "Edit Store closing" })).toBeNull();
    expect((await listTemplates())[0].sections).toEqual(builtInTemplates[1].sections);
  });

  it("says so when the checklist is gone", async () => {
    history.replaceState(null, "", "#checklist/edit/gone");
    render(<App />);
    expect((await screen.findByRole("alert")).textContent).toMatch(/was not found/);
  });
});
