import { expect, test, type Page } from "@playwright/test";
import { layoutProblems, watchErrors } from "./support/layout";
import { PASS, section } from "./support/party";
import { takeFlashes, watchFlashes } from "./support/flash";

/**
 * Spec 35 end to end: the TV section switches the TV to the slideshow, which
 * drops photos as prints onto a stack, with the QR code and the top players in
 * a column beside them. Drive isn't reachable
 * from CI, so the TV's photo list is stubbed with the app's own images. Its own
 * project (playwright.config.ts): it changes what the shared TV shows.
 */
const PHOTOS = ["/events/holiday-2026/danny.png", "/events/nova-wushu-logo.png"];

async function stubPhotos(page: Page) {
  await page.route("**/api/events/holiday-2026/slideshow", (route) =>
    route.fulfill({
      json: { folder: true, photos: PHOTOS.map((src, i) => ({ id: `p${String(i)}`, src })) },
    }),
  );
}

test("S35-AC1 S35-AC3 S35-AC6 S35-AC7 S35-AC9 S35-AC16 S35-AC19 S35-AC20 S35-AC21: the TV section puts the slideshow on the TV, as a stack of taped prints, with the QR code and top players beside it", async ({
  page,
  browser,
}) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  await stubPhotos(page);
  await page.goto("/admin");
  await page.getByLabel("Passphrase").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: /Nova Wushu Holiday Party/ }).click();

  // The dashboard's On the TV line leads to the TV section (S35-AC3).
  await page.getByRole("link", { name: "Change" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "TV" })).toBeVisible();
  const tiles = page.getByRole("list", { name: "TV screens" });
  await expect(tiles.getByRole("listitem", { name: "Slideshow" })).toContainText("2 photos");
  // The TV starts on the slideshow (S35-AC10); another test may have switched it.
  const showSlides = page.getByRole("button", { name: "Show the slideshow on the TV" });
  if (await showSlides.isVisible()) await showSlides.click();
  await expect(tiles.getByRole("listitem", { name: "Slideshow" })).toContainText("On the TV");
  for (const p of await layoutProblems(page)) problems.push(`tv section 1024: ${p}`);

  const tv = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  const errors = watchErrors(tv);
  await stubPhotos(tv);
  await tv.goto("/holiday-2026/display");
  await expect(tv.getByRole("main", { name: "Slideshow" })).toBeVisible();
  const photo = tv.getByRole("img", { name: "A photo from the night" });
  await expect(photo.first()).toBeVisible();
  // The photos play shuffled (S35-AC16): the first is either one.
  const first = (await photo.first().getAttribute("src")) ?? "";
  expect(PHOTOS).toContain(first);
  // The QR code carries the code (S35-AC11), in the right column with the event's name (S35-AC21).
  const column = tv.getByRole("complementary");
  await expect(column.getByRole("region", { name: "Join the party" })).toContainText(
    "Scan to join",
  );
  await expect(column).toContainText("Nova Wushu Holiday Party");
  // Each print is taped at two or more corners (S35-AC20).
  expect(
    await tv.locator("[data-prints] figure").first().locator("[data-tape]").count(),
  ).toBeGreaterThanOrEqual(2);
  for (const p of await layoutProblems(tv)) problems.push(`tv 1920: ${p}`);
  // The next photo after 8 seconds (S35-AC6).
  const other = PHOTOS.find((src) => src !== first) ?? "";
  await expect(tv.locator(`img[alt="A photo from the night"][src="${other}"]`).first()).toBeVisible(
    { timeout: 12_000 },
  );
  // The first print stays underneath the new one (S35-AC19).
  await expect(tv.locator("[data-prints]")).toHaveCount(2);
  await tv.screenshot({ path: test.info().outputPath("slideshow-tv.png") });
  for (const e of errors.splice(0)) problems.push(`tv: ${e}`);

  // The leaderboard reveal, then back to the slideshow for the tests after this one (S35-AC13).
  await section(page, "tv");
  await page.getByRole("button", { name: "Show the leaderboard on the TV" }).click();
  await expect(tv.getByRole("main", { name: "Leaderboard" })).toBeVisible({ timeout: 15_000 });
  await expect(tv.getByRole("region", { name: "Join the party" })).toHaveCount(0);
  for (const p of await layoutProblems(tv)) problems.push(`tv leaderboard 1920: ${p}`);
  await page.getByRole("button", { name: "Show the slideshow on the TV" }).click();
  await expect(tv.getByRole("main", { name: "Slideshow" })).toBeVisible({ timeout: 15_000 });

  // The TV section on a phone (S35-AC9).
  const phone = await (
    await browser.newContext({ viewport: { width: 375, height: 760 } })
  ).newPage();
  await phone.context().addCookies(await page.context().cookies());
  await stubPhotos(phone);
  await phone.goto("/admin/holiday-2026/tv");
  await expect(phone.getByRole("list", { name: "TV screens" })).toBeVisible();
  for (const p of await layoutProblems(phone)) problems.push(`tv section 375: ${p}`);
  expect(problems).toEqual([]);
});

test("S11-AC9 S05-AC8: the TV and Controls sit still while their polls land: nothing is thrown away and drawn again, and nothing blinks", async ({
  page,
  browser,
}) => {
  test.setTimeout(90_000);
  await stubPhotos(page);
  await page.goto("/admin");
  await page.getByLabel("Passphrase").fill(PASS);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("link", { name: /Nova Wushu Holiday Party/ }).click();
  await section(page, "tv");
  const showSlides = page.getByRole("button", { name: "Show the slideshow on the TV" });
  if (await showSlides.isVisible()) await showSlides.click();
  const tv = await (
    await browser.newContext({ viewport: { width: 1920, height: 1080 } })
  ).newPage();
  await stubPhotos(tv);
  await tv.goto("/holiday-2026/display");
  await expect(tv.getByRole("main", { name: "Slideshow" })).toBeVisible();
  await expect(page.getByRole("list", { name: "TV screens" })).toBeVisible();
  await watchFlashes(tv);
  await watchFlashes(page);
  // Several of every poll: the TV's screen (1.5 s), standings (3 s), Controls' view (4 s).
  await tv.waitForTimeout(9000);
  const flashes = [
    ...(await takeFlashes(tv)).map((f) => `tv: ${f.kind} ${f.text}`),
    ...(await takeFlashes(page)).map((f) => `controls: ${f.kind} ${f.text}`),
  ].filter((f) => !f.includes(": shift"));
  expect(flashes).toEqual([]);
});
