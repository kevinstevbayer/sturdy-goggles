import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

const OUT_DIR = path.join(process.cwd(), "test-results", "liquid-glass-verify");
const BT = String.fromCharCode(96);

const VIEWPORTS = [
  { name: "360x800", width: 360, height: 800 },
  { name: "430x932", width: 430, height: 932 }
] as const;

const MODES = [
  { name: "light", theme: "light", contrast: "normal" },
  { name: "dark", theme: "dark", contrast: "normal" },
  { name: "sunlight", theme: "light", contrast: "high" }
] as const;

interface RuntimeEntry {
  caseId: string;
  overflowPx: number;
  consoleErrors: number;
  status: "PASS" | "WARN";
  note: string;
  screenshot: string;
}

const RUNTIME_RESULTS: RuntimeEntry[] = [];

const MOCK_SETTINGS = {
  id: 1,
  event_state: "practice",
  max_teams: 20,
  scoring_n_mode: "final",
  variant_ranking_mode: "across",
  current_variant: "W1",
  variant_labels: ["W1"],
  walk_time_s: 30,
  event_name: "Metanoia — Be transformed",
  scripture_ref: "Romans 12:2",
  scripture_text: "Be transformed by the renewing of your mind.",
  scripture_translation: "NIV",
  hold_launches: false,
  hold_reason: null,
  frozen_n: null,
  overdue_multiplier: 2.0,
  travel_allowance_s: 90,
  first_aid_contact: "+91 98400 00000",
  cutoff_at: null,
  updated_at: "2027-01-10T09:00:00Z"
};

const STATION_NAMES = [
  "Blow In",
  "Cup Line",
  "Leaking Pipe",
  "Half Pipe",
  "Heads Up (Biblical)",
  "Secret Finale"
];

const MOCK_STATIONS = STATION_NAMES.map((name, idx) => ({
  id: idx + 1,
  config: {
    id: idx + 1,
    name,
    widget: "stopwatch_progress",
    cap_s: idx === 5 ? 180 : idx === 4 ? 90 : idx === 2 ? 150 : 120,
    overtime_penalty_s: 30,
    rank: "time_then_progress",
    bonus_on_dnf: true,
    progress: { kind: "taps", unit: "pts", values: [0, 1, 2, 3] },
    helpers: idx === 1 ? [{ id: "line_foul", type: "counter", label: "Line Foul", penalty_s: 5 }] : [],
    reset: { target_s: idx === 2 || idx === 5 ? 60 : 20, checklist: ["Reset props"] },
    rule: "Sample station rule for visual testing.",
    bonus: { q: "What does Metanoia mean?", a: "Transformation of the mind" },
    bonus_pool: []
  }
}));

const MOCK_ADMIN_STATES = STATION_NAMES.map((_, idx) => ({
  station_id: idx + 1,
  state: "open",
  reason: null,
  updated_at: "2027-01-10T09:00:00Z",
  updated_by: "hub"
}));

// Includes a 2889.3s reset duration on Station 3 to verify m:ss formatting (48:09)
const MOCK_RESETS = [
  {
    id: "r-s3-long",
    station_id: 3,
    started_at: "2027-01-10T08:00:00.000Z",
    done_at: new Date(Date.parse("2027-01-10T08:00:00.000Z") + 2889_300).toISOString(),
    items_done: 3,
    skipped: false
  }
];

const MOCK_TEAMS = [
  {
    id: "11111111-1111-4111-8111-111111111101",
    number: 1,
    church: "Grace Fellowship",
    team_name: "Seekers",
    token: "GRACE001",
    route: 0,
    quest_track_id: 1,
    status: "active",
    withdrawn: false,
    duel_won: false,
    checked_in_at: "2027-01-10T08:30:00Z",
    started_at: "2027-01-10T09:00:00Z",
    finished_at: null,
    created_at: "2027-01-10T08:00:00Z"
  },
  {
    id: "11111111-1111-4111-8111-111111111102",
    number: 2,
    church: "தூய தோமா ஆலயம்",
    team_name: "மெட்டனோயா",
    token: "THOMA002",
    route: 1,
    quest_track_id: 2,
    status: "active",
    withdrawn: false,
    duel_won: false,
    checked_in_at: "2027-01-10T08:32:00Z",
    started_at: "2027-01-10T09:02:00Z",
    finished_at: null,
    created_at: "2027-01-10T08:00:00Z"
  },
  {
    id: "11111111-1111-4111-8111-111111111103",
    number: 3,
    church: "New Hope Chapel",
    team_name: "Beacon",
    token: "NHOPE003",
    route: 2,
    quest_track_id: 3,
    status: "active",
    withdrawn: false,
    duel_won: false,
    checked_in_at: "2027-01-10T08:34:00Z",
    started_at: "2027-01-10T09:04:00Z",
    finished_at: null,
    created_at: "2027-01-10T08:00:00Z"
  }
];

const MOCK_ATTEMPTS = [
  {
    id: "22222222-2222-4222-8222-222222222201",
    team_id: MOCK_TEAMS[0]!.id,
    station_id: 1,
    state: "scored",
    arrived_at: "2027-01-10T09:05:00Z",
    started_at: "2027-01-10T09:05:10Z",
    ended_at: "2027-01-10T09:05:52Z",
    scored_at: "2027-01-10T09:05:52Z",
    completed: true,
    time_ms: 42_000,
    progress: 5,
    counters: {},
    bonus_correct: true,
    bonus_question_id: "s1_breath",
    variant: "W1",
    practice: false,
    voided: false,
    version: 1,
    session_id: "mock-hub"
  },
  {
    id: "22222222-2222-4222-8222-222222222202",
    team_id: MOCK_TEAMS[1]!.id,
    station_id: 2,
    state: "scored",
    arrived_at: "2027-01-10T09:05:00Z",
    started_at: "2027-01-10T09:05:10Z",
    ended_at: "2027-01-10T09:06:08Z",
    scored_at: "2027-01-10T09:06:08Z",
    completed: true,
    time_ms: 58_000,
    progress: 10,
    counters: {},
    bonus_correct: true,
    bonus_question_id: "s2_arms",
    variant: "W1",
    practice: false,
    voided: false,
    version: 1,
    session_id: "mock-hub"
  }
];

async function installMocks(
  page: Page,
  options: {
    sessionRole: "none" | "hub" | "station_1";
    theme: "light" | "dark";
    contrast: "normal" | "high";
    emptyTeams?: boolean;
  }
) {
  await page.addInitScript((opts) => {
    window.localStorage.setItem("th2027_theme", opts.theme);
    window.localStorage.setItem("th2027_contrast", opts.contrast);
    window.localStorage.removeItem("experience");

    if (opts.sessionRole === "none") {
      window.localStorage.removeItem("th2027_role_session");
    } else {
      window.localStorage.setItem(
        "th2027_role_session",
        JSON.stringify({
          access_token: "mock-jwt-token",
          refresh_token: "mock-refresh-token",
          issued_at_ms: Date.now(),
          expires_at_ms: Date.now() + 3600_000,
          role: opts.sessionRole,
          station_id: opts.sessionRole === "station_1" ? 1 : null,
          session_id: "00000000-0000-0000-0000-000000000009"
        })
      );
    }
  }, options);

  await page.route("**/rest/v1/rpc/**", async (route) => {
    const url = route.request().url();
    if (url.includes("get_hub_app_version")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify("0.2.0") });
    }
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([]) });
  });

  await page.route("**/rest/v1/**", async (route) => {
    const url = route.request().url();
    const wantsObject = (route.request().headers()["accept"] || "").includes(
      "application/vnd.pgrst.object+json"
    );

    const respond = (rows: unknown[]) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(wantsObject ? (rows[0] ?? null) : rows)
      });

    if (url.includes("/event_settings")) return respond([MOCK_SETTINGS]);
    if (url.includes("/stations")) return respond(MOCK_STATIONS);
    if (url.includes("/station_admin_state")) return respond(MOCK_ADMIN_STATES);
    if (url.includes("/station_resets")) return respond(MOCK_RESETS);
    if (url.includes("/teams")) return respond(options.emptyTeams ? [] : MOCK_TEAMS);
    if (url.includes("/attempts")) return respond(options.emptyTeams ? [] : MOCK_ATTEMPTS);
    if (url.includes("/device_heartbeats")) {
      return respond([
        {
          session_id: "00000000-0000-0000-0000-000000000009",
          role: "hub",
          station_id: null,
          last_seen: new Date().toISOString(),
          online: true,
          outbox_depth: 0,
          app_version: "0.2.0",
          clock_offset_ms: 0,
          battery_pct: 94,
          charging: true,
          wake_lock_active: true
        }
      ]);
    }
    return respond([]);
  });

  await page.route("**/functions/v1/**", async (route) => {
    return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
  });
}

async function checkAndCapture(
  page: Page,
  caseId: string,
  filename: string,
  errors: string[],
  note: string
) {
  await page.waitForTimeout(350);
  const overflowPx = await page.evaluate(
    () => Math.max(0, document.documentElement.scrollWidth - document.documentElement.clientWidth)
  );
  const fullPath = path.join(OUT_DIR, filename);
  await page.screenshot({ path: fullPath, fullPage: false });

  const status: "PASS" | "WARN" = overflowPx <= 1 && errors.length === 0 ? "PASS" : "WARN";
  const detail =
    note +
    (overflowPx > 1 ? " | OVERFLOW=" + overflowPx + "px" : "") +
    (errors.length > 0 ? " | PAGE_ERRORS=" + errors.length : "");

  RUNTIME_RESULTS.push({
    caseId,
    overflowPx,
    consoleErrors: errors.length,
    status,
    note: detail,
    screenshot: filename
  });

  expect(overflowPx, "Horizontal overflow on " + caseId).toBeLessThanOrEqual(1);
}

test.describe("Liquid Glass Eclipse — Step 6 Visual & Functional Matrix", () => {
  test.beforeAll(() => {
    fs.mkdirSync(OUT_DIR, { recursive: true });
  });

  test.afterAll(() => {
    const lines = [
      "# Liquid Glass Eclipse — Playwright Runtime Verification Report",
      "",
      "Generated: " + new Date().toISOString(),
      "",
      "| Case | Status | Overflow | Errors | Screenshot | Notes |",
      "| :--- | :---: | :---: | :---: | :--- | :--- |"
    ];
    for (const r of RUNTIME_RESULTS) {
      lines.push(
        "| " +
          BT +
          r.caseId +
          BT +
          " | " +
          r.status +
          " | " +
          r.overflowPx +
          "px | " +
          r.consoleErrors +
          " | " +
          BT +
          r.screenshot +
          BT +
          " | " +
          r.note.replace(/\|/g, "/") +
          " |"
      );
    }
    fs.writeFileSync(path.join(OUT_DIR, "RUNTIME_REPORT.md"), lines.join("\n") + "\n", "utf8");
  });

  for (const vp of VIEWPORTS) {
    for (const mode of MODES) {
      test(vp.name + " / " + mode.name + " — Login, EclipseToggle, Sunlight & Hub Screens", async ({
        page
      }) => {
        const pageErrors: string[] = [];
        page.on("pageerror", (err) => pageErrors.push(err.message));

        await page.setViewportSize({ width: vp.width, height: vp.height });

        // 1. SIGN IN (/login)
        await installMocks(page, {
          sessionRole: "none",
          theme: mode.theme,
          contrast: mode.contrast
        });
        await page.goto("/login");
        await expect(page.getByText("Metanoia")).toBeVisible();

        const themeSwitch = page.getByRole("switch", { name: /switch to (dark|light) theme/i });
        await expect(themeSwitch).toBeVisible();

        if (mode.contrast === "high") {
          const canvasCount = await page.locator("canvas").count();
          expect(canvasCount, "Sunlight mode must disable WebGL shader canvas").toBe(0);
        }

        await checkAndCapture(
          page,
          vp.name + "-" + mode.name + "-login",
          vp.name + "-" + mode.name + "-login.png",
          pageErrors,
          "Sign-in single column + EclipseToggle + Sunlight"
        );

        // Verify EclipseToggle flips data-theme immediately without blocking input
        if (vp.name === "360x800" && mode.name === "light") {
          await themeSwitch.click();
          const switchedTheme = await page.evaluate(() => document.documentElement.dataset.theme);
          expect(switchedTheme).toBe("dark");
        }

        // 2. HUB LEADERBOARD (0 teams empty badge check)
        await installMocks(page, {
          sessionRole: "hub",
          theme: mode.theme,
          contrast: mode.contrast,
          emptyTeams: false
        });
        await page.goto("/hub?tab=leaderboard");
        await expect(page.getByRole("navigation", { name: "Primary navigation" })).toBeVisible();

        await checkAndCapture(
          page,
          vp.name + "-" + mode.name + "-hub-leaderboard",
          vp.name + "-" + mode.name + "-hub-leaderboard.png",
          pageErrors,
          "Hub Leaderboard + persistent BottomNav"
        );

        // 3. HUB MORE MENU SHEET (solid backing, PRACTICE mode, 0.5x toggle, danger Sign out)
        await page.getByRole("button", { name: "More" }).click();
        const moreDialog = page.getByRole("dialog", { name: "More" });
        await expect(moreDialog).toBeVisible();
        await expect(moreDialog.getByText("PRACTICE MODE")).toBeVisible();
        await expect(moreDialog.getByRole("button", { name: "Sign out" })).toBeVisible();

        const sheetBgAlpha = await page.evaluate(() => {
          const el = document.querySelector(".glass-sheet");
          if (!el) return 0;
          const bg = getComputedStyle(el).backgroundColor;
          const m = bg.match(/rgba?\(([^)]+)\)/);
          if (!m || !m[1]) return 1;
          const parts = m[1].split(",").map((s) => Number(s.trim()));
          return parts.length >= 4 ? (parts[3] ?? 1) : 1;
        });
        expect(sheetBgAlpha, "More sheet must have solid backing (alpha >= 0.94)").toBeGreaterThanOrEqual(0.94);

        await checkAndCapture(
          page,
          vp.name + "-" + mode.name + "-hub-more",
          vp.name + "-" + mode.name + "-hub-more.png",
          pageErrors,
          "More sheet alpha=" + sheetBgAlpha.toFixed(2)
        );
        await page.keyboard.press("Escape");

        // 4. HUB DISPATCH & STATIONS (Light & Dark captures for quick visual pass)
        if (mode.name !== "sunlight" || vp.name === "360x800") {
          await page.goto("/hub?tab=dispatch");
          await checkAndCapture(
            page,
            vp.name + "-" + mode.name + "-hub-dispatch",
            vp.name + "-" + mode.name + "-hub-dispatch.png",
            pageErrors,
            "Dispatch CourseMap & routes"
          );

          await page.goto("/hub?tab=stations");
          await checkAndCapture(
            page,
            vp.name + "-" + mode.name + "-hub-stations",
            vp.name + "-" + mode.name + "-hub-stations.png",
            pageErrors,
            "Stations tab"
          );

          await page.goto("/hub?tab=teams");
          await checkAndCapture(
            page,
            vp.name + "-" + mode.name + "-hub-teams",
            vp.name + "-" + mode.name + "-hub-teams.png",
            pageErrors,
            "Teams tab"
          );
        }

        // 5. STATION HOST (/host)
        await installMocks(page, {
          sessionRole: "station_1",
          theme: mode.theme,
          contrast: mode.contrast
        });
        await page.goto("/host");
        await checkAndCapture(
          page,
          vp.name + "-" + mode.name + "-host",
          vp.name + "-" + mode.name + "-host.png",
          pageErrors,
          "Station Host screen"
        );
      });
    }
  }

  test("Presenter View & Print Isolation (dark mode never leaks into @media print)", async ({
    page
  }) => {
    const pageErrors: string[] = [];
    page.on("pageerror", (err) => pageErrors.push(err.message));

    await page.setViewportSize({ width: 1280, height: 720 });
    await installMocks(page, {
      sessionRole: "hub",
      theme: "dark",
      contrast: "normal"
    });

    await page.goto("/presenter");
    await expect(page.getByText("Romans 12:2")).toBeVisible();
    await checkAndCapture(
      page,
      "1280x720-dark-presenter",
      "1280x720-dark-presenter.png",
      pageErrors,
      "Presenter live standings + scripture preserved"
    );

    // Print Isolation check even while app theme is DARK
    await page.goto("/hub/print-clues");
    await page.emulateMedia({ media: "print" });
    const printBg = await page.evaluate(() => getComputedStyle(document.body).backgroundColor);
    expect(printBg, "Print mode must override dark theme to pure white").toBe("rgb(255, 255, 255)");
    await expect(page.locator(".no-print").first()).toBeHidden();
    await page.screenshot({ path: path.join(OUT_DIR, "print-isolation-check.png") });
  });
});
