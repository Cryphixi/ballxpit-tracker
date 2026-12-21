// Phase 2 checks in a real browser: the build order flows and the section 5 edge cases as the player sees them.
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { launch } from "../browser.mjs";
import { serve } from "../serve.mjs";
let srv, browser;
const URL0 = "http://127.0.0.1:8769/draft/index.html?nosw";
before(async () => { srv = await serve(8769); browser = await launch(); });
after(async () => { await browser.close(); srv.close(); });

async function open(hash, store = {}, viewport = { width: 390, height: 844 }){
  const ctx = await browser.newContext({ viewport, hasTouch: viewport.width < 820 });
  const p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(String(e)));
  p.on("dialog", d => d.accept());
  await p.addInitScript(s => { if(sessionStorage.getItem("seeded")) return; for(const [k,v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem("seeded","1"); }, store);
  await p.goto(URL0 + hash);
  await p.waitForSelector("#screen h2");
  p.errors = errors; p.done = async () => { assert.deepEqual(errors, [], "no page errors"); await ctx.close(); };
  return p;
}
const RUN = (balls, extra = {}) => ({ id: 1, start: new Date().toISOString(), chars: ["The Warrior"], balls, pas: [], offered: [], made: [], picks: [], goals: [], pgoals: [], focus: null, ...extra });
const text = p => p.evaluate(() => document.getElementById("screen").innerText);

test("edge 1: first visit starts with The Warrior, and the Team screen has no search box", async () => {
  const p = await open("#team");
  assert.equal(await p.getAttribute('[data-act="team-pick"][data-name="The Warrior"]', "aria-pressed"), "true");
  assert.equal(await p.$$eval("#screen input[type=search]", els => els.length), 0);
  const tiles = await p.$$eval("#hunter-grid .tile", els => els.map(e => ({ n: e.dataset.name, imgs: e.querySelectorAll("img").length })));
  const noBall = await p.evaluate(() => window.GAME_DATA.characters.filter(c => !c.ball || c.ball === "None").map(c => c.name));
  assert.ok(tiles.length >= 16);
  for(const t of tiles) assert.ok(t.imgs >= (noBall.includes(t.n) ? 1 : 2), `${t.n} shows its sprite${noBall.includes(t.n) ? "" : " and starting ball"}`);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("bxp-tracker-team-v1"))), null, "nothing written until the player picks");
  await p.done();
});

test("edge 2: the Team tab opens Team, and the team row on Run and Path links there", async () => {
  const p = await open("#path", { "bxp-tracker-team-v1": ["the-warrior", null] });
  assert.equal(await p.getAttribute('.tabs a[data-tab="team"]', "href"), "#team");
  assert.equal(await p.getAttribute("#screen a.team-row", "href"), "#team");
  await p.click('.tabs a[data-tab="team"]'); await p.waitForFunction(() => /Solo/.test(document.getElementById("screen").innerText));
  assert.match(await text(p), /Solo/);
  await p.done();
});

test("edge 3: a pair the game blocks is disabled with the reason", async () => {
  const p = await open("#team", { "bxp-tracker-team-v1": ["the-shieldbearer", null], "bxp-settings-v1": { teamMode: "duo" } });
  const t = '[data-act="team-pick"][data-name="The Tunneller"]';
  assert.equal(await p.getAttribute(t, "aria-disabled"), "true");
  assert.match(await p.getAttribute(t, "data-why"), /blocks this pair/);
  await p.click(t, { force: true }); // Playwright treats aria-disabled as not clickable; a real tap still lands
  await p.waitForSelector("#toast.show");
  assert.match(await p.textContent("#toast"), /blocks this pair/);
  assert.deepEqual(await p.evaluate(() => JSON.parse(localStorage.getItem("bxp-tracker-team-v1"))), ["the-shieldbearer", null], "not added");
  await p.done();
});

test("Team: Start run opens Run start with both hunters, both starting balls at level 1 and the starter evolution goal", async () => {
  const p = await open("#team", { "bxp-tracker-team-v1": ["the-warrior", "the-shieldbearer"], "bxp-settings-v1": { teamMode: "duo" } });
  await p.click('[data-act="team-start"]');
  await p.waitForFunction(() => location.hash === "#run");
  const run = await p.evaluate(() => JSON.parse(localStorage.getItem("bxp-run-v1")));
  assert.deepEqual(run.chars, ["The Warrior", "The Shieldbearer"]);
  assert.deepEqual(run.balls.map(b => [b.n, b.l]), [["Bleed", 1], ["Iron", 1]]);
  assert.deepEqual(run.pas, []);
  assert.equal(run.goals[0], "Hemorrhage");
  const t = await text(p);
  assert.match(t, /Free starter evolution: Hemorrhage/);
  assert.match(t, /First level-up/);
  await p.done();
});

test("edge 5: DLC off hides DLC hunters and balls, and the header pill links to the switch", async () => {
  const p = await open("#team", { "bxp-settings-v1": { dlc: false } });
  assert.equal(await p.getAttribute("#top-pills a", "href"), "#log/dlc");
  assert.match(await p.textContent("#top-pills a"), /Ballbylon off/);
  assert.equal(await p.$$eval('#hunter-grid .badge.dlc', e => e.length), 0);
  assert.equal(await p.$$eval('[data-name="The Potager"]', e => e.length), 0);
  await p.goto(URL0 + "#codex"); await p.waitForSelector("#screen h2");
  assert.equal(await p.$$eval('#screen .badge.dlc', e => e.length), 0);
  await p.done();
});

test("edge 6: the Fusion Reactor with Burn and Earthquake at level 3 offers no fusion and says why", async () => {
  const p = await open("#reactor", { "bxp-run-v1": RUN([{ n: "Burn", l: 3 }, { n: "Earthquake", l: 3 }, { n: "Poison", l: 2 }], { goals: ["Magma"] }) });
  const t = await text(p);
  assert.match(t, /No fusions right now/);
  assert.match(t, /Burn and Earthquake are at level 3, and together they make Magma, so they can only evolve/);
  assert.match(t, /Poison reaches level 3 next/);
  assert.equal(await p.$$eval('[data-act="rx-fuse"]', e => e.length), 0, "no Fuse button");
  assert.equal(await p.$$eval('[data-act="rx-evolve"][data-name="Magma"]', e => e.length), 1);
  assert.equal(await p.$$eval('[data-act="rx-fission"]', e => e.length), 1, "Fission is always there");
  await p.done();
});

test("rule 8: a Potager team never sees a fusion", async () => {
  const p = await open("#reactor", { "bxp-run-v1": RUN([{ n: "Burn", l: 3 }, { n: "Freeze", l: 3 }], { chars: ["The Potager"] }) });
  assert.equal(await p.$$eval('[data-act="rx-fuse"]', e => e.length), 0);
  assert.match(await text(p), /Potager can't fuse/);
  await p.done();
});

test("edge 7: the route shows a gold note when a step needs a ball an earlier step used up", async () => {
  const p = await open("#route/damage", { "bxp-tracker-team-v1": ["the-makeshift-sisyphus", "the-tunneller"], "bxp-settings-v1": { teamMode: "duo" } });
  const notes = await p.$$eval("#screen .note.gold", e => e.map(x => x.textContent));
  assert.ok(notes.some(n => / uses your \w+, so pick up \w+ again for this step\./.test(n)), notes.join(" | "));
  await p.done();
});

test("edges 8 and 9: Custom dims used-up ingredients, keeps them out of the total, and warns about slots", async () => {
  const p = await open("#custom", { "bxp-tracker-team-v1": ["the-warrior", null] });
  await p.evaluate(() => { const A = window.APP; A.plan.custom = ["Incubus", "Satan"]; A.refresh(); });
  assert.match(await text(p), /Used up making Satan/);
  await p.evaluate(() => { const A = window.APP; A.plan.custom = ["Satan", "Incubus"]; A.refresh(); });
  assert.match(await text(p), /Move before Satan/);
  await p.evaluate(() => { const A = window.APP; A.plan.custom = ["Magma", "Hemorrhage", "Incubus", "Succubus", "Bomb"]; A.refresh(); });
  assert.match(await text(p), /You end with 5 balls but only have 4 slots\. Drop one, or plan for a fusion\./);
  await p.done();
});

test("edge 10: every path tile goes to a working screen", async () => {
  const p = await open("#path", { "bxp-tracker-team-v1": ["the-warrior", null] });
  const hrefs = await p.$$eval("#screen .tiles a.tile", e => e.map(a => a.getAttribute("href")));
  assert.deepEqual(hrefs.sort(), ["#build", "#custom", "#effects", "#element", "#route/damage"].sort());
  for(const h of hrefs){
    await p.goto(URL0 + h); await p.waitForSelector("#screen h2");
    assert.ok((await text(p)).length > 40, h + " renders");
  }
  await p.done();
});

test("edges 11 and 12: Save stays off until every ball has a number, and a duplicate offers Update that run", async () => {
  const ended = new Date(Date.now() - 4 * 60000).toISOString();
  const p = await open("#run", { "bxp-run-v1": RUN([{ n: "Bleed", l: 3 }, { n: "Iron", l: 2 }]),
    "bxp-runs-v1": [{ id: 77, endedAt: ended, hunters: ["The Warrior"], stage: "", result: "cleared", time: "18:42", balls: [{ n: "Bleed", dmg: 100 }], source: "mod" }] });
  await p.evaluate(() => window.APP.startLog("manual"));
  await p.waitForSelector("[data-dmg]");
  const save = '[data-act="lg-save"][data-mode="update"]';
  assert.equal(await p.getAttribute(save, "aria-disabled"), "true", "blank damage blocks saving");
  assert.match(await text(p), /Every ball needs a number to save\. Use 0 if it did nothing\./);
  assert.match(await text(p), /Saving again would count it twice/);
  await p.fill('[data-dmg="0"]', "12k");
  assert.match(await p.textContent("#dm-w0"), /Digits and commas only/);
  await p.fill('[data-dmg="0"]', "48,810");
  await p.fill('[data-dmg="1"]', "0");
  await p.waitForFunction(s => !document.querySelector(s).hasAttribute("aria-disabled"), save);
  await p.click(save);
  await p.waitForFunction(() => /Run saved/.test(document.getElementById("screen").innerText));
  const runs = await p.evaluate(() => JSON.parse(localStorage.getItem("bxp-runs-v1")));
  assert.equal(runs.length, 1, "updated, not added twice");
  assert.equal(runs[0].id, 77);
  assert.deepEqual(runs[0].balls.map(b => b.dmg), [48810, 0]);
  await p.done();
});

test("edge 13: a low-confidence read shows the warn row", async () => {
  const p = await open("#run", { "bxp-run-v1": RUN([{ n: "Bleed", l: 3 }]) });
  await p.evaluate(() => { const A = window.APP; A.startLog("photo"); A.logDraft.entry.balls[0].dmg = "9120"; A.logDraft.entry.balls[0].conf = 0.6; A.refresh(); });
  await p.waitForSelector(".dmg-row.warn");
  assert.match(await p.textContent(".dmg-row.warn"), /Blurry here, check the number/);
  await p.done();
});

test("edge 14: Run, Path and Log all read the same team from state", async () => {
  const p = await open("#path", { "bxp-tracker-team-v1": ["the-tactician", "the-carouser"], "bxp-settings-v1": { teamMode: "duo" } });
  for(const h of ["#path", "#effects", "#custom", "#run"]){
    await p.goto(URL0 + h); await p.waitForSelector("#screen h2");
    const names = await p.textContent("#screen .team-row .names");
    assert.match(names, /Tactician \+ Carouser/, h);
  }
  await p.done();
});

test("edge 16: the Log tab says pairing works on the same PC as the game", async () => {
  const p = await open("#log/mod");
  assert.match(await text(p), /Pairing from this page works in a browser on the same PC as the game/);
  assert.match(await text(p), /On a phone, open the address the mod shows/, "and the phone has its own way in");
  await p.done();
});

test("edge 17: logged runs blend into coach power, shown as from N runs", async () => {
  const p = await open("#route/damage", { "bxp-tracker-team-v1": ["the-makeshift-sisyphus", "the-tunneller"], "bxp-settings-v1": { teamMode: "duo" },
    "bxp-learned-v1": { "Nuclear Bomb": { runs: 1, avgShare: 0.6 }, "Magma": { runs: 1, avgShare: 0.2 }, "Freeze": { runs: 1, avgShare: 0.2 } } });
  const r = await p.evaluate(() => ({ guess: window.COACH.power("Nuclear Bomb"), blended: window.APP.powerOf("Nuclear Bomb"), info: window.APP.powerInfo("Nuclear Bomb") }));
  assert.ok(r.blended > r.guess, "a ball that hit harder than your average moves up");
  assert.ok(r.blended < r.guess * 2, "but one run moves it only a quarter of the way");
  assert.equal(r.info.runs, 1);
  if(/Nuclear Bomb/.test(await text(p))) assert.match(await text(p), /from 1 run/);
  await p.done();
});

test("Phase 3: the Run screen ranks offers with the planner and warns that Bomb needs Iron again", async () => {
  const p = await open("#run", { "bxp-run-v1": RUN([{ n: "Bleed", l: 3 }, { n: "Iron", l: 3 }, { n: "Burn", l: 1 }, { n: "Wind", l: 1 }],
    { chars: ["The Warrior", "The Shieldbearer"], goals: ["Hemorrhage", "Bomb"], offered: ["Burn", "Wind", "Bleed"] }) });
  const t = await text(p);
  assert.match(t, /Hemorrhage uses your Iron, so Bomb needs Iron again\./);
  assert.match(t, /Then: /, "each pick shows the rest of its plan");
  assert.match(t, /Looks 4 level-ups ahead/);
  const takes = await p.$$eval('[data-act="take"]', e => e.map(b => b.dataset.name));
  assert.ok(!takes.includes("Bleed"), "Bleed is max level, so it isn't offered as a pick");
  assert.equal(takes[0], "Burn");
  await p.done();
});
