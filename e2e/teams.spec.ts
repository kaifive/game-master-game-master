import { expect, test, type Browser, type Page } from "@playwright/test";

// The team phase is shared by every test on the e2e server, so this runs in its
// own project after the others (playwright.config.ts) and switches back at the end.
const PASS = "e2e-host-pass";
const unique = (base: string) => `${base}${String(Math.floor(Math.random() * 1e6))}`;

// Phones see the party as live (the memory backend's test cookie), so team games open.
async function joinOnPhone(browser: Browser, name: string, baseURL: string): Promise<Page> {
  const context = await browser.newContext({ viewport: { width: 412, height: 915 } });
  await context.addCookies([{ name: "gm-dev-status", value: "live", url: baseURL }]);
  const phone = await context.newPage();
  await phone.goto("/holiday-2026?code=WUSH7");
  await phone.getByLabel("Your name").fill(name);
  await phone.getByRole("button", { name: "Join", exact: true }).click();
  await expect(phone.getByRole("navigation", { name: "Party" })).toContainText(name);
  return phone;
}

test("S03-AC1 S03-AC2 S03-AC8 S03-AC11 S29-AC1 S31-AC1: teams from captain to TV", async ({
  page,
  browser,
}, info) => {
  const captain = unique("Cap");
  const player = unique("Mem");
  const team = unique("Snow");
  const base = info.project.use.baseURL ?? "http://localhost:3100";
  const cap = await joinOnPhone(browser, captain, base);
  const mem = await joinOnPhone(browser, player, base);

  await page.goto("/admin");
  await page.getByLabel("Passphrase").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: /Nova Wushu Holiday Party/ }).click();
  await page.goto("/admin/holiday-2026/teams");
  // A retry starts from wherever the last attempt stopped.
  if (await page.getByRole("button", { name: "Close teams" }).isVisible()) {
    await page.getByRole("button", { name: "Close teams" }).click();
    await page.getByRole("button", { name: "Yes, close teams" }).click();
    await expect(page.getByText("Teams: Closed")).toBeVisible();
  }
  // Making a captain is in Players; the teams and the phase are in Teams (spec 33).
  await page.goto("/admin/holiday-2026/players");
  await page.getByPlaceholder("Find a player").fill(captain);
  await page
    .getByRole("list", { name: "Players" })
    .getByRole("button", { name: new RegExp(captain) })
    .click();
  await page.getByRole("button", { name: "Make captain" }).click();
  await expect(page.getByText(new RegExp(`Captain of .*${captain}`))).toBeVisible();
  await page.goto("/admin/holiday-2026/teams");
  await expect(page.getByRole("list", { name: "Teams" })).toContainText(`Team ${captain}`);

  // The games list nudges a new captain to the Team tab.
  await cap.goto("/holiday-2026");
  await cap.getByRole("link", { name: /Create your team/ }).click();
  await expect(cap).toHaveURL(/\/holiday-2026\/team$/);
  await cap.getByRole("textbox", { name: "Team name" }).fill(team);
  // Naming waits for the team selfie (spec 31); the captain picks the color too (spec 29).
  await cap.getByRole("button", { name: "Create team" }).click();
  await expect(cap.getByText("Take the team selfie first.")).toBeVisible();
  await cap.getByRole("button", { name: "Teal", exact: true }).click();
  await cap.getByLabel("Take the team selfie").setInputFiles("public/events/nova-wushu-logo.png");
  await expect(cap.getByText("Got it! Tap the photo to retake it.")).toBeVisible();
  await cap.getByRole("button", { name: "Create team" }).click();
  await expect(cap.getByText(`You're on ${team}`)).toBeVisible();

  await page.getByRole("button", { name: "Open teams" }).click();
  await page.getByRole("button", { name: "Yes, open teams" }).click();
  await expect(page.getByText("Teams: Open")).toBeVisible();

  // Nobody else joins teams: no Team tab, no nudge (S03-AC11). Controls saw the team
  // created without a refresh (S03-AC12).
  await expect(
    page.getByRole("status").filter({ hasText: /teams created|Every captain/ }),
  ).toBeVisible();
  await mem.goto("/holiday-2026");
  await expect(mem.getByRole("navigation", { name: "Party" })).toBeVisible();
  await expect(
    mem.getByRole("navigation", { name: "Party" }).getByRole("link", { name: /Team/ }),
  ).toHaveCount(0);

  // The captain playing a team game (S03-AC5) is covered by the service tests: the party's
  // only team game, Team Trivia, is off (spec 23).

  // Team standings on the phone and the TV (S03-AC8).
  await mem
    .getByRole("navigation", { name: "Party" })
    .getByRole("link", { name: /Leaderboard/ })
    .click();
  await expect(mem.getByRole("list", { name: "Team standings" })).toContainText(team);
  // The TV's leaderboard is the end-of-night reveal: the teams come up one by one (S35-AC13).
  const tv = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await tv.goto("/holiday-2026/display");
  await page.goto("/admin/holiday-2026/tv");
  await page.getByRole("button", { name: "Show the leaderboard on the TV" }).click();
  await expect(
    tv.getByRole("list", { name: /^(Team podium|Places 4 and below)$/ }).first(),
  ).toBeVisible({
    timeout: 15_000,
  });
  await expect(tv.getByRole("main", { name: "Leaderboard" })).toContainText(team, {
    timeout: 20_000,
  });
  await page.getByRole("button", { name: "Show the slideshow on the TV" }).click();

  await page.goto("/admin/holiday-2026/teams");
  await page.getByRole("button", { name: "Close teams" }).click();
  await page.getByRole("button", { name: "Yes, close teams" }).click();
  await expect(page.getByText("Teams: Closed")).toBeVisible();
});
