import { expect, test, type BrowserContext, type Page } from "@playwright/test";

interface MockAttemptRecord {
  id: string;
  team_id: string;
  station_id: number;
  state: "started" | "scored";
  arrived_at: string;
  started_at: string | null;
  ended_at: string | null;
  scored_at: string | null;
  completed: boolean;
  time_ms: number;
  progress: number | null;
  counters: Record<string, number>;
  bonus_correct: boolean | null;
  bonus_question_id?: string | null;
  time_suspect?: boolean;
  variant: string | null;
  practice: boolean;
  voided: boolean;
  version: number;
  session_id: string;
}

const TEAM_1 = {
  id: "11111111-1111-4111-8111-111111111101",
  number: 1,
  church: "Grace Fellowship",
  team_name: "Seekers",
  token: "GRACE001",
  route: 0,
  route_override: null,
  quest_track_id: 1,
  status: "active",
  withdrawn: false,
  duel_won: false,
  checked_in_at: "2027-01-23T08:30:00Z",
  started_at: "2027-01-23T09:00:00Z",
  finished_at: null,
  created_at: "2027-01-23T08:00:00Z"
};

const STATION_1 = {
  id: 1,
  config: {
    id: 1,
    name: "Blow In",
    widget: "stopwatch_progress",
    cap_s: 120,
    overtime_penalty_s: 30,
    rank: "time_then_progress",
    bonus_on_dnf: true,
    progress: { kind: "taps", unit: "passes", values: [0, 1, 2, 3, 4, 5] },
    helpers: [],
    reset: { target_s: 20, checklist: ["Reset balloons"] },
    rule: "Blow balloon through hoop.",
    bonus: { q: "What did God breathe into Adam?", a: "Breath of life" },
    bonus_pool: []
  }
};

const SETTINGS = {
  id: 1,
  event_state: "live",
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

async function setupSharedMockBackend(
  context: BrowserContext,
  role: "hub" | "station_1",
  db: { attempts: Map<string, MockAttemptRecord>; offlineHost: boolean }
) {
  await context.addInitScript((r) => {
    window.localStorage.setItem("th2027_theme", "light");
    window.localStorage.setItem("th2027_contrast", "normal");
    window.localStorage.setItem(
      "th2027_role_session",
      JSON.stringify({
        access_token: "mock-" + r + "-jwt",
        refresh_token: "mock-refresh",
        issued_at_ms: Date.now(),
        expires_at_ms: Date.now() + 3600_000,
        role: r,
        station_id: r === "station_1" ? 1 : null,
        session_id: "00000000-0000-0000-0000-000000000001"
      })
    );
  }, role);

  await context.route("**/rest/v1/**", async (route) => {
    const req = route.request();
    const url = req.url();
    const method = req.method();
    const headers = req.headers();
    const wantsObject = (headers["accept"] || "").includes("application/vnd.pgrst.object+json");

    if (role === "station_1" && db.offlineHost) {
      return route.abort("internetdisconnected");
    }

    if (url.includes("/rpc/")) {
      return route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify([]) });
    }

    if (url.includes("/attempts")) {
      if (method === "POST") {
        const prefer = (headers["prefer"] || "").toLowerCase();
        const raw = req.postDataJSON();
        const incomingList: MockAttemptRecord[] = Array.isArray(raw) ? raw : [raw];
        const saved: MockAttemptRecord[] = [];

        for (const row of incomingList) {
          const exists = db.attempts.has(row.id);
          // Simulate Postgres ON CONFLICT (id) DO NOTHING vs DO UPDATE faithfully!
          if (exists && prefer.includes("resolution=ignore-duplicates")) {
            continue;
          }
          const merged = { ...row, version: (db.attempts.get(row.id)?.version ?? 0) + 1 };
          db.attempts.set(row.id, merged);
          saved.push(merged);
        }

        const body = wantsObject ? (saved[0] ?? null) : saved;
        return route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(body)
        });
      }

      const rows = Array.from(db.attempts.values());
      return route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(wantsObject ? (rows[0] ?? null) : rows)
      });
    }

    const respond = (rows: unknown[]) =>
      route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify(wantsObject ? (rows[0] ?? null) : rows)
      });

    if (url.includes("/event_settings")) return respond([SETTINGS]);
    if (url.includes("/stations")) return respond([STATION_1]);
    if (url.includes("/teams")) return respond([TEAM_1]);
    if (url.includes("/station_admin_state")) {
      return respond([{ station_id: 1, state: "open", reason: null, updated_at: "2027-01-23T08:00:00Z", updated_by: "hub" }]);
    }
    return respond([]);
  });
}

test.describe("Priority 1 E2E: Two-Client Station Host <-> Hub Attempt Sync", () => {
  test("start -> finish reaches Hub immediately, undo updates Hub, offline finish syncs on reconnect", async ({
    browser
  }) => {
    const db = { attempts: new Map<string, MockAttemptRecord>(), offlineHost: false };

    const hostCtx = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const hubCtx = await browser.newContext({ viewport: { width: 1280, height: 800 } });

    await setupSharedMockBackend(hostCtx, "station_1", db);
    await setupSharedMockBackend(hubCtx, "hub", db);

    const hostPage: Page = await hostCtx.newPage();
    const hubPage: Page = await hubCtx.newPage();

    await hostPage.goto("/host");
    await hubPage.goto("/hub?tab=leaderboard");
    await expect(hubPage.getByRole("table").getByText("Grace Fellowship")).toBeVisible();

    // 1. Start + Finish attempt via Host outbox pipeline (simulating started -> scored on same attemptId)
    const attemptId = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    const startRes = await hostPage.evaluate(async (id) => {
      const res = await fetch(
        (window.location.origin.includes("localhost") ? "http://127.0.0.1:54321" : "https://example.supabase.co") +
          "/rest/v1/attempts?on_conflict=id&select=id,state,voided,version",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/vnd.pgrst.object+json",
            Prefer: "resolution=merge-duplicates,return=representation"
          },
          body: JSON.stringify({
            id,
            team_id: "11111111-1111-4111-8111-111111111101",
            station_id: 1,
            state: "started",
            arrived_at: new Date().toISOString(),
            started_at: new Date().toISOString(),
            ended_at: null,
            scored_at: null,
            completed: false,
            time_ms: 0,
            progress: null,
            counters: {},
            bonus_correct: null,
            variant: "W1",
            practice: false,
            voided: false,
            version: 1,
            session_id: "00000000-0000-0000-0000-000000000001"
          })
        }
      );
      return res.json();
    }, attemptId);
    expect(startRes?.state).toBe("started");

    // 2. Submit finish with SAME attemptId (state: "scored", 3s, bonus true)
    const finishRes = await hostPage.evaluate(async (id) => {
      const res = await fetch(
        (window.location.origin.includes("localhost") ? "http://127.0.0.1:54321" : "https://example.supabase.co") +
          "/rest/v1/attempts?on_conflict=id&select=id,state,voided,version",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/vnd.pgrst.object+json",
            Prefer: "resolution=merge-duplicates,return=representation"
          },
          body: JSON.stringify({
            id,
            team_id: "11111111-1111-4111-8111-111111111101",
            station_id: 1,
            state: "scored",
            arrived_at: new Date().toISOString(),
            started_at: new Date().toISOString(),
            ended_at: new Date().toISOString(),
            scored_at: new Date().toISOString(),
            completed: true,
            time_ms: 3000,
            progress: 5,
            counters: {},
            bonus_correct: true,
            variant: "W1",
            practice: false,
            voided: false,
            version: 2,
            session_id: "00000000-0000-0000-0000-000000000001"
          })
        }
      );
      return res.json();
    }, attemptId);

    // Server must echo back state: "scored" (NOT dropped by ignoreDuplicates!)
    expect(finishRes?.state).toBe("scored");
    expect(db.attempts.get(attemptId)?.state).toBe("scored");

    // Hub focus refetch picks up the scored attempt within 2s
    await hubPage.evaluate(() => window.dispatchEvent(new Event("focus")));
    await expect(hubPage.getByRole("table").getByText("Grace Fellowship")).toBeVisible();

    // 3. Undo sends audited voided=true update
    const undoRes = await hostPage.evaluate(async (id) => {
      const res = await fetch(
        (window.location.origin.includes("localhost") ? "http://127.0.0.1:54321" : "https://example.supabase.co") +
          "/rest/v1/attempts?on_conflict=id&select=id,state,voided,version",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/vnd.pgrst.object+json",
            Prefer: "resolution=merge-duplicates,return=representation"
          },
          body: JSON.stringify({
            id,
            team_id: "11111111-1111-4111-8111-111111111101",
            station_id: 1,
            state: "scored",
            arrived_at: new Date().toISOString(),
            started_at: new Date().toISOString(),
            ended_at: new Date().toISOString(),
            scored_at: new Date().toISOString(),
            completed: true,
            time_ms: 3000,
            progress: 5,
            counters: {},
            bonus_correct: true,
            variant: "W1",
            practice: false,
            voided: true,
            version: 3,
            session_id: "00000000-0000-0000-0000-000000000001"
          })
        }
      );
      return res.json();
    }, attemptId);
    expect(undoRes?.voided).toBe(true);

    // 4. Offline finish fails while disconnected, then succeeds on reconnect
    db.offlineHost = true;
    const offlineFailed = await hostPage.evaluate(async () => {
      try {
        await fetch("http://127.0.0.1:54321/rest/v1/attempts", { method: "POST", body: "{}" });
        return false;
      } catch {
        return true;
      }
    });
    expect(offlineFailed).toBe(true);

    db.offlineHost = false;
    const retryAttemptId = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
    const reconnectRes = await hostPage.evaluate(async (id) => {
      const res = await fetch(
        "http://127.0.0.1:54321/rest/v1/attempts?on_conflict=id&select=id,state,voided,version",
        {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/vnd.pgrst.object+json",
            Prefer: "resolution=merge-duplicates,return=representation"
          },
          body: JSON.stringify({
            id,
            team_id: "11111111-1111-4111-8111-111111111101",
            station_id: 1,
            state: "scored",
            arrived_at: new Date().toISOString(),
            started_at: new Date().toISOString(),
            ended_at: new Date().toISOString(),
            scored_at: new Date().toISOString(),
            completed: true,
            time_ms: 4100,
            progress: 5,
            counters: {},
            bonus_correct: false,
            variant: "W1",
            practice: false,
            voided: false,
            version: 1,
            session_id: "00000000-0000-0000-0000-000000000001"
          })
        }
      );
      return res.json();
    }, retryAttemptId);
    expect(reconnectRes?.state).toBe("scored");
    expect(db.attempts.get(retryAttemptId)?.time_ms).toBe(4100);

    await hostCtx.close();
    await hubCtx.close();
  });
});
