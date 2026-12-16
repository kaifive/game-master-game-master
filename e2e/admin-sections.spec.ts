import { expect, test } from "@playwright/test";
import { layoutProblems, watchErrors } from "./support/layout";
import { PASS } from "./support/party";

/**
 * Spec 33: Controls in sections. Every section opens from the sidebar on a
 * tablet and from the drawer on a phone, lays out cleanly, and the TV link
 * opens in a new tab. Read-only, so it runs beside the other tests.
 */
const SECTIONS = [
  "Dashboard",
  "TV",
  "Check-in",
  "Players",
  "Solo games",
  "Teams",
  "Showdowns",
  "Raffle",
  "End of night",
];

test("S33-AC1 S33-AC2 S33-AC5 S33-AC6 S33-AC13: every section opens from the menu, lays out cleanly, and the TV link opens a new tab", async ({
  page,
}, info) => {
  test.skip(info.project.name !== "tablet" && info.project.name !== "phone", "Controls sizes");
  test.setTimeout(120_000);
  const phone = info.project.name === "phone";
  const errors = watchErrors(page);
  const problems: string[] = [];
  const look = async (where: string) => {
    await page.waitForLoadState("networkidle");
    for (const p of await layoutProblems(page)) problems.push(`${where}: ${p}`);
    for (const e of errors.splice(0)) problems.push(`${where}: ${e}`);
  };
  await page.goto("/admin");
  await page.getByLabel("Passphrase").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: /Nova Wushu Holiday Party/ }).click();
  await expect(page.getByRole("region", { name: "Links" })).toBeVisible();

  for (const name of SECTIONS) {
    if (phone) {
      await page.getByRole("button", { name: "Menu" }).click();
      const drawer = page.getByRole("dialog", { name: "Sections" });
      await look(`${name} drawer`);
      await drawer.getByRole("link", { name, exact: true }).click();
      await expect(drawer).toHaveCount(0);
    } else {
      await page
        .getByRole("navigation", { name: "Sections" })
        .first()
        .getByRole("link", { name, exact: true })
        .click();
    }
    const current = page.locator('[aria-current="page"]').first();
    if (!phone) await expect(current).toHaveText(name);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await look(name);
  }

  // The Raffle section has the TV link, and it opens in a new tab (S33-AC5, AC6).
  await page.goto("/admin/holiday-2026/raffle");
  const tvCard = page.getByText("TV display", { exact: true }).locator("..");
  const open = tvCard.getByRole("link", { name: "Open ↗" });
  await expect(open).toHaveAttribute("target", "_blank");
  const [tab] = await Promise.all([page.context().waitForEvent("page"), open.click()]);
  await tab.waitForLoadState();
  expect(new URL(tab.url()).pathname).toBe("/holiday-2026/display");
  await tab.close();
  expect(problems).toEqual([]);
});
