// Phase 1 checks in a real browser: keyboard, focus ring, nav state, reduced motion, font setting, PWA, offline, storage compatibility.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch } from "../browser.mjs";
import { serve } from "../serve.mjs";
let srv, browser;
const ORIGIN = "http://127.0.0.1:8768";
const URL0 = ORIGIN + "/index.html";
before(async () => { srv = await serve(8768); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });
async function page(opts = {}, store = {}){
  const ctx = await browser.newContext({ viewport: opts.viewport || { width:1280, height:800 }, reducedMotion: opts.reducedMotion || "no-preference", hasTouch: !!opts.touch });
  const p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(String(e)));
  p.on("dialog", d => d.accept());
  await p.addInitScript(s => { if(sessionStorage.getItem("seeded")) return; for(const [k,v] of Object.entries(s)) localStorage.setItem(k, typeof v === "string" ? v : JSON.stringify(v)); sessionStorage.setItem("seeded","1"); }, store);
  p.errors = errors; p.ctx = ctx;
  return p;
}

test("keyboard: Tab reaches the nav with a visible focus ring, Enter switches tabs and sets aria-current", async () => {
  const p = await page();
  await p.goto(URL0 + "?nosw#run");
  for(let i = 0; i < 12; i++){ await p.keyboard.press("Tab"); if(await p.evaluate(() => document.activeElement.dataset.tab === "team")) break; }
  assert.equal(await p.evaluate(() => document.activeElement.dataset.tab), "team");
  assert.equal(await p.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), "solid", "focus ring visible");
  await p.keyboard.press("Enter");
  await p.waitForFunction(() => location.hash === "#team");
  assert.equal(await p.getAttribute('.tabs a[data-tab="team"]', "aria-current"), "page");
  assert.equal(await p.evaluate(() => document.querySelectorAll(".tabs a[aria-current]").length), 1);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test("keyboard: a sheet traps focus and Escape closes it, returning focus", async () => {
  const p = await page({}, { "bxp-run-v1": { id:1, start:new Date().toISOString(), chars:["The Warrior"], balls:[{n:"Bleed",l:1}], pas:[], offered:[], goals:[], pgoals:[], made:[], focus:null } });
  await p.goto(URL0 + "?nosw#run");
  await p.focus('[data-act="offer-sheet"]');
  await p.keyboard.press("Enter");
  await p.waitForSelector("#sheet.open");
  assert.ok(await p.evaluate(() => document.getElementById("sheet").contains(document.activeElement)), "focus moved into the sheet");
  for(let i = 0; i < 5; i++) await p.keyboard.press("Shift+Tab");
  assert.ok(await p.evaluate(() => document.getElementById("sheet").contains(document.activeElement)), "focus stays in the sheet");
  await p.keyboard.press("Escape");
  await p.waitForSelector("#sheet:not(.open)", { state:"attached" });
  assert.equal(await p.evaluate(() => document.activeElement.dataset.act), "offer-sheet");
  await p.ctx.close();
});

test("layout: bottom nav under 820 px, top nav from 820 px, capped width from 1280 px", async () => {
  for(const [w, want] of [[390,"fixed"],[819,"fixed"],[820,"sticky"],[1920,"sticky"]]){
    const p = await page({ viewport:{ width:w, height:900 } });
    await p.goto(URL0 + "?nosw#team");
    assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".tabs")).position), want, `nav at ${w}`);
    const cols = await p.evaluate(() => getComputedStyle(document.querySelector(".cols")).display);
    assert.equal(cols, w >= 820 ? "grid" : "flex", `columns at ${w}`);
    if(w >= 1280) assert.ok(await p.evaluate(() => document.querySelector(".shell").getBoundingClientRect().width <= 1240), "shell capped");
    await p.ctx.close();
  }
});

test("hover styles only apply on devices with hover", async () => {
  const css = await (await fetch(ORIGIN + "/app.css")).text();
  const block = css.slice(css.indexOf("@media (hover: hover)"), css.indexOf("@media (min-width: 820px)"));
  const outside = css.replace(block, "").split("\n").filter(l => l.includes(":hover"));
  assert.deepEqual(outside, []);
});

test("touch targets: phone-size Team and Run screens have no control under 44 px", async () => {
  const p = await page({ viewport:{ width:390, height:844 }, touch:true }, { "bxp-tracker-team-v1": ["the-warrior","the-shieldbearer"] });
  for(const h of ["#team","#path","#log"]){
    await p.goto(URL0 + "?nosw" + h);
    const small = await p.evaluate(() => [...document.querySelectorAll("#screen button, #screen a[href], #screen input, #screen select, .tabs a")]
      .filter(el => !el.closest(".tree") && !el.matches(".info-btn") && !el.closest("p") && el.offsetParent)
      .map(el => el.getBoundingClientRect()).filter(r => r.height < 43.5 || r.width < 43.5).length);
    assert.equal(small, 0, h);
  }
  await p.ctx.close();
});

test("reduced motion: rainbow stops and falls back to gold", async () => {
  const p = await page({ reducedMotion:"reduce" });
  await p.goto(URL0 + "?nosw#custom");
  await p.evaluate(() => { APP.plan.custom = ["Satan"]; APP.refresh(); });
  assert.equal(await p.evaluate(() => getComputedStyle(document.querySelector(".rainbow")).animationName), "none");
  await p.ctx.close();
});

test("font setting: Standard applies everywhere and the switch on the Log tab changes it", async () => {
  const p = await page({}, { "bxp-settings-v1": { font:"std" } });
  for(const h of ["#run","#team","#codex","#log"]){
    await p.goto(URL0 + "?nosw" + h);
    assert.ok(await p.evaluate(() => document.documentElement.classList.contains("std")), h);
    assert.match(await p.evaluate(() => getComputedStyle(document.querySelector("h2")).fontFamily), /Georgia/);
  }
  await p.evaluate(() => { APP.open.acc = true; APP.refresh(); });
  await p.click('[data-act="font"][data-k="pixel"]');
  assert.ok(!(await p.evaluate(() => document.documentElement.classList.contains("std"))));
  assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem("bxp-settings-v1")).font), "pixel");
  await p.ctx.close();
});

test("storage compatibility: live-site team slugs and checks load; broken JSON does not crash", async () => {
  const p = await page({}, { "bxp-tracker-team-v1": ["the-warrior","the-shieldbearer"], "bxp-tracker-v1": { "hemorrhage": true }, "bxp-runs-v1": "{not json" });
  await p.goto(URL0 + "?nosw#team");
  assert.deepEqual(await p.evaluate(() => APP.S.teamNames), ["The Warrior","The Shieldbearer"]);
  await p.click('[data-act="team-swap"]');
  assert.deepEqual(JSON.parse(await p.evaluate(() => localStorage.getItem("bxp-tracker-team-v1"))), ["the-shieldbearer","the-warrior"], "still saved as slugs");
  await p.goto(URL0 + "?nosw#codex/Hemorrhage");
  assert.match(await p.textContent("#screen"), /Collected \(undo\)/);
  assert.deepEqual(p.errors, []);
  await p.ctx.close();
});

test("storage missing: the app still works when localStorage throws", async () => {
  const ctx = await browser.newContext();
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", e => errors.push(String(e)));
  await p.addInitScript(() => { Object.defineProperty(window, "localStorage", { get(){ throw new Error("denied"); } }); });
  await p.goto(URL0 + "?nosw#team");
  await p.click('.tile[data-name="The Warrior"]');
  assert.match(await p.textContent("#screen"), /Warrior/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test("installable: manifest and icons; works offline after the first visit with sprites cached", async () => {
  const m = await (await fetch(ORIGIN + "/manifest.json")).json();
  assert.equal(m.display, "standalone");
  for(const i of m.icons) assert.equal((await fetch(new URL(i.src, ORIGIN + "/"))).status, 200, i.src);
  const ctx = await browser.newContext({ serviceWorkers:"allow" });
  const p = await ctx.newPage();
  await p.goto(URL0 + "#codex");
  await p.evaluate(async () => { await navigator.serviceWorker.ready; });
  await p.waitForFunction(async () => { const k = await caches.keys(); if(!k.length) return false; return (await (await caches.open(k[0])).keys()).length > 150; }, null, { timeout:30000, polling:500 });
  await ctx.setOffline(true);
  await p.reload();
  await p.waitForSelector("#screen .fr");
  const sprites = await p.evaluate(async () => { const c = await caches.open((await caches.keys())[0]); return (await c.keys()).filter(r => r.url.includes("/img/")).length; });
  assert.ok(sprites > 150, "sprites cached: " + sprites);
  assert.match(await p.textContent("#screen"), /Codex/);
  await ctx.close();
});

test("safe areas: viewport-fit=cover and env() padding on the header and nav", async () => {
  const html = await (await fetch(URL0)).text();
  assert.match(html, /viewport-fit=cover/);
  const css = await (await fetch(ORIGIN + "/app.css")).text();
  assert.match(css, /\.top \{[^}]*safe-area-inset-top/);
  assert.match(css, /\.tabs \{[^}]*safe-area-inset-bottom/);
});

test("offline cache: an update removes this site's old caches and leaves other projects' caches alone", async () => {
  const ctx = await browser.newContext({ serviceWorkers:"allow" });
  const p = await ctx.newPage();
  await p.goto(ORIGIN + "/manifest.json");      // same origin, before the worker is installed
  await p.evaluate(async () => { await caches.open("bxp-v1"); await caches.open("another-project-v3"); });
  await p.goto(ORIGIN + "/#codex");
  await p.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout:30000, polling:200 });      // it takes over once the clean-up is done
  const left = await p.evaluate(() => caches.keys());
  assert.ok(left.includes("another-project-v3"), "kept: " + left); assert.ok(!left.includes("bxp-v1"), "removed: " + left);
  await ctx.close();
});
