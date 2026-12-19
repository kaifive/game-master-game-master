import { expect, type Browser, type Page } from "@playwright/test";

/** The host passphrase the e2e server runs with (playwright.config.ts). */
export const PASS = "e2e-host-pass";

export const unique = (base: string) => `${base}${String(Math.floor(Math.random() * 1e6))}`;

/** Controls' sections (spec 33): each is its own page. */
const SECTION_PATH = {
  dashboard: "",
  tv: "/tv",
  checkin: "/checkin",
  players: "/players",
  games: "/games",
  teams: "/teams",
  showdowns: "/showdowns",
  raffle: "/raffle",
  end: "/end",
} as const;

/** Opens one section of the party's Controls (already signed in). */
export async function section(page: Page, id: keyof typeof SECTION_PATH) {
  await page.goto(`/admin/holiday-2026${SECTION_PATH[id]}`);
}

/** A phone that has joined the holiday party under `name`, optionally on a slow network. */
export async function joinOnPhone(
  browser: Browser,
  name: string,
  baseURL: string,
  lagMs = 0,
): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  await context.addCookies([{ name: "gm-dev-status", value: "live", url: baseURL }]);
  if (lagMs > 0) await slowNetwork(context, lagMs);
  const phone = await context.newPage();
  await phone.goto("/holiday-2026?code=WUSH7");
  await phone.getByLabel("Your name").fill(name);
  await phone.getByRole("button", { name: "Join", exact: true }).click();
  await expect(phone.getByRole("navigation", { name: "Party" })).toContainText(name);
  return phone;
}

/** Delays every API call by `ms`, as party wifi would. */
export async function slowNetwork(context: { route: Page["route"] }, ms: number): Promise<void> {
  await context.route("**/api/**", async (route) => {
    await new Promise((r) => setTimeout(r, ms));
    await route.continue();
  });
}

/**
 * Signs Controls in, ends anything left running, makes each player a captain
 * and starts the team phase. A retry starts from wherever the last one stopped.
 */
export async function teamPhaseWithCaptains(page: Page, names: readonly string[]) {
  await page.goto("/admin");
  await page.getByLabel("Passphrase").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: /Nova Wushu Holiday Party/ }).click();
  await section(page, "showdowns");
  await expect(page.getByRole("region", { name: /^Showdown/ }).first()).toBeVisible();
  if (await page.getByRole("button", { name: "End early" }).isVisible()) {
    await page.getByRole("button", { name: "End early" }).click();
    await page.getByRole("button", { name: "Yes, end it" }).click();
  }
  await section(page, "teams");
  await setTeamsOpen(page, false);
  await section(page, "players");
  for (const name of names) {
    await page.getByPlaceholder("Find a player").fill(name);
    await page
      .getByRole("list", { name: "Players" })
      .getByRole("button", { name: new RegExp(name) })
      .click();
    // A retry finds them made captain already.
    const make = page.getByRole("button", { name: "Make captain" });
    if (await make.isVisible().catch(() => false)) await make.click();
    await expect(page.getByText(new RegExp(`Captain of .*${name}`))).toBeVisible();
  }
  await section(page, "teams");
  for (const name of names)
    await expect(page.getByRole("list", { name: "Teams", exact: true })).toContainText(
      `Team ${name}`,
    );
  await setTeamsOpen(page, true);
  // Showdowns are run from their own section (spec 33).
  await section(page, "showdowns");
}

/** Turns Teams' "Teams open" switch on or off, confirming (QA round G), on the Teams page. */
export async function setTeamsOpen(page: Page, on: boolean) {
  const teams = page.getByRole("switch", { name: "Teams open" });
  await expect(teams).toBeVisible();
  if ((await teams.isChecked()) !== on) {
    await teams.click({ force: true });
    await page.getByRole("button", { name: on ? "Yes, open teams" : "Yes, close teams" }).click();
  }
  if (on) await expect(teams).toBeChecked();
  else await expect(teams).not.toBeChecked();
}
