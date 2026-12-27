// Phase 4: the site against the mock mod (tools/mock-mod), which speaks the mod's protocol and replays a
// recorded run. Pairing, live run, end-of-run to the Check step, duplicates, the phone copy and shared history.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch } from "../browser.mjs";
import { serve } from "../serve.mjs";
import { createMock } from "../mock-mod/server.mjs";

const SITE = 8771, MOCK = 47990;
let srv, browser, mock;
before(async () => { srv = await serve(SITE); browser = await launch(); });
after(async () => { if(mock) await mock.close(); await browser.close(); srv.close(); });

async function freshMock(rec = "solo-warrior"){
  if(mock) await mock.close();
  mock = createMock({ port: MOCK, rec, autoplay: false, log: () => {} });
  await mock.listen();
}
const ctl = async (what) => (await fetch(`http://127.0.0.1:${MOCK}/__mock/${what}`, { method: what === "code" || what === "history" ? "GET" : "POST" })).json();

async function open(url, store, viewport){
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 820 });
  const p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(String(e)));
  p.on("dialog", d => d.accept());
  await p.addInitScript(s => { if(sessionStorage.getItem("seeded")) return; for(const [k, v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem("seeded", "1"); }, store);
  await p.goto(url);
  await p.waitForSelector("#screen h2");
  p.errors = errors; p.done = async () => { assert.deepEqual(errors, [], "no page errors"); await ctx.close(); };
  return p;
}
const poll = async (fn, ms = 6000) => { const t = Date.now(); while(Date.now() - t < ms){ if(await fn()) return; await new Promise(r => setTimeout(r, 100)); } throw new Error("timed out waiting: " + fn); };
const historyCount = async () => (await ctl("history")).runs.length;
const text = p => p.evaluate(() => document.getElementById("screen").innerText);
const until = (p, re, ms = 6000) => p.waitForFunction(r => new RegExp(r).test(document.getElementById("screen").innerText), re.source, { timeout: ms });
const settings = { "bxp-settings-v1": { font: "pixel", dlc: false, mod: { paired: false, token: null, port: MOCK } }, "bxp-tracker-team-v1": ["the-warrior", null] };

async function pair(p){
  await p.click('[data-act="mod-find"]');
  await p.waitForSelector("#mod-code");
  assert.match(await text(p), /top right of the game/);
  await p.fill("#mod-code", "000000");
  const code = (await ctl("code")).code;
  if(code === "000000") throw new Error("unlucky code; rerun");
  await p.click('[data-act="mod-pair"]');
  await until(p, /doesn't match/);
  assert.equal(await p.evaluate(() => document.activeElement.id), "mod-code", "the code box is ready to type again");
  await p.fill("#mod-code", code.slice(0, 3) + " " + code.slice(3));
  await p.press("#mod-code", "Enter");      // Enter, with the focus still in the box (found in the real game)
  await until(p, /Connected to the mod/);
  await p.waitForFunction(() => APP.MOD.live);     // the live stream is open
}

for(const [label, viewport] of [["desktop", { width: 1280, height: 800 }], ["phone", { width: 390, height: 844 }]]){
  test(`${label}: pair, follow a run live, then send its end-of-run stats to the Check step`, async () => {
    await freshMock();
    const p = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, settings, viewport);
    assert.match(await text(p), /Not connected/);
    await pair(p);
    assert.equal(await p.$$eval("#top-pills .pill.ok", els => els.length), 1, "the header shows the Mod pill");
    // the game reports DLC ownership, so the switch follows it
    assert.equal(await p.evaluate(() => APP.S.settings.dlc), true);
    assert.match(await text(p), /owned \(from Steam\)/);
    assert.ok(await p.$("svg.qr") || !(await p.evaluate(() => APP.MOD.info.lan.length)), "QR for the phone address when the PC has one");

    // live run
    await p.evaluate(() => { location.hash = "#run"; });
    await ctl("step");
    await until(p, /Mod connected/);
    await ctl("step");                 // level-up offer: Iron, Burn, Breastplate
    await p.waitForFunction(() => APP.S.run && APP.S.run.offered.join() === "Iron,Burn,Breastplate");
    const t1 = await text(p);
    assert.match(t1, /Iron/); assert.match(t1, /Burn/);
    for(let i = 0; i < 5; i++) await ctl("step");   // through the Fusion Reactor screen to the evolution
    await p.waitForFunction(() => APP.S.run.balls.some(b => b.n === "Hemorrhage"));
    await p.evaluate(() => { location.hash = "#run"; });
    await until(p, /Balls\s*\d+\s*\/\s*5/);        // the game's 5 slots, not the default 4
    const run = await p.evaluate(() => APP.S.run);
    assert.deepEqual(run.chars, ["The Warrior"]);
    assert.ok(run.made.includes("Hemorrhage"), "the evolution the game made counts as made");
    assert.equal(run.stage, "The BONExYARD");

    // end of the run
    await ctl("end");
    await p.waitForFunction(() => APP.MOD.lastEnd);
    await p.evaluate(() => { location.hash = "#log"; });
    await p.waitForSelector('[data-act="log-src"][data-src="mod"]');
    await p.click('[data-act="log-src"][data-src="mod"]');
    await until(p, /From the mod/);
    assert.equal(await p.inputValue('[data-dmg="0"]'), "98123");
    await until(p, /Baby balls did 41,234 damage/);
    await until(p, /Before merging: Bleed 41,205, Iron 13,162/);
    assert.equal(await p.inputValue("#lg-stage"), "The BONExYARD");
    assert.equal(await p.inputValue("#lg-result"), "cleared");
    assert.equal(await p.inputValue("#lg-time"), "21:40");
    // the player changes a number; the Check step says the game wins
    await p.fill('[data-dmg="0"]', "5");
    assert.match(await text(p), /the game's number still wins/);
    await p.click('[data-act="lg-save"][data-mode="new"]');
    await until(p, /Run saved/);
    await poll(async () => await historyCount() === 1);

    // the same game run again: offered as an update, with the game's numbers
    await p.evaluate(() => { location.hash = "#log"; });
    await p.waitForSelector('[data-act="log-src"][data-src="mod"]');
    await p.click('[data-act="log-src"][data-src="mod"]');
    await until(p, /Update that run|From the mod/);
    assert.equal(await p.inputValue('[data-dmg="0"]'), "98123", "the game's number is back");
    const dupOrSame = await p.$$eval('[data-act="lg-save"]', els => els.map(e => e.textContent));
    assert.ok(dupOrSame.some(t => /Update that run|Save run/.test(t)));
    await p.click('[data-act="lg-save"]');
    await until(p, /Updated your earlier log/);
    assert.equal(await p.evaluate(() => APP.S.runs.length), 1, "still one run, not two");
    assert.equal(await p.evaluate(() => APP.S.runs[0].balls[0].dmg), 98123);
    await p.done();
  });
}

test("a run planned on the site is adopted by the mod, and the game's balls replace typed ones", async () => {
  await freshMock();
  const store = Object.assign({}, settings, { "bxp-run-v1": { id: 42, start: new Date().toISOString(), chars: ["The Warrior"], balls: [{ n: "Bleed", l: 2 }, { n: "Burn", l: 1 }], pas: [], offered: [], made: [], picks: [], goals: ["Hemorrhage"], pgoals: [], focus: null } });
  const p = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, store, { width: 390, height: 844 });
  await pair(p);
  await ctl("step");
  await p.waitForFunction(() => APP.S.run.modRunId);
  const run = await p.evaluate(() => APP.S.run);
  assert.equal(run.id, 42, "same run kept");
  assert.deepEqual(run.goals, ["Hemorrhage"], "its goal kept");
  assert.deepEqual(run.balls, [{ n: "Bleed", l: 1 }], "the game's balls win");
  await p.done();
});

test("phone copy served by the mod: pairs on its own address and sees history logged on the PC", async () => {
  await freshMock();
  // the PC logs a run
  const pc = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, settings, { width: 1280, height: 800 });
  await pair(pc);
  await ctl("end");
  await pc.waitForFunction(() => APP.MOD.lastEnd);
  await pc.evaluate(() => { location.hash = "#log/run"; });
  await pc.evaluate(() => APP.startLog("mod", APP.MOD.lastRunEntry()));
  await until(pc, /From the mod/);
  await pc.click('[data-act="lg-save"]');
  await until(pc, /Run saved/);
  await poll(async () => await historyCount() === 1);

  // the phone opens the mod's own copy of the site (same address as the mod)
  // (a real phone opens it at the PC's network address; here it's 127.0.0.1, so the port tells the page)
  const phone = await open(`http://127.0.0.1:${MOCK}/draft/index.html?nosw#log/mod`, { "bxp-tracker-team-v1": ["the-warrior", null], "bxp-settings-v1": { mod: { port: MOCK } } }, { width: 390, height: 844 });
  await phone.waitForFunction(() => APP.MOD.sameOrigin === true);
  await pair(phone);
  assert.match(await text(phone), /mod's own copy/);
  await phone.waitForFunction(() => APP.S.runs.length === 1);
  const r = await phone.evaluate(() => APP.S.runs[0]);
  assert.equal(r.source, "mod"); assert.equal(r.balls[0].n, "Hemorrhage");
  assert.ok(await phone.evaluate(() => APP.S.learned.Hemorrhage && APP.S.learned.Hemorrhage.runs === 1), "the phone's coach learned from it");

  // deleting on the phone removes it on the PC too
  await phone.evaluate(id => { location.hash = "#log/run/" + id; }, String(r.id));
  await phone.evaluate(id => { APP.ACT["run-del"]({ dataset: { id } }); }, String(r.id));
  await poll(async () => await historyCount() === 0);
  await pc.evaluate(() => APP.MOD.syncHistory());
  await pc.waitForFunction(() => APP.S.runs.length === 0);
  await phone.done(); await pc.done();
});

test("not connected: a clear message when no mod answers, and a stale token asks to pair again", async () => {
  if(mock){ await mock.close(); mock = null; }
  const p = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, settings, { width: 390, height: 844 });
  await p.click('[data-act="mod-find"]');
  await until(p, /No mod answered at 127\.0\.0\.1:47990/);
  await p.done();
  await freshMock();
  const q = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, { "bxp-settings-v1": { mod: { paired: true, token: "stale", port: MOCK } } }, { width: 390, height: 844 });
  await until(q, /no longer knows this browser/);
  assert.equal(await q.evaluate(() => APP.S.settings.mod.token), null);
  await q.done();
});

test("a run saved or deleted while a history sync is in flight is not lost", async () => {
  await freshMock();
  const p = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, { "bxp-settings-v1": { mod: { port: MOCK } }, "bxp-tracker-team-v1": ["the-warrior", null] }, { width: 1280, height: 800 });
  await pair(p);
  const run = (id, dmg) => ({ id, endedAt: new Date(id).toISOString(), hunters: ["The Warrior"], stage: "The BONExYARD", result: "loss", time: "5:00", balls: [{ n: "Bleed", dmg: String(dmg) }], pas: [], made: [], source: "typed" });
  await p.evaluate(r => APP.saveLogEntry(r, "new"), run(1766000000000, 10));
  await poll(async () => await historyCount() === 1);
  // hold the next sync's answer until after the player has saved one run and deleted another
  let release; const held = new Promise(r => release = r); let sent = false, first = true;
  await p.route("**/history", async route => { if(first && route.request().method() === "POST"){ first = false; const res = await route.fetch(); sent = true; await held; return route.fulfill({ response: res }); } return route.continue(); });
  await p.evaluate(() => { APP.MOD.syncHistory(); });
  await poll(async () => sent);
  await p.evaluate(r => { APP.saveLogEntry(r, "new"); APP.S.runs = APP.S.runs.filter(x => x.id !== 1766000000000); APP.MOD.noteDeleted(1766000000000); }, run(1766000100000, 20));
  release();
  await poll(async () => { const h = (await ctl("history")).runs; return h.length === 1 && h[0].id === 1766000100000; });
  await p.waitForFunction(() => APP.S.runs.length === 1 && APP.S.runs[0].id === 1766000100000, null, { timeout: 5000 });
});

test("a history sync that fails is tried again by itself", async () => {
  await freshMock();
  const p = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, { "bxp-settings-v1": { mod: { port: MOCK } }, "bxp-tracker-team-v1": ["the-warrior", null] }, { width: 1280, height: 800 });
  await pair(p);
  await p.waitForFunction(() => APP.MOD.shared === 0);
  let failed = 0; await p.route("**/history", route => failed < 1 && route.request().method() === "POST" ? (failed++, route.abort()) : route.continue());
  await p.evaluate(() => APP.saveLogEntry({ id: 1766000000000, endedAt: "2025-12-17T19:33:20Z", hunters: ["The Warrior"], stage: "The BONExYARD", result: "loss", time: "5:00", balls: [{ n: "Bleed", dmg: "10" }], pas: [], made: [], source: "typed" }, "new"));
  await poll(async () => await historyCount() === 1, 8000);
  assert.equal(failed, 1);
  await p.done();
});

test("a run saved while the connection is down reaches the mod when it comes back", async () => {
  await freshMock();
  const p = await open(`http://127.0.0.1:${SITE}/draft/index.html?nosw#log/mod`, { "bxp-settings-v1": { mod: { port: MOCK } }, "bxp-tracker-team-v1": ["the-warrior", null] }, { width: 1280, height: 800 });
  await pair(p);
  await p.waitForFunction(() => APP.MOD.shared === 0);
  await mock.close();
  await p.waitForFunction(() => APP.MOD.status === "off");
  await p.evaluate(() => APP.saveLogEntry({ id: 1766000000000, endedAt: "2025-12-17T19:33:20Z", hunters: ["The Warrior"], stage: "The BONExYARD", result: "loss", time: "5:00", balls: [{ n: "Bleed", dmg: "10" }], pas: [], made: [], source: "typed" }, "new"));
  await mock.listen();
  await poll(async () => await historyCount() === 1, 14000);
  await p.done();
});
