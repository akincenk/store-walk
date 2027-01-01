import { expect, test } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("a walk survives going offline and reloading, and downloads as CSV", async ({ page, context }) => {
  await page.goto("/");
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.getByLabel("Checklist", { exact: true }).selectOption({ label: "Store closing" });
  await page.getByLabel("Store", { exact: true }).fill("Demo Store 9");
  await page.getByLabel("Your name or initials").fill("AB");
  await page.getByRole("button", { name: "Start" }).click();

  const items = page.getByRole("group");
  await expect(items).toHaveCount(10);
  await items.first().getByLabel("Yes").check();
  await expect(page.getByText("1 of 10 answered")).toBeVisible();

  await context.setOffline(true);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Store closing" })).toBeVisible();
  await expect(items.first().getByLabel("Yes")).toBeChecked();

  for (const item of await items.all()) await item.getByLabel("Yes").check();
  await items.last().getByLabel("No", { exact: true }).check();
  await page.getByRole("button", { name: "Finish walk" }).click();
  await expect(page.getByRole("alert")).toContainText('Add a note for "No"');
  await items.last().getByLabel(/^Note/).fill("Oven left on, turned off");
  await page.getByRole("button", { name: "Finish walk" }).click();
  await expect(page.getByText(/Demo Store 9, finished .* 9 Yes, 1 No, 0 N\/A\./)).toBeVisible();

  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "Download all finished as CSV" }).click(),
  ]);
  expect(download.suggestedFilename()).toBe("store-walk-all.csv");
  const file = await readFile(await download.path());
  expect(file.subarray(0, 3).toString("hex")).toBe("efbbbf"); // Excel reads the file as UTF-8 only with this mark
  const rows = file.toString("utf8").trim().split("\r\n");
  expect(rows).toHaveLength(11);
  expect(rows[10]).toContain(',no,"Oven left on, turned off",');
});
