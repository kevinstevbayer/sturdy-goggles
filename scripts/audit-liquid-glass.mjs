import fs from "node:fs";
import path from "node:path";

/**
 * Static Audit for the "Liquid Glass Eclipse" Redesign.
 * Run anytime via: pnpm audit:glass
 */

const rootDir = process.cwd();
const srcDir = path.join(rootDir, "src");
const outDir = path.join(rootDir, "test-results", "liquid-glass-verify");
const BT = String.fromCharCode(96);

function walkFiles(dir, acc = []) {
  if (!fs.existsSync(dir)) return acc;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      walkFiles(full, acc);
    } else if (/\.(ts|tsx|css|js|mjs)$/.test(entry.name)) {
      acc.push(full);
    }
  }
  return acc;
}

function rel(fullPath) {
  return path.relative(rootDir, fullPath).replace(/\\/g, "/");
}

function readText(relPath) {
  const full = path.join(rootDir, relPath);
  return fs.existsSync(full) ? fs.readFileSync(full, "utf8").replace(/\r\n/g, "\n") : null;
}

function scanPattern(files, regex, excludeFn) {
  const hits = [];
  for (const file of files) {
    const r = rel(file);
    if (excludeFn && excludeFn(r)) continue;
    const lines = fs.readFileSync(file, "utf8").replace(/\r\n/g, "\n").split("\n");
    lines.forEach((line, idx) => {
      if (regex.test(line)) {
        hits.push({ file: r, line: idx + 1, text: line.trim().slice(0, 140) });
      }
    });
  }
  return hits;
}

const allSrcFiles = walkFiles(srcDir);
const findings = [];
const checks = [];

function recordCheck(id, title, passed, detail, items = []) {
  checks.push({ id, title, passed, detail, items });
  const icon = passed ? "PASS" : "WARN";
  console.log("  [" + icon + "] " + id + " " + title + " — " + detail);
  if (!passed && items.length > 0) {
    for (const it of items.slice(0, 8)) {
      console.log("         - " + it);
    }
    if (items.length > 8) {
      console.log("         ... and " + (items.length - 8) + " more");
    }
  }
}

console.log("==> Running Liquid Glass Eclipse Static Audit");

// -----------------------------------------------------------------------------
// A. Rule 3: No Basic/Animated remnants anywhere
// -----------------------------------------------------------------------------
const expToggleExists = fs.existsSync(path.join(rootDir, "src/components/ui/ExperienceToggle.tsx"));
const basicAnimatedHits = scanPattern(
  allSrcFiles,
  /ExperienceToggle|useExperience|data-experience|th2027-experience-change|lowEndOverride|setLowEndOverride/,
  (r) =>
    // Allow intentional cleanup comments/removals in motion/index.ts & layout.tsx
    r === "src/lib/motion/index.ts" || r === "src/app/layout.tsx"
);
recordCheck(
  "RULE-3",
  "Basic/Animated code removed",
  !expToggleExists && basicAnimatedHits.length === 0,
  expToggleExists
    ? "ExperienceToggle.tsx still exists"
    : basicAnimatedHits.length === 0
      ? "0 remnants found"
      : basicAnimatedHits.length + " remnant reference(s) found",
  [
    ...(expToggleExists ? ["DELETE src/components/ui/ExperienceToggle.tsx"] : []),
    ...basicAnimatedHits.map((h) => h.file + ":" + h.line + " -> " + h.text)
  ]
);

// -----------------------------------------------------------------------------
// B. Rule 4: No Auto/Light/Dark segmented control remnants
// -----------------------------------------------------------------------------
const autoLightDarkHits = scanPattern(
  allSrcFiles,
  /\["auto",\s*"light",\s*"dark"\]|"auto"\s*\|\s*"light"\s*\|\s*"dark"/,
  () => false
);
recordCheck(
  "RULE-4",
  "Auto/Light/Dark segmented control removed",
  autoLightDarkHits.length === 0,
  autoLightDarkHits.length === 0 ? "Replaced with EclipseToggle + system fallback" : autoLightDarkHits.length + " hit(s)",
  autoLightDarkHits.map((h) => h.file + ":" + h.line + " -> " + h.text)
);

// -----------------------------------------------------------------------------
// C. Section 3: Retired indigo/blue accent & hard-coded legacy colors
// -----------------------------------------------------------------------------
const isPrintDesignFile = (r) =>
  r.startsWith("src/components/print/") ||
  r.endsWith(".test.ts") ||
  r.endsWith(".css");

const indigoHits = scanPattern(
  allSrcFiles,
  /\b(?:indigo|blue)-(?:50|100|200|300|400|500|600|700|800|900)\b|#4F46E5|#6366F1|#312E81|#A5B4FC|bg-accent\s+text-white/i,
  isPrintDesignFile
);
recordCheck(
  "SEC-3A",
  "Retired indigo/blue accents cleared",
  indigoHits.length === 0,
  indigoHits.length === 0 ? "0 indigo/blue accent references" : indigoHits.length + " hit(s) remain",
  indigoHits.map((h) => h.file + ":" + h.line + " -> " + h.text)
);

// -----------------------------------------------------------------------------
// D. Legacy flat-grey Tailwind classes check
// -----------------------------------------------------------------------------
const legacyClassHits = scanPattern(
  allSrcFiles,
  /(?<![-\w])(?:bg-surface|bg-bg|border-border|divide-border|rounded-card|text-muted|shadow-soft)(?![-\w/])/,
  (r) => r.endsWith(".test.ts") || r.startsWith("src/components/print/") || r === "src/app/hub/print-clues/print-clues.css"
);
recordCheck(
  "SEC-3B",
  "Legacy flat-grey Tailwind classes replaced",
  legacyClassHits.length === 0,
  legacyClassHits.length === 0
    ? "0 legacy utility classes found"
    : legacyClassHits.length + " legacy class usage(s) remain (review print/subcomponents)",
  legacyClassHits.map((h) => h.file + ":" + h.line + " -> " + h.text)
);

// -----------------------------------------------------------------------------
// E. No alert() or confirm()
// -----------------------------------------------------------------------------
const dialogHits = scanPattern(
  allSrcFiles,
  /(?<![\w.])(?:alert|confirm)\s*\(/,
  (r) => r.endsWith(".test.ts")
);
recordCheck(
  "UX-DLG",
  "No native alert() or confirm() calls",
  dialogHits.length === 0,
  dialogHits.length === 0 ? "0 native browser dialogs" : dialogHits.length + " call(s) found",
  dialogHits.map((h) => h.file + ":" + h.line + " -> " + h.text)
);

// -----------------------------------------------------------------------------
// F. Rule 6: No scripture text outside Presenter View & Certificates
// -----------------------------------------------------------------------------
const scriptureHits = scanPattern(
  allSrcFiles,
  /scripture_text|renewing of your mind/i,
  (r) =>
    r === "src/app/presenter/page.tsx" ||
    r === "src/app/hub/print-certificates/page.tsx" ||
    r.startsWith("src/lib/") ||
    r.endsWith(".test.ts") ||
    r.includes("HubApp.tsx") // Settings editor field allowed
);
recordCheck(
  "RULE-6",
  "Scripture restricted to Presenter & Certificates",
  scriptureHits.length === 0,
  scriptureHits.length === 0 ? "Clean" : scriptureHits.length + " extra reference(s) to inspect",
  scriptureHits.map((h) => h.file + ":" + h.line + " -> " + h.text)
);

// -----------------------------------------------------------------------------
// G. Section 3 Tokens & @media print isolation in globals.css
// -----------------------------------------------------------------------------
const globalsCss = readText("src/app/globals.css") || "";
const requiredTokens = [
  "#FEF9F6",
  "#080808",
  "#B5AEA9",
  "#0A0A0A",
  "#1A1716",
  "#F5F1EE",
  "#5C5551",
  "#A8A09B",
  "#FFF3E2",
  "#2A2322",
  "#8A5A12",
  "#FFD9A0",
  "#17663A",
  "#5FD38D",
  "#8A4B00",
  "#FFB454",
  "#A81818",
  "#FF6B6B"
];
const missingTokens = requiredTokens.filter((tok) => !globalsCss.toLowerCase().includes(tok.toLowerCase()));
const hasPrintIsolation = globalsCss.includes("@media print") && globalsCss.includes("backdrop-filter: none !important");
recordCheck(
  "SEC-3C",
  "Design tokens & print isolation in globals.css",
  missingTokens.length === 0 && hasPrintIsolation,
  missingTokens.length === 0 && hasPrintIsolation
    ? "All 18 palette tokens & @media print isolation verified"
    : "Missing tokens: " + missingTokens.join(", ") + (hasPrintIsolation ? "" : " | missing @media print isolation"),
  missingTokens
);

// -----------------------------------------------------------------------------
// H. Fonts (Nunito Sans + Noto Sans Tamil) & Zero-Flash Theme Script in layout.tsx
// -----------------------------------------------------------------------------
const layoutTsx = readText("src/app/layout.tsx") || "";
const fontsOk =
  layoutTsx.includes("Nunito_Sans") &&
  layoutTsx.includes("Noto_Sans_Tamil") &&
  layoutTsx.includes("THEME_INIT_SCRIPT") &&
  layoutTsx.includes("suppressHydrationWarning");
recordCheck(
  "FONTS",
  "Self-hosted fonts & zero-flash theme bootstrap",
  fontsOk,
  fontsOk
    ? "Nunito Sans + Noto Sans Tamil + pre-hydration theme script present"
    : "Check src/app/layout.tsx for Nunito_Sans, Noto_Sans_Tamil, THEME_INIT_SCRIPT"
);

// -----------------------------------------------------------------------------
// I. Section 4: EclipseToggle SVG mask, role="switch", 1s hold, no video/GIF
// -----------------------------------------------------------------------------
const eclipseTsx = readText("src/components/glass/EclipseToggle.tsx") || "";
const eclipseOk =
  eclipseTsx.includes('role="switch"') &&
  eclipseTsx.includes("aria-checked") &&
  eclipseTsx.includes("ECLIPSE_HOLD_MS = 1000") &&
  eclipseTsx.includes("<mask") &&
  !/<video|<img|\.gif/i.test(eclipseTsx);
recordCheck(
  "SEC-4",
  "EclipseToggle inline SVG mask & config",
  eclipseOk,
  eclipseOk
    ? 'role="switch", aria-checked, ECLIPSE_HOLD_MS=1000, SVG mask, no video/GIF'
    : "Check EclipseToggle.tsx requirements"
);

// -----------------------------------------------------------------------------
// J. Offline SW Update Safety (0.1 + Section 9)
// -----------------------------------------------------------------------------
const swJs = readText("public/sw.js") || "";
const swInstallBlock = (swJs.split('addEventListener("message"')[0] || "");
const swSafe =
  swJs.includes("/_next/static/") &&
  swJs.includes("SKIP_WAITING") &&
  !swInstallBlock.includes("self.skipWaiting()");
recordCheck(
  "SW-SAFE",
  "Service Worker caches assets & gates skipWaiting",
  swSafe,
  swSafe ? "Message-gated SKIP_WAITING & /_next/static/ caching verified" : "Check public/sw.js"
);

// -----------------------------------------------------------------------------
// K. Shared Component Wiring Audit (Created vs Actually Rendered in JSX!)
// -----------------------------------------------------------------------------
const wiringTargets = [
  { name: "HubLeaderboardHeader", hostFiles: ["src/components/hub/HubApp.tsx"] },
  { name: "HubStationsGrid", hostFiles: ["src/components/hub/HubApp.tsx"] },
  { name: "HubTeamsToolbar", hostFiles: ["src/components/hub/HubApp.tsx"] },
  { name: "DispatchHoldControl", hostFiles: ["src/components/hub/HubDispatchTab.tsx", "src/components/hub/HubApp.tsx"] },
  { name: "HubMoreSheet", hostFiles: ["src/components/hub/HubApp.tsx"] },
  { name: "BottomNav", hostFiles: ["src/components/hub/HubApp.tsx"] },
  { name: "CourseMap", hostFiles: ["src/components/hub/HubDispatchTab.tsx", "src/components/floater/FloaterApp.tsx"] },
  { name: "SilkBackground", hostFiles: ["src/app/login/page.tsx", "src/components/hub/HubApp.tsx", "src/components/host/HostApp.tsx", "src/app/presenter/page.tsx", "src/components/floater/FloaterApp.tsx"] },
  { name: "EclipseToggle", hostFiles: ["src/app/login/page.tsx", "src/components/hub/HubMoreSheet.tsx", "src/app/presenter/page.tsx", "src/components/floater/FloaterApp.tsx"] },
  { name: "SunlightToggle", hostFiles: ["src/app/login/page.tsx", "src/components/hub/HubMoreSheet.tsx", "src/app/presenter/page.tsx", "src/components/floater/FloaterApp.tsx"] }
];

const unwiredNotes = [];
for (const target of wiringTargets) {
  let renderedCount = 0;
  for (const hf of target.hostFiles) {
    const content = readText(hf) || "";
    if (content.includes("<" + target.name)) {
      renderedCount += 1;
    } else {
      unwiredNotes.push("<" + target.name + " /> not rendered inside " + hf);
    }
  }
  if (renderedCount === 0) {
    findings.push("Component created but NOT rendered: " + target.name);
  }
}

recordCheck(
  "WIRING",
  "Redesigned components rendered in target screens",
  unwiredNotes.length === 0,
  unwiredNotes.length === 0
    ? "All redesigned components are actively rendered"
    : unwiredNotes.length + " component-to-screen render link(s) still pending",
  unwiredNotes
);

// -----------------------------------------------------------------------------
// L. Write Markdown Summary Report
// -----------------------------------------------------------------------------
fs.mkdirSync(outDir, { recursive: true });
const mdLines = [
  "# Liquid Glass Eclipse — Static Audit Report",
  "",
  "Generated: " + new Date().toISOString(),
  "",
  "| Check ID | Requirement | Status | Summary |",
  "| :--- | :--- | :---: | :--- |"
];

for (const c of checks) {
  mdLines.push(
    "| " +
      BT +
      c.id +
      BT +
      " | " +
      c.title +
      " | " +
      (c.passed ? "PASS" : "WARN") +
      " | " +
      c.detail.replace(/\|/g, "/") +
      " |"
  );
}

const warnChecks = checks.filter((c) => !c.passed);
if (warnChecks.length > 0) {
  mdLines.push("", "## Items Requiring Review / Wiring");
  for (const c of warnChecks) {
    mdLines.push("", "### " + BT + c.id + BT + " — " + c.title);
    for (const it of c.items) {
      mdLines.push("- " + BT + it + BT);
    }
  }
} else {
  mdLines.push("", "All automated static checks passed cleanly!");
}

mdLines.push(
  "",
  "## Manual Physical-Device Checks (Cannot Be Automated)",
  "- Verify 60fps SilkBackground shader smoothness & idle auto-pause on mid-range Android Chrome and iOS Safari.",
  "- Confirm Safari/Firefox glass refraction fallback (blur + inset highlights) looks balanced next to Chromium.",
  "- Confirm iOS Safari software keyboard keeps **Sign in** button visible above the numeric keypad on " +
    BT +
    "/login" +
    BT +
    ".",
  "- Confirm Tamil glyphs (" +
    BT +
    "Noto Sans Tamil" +
    BT +
    ") render cleanly offline after enabling Airplane Mode post-first-load.",
  "- Confirm live 3-second Eclipse toggle reversal mid-animation feels snappy without blocking taps."
);

const reportPath = path.join(outDir, "STATIC_AUDIT.md");
fs.writeFileSync(reportPath, mdLines.join("\n") + "\n", "utf8");
console.log("\n  wrote " + rel(reportPath));
