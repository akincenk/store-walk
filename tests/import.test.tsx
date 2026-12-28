import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { listTemplates, listWalks } from "../src/db";
import { builtInTemplates, parseImport } from "../src/templates";

afterEach(cleanup);

const pharmacy = {
  id: "pharmacy-close",
  name: "Pharmacy closing",
  owner: "ignored extra field",
  sections: [
    {
      title: "Dispensary",
      items: [
        { id: "rx-fridge", text: "Vaccine fridge reading logged", required: true, color: "red" },
        { id: "rx-locked", text: "Dispensary gate locked" },
      ],
    },
  ],
};

const file = (data: unknown, name = "checklist.json") =>
  new File([typeof data === "string" ? data : JSON.stringify(data)], name, { type: "application/json" });

describe("parseImport", () => {
  it("keeps only the known fields", () => {
    expect(parseImport(JSON.stringify(pharmacy), builtInTemplates)).toEqual({
      id: "pharmacy-close",
      name: "Pharmacy closing",
      sections: [
        {
          title: "Dispensary",
          items: [
            { id: "rx-fridge", text: "Vaccine fridge reading logged", required: true },
            { id: "rx-locked", text: "Dispensary gate locked" },
          ],
        },
      ],
    });
  });

  it("explains bad files", () => {
    const bad = (data: unknown) => () =>
      parseImport(typeof data === "string" ? data : JSON.stringify(data), builtInTemplates);
    expect(bad("{ not json")).toThrow(/not valid JSON/);
    expect(bad(null)).toThrow(/non-empty id and name/);
    expect(bad({ ...pharmacy, id: "  " })).toThrow(/non-empty id and name/);
    expect(bad({ ...pharmacy, sections: [null] })).toThrow(/every section needs a title/);
    expect(bad({ ...pharmacy, sections: [{ title: "A", items: [null] }] })).toThrow(/every item needs an id and text/);
    expect(bad({ ...pharmacy, sections: [{ title: "A", items: [{ id: "x", text: "X", required: "yes" }] }] })).toThrow(
      /"required" on item "x" must be true or false/,
    );
    expect(
      bad({
        ...pharmacy,
        sections: [
          {
            title: "A",
            items: [
              { id: "x", text: "X" },
              { id: "x", text: "Y" },
            ],
          },
        ],
      }),
    ).toThrow(/duplicate item id "x"/);
    expect(bad(" ".repeat(256 * 1024 + 1))).toThrow(/too large/);
  });

  it("refuses an id or name that is already on the device", () => {
    expect(() => parseImport(JSON.stringify({ ...pharmacy, id: "opening" }), builtInTemplates)).toThrow(
      /id "opening" already exists \(Store opening\)/,
    );
    expect(() => parseImport(JSON.stringify({ ...pharmacy, name: "store closing" }), builtInTemplates)).toThrow(
      /named "Store closing" already exists/,
    );
  });
});

describe("import in the app", () => {
  it("imports a checklist, starts a walk with it, refuses it twice, and removes it", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("No walks in progress.");
    const picker = screen.getByLabelText("Import a checklist (JSON file)");

    await user.upload(picker, file(pharmacy, "pharmacy.json"));
    expect((await screen.findByRole("status")).textContent).toMatch(/Imported "Pharmacy closing" with 2 items/);
    const select = screen.getByRole("combobox", { name: "Checklist" }) as HTMLSelectElement;
    expect(select.value).toBe("pharmacy-close");
    expect((await listTemplates()).map((t) => t.id)).toEqual(["pharmacy-close"]);

    await user.upload(picker, file(pharmacy, "pharmacy.json"));
    expect((await screen.findByRole("alert")).textContent).toMatch(
      /^pharmacy\.json: A checklist with id "pharmacy-close" already exists/,
    );

    await user.upload(picker, file("{", "broken.json"));
    expect((await screen.findByRole("alert")).textContent).toMatch(/^broken\.json: That file is not valid JSON/);

    await user.type(screen.getByLabelText("Store"), "Demo Store 3");
    await user.type(screen.getByLabelText("Your name or initials"), "AB");
    await user.click(screen.getByRole("button", { name: "Start" }));
    await screen.findByRole("heading", { level: 1, name: "Pharmacy closing" });
    expect(screen.getByRole("group", { name: /Vaccine fridge reading logged/ })).toBeTruthy();
    await user.click(screen.getByRole("button", { name: "Back to list" }));

    vi.stubGlobal("confirm", () => true);
    await user.click(await screen.findByRole("button", { name: "Remove Pharmacy closing" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Remove Pharmacy closing" })).toBeNull());
    const after = screen.getByRole("combobox", { name: "Checklist" }) as HTMLSelectElement;
    expect(within(after).queryByText("Pharmacy closing")).toBeNull();
    expect(after.value).toBe("opening");
    // The walk started with it keeps its own copy.
    const [walk] = await listWalks();
    expect(walk.templateName).toBe("Pharmacy closing");
    expect(walk.sections[0].items).toHaveLength(2);
    vi.unstubAllGlobals();
  });
});
