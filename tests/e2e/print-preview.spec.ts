import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const OUT_DIR = path.join(process.cwd(), "test-results", "print-preview");

test.describe("Parchment Clue Printables & Volunteer Key Verification", () => {
  test("verifies zero debug tags on clue faces and captures A4 print-preview PNGs & PDF", async ({
    page
  }) => {
    fs.mkdirSync(OUT_DIR, { recursive: true });

    await page.addInitScript(() => {
      window.localStorage.setItem(
        "th2027_role_session",
        JSON.stringify({
          access_token: "test-hub-jwt",
          role: "hub",
          station_id: null,
          session_id: "00000000-0000-0000-0000-000000000009"
        })
      );
    });

    await page.route("**/rest/v1/**", async (route) => {
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify([])
      });
    });

    // A4 portrait pixel proportions at 96 DPI (~794x1123)
    await page.setViewportSize({ width: 900, height: 1200 });
    await page.goto("/hub/print-clues");

    await expect(page.getByText("Parchment Clue Printables")).toBeVisible();

    // Verify Participant Clue Cards on Station 1 (Bilingual EN + Tamil)
    const firstSheet = page.locator(".a4-sheet").first();
    await expect(firstSheet).toBeVisible();

    // Check every clue body text (excluding disposable trim-margin tag outside cut line)
    const enTexts = await firstSheet.locator(".clue-font-en").allTextContents();
    const taTexts = await firstSheet.locator(".clue-font-ta").allTextContents();
    expect(enTexts.length).toBeGreaterThan(0);
    expect(taTexts.length).toBe(enTexts.length);

    for (const txt of enTexts) {
      expect(txt).not.toMatch(/\[T\d+/i);
      expect(txt).not.toMatch(/ENVELOPE/i);
      expect(txt).not.toMatch(/Track\s*#/i);
    }

    // Emulate browser print media and verify screen-only controls disappear
    await page.emulateMedia({ media: "print" });
    await expect(page.locator(".no-print").first()).toBeHidden();

    // Capture Station 1 Clue Sheet & Volunteer Key print-preview screenshots
    await firstSheet.screenshot({ path: path.join(OUT_DIR, "station1-cards-print.png") });

    const keySheet = page.locator(".volunteer-key-sheet").first();
    await expect(keySheet).toContainText("VOLUNTEER KEY — NOT FOR PARTICIPANTS");
    await keySheet.screenshot({ path: path.join(OUT_DIR, "station1-volunteer-key.png") });

    // Generate actual A4 PDF (Chromium only) for full print check
    try {
      await page.pdf({
        path: path.join(OUT_DIR, "station1-print-check.pdf"),
        format: "A4",
        printBackground: true,
        margin: { top: "0mm", right: "0mm", bottom: "0mm", left: "0mm" }
      });
    } catch {
      // Non-Chromium engines skip PDF export gracefully
    }

    // Switch back to screen media to select Station 5 (envelope foldStyle) and capture preview
    await page.emulateMedia({ media: "screen" });
    await page.getByLabel("Select station").selectOption("5");
    await page.emulateMedia({ media: "print" });

    const s5Sheet = page.locator(".a4-sheet").first();
    await expect(s5Sheet).toBeVisible();
    await s5Sheet.screenshot({ path: path.join(OUT_DIR, "station5-envelope-print.png") });
  });
});
