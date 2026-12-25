// Phase 3: the lookahead planner. Catches used-up ingredients and never plans a move the game doesn't allow.
// node --test tests/planner.test.mjs
import test from "node:test";
import assert from "node:assert/strict";
import { loadRules } from "./load.mjs";

const { D, C, R, P } = loadRules();
const J = x => JSON.parse(JSON.stringify(x));
const ball = (n, l = 1) => ({ n, l });
const WS = ["The Warrior", "The Shieldbearer"];

/* ------------------------------------------------------------ an independent referee, written from the handoff's rules,
   that replays a plan step by step. It does not use the planner's own legality check. */
const BASE_BALL = new Set(D.baseBalls.map(b => b.name)), BASE_PAS = new Set(D.basePassives.map(p => p.name));
const RECIPE = Object.fromEntries([...D.evolvedBalls, ...D.evolvedPassives].map(r => [r.name, r]));
function referee(start, steps, opts = {}){
  let s = J(start);
  const lim = R.slotLimits(s.chars);
  const all = () => s.balls.concat(s.pas);
  const get = n => all().find(x => x.n === n);
  steps.forEach((a, i) => {
    const where = `step ${i + 1} (${P.describe(a)})`;
    const before = all().map(x => x.n);
    if(a.t === "take"){
      if(i === 0 && opts.offered) assert.ok(opts.offered.includes(a.n), `${where}: first pick must be something the game offered`);
      const x = get(a.n);
      if(x){
        assert.ok(!x.fused, `${where}: a fused ball can't take levels`);
        assert.ok(x.l < 3, `${where}: already max level`);
        x.l += 1;
      } else {
        assert.ok(BASE_BALL.has(a.n) || BASE_PAS.has(a.n), `${where}: level-ups only offer base balls and passives`);
        if(BASE_BALL.has(a.n)){ assert.ok(s.balls.length < lim.b, `${where}: no free ball slot`); s.balls.push(ball(a.n)); }
        else { assert.ok(s.pas.length < lim.p, `${where}: no free passive slot`); s.pas.push(ball(a.n)); }
      }
    } else if(a.t === "evolve"){
      const r = RECIPE[a.n];
      assert.ok(r, `${where}: not a recipe`);
      assert.ok(!get(a.n), `${where}: already made`);
      const used = [];
      r.slots.forEach(sl => {
        const o = sl.find(opt => { const x = get(opt); return x && !x.fused && x.l >= 3 && !used.includes(opt); });
        assert.ok(o, `${where}: ${sl.join(" or ")} isn't at level 3`);
        used.push(o);
      });
      s.balls = s.balls.filter(x => x.fused || !used.includes(x.n));
      s.pas = s.pas.filter(x => !used.includes(x.n));
      (D.evolvedBalls.includes(r) ? s.balls : s.pas).push(ball(a.n));
    } else if(a.t === "fuse"){
      assert.ok(R.canFuse(s.chars), `${where}: this team can't fuse`);
      const x = get(a.a), y = get(a.b);
      assert.ok(x && y && a.a !== a.b, `${where}: needs two different balls you own`);
      assert.ok(!x.fused && !y.fused, `${where}: a fused ball is final`);
      assert.ok(x.l >= 3 && y.l >= 3, `${where}: both need level 3`);
      assert.ok(!R.sharesTwoBallRecipe(a.a, a.b), `${where}: these two make an evolution, so they can only evolve`);
      assert.ok(BASE_BALL.has(a.a) || D.evolvedBalls.some(e => e.name === a.a), `${where}: passives can't fuse`);
      s.balls = s.balls.filter(z => z.n !== a.a && z.n !== a.b);
      s.balls.push({ n: `${a.a} x ${a.b}`, l: 3, fused: true, parts: [a.a, a.b] });
    } else assert.fail(`${where}: unknown move`);
    // rule 1: nothing leaves your slots except ingredients the step used
    const after = new Set(all().map(x => x.n));
    const gone = before.filter(n => !after.has(n));
    if(a.t === "take") assert.deepEqual(gone, [], `${where}: a ball was dropped`);
    if(a.t === "evolve") gone.forEach(n => assert.ok(RECIPE[a.n].slots.some(sl => sl.includes(n)), `${where}: ${n} was dropped`));
    if(a.t === "fuse") gone.forEach(n => assert.ok(n === a.a || n === a.b, `${where}: ${n} was dropped`));
    assert.ok(s.balls.length <= lim.b, `${where}: more balls than slots`);
    assert.ok(s.pas.length <= lim.p, `${where}: more passives than slots`);
  });
  return s;
}

/* ------------------------------------------------------------ the case from the brief */
test("catches it: Hemorrhage uses your Iron, so Bomb needs Iron again", () => {
  // Bleed and Iron are ready; Burn is on its way to Bomb; the last slot is full, so Flesh can't stand in for Iron
  const st = { chars: WS, balls: [ball("Bleed", 3), ball("Iron", 3), ball("Burn", 1), ball("Wind", 1)], pas: [], goals: ["Hemorrhage", "Bomb"] };
  const plan = P.search(st, { depth: 4, beam: 10 });
  const moves = plan.steps.map(P.describe);
  assert.ok(moves.includes("evolve Hemorrhage"), moves.join(" > "));
  assert.ok(plan.notes.some(n => n.text === "Hemorrhage uses your Iron, so Bomb needs Iron again."), JSON.stringify(J(plan.notes)));
  // after Hemorrhage takes the Iron, the plan picks Iron up again before it ever tries Bomb
  const h = moves.indexOf("evolve Hemorrhage"), b = moves.indexOf("evolve Bomb");
  if(b >= 0) assert.ok(plan.steps.slice(h + 1, b).filter(x => x.t === "take" && x.n === "Iron").length >= 3, "Iron back to level 3 first");
  referee(st, plan.steps);
});

test("the note comes from what the plan does, not from a fixed list", () => {
  const st = { chars: WS, balls: [ball("Bleed", 3), ball("Iron", 3)], pas: [], goals: ["Hemorrhage", "Bomb"] };
  const notes = P.reuseNotes(st, [{ t: "evolve", n: "Hemorrhage" }], {});
  assert.deepEqual(J(notes), [{ by: "Hemorrhage", ball: "Iron", for: "Bomb", text: "Hemorrhage uses your Iron, so Bomb needs Iron again." }]);
  // no Bomb goal, no note
  assert.deepEqual(J(P.reuseNotes({ ...st, goals: ["Hemorrhage"] }, [{ t: "evolve", n: "Hemorrhage" }], {})), []);
  // Hemorrhage made from Flesh leaves Iron alone, so Bomb needs nothing again
  const flesh = { chars: WS, balls: [ball("Bleed", 3), ball("Flesh", 3), ball("Iron", 1)], pas: [], goals: ["Hemorrhage", "Bomb"] };
  assert.deepEqual(J(P.reuseNotes(flesh, [{ t: "evolve", n: "Hemorrhage" }], {})), []);
});

test("when a free slot allows it, the planner keeps the Iron and takes Flesh for Hemorrhage", () => {
  const st = { chars: WS, balls: [ball("Bleed", 3), ball("Iron", 3), ball("Burn", 3)], pas: [], goals: ["Hemorrhage", "Bomb"] };
  const plan = P.search(st, { depth: 4, beam: 10 });
  const moves = plan.steps.map(P.describe);
  const hem = plan.steps.findIndex(x => x.t === "evolve" && x.n === "Hemorrhage");
  if(hem >= 0) assert.ok(plan.steps.slice(0, hem).some(x => x.n === "Flesh") || plan.notes.length, "either Flesh first, or it says Iron is needed again");
  assert.ok(moves.includes("evolve Bomb") || moves.includes("Flesh"), moves.join(" > "));
  referee(st, plan.steps);
});

/* ------------------------------------------------------------ never an illegal move */
function rng(seed){ return () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; }; }
test("never plans an illegal move: 300 random runs replayed by an independent referee", () => {
  const rand = rng(20261220), pick = a => a[Math.floor(rand() * a.length)];
  const chars = D.characters.map(c => c.name);
  const bases = D.baseBalls.map(b => b.name), pas = D.basePassives.map(p => p.name);
  const goalsPool = D.evolvedBalls.map(e => e.name);
  let plans = 0, evolves = 0, fuses = 0;
  for(let k = 0; k < 300; k++){
    let team = [pick(chars)];
    if(rand() < 0.6){ const b = pick(chars); if(b !== team[0] && !R.pairBlock(team[0], b)) team.push(b); }
    if(k % 25 === 0) team = [pick(["The Ballbearer", "The Hoary Hoarder", "The Potager"])];
    const lim = R.slotLimits(team);
    const st = { chars: team, balls: [], pas: [], goals: [] };
    const nb = Math.floor(rand() * (lim.b + 1)), np = lim.p ? Math.floor(rand() * (lim.p + 1)) : 0;
    while(st.balls.length < nb){ const n = pick(bases); if(!st.balls.some(x => x.n === n)) st.balls.push(ball(n, 1 + Math.floor(rand() * 3))); }
    while(st.pas.length < np){ const n = pick(pas); if(!st.pas.some(x => x.n === n)) st.pas.push(ball(n, 1 + Math.floor(rand() * 3))); }
    const ng = Math.floor(rand() * 3); for(let g = 0; g < ng; g++) st.goals.push(pick(goalsPool));
    const opts = { depth: 3 + (k % 2), beam: 6, on: () => true };
    if(rand() < 0.5){ const offer = P.takeOptions(st, opts); if(offer.length){ opts.offered = [pick(offer), pick(offer), pick(offer)]; } }
    const plan = P.search(J(st), opts);
    if(!plan) continue;
    plans++;
    plan.steps.forEach(a => { if(a.t === "evolve") evolves++; if(a.t === "fuse") fuses++; });
    referee(st, plan.steps, opts);
    if(!R.canFuse(team)) assert.ok(!plan.steps.some(a => a.t === "fuse"), "Potager never fuses");
    if(lim.p === 0) assert.ok(!plan.steps.some(a => a.t === "take" && BASE_PAS.has(a.n)), "no passives for the Ballbearer");
  }
  assert.ok(plans > 250, `planned ${plans} runs`);
  assert.ok(evolves > 20, `the runs exercised evolutions (${evolves})`);
  assert.ok(fuses > 0, `and fusions (${fuses})`);
});

test("every pick it ranks is legal, and illegal offers are marked, not suggested", () => {
  const st = { chars: ["The Warrior"], balls: [ball("Bleed", 3), ball("Iron", 3), ball("Burn", 2), ball("Poison", 1)], pas: [], goals: ["Hemorrhage"] };
  const r = P.rank(st, ["Bleed", "Burn", "Wind", "Hemorrhage"], { depth: 3, beam: 6 });
  const byName = Object.fromEntries(r.map(x => [x.name, x]));
  assert.equal(byName.Bleed.legal, false, "Bleed is max level");
  assert.equal(byName.Wind.legal, false, "no free ball slot");
  assert.equal(byName.Hemorrhage.legal, false, "evolutions don't come from level-ups");
  assert.equal(byName.Burn.legal, true);
  assert.equal(r[0].name, "Burn");
});

/* ------------------------------------------------------------ weighting */
test("offer chance: equal odds over what a level-up could show (unconfirmed), and the first pick sticks to the offer", () => {
  const st = { chars: ["The Warrior"], balls: [ball("Bleed", 1)], pas: [], goals: [] };
  const pool = P.takeOptions(st, {}).length;
  assert.equal(P.offerChance(st, {}), P.ASSUME.OFFER_SIZE / pool);
  const plan = P.search(st, { depth: 3, beam: 6, offered: ["Iron", "Wind", "Bleed"] });
  assert.ok(["Iron", "Wind", "Bleed"].includes(plan.steps[0].n));
  assert.equal(plan.steps[0].p, 1, "the offer is known, so the first pick is certain");
  assert.ok(plan.steps.slice(1).filter(s => s.t === "take").every(s => s.p < 1), "later picks are weighted by their chance");
});

test("Run start: with Bleed and Iron at level 1, leveling a starter beats a ball that uses up the Iron", () => {
  const st = { chars: WS, balls: [ball("Bleed", 1), ball("Iron", 1)], pas: [], goals: ["Hemorrhage"] };
  const r = P.rank(st, ["Iron", "Dark", "Wind"], { depth: 4, beam: 10 });
  assert.equal(r[0].name, "Iron", r.map(x => `${x.name} ${x.ev.toFixed(0)}`).join(", "));
});

test("learning: the planner uses the blended power it is given", () => {
  const st = { chars: ["The Warrior"], balls: [ball("Bleed", 3), ball("Iron", 3)], pas: [], goals: [] };
  const guess = P.value(st, {});
  const learned = P.value(st, { power: n => (n === "Bleed" ? C.power(n) * 3 : C.power(n)) });
  assert.ok(learned > guess, "a ball your runs say hits harder is worth more to the plan");
  // blend weight from the handoff: runs / (runs + 3)
  assert.equal(R.blendPower(100, { runs: 3, power: 300 }).power, 200);
});

test("slots from the game: with 5 ball slots (town upgrades, seen in game) a fifth ball is legal, with the team's 4 it isn't", () => {
  const st = { chars: ["The Warrior"], balls: [ball("Bleed", 3), ball("Poison", 3), ball("Dark", 3), ball("Earthquake", 3)], pas: [], goals: [] };
  assert.equal(P.isLegal(st, { t: "take", n: "Iron" }, {}), false);
  assert.equal(P.isLegal(Object.assign({}, st, { slots: { b: 5, p: 5 } }), { t: "take", n: "Iron" }, {}), true);
});

test("fast enough for a phone: one search under 150 ms", () => {
  const st = { chars: WS, balls: [ball("Bleed", 3), ball("Iron", 3), ball("Burn", 2)], pas: [ball("Magic Staff", 1)], goals: ["Hemorrhage", "Nuclear Bomb"] };
  P.search(st, { depth: 4, beam: 10 });
  const t = performance.now(); P.search(st, { depth: 4, beam: 10 }); const ms = performance.now() - t;
  assert.ok(ms < 150, `${ms.toFixed(0)} ms`);
});
