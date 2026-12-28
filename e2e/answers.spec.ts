import { expect, test, type Page } from "@playwright/test";

async function start(page: Page, checklist: string) {
  await page.getByLabel("Checklist", { exact: true }).selectOption({ label: checklist });
  await page.getByLabel("Store", { exact: true }).fill("Demo Store 9");
  await page.getByLabel("Your name or initials").fill("AB");
  await page.getByRole("button", { name: "Start" }).click();
}

test("answers given just before a reload are kept", async ({ page }) => {
  await page.goto("/");
  await start(page, "Store closing");
  await expect(page.getByRole("group")).toHaveCount(10);
  for (let round = 0; round < 10; round++) {
    // Both taps and the reload in one task, so nothing waits for the database.
    await Promise.all([
      page.waitForEvent("load"),
      page.evaluate((n) => {
        const pick = (item: number, value: string) =>
          document.querySelectorAll("fieldset")[item].querySelector<HTMLInputElement>(`input[value=${value}]`)!.click();
        pick(n, "yes");
        pick((n + 1) % 10, "na");
        location.reload();
      }, round),
    ]);
    const items = page.getByRole("group");
    await expect(items.nth(round).getByLabel("Yes")).toBeChecked();
    await expect(items.nth((round + 1) % 10).getByLabel("N/A")).toBeChecked();
  }
});

test("a reading takes a decimal comma, and text that is not a number stops Finish", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Import a checklist (JSON file)").setInputFiles({
    name: "cold.json",
    mimeType: "application/json",
    buffer: Buffer.from(
      JSON.stringify({
        id: "cold",
        name: "Cold check",
        sections: [{ title: "Cold", items: [{ id: "milk", text: "Milk fridge", number: { min: 0, max: 4 } }] }],
      }),
    ),
  });
  await start(page, "Cold check");
  const reading = page.getByLabel("Reading");
  await reading.pressSequentially("9-");
  await page.getByRole("button", { name: "Finish walk" }).click();
  await expect(reading).toBeFocused();
  await reading.clear();
  await reading.pressSequentially("3,5");
  await page.getByRole("button", { name: "Finish walk" }).click();
  await expect(page.getByText(/Cold check, Demo Store 9, finished .* 1 Yes/)).toBeVisible();
});
