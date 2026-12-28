import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function expectNoViolations(page: Page) {
  const { violations } = await new AxeBuilder({ page }).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

async function start(page: Page, checklist: string) {
  await page.getByLabel("Checklist", { exact: true }).selectOption({ label: checklist });
  await page.getByLabel("Store", { exact: true }).fill("Demo Store 9");
  await page.getByLabel("Your name or initials").fill("AB");
  await page.getByRole("button", { name: "Start" }).click();
}

test("axe finds nothing on any screen", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByText("No finished walks yet.")).toBeVisible();
  await expectNoViolations(page);

  // Editor with a reading, then a walk with it: out of range, problems shown.
  await page.getByRole("button", { name: "New checklist" }).click();
  await page.getByLabel("Checklist name").fill("Cold check");
  await page.getByLabel("Section 1 title").fill("Cold");
  await page.getByRole("textbox", { name: "Item 1 in section 1" }).fill("Milk fridge");
  await page.getByLabel("Number reading, item 1 in section 1").check();
  await page.getByRole("button", { name: "Save checklist" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expectNoViolations(page);
  await page.getByLabel("Highest allowed, item 1 in section 1").fill("4");
  await page.getByRole("button", { name: "Save checklist" }).click();

  await start(page, "Cold check");
  await page.getByLabel("Reading").fill("9");
  await page.getByRole("button", { name: "Finish walk" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expectNoViolations(page);
  await page.getByLabel(/^Note/).fill("Door open");
  await page.getByRole("button", { name: "Finish walk" }).click();

  await start(page, "Store closing");
  await page.getByRole("button", { name: "Finish walk" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await expectNoViolations(page);
  await page.getByRole("button", { name: "Back to list" }).click();

  await page.getByText("Filter", { exact: true }).click();
  await page.getByText("Clean up old walks").click();
  await expect(page.getByRole("button", { name: "Continue" })).toBeVisible();
  await expectNoViolations(page);

  // A finished walk is read-only.
  await page.getByRole("button", { name: "View" }).click();
  await expect(page.getByLabel("Reading")).toBeDisabled();
  await expectNoViolations(page);
});

test("a walk can be started, answered and finished with the keyboard alone", async ({ page }) => {
  await page.goto("/");
  const press = async (...keys: string[]) => {
    for (const k of keys) await page.keyboard.press(k);
  };
  const tabTo = async (name: string | RegExp, role: "button" | "radio" | "link" | "textbox") => {
    for (let i = 0; i < 60; i++) {
      await press("Tab");
      const target = page.getByRole(role, { name }).first();
      if ((await target.count()) && (await target.evaluate((el) => el === document.activeElement))) return;
    }
    throw new Error(`Tab never reached ${role} ${String(name)}`);
  };
  await tabTo("Store", "textbox");
  await page.keyboard.type("Demo Store 9");
  await press("Tab");
  await page.keyboard.type("AB");
  await press("Tab", "Enter");
  await expect(page.getByRole("heading", { level: 1, name: "Store opening" })).toBeVisible();
  // After a screen change focus starts at the new heading, not lost at the end of the old page.
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();

  await tabTo("Finish walk", "button");
  await press("Enter");
  await expect(page.getByRole("alert")).toBeFocused();
  await press("Tab", "Enter");
  const first = page.getByRole("group").first();
  await expect(first.getByLabel("Yes")).toBeFocused();
  await press("Space");
  for (let i = 1; i < 13; i++) {
    // Tab passes the note of the item just answered, then lands on the next item's choices.
    await press("Tab", "Tab", "Space");
  }
  await expect(page.getByText("13 of 13 answered")).toBeVisible();
  await tabTo("Finish walk", "button");
  await press("Enter");
  await expect(page.getByText(/Demo Store 9, finished .* 13 Yes/)).toBeVisible();
  await expect(page.getByRole("heading", { level: 1 })).toBeFocused();
});
