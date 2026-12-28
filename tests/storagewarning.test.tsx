import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { deleteWalk, listWalks, saveWalk } from "../src/db";
import { newWalk } from "../src/model";
import { builtInTemplates } from "../src/templates";

function browserStorage(persisted: boolean, usage: number) {
  const storage = {
    persisted: async () => persisted,
    estimate: async () => ({ usage, quota: 100 }),
    persist: vi.fn(async () => true),
  };
  Object.defineProperty(navigator, "storage", { value: storage, configurable: true });
  return storage;
}

beforeEach(async () => {
  history.replaceState(null, "", "/");
  for (const w of await listWalks()) await deleteWalk(w.id);
});
afterEach(() => {
  cleanup();
  Reflect.deleteProperty(navigator, "storage");
});
const oneWalk = () => saveWalk(newWalk(builtInTemplates[0], "Demo Store 8", "AB"));

it("asks for persistent storage when a walk starts, and does not warn while there is nothing to lose", async () => {
  const storage = browserStorage(false, 1);
  const user = userEvent.setup();
  render(<App />);
  await screen.findByText("No walks in progress.");
  expect(screen.queryByText(/may delete walks/)).toBeNull();
  await user.type(screen.getByLabelText("Store"), "Demo Store 8");
  await user.type(screen.getByLabelText("Your name or initials"), "AB");
  expect(storage.persist).not.toHaveBeenCalled();
  await user.click(screen.getByRole("button", { name: "Start" }));
  await screen.findByRole("heading", { level: 1, name: "Store opening" });
  expect(storage.persist).toHaveBeenCalledOnce();
});

it("warns when storage is not persistent, and the link goes to the backup", async () => {
  browserStorage(false, 1);
  await oneWalk();
  render(<App />);
  expect(await screen.findByText(/may delete walks/)).toBeTruthy();
  await userEvent.setup().click(screen.getByRole("link", { name: "Download a backup" }));
  expect(document.activeElement?.id).toBe("backup-heading");
  expect(location.hash).toBe("");
});

it("warns when storage is nearly full even if it is persistent", async () => {
  browserStorage(true, 95);
  await oneWalk();
  render(<App />);
  expect(await screen.findByText(/nearly full/)).toBeTruthy();
});

it("stays quiet when storage is persistent and has room", async () => {
  const storage = browserStorage(true, 5);
  const persisted = vi.spyOn(storage, "persisted");
  await oneWalk();
  render(<App />);
  await vi.waitFor(() => expect(persisted).toHaveBeenCalled());
  await screen.findByRole("button", { name: "Continue" });
  expect(screen.queryByRole("link", { name: "Download a backup" })).toBeNull();
});
