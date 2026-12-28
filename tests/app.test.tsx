import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { listWalks } from "../src/db";

afterEach(() => {
  cleanup();
  history.replaceState(null, "", "/");
});

async function startWalk(user: ReturnType<typeof userEvent.setup>, checklist: string) {
  await user.selectOptions(screen.getByRole("combobox", { name: "Checklist" }), checklist);
  // The form remembers the last store and name, so clear before typing.
  await user.clear(screen.getByLabelText("Store"));
  await user.type(screen.getByLabelText("Store"), "Store 7");
  await user.clear(screen.getByLabelText("Your name or initials"));
  await user.type(screen.getByLabelText("Your name or initials"), "JD");
  await user.click(screen.getByRole("button", { name: "Start" }));
  await screen.findByRole("heading", { level: 1, name: checklist });
}

describe("app", () => {
  it("walks a closing checklist from start to finished CSV", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText("No walks in progress.");
    await startWalk(user, "Store closing");

    await user.click(screen.getByRole("button", { name: "Finish walk" }));
    const alert = screen.getByRole("alert");
    expect(within(alert).getByText(/Not answered: Tills counted/)).toBeTruthy();

    const groups = screen.getAllByRole("group");
    for (const g of groups) await user.click(within(g).getByLabelText("Yes"));
    const tills = screen.getByRole("group", { name: /Tills counted/ });
    await user.click(within(tills).getByLabelText("No"));
    await user.click(screen.getByRole("button", { name: "Finish walk" }));
    expect(within(screen.getByRole("alert")).getByText(/Add a note for "No": Tills counted/)).toBeTruthy();

    await user.type(within(tills).getByLabelText(/Note/), "Till 2 over by $1.20");
    expect(screen.queryByRole("alert")).toBeNull();
    await user.click(screen.getByRole("button", { name: "Finish walk" }));

    await screen.findByText(/9 Yes, 1 No, 0 N\/A\.$/);
    const [walk] = await listWalks();
    expect(walk.finishedAt).toBeTruthy();
    expect(walk.answers["close-tills"].note).toBe("Till 2 over by $1.20");

    const create = vi.fn(() => "blob:x");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    await user.click(screen.getByRole("button", { name: "Download all finished as CSV" }));
    expect(create).toHaveBeenCalledOnce();
  });

  it("keeps a walk in progress and resumes it", async () => {
    const user = userEvent.setup();
    render(<App />);
    expect(await screen.findByDisplayValue("Store 7")).toBeTruthy();
    await startWalk(user, "Store opening");
    await user.click(within(screen.getByRole("group", { name: /Alarm disarmed/ })).getByLabelText("Yes"));
    await user.click(screen.getByRole("button", { name: "Back to list" }));
    await screen.findByText(/Store opening, Store 7, started .*1 of 13 answered/);
    await user.click(screen.getByRole("button", { name: "Continue" }));
    const alarm = await screen.findByRole("group", { name: /Alarm disarmed/ });
    expect((within(alarm).getByLabelText("Yes") as HTMLInputElement).checked).toBe(true);
  });

  it("keeps the open walk in the URL, so reload and browser Back work", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/No walks in progress|1 of 13 answered/);
    await startWalk(user, "Store closing");
    expect(location.hash).toMatch(/^#walk\/[0-9a-f-]{36}$/);

    // Reload: a fresh App on the same URL opens the same walk.
    cleanup();
    render(<App />);
    await screen.findByRole("heading", { level: 1, name: "Store closing" });

    // Browser Back returns to the list, not out of the app.
    history.back();
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    expect(location.hash).toBe("");
  });

  it("Back to list does not add history entries", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    const push = vi.spyOn(history, "pushState");
    const replace = vi.spyOn(history, "replaceState");
    await startWalk(user, "Store closing");
    await user.click(screen.getByRole("button", { name: "Back to list" }));
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    expect(location.hash).toBe("");
    // Back to list stepped back to the list entry instead of adding one.
    expect(push).toHaveBeenCalledOnce();
    expect(replace).not.toHaveBeenCalled();
    push.mockRestore();
    replace.mockRestore();
  });

  it("opens the list for an unknown or malformed walk link", async () => {
    history.replaceState(null, "", "/#walk/%E0");
    render(<App />);
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    cleanup();
    history.replaceState(null, "", "/#walk/no-such-walk");
    const user = userEvent.setup();
    render(<App />);
    await screen.findByText(/This walk was not found/);
    await user.click(screen.getByRole("button", { name: "Back to list" }));
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    expect(location.hash).toBe("");
  });

  it("problem links move focus to the item and keep the walk open", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    await startWalk(user, "Store closing");
    const tills = screen.getByRole("group", { name: /Tills counted/ });
    await user.click(within(tills).getByLabelText("No"));
    await user.click(screen.getByRole("button", { name: "Finish walk" }));
    const hash = location.hash;

    await user.click(screen.getByRole("link", { name: /Add a note for "No": Tills counted/ }));
    expect(document.activeElement).toBe(within(tills).getByLabelText(/Note/));
    expect(location.hash).toBe(hash);

    const unanswered = screen.getAllByRole("link", { name: /^Not answered:/ })[0];
    unanswered.focus();
    await user.keyboard("{Enter}");
    const active = document.activeElement as HTMLInputElement;
    expect(active.type).toBe("radio");
    expect(active.closest("fieldset")?.querySelector("legend")?.textContent).toContain(
      unanswered.textContent!.replace("Not answered: ", ""),
    );
    expect(screen.getByRole("heading", { level: 1, name: "Store closing" })).toBeTruthy();
  });

  it("does not start a walk when store or name is only spaces", async () => {
    const user = userEvent.setup();
    render(<App />);
    await screen.findByRole("heading", { level: 2, name: "In progress" });
    const before = (await listWalks()).length;
    const store = screen.getByLabelText("Store") as HTMLInputElement;
    await user.clear(store);
    await user.type(store, "   ");
    await user.click(screen.getByRole("button", { name: "Start" }));
    expect(store.validity.patternMismatch).toBe(true);
    expect(screen.getByRole("heading", { level: 2, name: "Start a walk" })).toBeTruthy();
    expect((await listWalks()).length).toBe(before);
  });
});
