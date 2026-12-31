/* Game rules and edge-case logic as pure functions (no DOM), so the same code runs in the app and in Node tests.
   Needs GAME_DATA and COACH. Exposes window.RULES (browser) or module.exports (Node). */
(function(root){
"use strict";
function make(D, C){
  const CHAR = Object.fromEntries(D.characters.map(c=>[c.name, c]));
  const EVO = Object.fromEntries(D.evolvedBalls.map(e=>[e.name, e]));
  const EPAS = Object.fromEntries(D.evolvedPassives.map(e=>[e.name, e]));
  const BASE_BALL = new Set(D.baseBalls.map(b=>b.name));
  const isBall = n => BASE_BALL.has(n) || !!EVO[n] || / x /.test(n);
  const starters = chars => chars.map(c=>CHAR[c] && CHAR[c].ball).filter(b => b && BASE_BALL.has(b));
  const isDLC = x => x && x.dlc === "ballbylon";

  /* ---------------- rule 7: slots come from the team */
  function slotLimits(chars, base = { b:4, p:4 }){
    let b = base.b, p = base.p;
    if(chars.includes("The Ballbearer")){ b = b*2; p = 0; }
    if(chars.includes("The Hoary Hoarder")){ p = p + Math.max(0, b-2); b = 2; }
    return { b, p };
  }
  /* ---------------- rule 8 */
  const canFuse = chars => !chars.includes("The Potager");

  /* ---------------- edge 3: blocked pairs, with the reason */
  function pairBlock(a, b){
    if(!a || !b) return null;
    if(a === b) return "Same hunter twice";
    const A = CHAR[a], B = CHAR[b];
    if((A && (A.cannotPair||[]).includes(b)) || (B && (B.cannotPair||[]).includes(a))) return "The game blocks this pair in the Matchmaker";
    const set = root.INCOMPATIBLE_SET || (typeof INCOMPATIBLE_SET !== "undefined" ? INCOMPATIBLE_SET : null);
    if(set && set.has([a,b].sort().join("||"))) return "The game blocks this pair in the Matchmaker";
    if(a === "The False Messiah" || b === "The False Messiah") return "The False Messiah can't join the Matchmaker";
    return null;
  }

  /* ---------------- recipe helpers */
  function sharesTwoBallRecipe(a, b, on = ()=>true){
    return D.evolvedBalls.some(e => on(e) && e.slots.length === 2 && ((e.slots[0].includes(a) && e.slots[1].includes(b)) || (e.slots[0].includes(b) && e.slots[1].includes(a))));
  }
  function recipeFor(a, b, on = ()=>true){
    return D.evolvedBalls.find(e => on(e) && e.slots.length === 2 && ((e.slots[0].includes(a) && e.slots[1].includes(b)) || (e.slots[0].includes(b) && e.slots[1].includes(a))));
  }

  /* ---------------- rules 2 to 4, 6: what a Fusion Reactor can do with this run state.
     state = { balls:[{n,l,fused}], pas:[...] } */
  function legalFusions(state, chars, on = ()=>true){
    if(!canFuse(chars)) return [];
    const l3 = state.balls.filter(b => !b.fused && b.l >= 3).map(b=>b.n);
    const out = [];
    for(let i=0;i<l3.length;i++) for(let j=i+1;j<l3.length;j++){
      if(l3[i] === l3[j]) continue;
      if(sharesTwoBallRecipe(l3[i], l3[j], on)) continue; // they can only evolve
      out.push([l3[i], l3[j]]);
    }
    return out;
  }
  /* edge 6: explain an empty fusion list and say which ball reaches level 3 next */
  function fusionEmptyReason(state, chars, on = ()=>true){
    if(!canFuse(chars)) return { reason: "The Potager can't fuse balls, so the reactor only offers evolution and Fission.", next: null };
    const unf = state.balls.filter(b=>!b.fused);
    const l3 = unf.filter(b=>b.l >= 3).map(b=>b.n);
    const next = unf.filter(b=>b.l < 3).sort((a,b)=>b.l-a.l)[0];
    const nextTxt = next ? `${next.n} reaches level 3 next (it's level ${next.l}).` : "";
    if(l3.length < 2) return { reason: `Fusion needs two different level 3 balls that aren't fused. You have ${l3.length}.`, next: next ? next.n : null, nextTxt };
    const pairs = [];
    for(let i=0;i<l3.length;i++) for(let j=i+1;j<l3.length;j++){ const r = recipeFor(l3[i], l3[j], on); if(r) pairs.push(`${l3[i]} and ${l3[j]} make ${r.name}`); }
    if(pairs.length){
      const list = l3.length === 2 ? `Only ${l3[0]} and ${l3[1]} are at level 3, and together they make ${pairs[0].split(" make ")[1]}` : pairs.join("; ");
      return { reason: `${list}, so they can only evolve. Fusing needs two level-3 balls that have no evolution together.`, next: next ? next.n : null, nextTxt, pairs };
    }
    return { reason: "No two balls can fuse right now.", next: next ? next.n : null, nextTxt };
  }
  function legalEvolutions(state, on = ()=>true){
    const own = {}; state.balls.concat(state.pas||[]).filter(b=>!b.fused).forEach(b => own[b.n] = Math.max(own[b.n]||0, b.l));
    const have = new Set(state.balls.concat(state.pas||[]).map(b=>b.n));
    return [...D.evolvedBalls, ...D.evolvedPassives].filter(r => on(r) && !have.has(r.name) && r.slots.every(sl => sl.some(o => (own[o]||0) >= 3)));
  }

  /* ---------------- edge 7: a route step reuses a ball an earlier step consumed */
  function routeReuseNotes(goals, chars){
    const have = new Set(starters(chars));
    const consumedBy = {}; // base -> goal that used it up
    return goals.map(g => {
      const nd = C.chainNeeds(g, have);
      const notes = [];
      [...nd.bases].forEach(b => { if(consumedBy[b]) notes.push({ ball:b, by:consumedBy[b], text:`${consumedBy[b]} uses your ${b}, so pick up ${b} again for this step.` }); });
      [...nd.bases].forEach(b => { if(!consumedBy[b]) consumedBy[b] = g; });
      return notes;
    });
  }

  /* ---------------- edges 8 and 9: custom path analysis.
     picks: ordered names. Returns per-step status, totals and slot warning. */
  function analyzePath(picks, chars, opts = {}){
    const power = opts.power || C.power;
    const lim = slotLimits(chars);
    const steps = picks.map((n, i) => ({ name:n, i, power: power(n), usedBy:null, outOfOrder:null }));
    // does pick j need pick i somewhere in its chain?
    const needs = (j, i) => {
      const nd = C.chainNeeds(j);
      if(nd.bases.has(i) || nd.steps.slice(0,-1).includes(i)) return true;
      const r = C.recipeOf(j); return !!(r && r.slots.some(sl => sl.includes(i)));
    };
    steps.forEach(s => {
      for(const t of steps){ if(t === s || !needs(t.name, s.name)) continue;
        if(s.i < t.i){ if(!s.usedBy) s.usedBy = t.name; }
        else if(!s.outOfOrder) s.outOfOrder = t.name;
      }
    });
    const counted = steps.filter(s => !s.usedBy && !s.outOfOrder);
    const total = counted.reduce((a,s)=>a+s.power, 0);
    const endBalls = counted.filter(s => isBall(s.name)).length;
    const endPas = counted.filter(s => !isBall(s.name)).length;
    const warnings = [];
    if(endBalls > lim.b) warnings.push(`You end with ${endBalls} balls but only have ${lim.b} slots. Drop one, or plan for a fusion.`);
    if(endPas > lim.p) warnings.push(lim.p ? `You end with ${endPas} passives but only have ${lim.p} passive slots. Drop one.` : `This team has no passive slots. Drop the passives from the path.`);
    const have = new Set(starters(chars)), bases = new Set();
    counted.forEach(s => C.chainNeeds(s.name, have).bases.forEach(b => bases.add(b)));
    const top = counted.reduce((m,s)=>Math.max(m, s.power), 0);
    return { steps, total, endBalls, endPas, slots: lim, warnings, bases:[...bases], top };
  }

  /* ---------------- edge 11: damage input validation. Digits and commas only; 0 allowed. */
  function parseDamage(v){
    const s = String(v ?? "").trim();
    if(!s) return null;
    if(!/^[0-9][0-9,]*$/.test(s)) return null;
    if(/,,/.test(s)) return null;
    return parseInt(s.replace(/,/g,""), 10);
  }
  function validateLog(entry){
    const problems = [];
    if(!entry || !Array.isArray(entry.balls) || !entry.balls.length) problems.push("Add at least one ball.");
    else if(entry.balls.some(b => parseDamage(b.dmg) === null)) problems.push("Every ball needs a number to save. Use 0 if it did nothing.");
    if(!entry.hunters || !entry.hunters.length) problems.push("Pick the hunters for this run.");
    return { ok: !problems.length, problems };
  }

  /* ---------------- edge 12: duplicate run detection (hunters + end time + stage) */
  function sameTeam(a, b){ const x = (a||[]).slice().sort().join("|"), y = (b||[]).slice().sort().join("|"); return x === y; }
  function findDuplicate(entry, runs, windowMin = 15){
    // older logs kept the end time as a number in "end"; newer ones as an ISO string in "endedAt"
    const when = v => typeof v === "number" ? v : Date.parse(v);
    const t = when(entry.endedAt || entry.end);
    // the same game run sent twice by the mod is a duplicate whatever the clock says
    if(entry.modRunId){ const m = (runs || []).find(r => r.id !== entry.id && r.modRunId === entry.modRunId); if(m) return m; }
    return (runs || []).find(r => r.id !== entry.id && sameTeam(r.hunters || r.chars, entry.hunters) && (r.stage || "") === (entry.stage || "") &&
      Math.abs(when(r.endedAt || r.end) - t) <= windowMin*60000) || null;
  }

  /* ---------------- edge 13: low confidence photo reads */
  const needsCheck = conf => typeof conf === "number" && conf < 0.8;

  /* ---------------- edge 17: learning blend */
  const learnWeight = runs => runs / (runs + 3);
  function blendPower(guess, learned){
    if(!learned || !learned.runs) return { power: guess, w: 0, runs: 0 };
    const w = learnWeight(learned.runs);
    return { power: Math.round(guess*(1-w) + learned.power*w), w, runs: learned.runs };
  }

  /* ---------------- edge 15: game wins when the mod and manual data disagree */
  function mergeModState(manual, mod){
    if(!mod) return manual;
    const out = Object.assign({}, manual || {});
    ["balls","pas","chars","stage"].forEach(k => { if(mod[k] != null) out[k] = mod[k]; });
    return out;
  }

  /* ---------------- Phase 4: what the mod sends, in the tracker's own names.
     The game's names are matched loosely (case, "The", punctuation, word order). A name the tracker
     doesn't know is kept as the game wrote it and listed in "unknown", never guessed. */
  const normName = s => String(s || "").toLowerCase().replace(/^the\s+/, "").replace(/[^a-z0-9]+/g, " ").trim();
  const nameKeys = s => { const n = normName(s); return [n.replace(/ /g, ""), n.split(" ").sort().join("")]; };
  const nameIndex = list => { const m = new Map(); list.forEach(x => nameKeys(x.name).forEach(k => { if(!m.has(k)) m.set(k, x.name); })); return m; };
  const NAME_IDX = { ball: nameIndex([...D.baseBalls, ...D.evolvedBalls]), passive: nameIndex([...D.basePassives, ...D.evolvedPassives]),
    hunter: nameIndex(D.characters), stage: nameIndex(D.stages || []) };
  function matchName(kind, raw){ const m = NAME_IDX[kind]; if(!m || !raw) return null; for(const k of nameKeys(raw)) if(m.has(k)) return m.get(k); return null; }

  function fromModRun(s){
    const unknown = [];
    const nm = (kind, raw) => { const r = matchName(kind, raw); if(!r && raw) unknown.push(raw); return r || raw; };
    const ball = b => { const n = nm("ball", b.name), extra = (b.parts || []).map(p => nm("ball", p)).filter(p => p !== n);
      if(extra.length){ const parts = [n, ...extra]; return { n: parts.join(" x "), l: b.level, fused: true, parts }; }
      return { n, l: b.level }; };
    // level-ups and the ball/passive picks that open a run; not the fusion screen
    const normal = !s.screen || /^(kNormal|kBonusBall|kBonusPassive)$/.test(s.screen);
    return {
      chars: (s.hunters || []).map(h => nm("hunter", h)),
      balls: (s.balls || []).map(ball),
      pas: (s.passives || []).map(p => ({ n: nm("passive", p.name), l: p.level })),
      stage: s.stage ? nm("stage", s.stage) : null,
      offered: normal ? (s.offers || []).filter(o => o.kind === "ball" || o.kind === "passive").map(o => nm(o.kind, o.name)) : [],
      unknown: [...new Set(unknown)]
    };
  }
  const clock = sec => { if(sec == null || isNaN(sec)) return ""; sec = Math.floor(sec); const h = Math.floor(sec / 3600), m = Math.floor(sec % 3600 / 60), x = sec % 60;
    return (h ? `${h}:${String(m).padStart(2, "0")}` : `${m}`) + `:${String(x).padStart(2, "0")}`; };
  /* Balls used up by an evolution or fusion, with the damage they did before it. The game lists them under the
     ball they became: follow "into" up to a ball still held. Ids that repeat can't be trusted, so then nothing is linked. */
  function mergedFrom(e, balls){
    const old = e.merged || [], held = e.balls || [], ids = [...held, ...old].map(b => b.id);
    const sure = ids.every(i => i != null) && new Set(ids).size === ids.length;
    const top = m => { const seen = new Set(); let at = m; while(sure && at && !seen.has(at.id)){ seen.add(at.id); const i = held.findIndex(b => b.id === at.into); if(i >= 0) return balls[i].n; at = old.find(b => b.id === at.into); } return null; };
    const names = fromModRun({ balls: old });
    return { list: old.map((m, i) => ({ n: names.balls[i].n, dmg: m.damage != null ? m.damage : null, into: top(m) })), unknown: names.unknown };
  }
  function fromModEnd(e){
    const r = fromModRun({ hunters: e.hunters, balls: e.balls, passives: e.passives, stage: e.stage });
    const old = mergedFrom(e, r.balls);
    return { id: Date.parse(e.endedAt) || Date.now(), modRunId: e.runId, startedAt: e.startedAt || null, endedAt: e.endedAt || new Date().toISOString(),
      hunters: r.chars, stage: r.stage || "", result: e.result === "cleared" ? "cleared" : e.result === "loss" ? "loss" : "", time: clock(e.time),
      balls: r.balls.map((b, i) => ({ n: b.n, dmg: e.balls[i].damage != null ? String(e.balls[i].damage) : "", conf: null })),
      pas: r.pas, made: [], source: "mod", unknown: [...new Set([...r.unknown, ...old.unknown])],
      ...(old.list.length ? { merged: old.list } : {}),       // shown, not learned from: the ball it became is the pick that counts
      ...(e.baby && e.baby.damage != null ? { baby: String(e.baby.damage) } : {}) };   // shown, not learned from: baby balls aren't a pick
  }

  /* ---------------- Team Builder scoring, ported from the live site (index.html on main) */
  const BASE_BY_NAME = Object.fromEntries(D.baseBalls.map(b=>[b.name,b]));
  const SYNERGY_PAIRS = [
    ["moreBalls","bounceDamage","More balls x bounce damage","More balls on the field multiplies the value of per-bounce damage scaling."],
    ["moreBalls","aoeAmp","More balls x AOE amp","A flood of balls means the amplified AOE hits land constantly."],
    ["aoeAmp","wrap","AOE amp x screen wrap","Screen-wrapping keeps AOE balls alive longer, so the 4x AOE multiplier applies again and again."],
    ["aoeAmp","pierce","AOE amp x pierce","Piercing lets amplified AOE balls sweep entire columns in one pass."],
    ["backline","backline","Backline x backline","Both operate from the back of the field, maximizing backstabs and back-wall effects."],
    ["orbit","bounceDamage","Orbit x bounce damage","Orbiting balls rack up extra bounces, feeding return-trip and per-bounce damage."],
    ["pierce","bounceDamage","Pierce x bounce damage","Piercing balls reach the back wall reliably, triggering the damaging return trip every shot."],
    ["moreBalls","shield","More balls x shield","More balls in the air means more shield rebounds keeping them in play."],
    ["moreBalls","backline","Ball flood x back of field","A wide spray of extra balls gets carried deep into enemy territory, right where back-of-field abilities do their damage."],
    ["moreBalls","moreBalls","Double ball flood","Both abilities multiply projectile count, drowning the board in balls."],
    ["shield","bounceDamage","Shield x bounce damage","Every shield rebound is another bounce, feeding per-bounce damage scaling."],
    ["wrap","bounceDamage","Screen wrap x bounce damage","Wrapped balls stack up bounce after bounce before they finally come home."],
    ["pierce","backline","Pierce x backline","Piercing balls cross the whole field to the back rows, exactly where backline abilities pay off."],
    ["airborne","aoeAmp","Air delivery x AOE amp","Balls delivered from the air land on dense packs, letting the amplified AOE detonate where it hurts most."]
  ];
  const PASS_THROUGH = new Set(["Ghost","Wind"]), DMG_STATUS = new Set(["Bleed","Burn","Poison"]);
  const tagsOf = c => c.tags || [];
  function crossSynergies(a, b){
    const out = [];
    [[a,b],[b,a]].forEach(([chr, other]) => {
      const ball = BASE_BY_NAME[other.ball]; if(!ball) return;
      const n = chr.name.replace(/^The /,"");
      if(tagsOf(chr).includes("aoeAmp")){
        if((ball.damageTypes||[]).includes("AOE")) out.push({ pts:8, label:`4x amp x ${ball.name} (AOE)`, sentence:`${ball.name} is pure AOE, so ${n}'s 4x area multiplier applies to every hit of the partner's starter.` });
        const ds = (ball.statusEffects||[]).filter(s=>DMG_STATUS.has(s));
        if(ds.length) out.push({ pts:8, label:`4x amp x ${ds.join("/")}`, sentence:`${n} quadruples status damage, supercharging the ${ds.join(" and ")} from ${ball.name}.` });
      }
      if(tagsOf(chr).includes("bounceDamage") && PASS_THROUGH.has(ball.name)) out.push({ pts:8, label:`Return trip x ${ball.name}`, sentence:`${ball.name} passes through enemies to the back wall, triggering ${n}'s damaging return trip every shot.` });
      if(tagsOf(chr).includes("backline") && PASS_THROUGH.has(ball.name)) out.push({ pts:8, label:`Backline x ${ball.name}`, sentence:`${ball.name} passes through everything on the way down, which suits ${n}'s back-of-field game.` });
      if(tagsOf(chr).includes("moreBalls") && (ball.statusEffects||[]).includes("Baby Ball Spawn")) out.push({ pts:8, label:`Ball flood x ${ball.name}`, sentence:`${ball.name} spawns baby balls, stacking with ${n}'s extra projectiles.` });
    });
    return out;
  }
  function abilitySynergies(a, b){
    const out = [];
    SYNERGY_PAIRS.forEach(([t1,t2,label,sentence]) => {
      const ta = tagsOf(a), tb = tagsOf(b);
      if(t1 === t2){ if(ta.includes(t1) && tb.includes(t1)) out.push({ pts:15, label, sentence }); }
      else if((ta.includes(t1) && tb.includes(t2)) || (ta.includes(t2) && tb.includes(t1))) out.push({ pts:15, label, sentence });
    });
    return out.concat(crossSynergies(a, b));
  }
  function directEvos(a, b, on = ()=>true){
    if(!a || !b || a === b) return [];
    return D.evolvedBalls.filter(e => on(e) && e.slots.length === 2 && ((e.slots[0].includes(a) && e.slots[1].includes(b)) || (e.slots[0].includes(b) && e.slots[1].includes(a))));
  }
  /* evolutions reachable with the two starters plus exactly one more base ball: Map(third -> Set(evo)) */
  function oneBallAway(a, b, on = ()=>true){
    const starters = new Set([a,b].filter(x => BASE_BY_NAME[x])), map = new Map();
    D.evolvedBalls.forEach(e => {
      if(!on(e) || e.slots.length !== 2 || !e.slots.every(sl => sl.some(o => BASE_BY_NAME[o]))) return;
      for(const p of e.slots[0]) for(const q of e.slots[1]){
        if(p === q || !BASE_BY_NAME[p] || !BASE_BY_NAME[q]) continue;
        if(BASE_BY_NAME[p].dlc === "ballbylon" && !on(BASE_BY_NAME[p])) continue;
        if(BASE_BY_NAME[q].dlc === "ballbylon" && !on(BASE_BY_NAME[q])) continue;
        let third = null;
        if(starters.has(p) && !starters.has(q)) third = q; else if(starters.has(q) && !starters.has(p)) third = p;
        if(third){ if(!map.has(third)) map.set(third, new Set()); map.get(third).add(e.name); }
      }
    });
    return map;
  }
  const curatedFor = (a, b) => (D.curatedCombos||[]).find(c => (c.chars[0]===a.name && c.chars[1]===b.name) || (c.chars[0]===b.name && c.chars[1]===a.name));
  /* starter evolution +50, each evolution one ball away +2, duplicate starter -15, ability tag pairs +15, ability x starting ball +8, community pick +10 */
  function scorePartner(sel, cand, on = ()=>true){
    const ballReasons = [], abilityReasons = [];
    let ballScore = 0, abilityScore = 0;
    const evos = directEvos(sel.ball, cand.ball, on);
    if(evos.length){ ballScore += 50; ballReasons.push("Starters evolve into " + evos.map(e=>e.name).join(" / ")); }
    let stCount = 0; oneBallAway(sel.ball, cand.ball, on).forEach(v => stCount += v.size);
    ballScore += 2*stCount; if(stCount) ballReasons.push(stCount + " evolutions one ball away");
    const dup = sel.ball === cand.ball && sel.ball && sel.ball !== "None";
    if(dup){ ballScore -= 15; ballReasons.unshift(`Duplicate starter (${sel.ball}), one copy is wasted`); }
    const syn = abilitySynergies(sel, cand);
    syn.forEach(s => { abilityScore += s.pts; abilityReasons.push(s.label); });
    const community = !!curatedFor(sel, cand);
    const score = ballScore + abilityScore + (community ? 10 : 0);
    const reasons = [];
    if(dup) reasons.push(`Duplicate starter (${sel.ball}), one copy is wasted`);
    if(evos.length) reasons.push("Starters evolve into " + evos.map(e=>e.name).join(" / "));
    if(abilityReasons.length) reasons.push("Ability: " + abilityReasons[0]);
    if(community) reasons.push("Community pick");
    if(!reasons.length && stCount) reasons.push(stCount + " evolutions one ball away");
    return { score, ballScore, abilityScore, community, reasons, ballReasons, abilityReasons, syn, evos };
  }

  return { scorePartner, abilitySynergies, directEvos, oneBallAway, curatedFor,
    slotLimits, canFuse, pairBlock, sharesTwoBallRecipe, recipeFor, legalFusions, fusionEmptyReason, legalEvolutions,
    routeReuseNotes, analyzePath, parseDamage, validateLog, findDuplicate, needsCheck, learnWeight, blendPower, mergeModState, matchName, fromModRun, fromModEnd, starters, isBall, isDLC };
}
if(typeof module !== "undefined" && module.exports) module.exports = { make };
else root.RULES = make(root.GAME_DATA, root.COACH);
})(typeof window !== "undefined" ? window : globalThis);
