import { launch } from "../reference/upstream/scripts/browser.mjs";

const BASE = process.env.BASE_URL || process.env.ACTISCAPE_BASE_URL || "http://127.0.0.1:3131";
const WS = "ws-v18-e2e-verify";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const browser = await launch({ gpu: false, viewport: { width: 1920, height: 1080 } });

try {
  const page = await browser.newPage();
  page.setDefaultTimeout(45000);
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });
  await page.setExtraHTTPHeaders({ "x-actiscape-workspace": WS });

  const pageErrors = [];
  const consoleErrors = [];
  const httpErrors = [];

  page.on("pageerror", (e) => pageErrors.push(String(e)));
  page.on("console", (m) => {
    if (m.type() === "error") {
      const t = m.text();
      if (!/favicon|ResizeObserver|ERR_INCOMPLETE_CHUNKED/i.test(t)) consoleErrors.push(t);
    }
  });
  page.on("response", (resp) => {
    if (resp.status() >= 400 && !/favicon/.test(resp.url())) {
      httpErrors.push(`${resp.status()} ${resp.url()}`);
    }
  });

  console.log("=== [1/5] Minimalist Gallery Landing Page, Full-CJK Fonts & Zero-AI-Jargon Audit ===");
  await page.goto(BASE, { waitUntil: "networkidle0" });
  await page.evaluate((ws) => {
    localStorage.setItem("actiscape.workspace", ws);
    localStorage.setItem("actiscape_workspace_id", ws);
    localStorage.setItem("actiscape-workspace-id", ws);
  }, WS);

  await page.waitForSelector("#empty-remy-3dgs");
  const landingAudit = await page.evaluate(async () => {
    await document.fonts.ready;
    const serifLoaded = document.fonts.check("600 28px ActiScapeSerif");
    const sansLoaded = document.fonts.check("400 14px ActiScapeSans");
    const landingText = document.getElementById("empty-state")?.innerText || "";
    const topBarText = document.querySelector(".app-bar")?.innerText || "";
    const vis = `${topBarText}\n${landingText}`;
    const banned = ["原语", "四重契约", "动作包络", "双 MCP", "外层自进化", "A2A", "可推演、可验证、可落地", "0.01mm", "⚡", "📄", "🚨"];
    const hits = banned.filter((w) => vis.includes(w));
    const guideHidden = document.getElementById("workflow-guide-strip")?.hidden === true;
    const mobileAgentEl = document.getElementById("mobile-agent");
    const mobileHiddenOnDesktop = !mobileAgentEl || getComputedStyle(mobileAgentEl).display === "none";
    return { serifLoaded, sansLoaded, hits, guideHidden, mobileHiddenOnDesktop, title: document.querySelector(".landing-title")?.textContent?.trim() };
  });
  console.log("  V19 Landing Audit:", JSON.stringify(landingAudit));
  if (!landingAudit.serifLoaded || !landingAudit.sansLoaded) {
    throw new Error(`Full CJK fonts did not load cleanly: ${JSON.stringify(landingAudit)}`);
  }
  if (landingAudit.hits.length > 0 || !landingAudit.guideHidden || !landingAudit.mobileHiddenOnDesktop) {
    throw new Error(`Landing page failed V19 minimalism/de-AIGC audit: ${JSON.stringify(landingAudit)}`);
  }
  await page.evaluate(() => document.getElementById("empty-remy-3dgs")?.click());
  await page.waitForSelector("#remy-run-builtin");
  await page.evaluate(() => document.getElementById("remy-run-builtin")?.click());

  await page.waitForFunction(() => {
    const bar = document.getElementById("remy-stage-bar");
    return Boolean(bar && !bar.hidden);
  }, { timeout: 25000 });
  await wait(3000);

  for (const stg of ["splat", "slice_obb", "structured_3d"]) {
    await page.evaluate((s) => {
      document.querySelector(`#remy-stage-bar [data-remy-stage="${s}"]`)?.click();
    }, stg);
    await wait(280);
  }

  console.log("=== [2/4] Right-Hand Universal AU -> XAU Navigator Card & Focus Fly-To ===");
  await page.evaluate(() => {
    const wb = document.getElementById("workbench");
    if (wb && wb.classList.contains("right-collapsed")) {
      document.getElementById("toggle-right-rail")?.click();
    }
    document.querySelector('.context-tabs [data-panel="overview"]')?.click();
  });
  await page.waitForFunction(() => document.querySelectorAll("[data-focus-xau]").length >= 2, { timeout: 15000 });
  const auCount = await page.evaluate(() => {
    const cards = document.querySelectorAll("[data-focus-xau]");
    cards[0]?.scrollIntoView({ block: "center" });
    cards[0]?.click();
    return cards.length;
  });
  console.log(`  Remy Elderly Bedroom AU/XAU cards: ${auCount}`);
  await wait(480);

  console.log("=== [3/4] 1-Click XAU Auto-Heal & 7-Chapter Client Proposal Book (A-01..A-07) ===");
  await page.evaluate(() => document.getElementById("remy-sb-heal")?.click());
  await page.waitForFunction(
    () => (document.getElementById("remy-sb-heal")?.textContent || "").includes("清零达标"),
    { timeout: 15000 },
  );
  await page.evaluate(() => document.getElementById("remy-sb-dossier")?.click());
  await page.waitForFunction(() => Boolean(document.getElementById("mb-sheet-A-07")), { timeout: 15000 });
  const remyBookCheck = await page.evaluate(() => {
    const sheets = document.querySelectorAll(".mb-a4-sheet");
    const cadImgs = [...document.querySelectorAll(".mb-cad-frame img")];
    return {
      sheetCount: sheets.length,
      cadCount: cadImgs.length,
      allCadValid: cadImgs.length >= 4 && cadImgs.every((i) => i.src.startsWith("data:image/png;base64,") && i.src.length > 2000),
    };
  });
  console.log("  Remy Proposal Book:", remyBookCheck);
  if (remyBookCheck.sheetCount !== 7 || !remyBookCheck.allCadValid) {
    throw new Error(`Remy Proposal Book check failed: ${JSON.stringify(remyBookCheck)}`);
  }
  await page.evaluate(() => document.getElementById("mb-close")?.click());
  await wait(250);

  console.log("=== [4/4] 260m2 Duplex Villa + HarmonyOS Cloud-Edge-Device PLC Drawer + Dual-Floor CAD Proposal ===");
  await page.evaluate(() => {
    const menu = document.getElementById("product-tour-menu");
    if (menu) menu.open = true;
    document.querySelector('#product-tour-menu [data-tour="duplex"]')?.click();
  });
  await page.waitForFunction(
    () => ((document.getElementById("project-name") && document.getElementById("project-name").value) || "").includes("别墅"),
    { timeout: 30000 },
  );
  await wait(800);

  await page.evaluate(() => document.getElementById("open-plc-quick")?.click());
  await page.waitForFunction(() => {
    const dr = document.getElementById("harmony-plc-drawer");
    return Boolean(dr && !dr.hidden);
  }, { timeout: 15000 });

  await page.evaluate(() => document.querySelector("#harmony-plc-drawer [data-hpd-ev]")?.click());
  await wait(450);
  const plcConsole = await page.$eval("#hpd-console", (el) => el.textContent || "");
  if (!plcConsole.includes("HarmonyOS_60GHz_Radar")) {
    throw new Error(`PLC console missing radar telemetry: ${plcConsole}`);
  }

  await page.evaluate(() => document.querySelector('#harmony-plc-drawer [data-hpd-tab="roi"]')?.click());
  await wait(260);
  const roiCards = await page.$$eval(".hpd-roi-card", (els) => els.length);
  if (roiCards !== 4) throw new Error(`Expected 4 industry ROI cards, got ${roiCards}`);

  await page.evaluate(() => document.getElementById("hpd-open-book-roi")?.click());
  await page.waitForFunction(() => Boolean(document.getElementById("mb-sheet-A-02")), { timeout: 15000 });
  const villaBook = await page.evaluate(() => ({
    a02CadCount: document.querySelectorAll("#mb-sheet-A-02 .mb-cad-frame img").length,
    a03Rows: document.querySelectorAll("#mb-sheet-A-03 tbody tr").length,
    a06Tables: document.querySelectorAll("#mb-sheet-A-06 table").length,
  }));
  console.log("  Duplex Villa Proposal Book:", villaBook);
  if (villaBook.a02CadCount !== 2 || villaBook.a03Rows < 10 || villaBook.a06Tables < 2) {
    throw new Error(`Duplex Villa Proposal Book check failed: ${JSON.stringify(villaBook)}`);
  }

  console.log("=== [5/5] 6+1 Monograph Proposal Book Human Readability & Zero-Jargon Gate ===");
  const bookCopyAudit = await page.evaluate(() => {
    const modalText = document.querySelector(".mb-modal")?.innerText || "";
    const banned = ["原语", "四重可执行契约", "动作包络 0 干涉", "外层自进化 Harness", "双 MCP", "A2A 寻源", "SHEET A-", "⚡", "📄", "🚨"];
    const hits = banned.filter((w) => modalText.includes(w));
    return { hits, length: modalText.length };
  });
  console.log("  V19 Proposal Book Copy Audit:", JSON.stringify(bookCopyAudit));
  if (bookCopyAudit.hits.length > 0) {
    throw new Error(`Proposal Book still contains robotic jargon/emojis: ${JSON.stringify(bookCopyAudit)}`);
  }

  if (pageErrors.length || consoleErrors.length || httpErrors.length) {
    throw new Error(
      `Telemetry errors: pageErrors=${JSON.stringify(pageErrors)} consoleErrors=${JSON.stringify(consoleErrors)} httpErrors=${JSON.stringify(httpErrors)}`,
    );
  }
  console.log("[PASS] verify-v18-proposal-remy-xau.mjs completed with 0 console/page/HTTP errors!");
} finally {
  await browser.close();
}
