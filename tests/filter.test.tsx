import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, expect, it, vi } from "vitest";
import { App } from "../src/App";
import { saveWalk } from "../src/db";
import { filterWalks, NO_FILTER } from "../src/filter";
import { finish, newWalk, setAnswer, type Template, type Walk } from "../src/model";

afterEach(cleanup);

const list = (name: string): Template => ({
  id: name.toLowerCase(),
  name,
  sections: [{ title: "A", items: [{ id: "x", text: "X" }] }],
});
function walk(checklist: string, store: string, finished: string): Walk {
  const at = new Date(finished);
  return finish(setAnswer(newWalk(list(checklist), store, "AB", at), "x", "yes", "", at), at);
}
const walks = [
  walk("Closing", "Demo 1", "2026-12-03T23:59:00"),
  walk("Closing", "Demo 2", "2026-12-02T22:00:00"),
  walk("Opening", "Demo 1", "2026-12-01T00:00:00"),
];
const pick = (f: Partial<typeof NO_FILTER>) => filterWalks(walks, { ...NO_FILTER, ...f }).map((w) => walks.indexOf(w));

it("filters by store, checklist and finish day, both ends included", () => {
  expect(pick({})).toEqual([0, 1, 2]);
  expect(pick({ store: "Demo 1" })).toEqual([0, 2]);
  expect(pick({ store: "Demo 1", checklist: "Closing" })).toEqual([0]);
  expect(pick({ from: "2026-12-02" })).toEqual([0, 1]);
  expect(pick({ from: "2026-12-01", to: "2026-12-02" })).toEqual([1, 2]);
  expect(pick({ from: "2026-12-04" })).toEqual([]);
});

it("downloads only the walks shown", async () => {
  const user = userEvent.setup();
  for (const w of walks) await saveWalk(w);
  let csv: Blob | undefined;
  vi.spyOn(URL, "createObjectURL").mockImplementation((b) => ((csv = b as Blob), "blob:x"));
  vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  render(<App />);
  await user.click(await screen.findByText("Filter"));
  await user.selectOptions(screen.getByLabelText("Store walked"), "Demo 1");
  fireEvent.change(screen.getByLabelText("Finished from"), { target: { value: "2026-12-02" } });
  expect(screen.getByText("Showing 1 of 3 finished walks.")).toBeTruthy();
  expect(screen.getAllByRole("button", { name: "View" })).toHaveLength(1);

  await user.click(screen.getByRole("button", { name: "Download shown walks as CSV" }));
  const rows = (await csv!.text()).trim().split("\r\n");
  expect(rows).toHaveLength(2);
  expect(rows[1]).toContain(walks[0].id);

  await user.click(screen.getByRole("button", { name: "Clear filter" }));
  expect(screen.getAllByRole("button", { name: "View" })).toHaveLength(3);
  expect(screen.getByRole("button", { name: "Download all finished as CSV" })).toBeTruthy();
});
