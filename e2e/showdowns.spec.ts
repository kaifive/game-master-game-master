import { expect, test } from "@playwright/test";
import { joinOnPhone, section, teamPhaseWithCaptains, unique } from "./support/party";

// Showdowns need the team phase, which the whole e2e server shares, so this runs in its own
// project after the teams test (playwright.config.ts) and switches back at the end.

test("S11-AC1 S11-AC4 S24-AC1 S24-AC2 S24-AC3 S24-AC9 S25-AC1 S26-AC2 S12-AC1 S12-AC3: Fly-by Count, Stocking Stuffer and the buzzer round from Controls, on the TV and two captains' phones", async ({
  page,
  browser,
}, info) => {
  test.setTimeout(120_000);
  const base = info.project.use.baseURL ?? "http://localhost:3100";
  const first = unique("CapA");
  const names = [first, unique("CapB")];
  const phones = await Promise.all(names.map((n) => joinOnPhone(browser, n, base)));

  await teamPhaseWithCaptains(page, names);

  // Who's played: tap a captain once they've played (S24-AC2).
  const played = page.getByRole("list", { name: `Team ${first} people` });
  await played.getByRole("button", { name: first }).click();
  await expect(played.getByRole("button", { name: first })).toHaveAttribute("aria-pressed", "true");

  const tv = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await tv.goto("/holiday-2026/display");
  await expect(tv.getByRole("region", { name: "Join the party" })).toBeVisible();

  // Start: the TV switches to the Showdown screen and plays the demo (S24-AC9, S24-AC4).
  await page.getByRole("button", { name: "Start Fly-by Count" }).click();
  await expect(tv.getByRole("heading", { name: "Fly-by Count" })).toBeVisible();
  // The teams come on first, without scores, then the demo (S24-AC12).
  await expect(tv.getByRole("list", { name: "Teams in this showdown" })).toBeVisible();
  await expect(tv.getByText(/Count the presents as they fly past/)).toBeVisible({
    timeout: 15_000,
  });

  // Phones go to the showdown on their own; a captain's phone is the controller (S24-AC3).
  const [capA, capB] = phones;
  if (!capA || !capB) throw new Error("no phones");
  await expect(capA).toHaveURL(/\/holiday-2026\/live$/, { timeout: 15_000 });
  await expect(capA.getByText("You're the controller")).toBeVisible();
  await capB.goto("/holiday-2026/live");
  await expect(capB.getByText("You're the controller")).toBeVisible();
  // Controls sees both captains' phones on the controller (S24-AC13). Per team: another
  // spec running alongside may have added a team of its own to the showdown.
  const onShow = page.getByRole("list", { name: "Teams in the showdown" });
  for (const n of names)
    await expect(onShow.getByRole("listitem").filter({ hasText: n })).toContainText("Phone on", {
      timeout: 15_000,
    });

  // Round 1: the presents fly, then each phone gets the number pad (S25-AC1).
  await page.getByRole("button", { name: "Start round 1" }).click();
  await expect(capA.getByText("Watch the TV and count!")).toBeVisible();
  // No Lock in: what's typed goes in as the time runs out (Khai, 2026-11-24).
  await expect(capA.getByText("You can change it until time's up.")).toBeVisible({
    timeout: 15_000,
  });
  await capA.getByRole("button", { name: "7", exact: true }).click();
  // Sent as it's typed; the pad keeps it, changeable until time's up.
  await expect(capA.getByRole("status", { name: "Your number" })).toHaveText("7");
  await expect(tv.getByRole("list", { name: "Locked in" })).toContainText(/In/);

  // Results: the TV reveals the count and every team's answer (S24-AC1).
  await expect(page.getByRole("button", { name: "Show results" })).toBeVisible();
  await page.getByRole("button", { name: "Show results" }).click();
  await expect(tv.getByText(/There were \d+ presents/)).toBeVisible();
  // Every card waits face down, then they all flip together (S24-AC14).
  await expect(tv.getByRole("list", { name: "Answers" })).toContainText("7", { timeout: 15_000 });
  await expect(capA.getByText("Look at the TV!")).toBeVisible();

  // End early: the TV shows the standings between showdowns (S11-AC1, S24-AC9).
  await page.getByRole("button", { name: "End early" }).click();
  await page.getByRole("button", { name: "Yes, end it" }).click();
  await expect(tv.getByRole("heading", { name: "Showdowns" })).toBeVisible();

  // A nerve game: Stocking Stuffer, one team opens and one banks (S26-AC2).
  await page.getByRole("button", { name: "Start Stocking Stuffer" }).click();
  await expect(tv.getByRole("heading", { name: "Stocking Stuffer" })).toBeVisible();
  await page.getByRole("button", { name: "Start round 1" }).click();
  await capA.reload();
  await capB.reload();
  await capA.getByRole("button", { name: "Open a stocking" }).click();
  await capB.getByRole("button", { name: /Bank/ }).click();
  // Choices are secret until every team still in has chosen (teams with no phone haven't yet).
  await expect(capB.getByText("Banking 0")).toBeVisible();
  await expect(tv.getByRole("list", { name: "Teams" })).toContainText("Chosen");
  await page.getByRole("button", { name: "Show results" }).click();
  await expect(tv.getByText("Banked this round")).toBeVisible();
  await page.getByRole("button", { name: "End early" }).click();
  await page.getByRole("button", { name: "Yes, end it" }).click();
  await expect(tv.getByRole("heading", { name: "Showdowns" })).toBeVisible();

  // Who Dis?, the buzzer round: red until opened, then two captains buzz; the first is wrong, the second right (spec 12).
  await page.getByRole("button", { name: "Start Who Dis?" }).click();
  await page.getByRole("button", { name: "Show question 1" }).click();
  await expect(tv.getByText("Who dis?")).toBeVisible();
  await expect(
    tv.getByRole("img", { name: "Who dis? A photo with an arrow on someone" }),
  ).toBeVisible();
  await expect(page.getByText("Audrey Tran")).toBeVisible();
  await expect(tv.getByText("Audrey Tran")).toBeHidden();
  await capA.reload();
  await capB.reload();
  await expect(capA.getByRole("button", { name: "Wait for green" })).toBeVisible();
  await page.getByRole("button", { name: "Open buzzers" }).click();
  await capB.getByRole("button", { name: "Buzz" }).click();
  await expect(capB.getByText("You're 1st! Answer out loud.")).toBeVisible();
  await capA.getByRole("button", { name: "Buzz" }).click();
  await expect(capA.getByText("You're 2nd!")).toBeVisible();
  const order = page.getByRole("list", { name: "Buzz order" });
  await expect(order.getByRole("listitem").first()).toContainText(names[1] ?? "");
  await page.getByRole("button", { name: "Wrong" }).click();
  await expect(
    order.getByRole("listitem").nth(1).getByRole("button", { name: "Right" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Right" }).click();
  await expect(tv.getByText("Audrey Tran")).toBeVisible();
  await expect(capA.getByText("Right! The points are yours.")).toBeVisible();
  await page.getByRole("button", { name: "End early" }).click();
  await page.getByRole("button", { name: "Yes, end it" }).click();
  await expect(tv.getByRole("heading", { name: "Showdowns" })).toBeVisible();
  await page.getByRole("button", { name: "Slideshow" }).click();
  await expect(tv.getByRole("region", { name: "Join the party" })).toBeVisible();

  // The phase is in Teams (spec 33), and stays put through a reload.
  await section(page, "teams");
  await expect(page.getByText("Teams: Open")).toBeVisible();
  await page.reload();
  await expect(page.getByText("Teams: Open")).toBeVisible();
  await page.getByRole("button", { name: "Close teams" }).click();
  await page.getByRole("button", { name: "Yes, close teams" }).click();
  await expect(page.getByText("Teams: Closed")).toBeVisible();
});
