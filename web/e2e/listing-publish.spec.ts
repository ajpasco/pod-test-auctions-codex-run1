import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { expect, test } from "@playwright/test";

test("seller previews, publishes and follows the public and private listing links", async ({ page, browser }) => {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-publish-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/u);
  await page.goto("/sell");
  const title = "Sample camera with finder";
  const description = "A working film camera with a waist-level finder and light wear on the body.";
  await expect(page.getByLabel("Title")).toHaveValue(title);
  await page.getByRole("button", { name: "Preview listing" }).click();
  await expect(page.getByRole("heading", { name: "Preview listing" })).toBeFocused();
  await expect(page.getByText(description, { exact: true })).toBeVisible();
  await expect(page.getByText("$275.00", { exact: true })).toBeVisible();
  await expect(page.getByText("3 days", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Edit listing" }).click();
  await expect(page.getByLabel("Title")).toHaveValue(title);
  await page.getByRole("button", { name: "Preview listing" }).click();

  await page.route("**/api/seller/draft/publish", (route) =>
    route.fulfill({ status: 503 }), { times: 1 });
  const publish = page.getByRole("button", { name: "Publish listing" });
  await publish.click();
  const retry = "That didn’t go through. Try again.";
  await expect(page.getByRole("alert").filter({ hasText: retry })).toHaveText(retry);
  await publish.click();
  await expect(page.getByRole("heading", { name: "Listing published" })).toBeFocused();
  await expect(page.getByText(`${title} is Live.`, { exact: true })).toBeVisible();
  const publicHref = await page.getByRole("link", { name: "View listing" }).getAttribute("href");
  expect(publicHref).toMatch(/^\/lots\/\d+$/u);
  await page.getByRole("link", { name: "My listings", exact: true }).last().click();
  const row = page.getByRole("listitem").filter({ hasText: title });
  await expect(row).toHaveCount(1);
  await expect(row).toContainText("Live");
  await expect(row.getByRole("link", { name: "View listing" })).toHaveAttribute("href", publicHref!);

  const visitor = await browser.newPage();
  try {
    await visitor.goto(new URL(publicHref!, page.url()).href);
    await expect(visitor.getByRole("heading", { name: title })).toBeVisible();
    await expect(visitor.getByText(description, { exact: true })).toBeVisible();
    await expect(visitor.locator(".lot-photo img").first()).toHaveJSProperty("naturalWidth", 480);
    await visitor.getByRole("button", { name: "Next photo" }).click();
    await expect(visitor.getByText("Photo 2 of 2")).toBeVisible();

    for (const width of [1280, 390]) {
      await visitor.setViewportSize({ width, height: 844 });
      const details = visitor.getByRole("region", { name: "Lot details" });
      await expect(details.getByText("Time left", { exact: true })).toBeVisible();
      await expect(details.locator(".lot-bidding time")).toHaveText(/^\d+d \d+h/u);
      await expect(details.getByRole("link", { name: "Sign in to watch" })).toHaveAttribute(
        "href", `/sign-in?lot=${publicHref!.split("/").pop()}&intent=watch`,
      );
      const copy = details.locator(".lot-description");
      await expect(copy.getByText("Listed by Sample Publish Seller", { exact: true })).toBeVisible();
      const [photo, bidding, descriptionBox] = await Promise.all(
        [details.locator(".lot-photo"), details.locator(".lot-bidding"), copy].map((part) => part.boundingBox()),
      );
      if (width === 390) {
        expect(photo!.y + photo!.height).toBeLessThan(bidding!.y);
        expect(bidding!.y + bidding!.height).toBeLessThan(descriptionBox!.y);
      } else {
        expect(photo!.x + photo!.width).toBeLessThan(bidding!.x);
        expect(descriptionBox!.x).toBe(photo!.x);
      }
    }

    await visitor.getByRole("button", { name: "Previous photo" }).click();
    const photoPath = await visitor.locator(".lot-photo img").first().getAttribute("src");
    expect(photoPath).toMatch(/^\/api\/listing-photos\//u);
    for (const width of [1280, 390]) {
      await test.step(`Retry the selected published photo at ${width}px`, async () => {
        await visitor.setViewportSize({ width, height: 844 });
        await visitor.reload();
        const details = visitor.getByRole("region", { name: "Lot details" });
        const gallery = details.locator(".lot-photo");
        const image = gallery.getByRole("img", { name: title });
        await expect(image).toHaveJSProperty("naturalWidth", 480);
        await expect(image).toHaveAttribute("src", photoPath!);

        const { promise: releaseFailure, resolve: failPhoto } = Promise.withResolvers<void>();
        let failedUrl: URL | undefined;
        const matchesPhoto = (url: URL) => url.pathname.startsWith("/api/listing-photos/") && url.pathname !== photoPath;
        await visitor.route(matchesPhoto, async (route) => {
          failedUrl = new URL(route.request().url());
          await releaseFailure;
          await route.fulfill({ status: 503 });
        });
        const retryMessage = "That didn’t go through. Try again.";
        const alert = gallery.getByRole("alert").filter({ hasText: retryMessage });
        const next = gallery.getByRole("button", { name: "Next photo" });
        try {
          await next.click();
          await expect(gallery.getByText("Loading photo…", { exact: true })).toBeVisible();
          await expect(gallery.getByRole("button", { name: "Retry photo" })).toHaveCount(0);
        } finally {
          failPhoto();
        }
        await expect(alert).toHaveText(retryMessage);
        await expect(image).toBeHidden();
        await expect(gallery.getByText("Photo 2 of 2")).toBeVisible();
        await expect(details.getByRole("heading", { name: title })).toBeVisible();
        await expect(details.getByText(description, { exact: true })).toBeVisible();
        await expect(details.getByRole("link", { name: "Sign in to bid" })).toBeVisible();
        const retryPhoto = gallery.getByRole("button", { name: "Retry photo" });
        if (width === 390) {
          const failedAgain = visitor.waitForResponse((response) =>
            matchesPhoto(new URL(response.url())) && response.status() === 503);
          await retryPhoto.press("Enter");
          await failedAgain;
          await expect(alert).toHaveText(retryMessage);
          await expect(retryPhoto).toBeFocused();
        }
        await visitor.unroute(matchesPhoto);

        const documents: string[] = [];
        visitor.on("request", (request) => {
          if (request.isNavigationRequest()) documents.push(request.url());
        });
        const recoveredResponse = visitor.waitForResponse((response) =>
          new URL(response.url()).pathname === failedUrl?.pathname && response.ok());
        await gallery.getByRole("button", { name: "Retry photo" }).press("Enter");
        await recoveredResponse;
        await expect(image).toHaveJSProperty("naturalWidth", 480);
        await expect(image).toBeVisible();
        await expect(image).toBeFocused();
        await expect(image).toHaveCSS("outline-style", "solid");
        await expect(alert).toHaveCount(0);
        await expect(gallery.getByText("Photo 2 of 2")).toBeVisible();
        expect(documents).toEqual([]);
        await expect(visitor).toHaveURL(new URL(publicHref!, page.url()).href);

        await gallery.getByRole("button", { name: "Zoom photo" }).click();
        const zoom = visitor.getByRole("dialog", { name: "Enlarged lot photo" });
        await expect(zoom.getByRole("img", { name: title })).toHaveJSProperty("naturalWidth", 480);
        await zoom.getByRole("button", { name: "Back to lot" }).click();
        await expect(gallery.getByRole("button", { name: "Zoom photo" })).toBeFocused();
        await gallery.getByRole("button", { name: "Previous photo" }).click();
        await expect(image).toHaveAttribute("src", photoPath!);
        await expect(image).toHaveJSProperty("naturalWidth", 480);
      });
    }

    await test.step("A recovering photo respects focus moved elsewhere", async () => {
      const gallery = visitor.getByRole("region", { name: "Lot details" }).locator(".lot-photo");
      const matchesSelected = (url: URL) => url.pathname.startsWith("/api/listing-photos/") && url.pathname !== photoPath;
      const { promise: releasePhoto, resolve: allowPhoto } = Promise.withResolvers<void>();
      await visitor.route(matchesSelected, async (route) => {
        if (!new URL(route.request().url()).searchParams.has("retry")) {
          await route.fulfill({ status: 503 });
          return;
        }
        await releasePhoto;
        await route.continue();
      });
      const retry = gallery.getByRole("button", { name: "Retry photo" });
      const previous = gallery.getByRole("button", { name: "Previous photo" });
      try {
        await gallery.getByRole("button", { name: "Next photo" }).click();
        await retry.press("Enter");
        await expect(gallery.getByRole("status").filter({ hasText: "Loading photo…" })).toBeVisible();
        await expect(retry).toBeFocused();
        await visitor.keyboard.press("Tab");
        await expect(previous).toBeFocused();
      } finally {
        allowPhoto();
      }
      await expect(gallery.getByRole("img", { name: title })).toHaveJSProperty("naturalWidth", 480);
      await expect(gallery.getByText("Photo 2 of 2")).toBeVisible();
      await expect(previous).toBeFocused();
      await visitor.unroute(matchesSelected);
    });

    await test.step("Retry the published cover in Browse and open the recovered lot", async () => {
      const matchesCover = (url: URL) => url.pathname === photoPath;
      await visitor.route(matchesCover, (route) => route.fulfill({ status: 503 }));
      await visitor.goto(new URL(`/browse?query=${encodeURIComponent(title)}`, page.url()).href);
      const card = visitor.locator(".catalog-card").filter({ hasText: title });
      await expect(card.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
      await expect(card.getByRole("img", { name: title })).toBeHidden();
      const alert = card.getByRole("alert");
      const cardRetry = card.getByRole("button", { name: "Retry photo" });
      await cardRetry.scrollIntoViewIfNeeded();
      const [retryBox, frameBox, countdownBox, alertBox, watchBox] = await Promise.all(
        [cardRetry, card.locator(".photo"), card.locator(".countdown"), alert, card.locator(".watch")]
          .map((part) => part.boundingBox()),
      );
      expect(retryBox!.height).toBeGreaterThanOrEqual(44);
      expect(alertBox!.y).toBeGreaterThanOrEqual(frameBox!.y);
      expect(alertBox!.y).toBeGreaterThanOrEqual(watchBox!.y + watchBox!.height);
      expect(retryBox!.y + retryBox!.height).toBeLessThanOrEqual(frameBox!.y + frameBox!.height);
      expect(retryBox!.y + retryBox!.height <= countdownBox!.y ||
        countdownBox!.y + countdownBox!.height <= retryBox!.y).toBe(true);
      await visitor.unroute(matchesCover);
      await card.getByRole("button", { name: "Retry photo" }).click();
      await expect(card.getByRole("img", { name: title })).toHaveJSProperty("naturalWidth", 480);
      await card.getByRole("link", { name: title, exact: true }).click();
      const lot = visitor.getByRole("dialog", { name: title, exact: true });
      await expect(lot.getByRole("img", { name: title })).toHaveJSProperty("naturalWidth", 480);
    });

    await test.step("Retry the published cover with the keyboard at 1280px", async () => {
      await visitor.setViewportSize({ width: 1280, height: 844 });
      const matchesCover = (url: URL) => url.pathname === photoPath && !url.searchParams.has("retry");
      await visitor.route(matchesCover, (route) => route.fulfill({ status: 503 }));
      await visitor.goto(new URL(`/browse?query=${encodeURIComponent(title)}`, page.url()).href);
      const card = visitor.locator(".catalog-card").filter({ hasText: title });
      await expect(card.getByRole("alert")).toHaveText("That didn’t go through. Try again.");
      const image = card.getByRole("img", { name: title });
      await expect(image).toBeHidden();
      await card.getByRole("button", { name: "Retry photo" }).press("Enter");
      await expect(image).toHaveJSProperty("naturalWidth", 480);
      await expect(image).toBeFocused();
      await expect(image).toHaveCSS("outline-style", "solid");
      await expect(card.getByRole("link", { name: title, exact: true })).toBeVisible();
    });
  } finally {
    await visitor.close();
  }
});

test("a published scheduled lot leads with the title and full-width photo", async ({ page, browser }) => {
  const root = fileURLToPath(new URL("../../", import.meta.url));
  execFileSync("./bin/seed", ["--feature", "publish"], { cwd: root });

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill("demo-scheduled-seller@lotline.invalid");
  await page.getByLabel("Password", { exact: true }).fill("Lotline sample account 2026");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page).toHaveURL(/\/browse/u);
  await page.goto("/sell");
  const title = await page.getByLabel("Title").inputValue();
  const description = await page.getByLabel("Description").inputValue();
  await page.getByRole("button", { name: "Preview listing" }).click();
  await page.getByRole("button", { name: "Publish listing" }).click();
  await expect(page.getByText(`${title} is Scheduled.`, { exact: true })).toBeVisible();
  const publicHref = await page.getByRole("link", { name: "View listing" }).getAttribute("href");
  expect(publicHref).toMatch(/^\/lots\/\d+$/u);

  const visitor = await browser.newPage();
  try {
    await visitor.goto(new URL(publicHref!, page.url()).href);
    const details = visitor.getByRole("region", { name: "Lot details" });
    const heading = details.getByRole("heading", { name: title });
    const photo = details.getByRole("img", { name: title });
    const status = details.getByText("Scheduled", { exact: true });
    const starts = details.getByText("Starts", { exact: true });
    const price = details.getByText("Starting price", { exact: true });
    const notice = details.getByText("Bidding opens at the scheduled start.", { exact: true });
    const copy = details.getByText(description, { exact: true });
    await expect(photo).toHaveJSProperty("naturalWidth", 480);
    await expect(starts).toBeVisible();
    await expect(details.getByRole("link", { name: "Sign in to bid" })).toHaveCount(0);
    for (const width of [1280, 390]) {
      await visitor.setViewportSize({ width, height: 844 });
      const [titleBox, photoBox, ...rows] = await Promise.all(
        [heading, photo, status, starts, price, notice, copy].map((part) => part.boundingBox()),
      );
      expect(photoBox!.x).toBe(titleBox!.x);
      expect(photoBox!.width).toBe(titleBox!.width);
      expect(titleBox!.y + titleBox!.height).toBeLessThan(photoBox!.y);
      expect(photoBox!.y + photoBox!.height).toBeLessThan(rows[0]!.y);
      const rowPositions = rows.map((row) => row!.y);
      expect(rowPositions).toEqual([...rowPositions].sort((a, b) => a - b));
    }
  } finally {
    await visitor.close();
  }
});
