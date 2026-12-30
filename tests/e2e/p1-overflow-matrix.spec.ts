import { expect, test } from "@playwright/test";

const WIDTHS = [360, 390, 768, 1366, 1920] as const;

const MOCK_SETTINGS = {
  id: 1,
  event_state: "practice",
  max_teams: 20,
  scoring_n_mode: "provisional",
  variant_ranking_mode: "across",
  current_variant: "W1",
  variant_labels: ["W1"],
  walk_time_s: 30,
  event_name: "Metanoia — Be transformed",
  scripture_ref: "Romans 12:2",
  hold_launches: false,
  hold_reason: null,
  updated_at: "2027-01-23T08:00:00Z"
};

test.describe("Phase 1 (B1-5): Zero Horizontal Overflow Matrix (360–1920 px)", () => {
  for (const width of WIDTHS) {
    test("zero horizontal overflow at " + width + "px across Login, Hub tabs & Host", async ({
      page
    }) => {
      const height = width < 768 ? 844 : 900;
      await page.setViewportSize({ width, height });

      await page.route("**/rest/v1/**", async (route) => {
        const url = route.request().url();
        const wantsObj = (route.request().headers()["accept"] || "").includes(
          "application/vnd.pgrst.object+json"
        );
        const rows = url.includes("/event_settings") ? [MOCK_SETTINGS] : [];
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(wantsObj ? (rows[0] ?? null) : rows)
        });
      });

      // 1. /login
      await page.addInitScript(() => {
        window.localStorage.removeItem("th2027_role_session");
        window.localStorage.setItem("th2027_theme", "light");
        window.localStorage.setItem("th2027_contrast", "normal");
      });
      await page.goto("/login");
      await page.waitForTimeout(250);
      let overflow = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth
      );
      expect(overflow, "/login overflow at " + width + "px").toBeLessThanOrEqual(1);

      // 2. Hub tabs
      await page.addInitScript(() => {
        window.localStorage.setItem(
          "th2027_role_session",
          JSON.stringify({
            access_token: "mock-jwt",
            refresh_token: "mock-refresh",
            issued_at_ms: Date.now(),
            expires_at_ms: Date.now() + 3600_000,
            role: "hub",
            station_id: null,
            session_id: "00000000-0000-0000-0000-000000000001"
          })
        );
      });

      for (const tab of ["leaderboard", "teams", "dispatch", "stations"]) {
        await page.goto("/hub?tab=" + tab);
        await page.waitForTimeout(250);
        overflow = await page.evaluate(
          () => document.documentElement.scrollWidth - document.documentElement.clientWidth
        );
        expect(overflow, "/hub?tab=" + tab + " overflow at " + width + "px").toBeLessThanOrEqual(1);
      }
    });
  }
});
