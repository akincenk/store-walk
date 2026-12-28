import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { listWalks, saveWalk } from "../src/db";
import { olderThan } from "../src/filter";
import { finish, newWalk, setAnswer, type Template, type Walk } from "../src/model";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const day = 24 * 60 * 60 * 1000;
const list: Template = { id: "t", name: "Demo list", sections: [{ title: "A", items: [{ id: "x", text: "X" }] }] };
function finishedDaysAgo(days: number, store: string): Walk {
  const at = new Date(Date.now() - days * day);
  return finish(setAnswer(newWalk(list, store, "AB", at), "x", "yes", "", at), at);
}

it("counts days from the finish time and ignores a number that makes no sense", () => {
  const w = finishedDaysAgo(10, "Demo 1");
  expect(olderThan([w], 9)).toEqual([w]);
  expect(olderThan([w], 11)).toEqual([]);
  for (const bad of [0, -5, 1.5, Number("")]) expect(olderThan([w], bad)).toEqual([]);
});

it("deletes only old finished walks that were downloaded", async () => {
  const user = userEvent.setup();
  const confirm = vi.fn(() => false);
  vi.stubGlobal("confirm", confirm);
  vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:x");
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  const old = finishedDaysAgo(200, "Demo Old");
  const recent = finishedDaysAgo(2, "Demo Recent");
  const open = newWalk(list, "Demo Open", "AB", new Date(Date.now() - 300 * day));
  for (const w of [old, recent, open]) await saveWalk(w);
  const stores = async () => (await listWalks()).map((w) => w.store).sort();

  render(<App />);
  await user.click(await screen.findByText("Clean up old walks"));
  const button = () => screen.getByRole("button", { name: "Delete old walks" }) as HTMLButtonElement;
  expect(screen.getByText(/0 can be deleted\. 1 not downloaded yet/)).toBeTruthy();
  expect(button().disabled).toBe(true);

  await user.click(screen.getByRole("button", { name: "Download backup" }));
  await screen.findByText("1 can be deleted.");
  expect((await listWalks()).find((w) => w.id === open.id)).toEqual(open);

  await user.click(button());
  expect(await stores()).toEqual(["Demo Old", "Demo Open", "Demo Recent"]);
  confirm.mockReturnValue(true);
  await user.click(button());
  await screen.findByText("No finished walks are that old.");
  expect(await stores()).toEqual(["Demo Open", "Demo Recent"]);

  fireEvent.change(screen.getByLabelText("Older than (days)"), { target: { value: "1" } });
  await screen.findByText("1 can be deleted.");
  await user.click(button());
  await screen.findByText("No finished walks yet.");
  expect(await stores()).toEqual(["Demo Open"]);
});
