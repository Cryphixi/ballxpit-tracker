// Game rules (handoff section 4) and edge cases (section 5) against the real game data. No browser.
// node --test tests/rules.test.mjs
import test from "node:test";
import fs from "node:fs";
import assert from "node:assert/strict";
import { loadRules } from "./load.mjs";

const { D, C, R } = loadRules();
const CHAR = Object.fromEntries(D.characters.map(c => [c.name, c]));
const noDLC = x => !(x && x.dlc === "ballbylon");
// objects from the VM have another realm's prototypes: compare as plain JSON
const J = x => x === undefined ? x : JSON.parse(JSON.stringify(x));
const same = (a, b, m) => assert.deepEqual(J(a), J(b), m);
const ball = (n, l = 1, extra = {}) => ({ n, l, ...extra });

/* ------------------------------------------------------------ section 4: game rules */
test("rule 7: ball and passive slots come from the team", () => {
  same(R.slotLimits(["The Warrior"]), { b: 4, p: 4 });
  same(R.slotLimits(["The Warrior", "The Shieldbearer"]), { b: 4, p: 4 });
  same(R.slotLimits(["The Ballbearer"]), { b: 8, p: 0 }, "Ballbearer doubles balls and has no passives");
  assert.equal(R.slotLimits(["The Hoary Hoarder"]).b, 2, "Hoary Hoarder has 2 ball slots");
  assert.equal(R.slotLimits(["The Hoary Hoarder"]).p, 6, "its other equipment slots become passive slots");
});

test("rule 8: The Potager can't fuse", () => {
  assert.equal(R.canFuse(["The Warrior"]), true);
  assert.equal(R.canFuse(["The Potager"]), false);
  const st = { balls: [ball("Burn", 3), ball("Freeze", 3)] };
  same(R.legalFusions(st, ["The Potager"]), []);
  assert.match(R.fusionEmptyReason(st, ["The Potager"]).reason, /Potager can't fuse/);
});

test("rules 2 to 4: fusion only for two different unfused level-3 balls with no recipe together", () => {
  // Burn + Earthquake make Magma, so they can only evolve
  assert.ok(R.recipeFor("Burn", "Earthquake"), "Burn + Earthquake has a recipe in the data");
  same(R.legalFusions({ balls: [ball("Burn", 3), ball("Earthquake", 3)] }, ["The Warrior"]), []);
  // find a real pair of base balls with no recipe, from the data, so the test can't drift
  const bases = D.baseBalls.filter(noDLC).map(b => b.name);
  let pair = null;
  for (const a of bases) { for (const b of bases) { if (a < b && !R.sharesTwoBallRecipe(a, b)) { pair = [a, b]; break; } } if (pair) break; }
  assert.ok(pair, "some base pair has no recipe");
  same(R.legalFusions({ balls: [ball(pair[0], 3), ball(pair[1], 3)] }, ["The Warrior"]).map(p => p.slice().sort()), [pair.slice().sort()]);
  // level 2 can't fuse
  same(R.legalFusions({ balls: [ball(pair[0], 3), ball(pair[1], 2)] }, ["The Warrior"]), []);
  // a fused ball is final
  same(R.legalFusions({ balls: [ball(pair[0], 3), ball(`${pair[1]} x Bleed`, 3, { fused: true, parts: [pair[1], "Bleed"] })] }, ["The Warrior"]), []);
  // every pair the reactor offers really has no recipe, across every two-ball state of base balls at level 3
  const st = { balls: bases.slice(0, 8).map(n => ball(n, 3)) };
  for (const [a, b] of R.legalFusions(st, ["The Warrior"])) assert.equal(R.recipeFor(a, b), undefined, `${a} x ${b} has a recipe`);
});

test("rules 2 and 5: evolution needs every ingredient at level 3", () => {
  const evos = st => R.legalEvolutions(st).map(e => e.name);
  assert.ok(!evos({ balls: [ball("Bleed", 3), ball("Iron", 2)], pas: [] }).includes("Hemorrhage"));
  assert.ok(evos({ balls: [ball("Bleed", 3), ball("Iron", 3)], pas: [] }).includes("Hemorrhage"));
  assert.ok(evos({ balls: [ball("Bleed", 3), ball("Flesh", 3)], pas: [] }).includes("Hemorrhage"), "either option in a slot works");
  assert.ok(!evos({ balls: [ball("Bleed", 3), ball("Iron", 3), ball("Hemorrhage", 1)], pas: [] }).includes("Hemorrhage"), "already made");
});

test("rule 6: the Fusion Reactor always offers Fission", () => {
  const run = { chars: ["The Warrior"], balls: [ball("Bleed", 1)], pas: [], goals: [] };
  const o = C.reactorOptions(run, [], null, run.chars, { on: () => true });
  assert.equal(o.best.kind, "fission", "nothing at level 3, so Fission is the pick");
});

/* ------------------------------------------------------------ section 5: edge cases */
test("edge 1: The Warrior is the default hunter and starts with Bleed", () => {
  assert.equal(CHAR["The Warrior"].ball, "Bleed");
  assert.match(CHAR["The Warrior"].ability, /default character/i);
  assert.ok(!CHAR["The Knight"], "no hunter called the knight");
});

test("edge 3: blocked pairs come from cannotPair, with a reason", () => {
  assert.match(R.pairBlock("The Shieldbearer", "The Tunneller"), /blocks this pair/);
  assert.match(R.pairBlock("The Tunneller", "The Shieldbearer"), /blocks this pair/, "either order");
  assert.ok(R.pairBlock("The Warrior", "The False Messiah"));
  assert.equal(R.pairBlock("The Warrior", "The Shieldbearer"), null);
  assert.equal(R.pairBlock("The Warrior", null), null, "solo is never blocked");
  assert.ok(R.pairBlock("The Warrior", "The Warrior"));
  // every cannotPair entry in the data is blocked
  for (const c of D.characters) for (const o of c.cannotPair || []) assert.ok(R.pairBlock(c.name, o), `${c.name} + ${o}`);
});

test("edge 5: DLC off hides DLC recipes from the rules", () => {
  const dlcEvo = D.evolvedBalls.find(e => e.dlc === "ballbylon" && e.slots.length === 2);
  assert.ok(dlcEvo, "data has a DLC evolution");
  const [a, b] = [dlcEvo.slots[0][0], dlcEvo.slots[1][0]];
  assert.ok(R.recipeFor(a, b));
  const off = R.recipeFor(a, b, noDLC);
  assert.ok(!off || off.dlc !== "ballbylon", "no DLC recipe when DLC is off");
});

test("edge 6: Burn and Earthquake at level 3 give no fusions, with the reason and the next ball", () => {
  const st = { balls: [ball("Burn", 3), ball("Earthquake", 3), ball("Poison", 2)] };
  same(R.legalFusions(st, ["The Warrior"]), []);
  const why = R.fusionEmptyReason(st, ["The Warrior"]);
  assert.match(why.reason, /Burn and Earthquake/);
  assert.match(why.reason, /make Magma/);
  assert.match(why.reason, /can only evolve/);
  assert.equal(why.next, "Poison");
  assert.match(why.nextTxt, /Poison reaches level 3 next/);
  // the reactor screen's options agree
  const run = { chars: ["The Warrior"], balls: st.balls, pas: [], goals: ["Magma"] };
  const o = C.reactorOptions(run, run.goals, null, run.chars, { on: () => true });
  const legal = new Set(R.legalFusions(run, run.chars).map(p => p.slice().sort().join("|")));
  assert.equal(o.fuse.filter(f => legal.has(f.parts.slice().sort().join("|"))).length, 0);
  assert.ok(o.evolve.some(e => e.name === "Magma"), "Magma is offered as an evolution");
});

test("edge 7: a later route step that needs a ball an earlier step used up gets a note", () => {
  const notes = R.routeReuseNotes(["Magma", "Nuclear Bomb"], ["The Warrior"]);
  assert.equal(notes[0].length, 0);
  const burn = notes[1].find(n => n.ball === "Burn");
  assert.ok(burn, "Nuclear Bomb needs Burn via Bomb, Magma used it");
  assert.equal(burn.text, "Magma uses your Burn, so pick up Burn again for this step.");
  // Hemorrhage then Bomb: Bomb needs Iron again
  const n2 = R.routeReuseNotes(["Hemorrhage", "Bomb"], ["The Warrior", "The Shieldbearer"]);
  assert.ok(n2[1].some(n => n.ball === "Iron" && n.by === "Hemorrhage"));
});

test("edge 8: a path with a ball and its own ingredient doesn't double count", () => {
  const p = R.analyzePath(["Incubus", "Satan"], ["The Warrior"]);
  assert.equal(p.steps[0].usedBy, "Satan", "Incubus is used up making Satan");
  assert.equal(p.total, p.steps[1].power, "only Satan counts");
  assert.equal(p.endBalls, 1, "one slot, not two");
  const q = R.analyzePath(["Satan", "Incubus"], ["The Warrior"]);
  assert.equal(q.steps[1].outOfOrder, "Satan", "Incubus after Satan: move before Satan");
  assert.equal(q.total, q.steps[0].power);
});

test("edge 9: ending with more balls than slots warns, with the exact wording", () => {
  const picks = ["Magma", "Hemorrhage", "Incubus", "Succubus", "Bomb"];
  const p = R.analyzePath(picks, ["The Warrior"]);
  assert.equal(p.endBalls, 5);
  assert.ok(p.warnings.includes("You end with 5 balls but only have 4 slots. Drop one, or plan for a fusion."));
  same(R.analyzePath(picks.slice(0, 4), ["The Warrior"]).warnings, []);
  assert.ok(R.analyzePath(picks, ["The Ballbearer"]).warnings.length === 0, "Ballbearer has 8 ball slots");
  assert.ok(R.analyzePath(picks.slice(0, 3), ["The Hoary Hoarder"]).warnings[0].startsWith("You end with 3 balls but only have 2 slots"));
});

test("edge 11: damage accepts digits and commas only, 0 allowed, and blanks block saving", () => {
  assert.equal(R.parseDamage("48,810"), 48810);
  assert.equal(R.parseDamage("0"), 0);
  assert.equal(R.parseDamage("9120"), 9120);
  for (const bad of ["", "  ", "12k", "1.5", "-3", "abc", ",100", "1,,0"]) assert.equal(R.parseDamage(bad), null, JSON.stringify(bad));
  const entry = { hunters: ["The Warrior"], balls: [{ n: "Bleed", dmg: "100" }, { n: "Iron", dmg: "" }] };
  const v = R.validateLog(entry);
  assert.equal(v.ok, false);
  assert.ok(v.problems.includes("Every ball needs a number to save. Use 0 if it did nothing."));
  entry.balls[1].dmg = "0";
  assert.equal(R.validateLog(entry).ok, true);
});

test("edge 12: the same run logged twice is found by hunters, stage and end time", () => {
  const t = Date.parse("2026-12-19T18:42:00Z");
  const runs = [{ id: 1, hunters: ["The Warrior", "The Shieldbearer"], stage: "The BONExYARD", endedAt: new Date(t).toISOString(), source: "mod" }];
  const e = { id: 2, hunters: ["The Shieldbearer", "The Warrior"], stage: "The BONExYARD", endedAt: new Date(t + 5 * 60000).toISOString() };
  assert.equal(R.findDuplicate(e, runs).id, 1, "hunter order doesn't matter");
  assert.equal(R.findDuplicate({ ...e, stage: "The FROZENxNORTH" }, runs), null, "different stage");
  assert.equal(R.findDuplicate({ ...e, endedAt: new Date(t + 40 * 60000).toISOString() }, runs), null, "far apart in time");
  assert.equal(R.findDuplicate({ ...e, hunters: ["The Warrior"] }, runs), null, "different team");
  assert.equal(R.findDuplicate({ ...e, id: 1 }, runs), null, "editing a run isn't a duplicate of itself");
  // old saved format used chars and end
  assert.equal(R.findDuplicate(e, [{ id: 9, chars: ["The Warrior", "The Shieldbearer"], stage: "The BONExYARD", end: t }]).id, 9);
});

test("edge 13: a photo read under 0.8 confidence needs a check", () => {
  assert.equal(R.needsCheck(0.79), true);
  assert.equal(R.needsCheck(0.8), false);
  assert.equal(R.needsCheck(null), false, "typed numbers are never flagged");
});

test("edge 15: when the mod and manual entry disagree, the game wins", () => {
  const manual = { balls: [ball("Bleed", 2)], pas: [], chars: ["The Warrior"], picks: [{ took: "Bleed" }] };
  const mod = { balls: [ball("Bleed", 3), ball("Iron", 1)], pas: [ball("Magic Staff", 1)] };
  const m = R.mergeModState(manual, mod);
  same(m.balls, mod.balls);
  same(m.pas, mod.pas);
  same(m.picks, manual.picks, "manual-only fields stay");
  assert.equal(R.mergeModState(manual, null), manual, "no mod, manual stands");
});

test("edge 17: one run moves the coach a little, more runs move it more", () => {
  assert.equal(R.learnWeight(0), 0);
  assert.equal(R.learnWeight(1), 0.25);
  assert.equal(R.learnWeight(3), 0.5);
  assert.ok(R.learnWeight(30) > 0.9);
  same(R.blendPower(400, null), { power: 400, w: 0, runs: 0 });
  assert.equal(R.blendPower(400, { runs: 1, power: 800 }).power, 500);
  assert.equal(R.blendPower(400, { runs: 3, power: 800 }).power, 600);
});

/* ------------------------------------------------------------ Team Builder scoring (ported from the live site) */
test("team score: starter evolution +50, duplicate starter -15", () => {
  const w = CHAR["The Warrior"], s = CHAR["The Shieldbearer"];
  const sc = R.scorePartner(w, s);
  assert.ok(sc.evos.some(e => e.name === "Hemorrhage"), "Bleed + Iron is Hemorrhage");
  assert.ok(sc.ballScore >= 50);
  const twin = D.characters.find(c => c !== w && c.ball === w.ball);
  if (twin) assert.ok(R.scorePartner(w, twin).ballReasons[0].startsWith("Duplicate starter"));
});

test("never suggests dropping a ball: no rule text tells the player to drop a ball mid-run", () => {
  const texts = [
    R.fusionEmptyReason({ balls: [ball("Burn", 3), ball("Earthquake", 3)] }, ["The Warrior"]).reason,
    ...R.routeReuseNotes(["Magma", "Nuclear Bomb"], ["The Warrior"]).flat().map(n => n.text),
  ];
  for (const t of texts) assert.doesNotMatch(t, /drop (a|the|your) ball/i, t);
});

/* ------------------------------------------------------------ Phase 4: what the mod sends */
test("mod names: the game's spelling is matched loosely, unknown names are kept and listed", () => {
  assert.equal(R.matchName("hunter", "Warrior"), "The Warrior", "no leading The");
  assert.equal(R.matchName("hunter", "the  WARRIOR"), "The Warrior");
  assert.equal(R.matchName("stage", "BONE x YARD"), "The BONExYARD");
  assert.equal(R.matchName("ball", "Vertical Laser"), "Laser (Vertical)", "word order and brackets");
  assert.equal(R.matchName("passive", "Deadeyes Amulet"), "Deadeye's Amulet");
  assert.equal(R.matchName("ball", "Not A Ball"), null, "never guessed");
  const r = R.fromModRun({ hunters: ["Warrior"], stage: "Mystery Stage", balls: [{ name: "Bleed", level: 3, parts: [] }, { name: "Mysterious", level: 1 }],
    passives: [{ name: "Dynamite", level: 2 }], screen: "kNormal", offers: [{ name: "Iron", kind: "ball" }, { name: "Made Up Charm", kind: "passive" }, { name: "Egg", kind: "other" }] });
  same(r.chars, ["The Warrior"]);
  same(r.balls, [{ n: "Bleed", l: 3 }, { n: "Mysterious", l: 1 }]);
  same(r.pas, [{ n: "Dynamite", l: 2 }]);
  assert.equal(r.stage, "Mystery Stage");
  same(r.offered, ["Iron", "Made Up Charm"], "pets and other choices are left out");
  same(r.unknown, ["Mysterious", "Mystery Stage", "Made Up Charm"]);
});

test("mod: a fused ball keeps its parts, and reactor screens don't count as offers", () => {
  const r = R.fromModRun({ hunters: ["The Warrior"], balls: [{ name: "Bleed", level: 3, parts: ["Wind"] }, { name: "Burn", level: 2, parts: ["Burn", "Iron"] }], screen: "kFuser", offers: [{ name: "Iron", kind: "ball" }] });
  same(r.balls[0], { n: "Bleed x Wind", l: 3, fused: true, parts: ["Bleed", "Wind"] });
  same(r.balls[1].parts, ["Burn", "Iron"], "a part repeating the ball's own name isn't doubled");
  same(r.offered, []);
});

test("mod: the picks that open a run count as offers, and names as the game writes them match (seen in game)", () => {
  const r = R.fromModRun({ hunters: ["The Warrior"], stage: "THE BONE{[x]}YARD", screen: "kBonusBall", balls: [{ name: "Bleed", level: 3, parts: [] }],
    offers: [{ name: "Poison", kind: "ball" }, { name: "Turret", kind: "passive" }, { name: "Gold", kind: "other" }] });
  assert.equal(r.stage, "The BONExYARD");
  same(r.offered, ["Poison", "Turret"]);
  same(R.fromModRun({ hunters: ["The Warrior"], screen: "kBonusPassive", balls: [], offers: [{ name: "Slingshot", kind: "passive" }] }).offered, ["Slingshot"]);
});

test("mod: balls used up by a merge are listed under the ball they became", () => {
  // the results screen of a real Duo run (Dec 2026); its ids weren't recorded, so these are made up
  const end = { runId: "duo-1", endedAt: "2026-12-26T02:59:11Z", time: 1476.9, hunters: ["The Warrior", "The Itchy Finger"], stage: "THE BONExYARD",
    balls: [{ id: 9, name: "Hemorrhage", level: 3, damage: 80136 }, { id: 6, name: "Sun", level: 3, damage: 534449 }, { id: 8, name: "Earthquake", parts: ["Brood Mother"], level: 3, damage: 81474 }],
    merged: [{ id: 1, into: 9, name: "Bleed", damage: 41205 }, { id: 7, into: 9, name: "Iron", damage: 13162 }, { id: 2, into: 6, name: "Burn", damage: 7616 }, { id: 3, into: 6, name: "Light", damage: 6548 },
      { id: 4, into: 8, name: "Earthquake", damage: 21166 }, { id: 5, into: 8, name: "Brood Mother", damage: 9218 }] };
  const e = R.fromModEnd(end), fused = "Earthquake x Brood Mother";
  assert.equal(e.time, "24:36");
  same(e.merged.map(m => [m.n, m.dmg, m.into]), [["Bleed", 41205, "Hemorrhage"], ["Iron", 13162, "Hemorrhage"], ["Burn", 7616, "Sun"], ["Light", 6548, "Sun"], ["Earthquake", 21166, fused], ["Brood Mother", 9218, fused]]);
  same(e.balls.map(b => b.dmg), ["80136", "534449", "81474"], "a ball keeps the game's own number");
  // evolved twice: the first ingredients belong to the ball held at the end
  const twice = R.fromModEnd({ ...end, balls: [{ id: 9, name: "Black Hole", level: 1, damage: 5 }], merged: [{ id: 1, into: 6, name: "Burn", damage: 1 }, { id: 6, into: 9, name: "Sun", damage: 2 }] });
  same(twice.merged.map(m => m.into), ["Black Hole", "Black Hole"]);
  // never guess: repeated ids, a missing parent or a loop leave the ball unlinked
  same(R.fromModEnd({ ...end, balls: end.balls.map(b => ({ ...b, id: 0 })) }).merged.map(m => m.into), Array(6).fill(null));
  same(R.fromModEnd({ ...end, merged: [{ id: 1, into: 77, name: "Bleed", damage: 1 }, { id: 2, into: 3, name: "Burn", damage: 1 }, { id: 3, into: 2, name: "Light", damage: 1 }] }).merged.map(m => m.into), [null, null, null]);
  assert.ok(!("merged" in R.fromModEnd({ ...end, merged: undefined })), "older mod versions still work");
});

test("mod: a real run with a ball evolved twice and an evolved ball fused, against its results screen", () => {
  // recorded from the mod, unedited (Duo, 26 Dec 2026); the numbers below were read off the Game Over screen
  const e = R.fromModEnd(JSON.parse(fs.readFileSync(new URL("./real-run-duo-loss.json", import.meta.url), "utf8")));
  same([e.result, e.time, e.stage, e.baby, e.unknown], ["loss", "16:12", "The BONExYARD", "275262", []]);
  same(e.hunters, ["The Warrior", "The Itchy Finger"]);
  const fused = "Laser (Vertical) x Vampire Lord", under = n => e.merged.filter(m => m.into === n).map(m => [m.n, m.dmg]).sort((a, b) => a[1] - b[1]);
  same(e.balls.map(b => [b.n, b.dmg]), [["Black Hole", "151913"], ["Brood Mother", "36808"], [fused, "69977"]]);
  same(under("Black Hole"), [["Light", 4095], ["Time", 4921], ["Burn", 4924], ["Sun", 70342]]);
  same(under(fused), [["Vampire", 12590], ["Bleed", 13345], ["Laser (Vertical)", 33557], ["Vampire Lord", 52217]]);
  assert.equal(e.merged.length, 8);
});

test("mod: end-of-run stats become a Check-step entry, and the same game run is a duplicate", () => {
  const end = { runId: "abc-1", startedAt: "2026-12-20T19:00:00.000Z", endedAt: "2026-12-20T19:21:40.000Z", result: "cleared", time: 1300.5, stage: "The BONExYARD",
    hunters: ["The Warrior"], balls: [{ name: "Hemorrhage", level: 3, damage: 98123 }, { name: "Burn", level: 3, damage: 0 }], passives: [{ name: "Dynamite", level: 3 }] };
  const e = R.fromModEnd(end);
  assert.equal(e.source, "mod"); assert.equal(e.modRunId, "abc-1");
  assert.equal(e.result, "cleared"); assert.equal(e.time, "21:40", "seconds are cut, as the game does"); assert.equal(e.stage, "The BONExYARD");
  same(e.balls.map(b => [b.n, b.dmg]), [["Hemorrhage", "98123"], ["Burn", "0"]]);
  assert.ok(R.validateLog(e).ok, "a mod entry is ready to save");
  assert.equal(R.fromModEnd({ ...end, time: 3725 }).time, "1:02:05");
  assert.equal(R.fromModEnd({ ...end, result: null }).result, "", "unknown result is left for the player");
  const saved = { id: 7, modRunId: "abc-1", hunters: ["The Warrior"], stage: "", endedAt: "2020-01-01T00:00:00Z" };
  assert.equal(R.findDuplicate(e, [saved]), saved, "same mod run id, even with a different clock and stage");
  assert.equal(R.findDuplicate({ ...e, modRunId: "other" }, [saved]), null);
});
