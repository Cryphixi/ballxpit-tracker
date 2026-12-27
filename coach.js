/* =====================================================================
   BUILD COACH: goals, effect paths, team fit and route planning.
   Pure functions over GAME_DATA; app.js handles the UI.
   ===================================================================== */
(function(){
"use strict";
const D = window.GAME_DATA;

const BASE = new Set(D.baseBalls.map(b=>b.name));
const BASE_PAS = new Set(D.basePassives.map(p=>p.name));
const EVO = Object.fromEntries(D.evolvedBalls.map(e=>[e.name,e]));
const EPAS = Object.fromEntries(D.evolvedPassives.map(e=>[e.name,e]));
const CHAR = Object.fromEntries(D.characters.map(c=>[c.name,c]));
const recipeOf = n => EVO[n] || EPAS[n] || null;

/* ---------------------------------------------------------------------
   Effect paths. Every status effect listed on the wiki's ball pages maps
   to at least one group, so no effect in the game is left out.
   --------------------------------------------------------------------- */
const EFFECTS = [
  { id:"aoe", short:"AOE", icon:"burst",       label:"AOE and crowd clear",     blurb:"Hits many enemies at once: explosions, lasers, quakes, storms.", test:e=>(e.damageTypes||[]).includes("AOE"), status:["Landslide","Overgrowth","Lightning Rod"] },
  { id:"burn", short:"Burn", icon:"fire",      label:"Burn and fire",           blurb:"Stacking fire damage over time.", status:["Burn","Darkflame","Frostburn","Firework Spawn"] },
  { id:"poison", short:"Poison", icon:"poison",    label:"Poison, venom, disease",  blurb:"Stacking poison that spreads and slows.", status:["Poison","Venom","Disease","Zombie Infection"] },
  { id:"freeze", short:"Freeze", icon:"snow",    label:"Freeze, slow and time",   blurb:"Lock enemies in place and make them take more damage.", status:["Freeze","Frostburn","Timestop","Time Snare","Slow","Petrify"] },
  { id:"bleed", short:"Bleed", icon:"blood",     label:"Bleed",                   blurb:"Stack bleed and cash it in for big hits.", status:["Bleed","Leech"] },
  { id:"curse", short:"Curse", icon:"eye",     label:"Curse and darkness",      blurb:"Delayed bursts after a few hits.", status:["Curse","Darkflame"] },
  { id:"lightning", short:"Lightning", icon:"bolt", label:"Lightning and chains",    blurb:"Arcs that jump between enemies.", status:["Lightning Bug Spawn","Lightning Rod"], base:"Lightning" },
  { id:"control", short:"Charm", icon:"heart",   label:"Charm and control",       blurb:"Turn enemies on each other, blind and weaken them.", status:["Charm","Berserk","Lovestruck","Blind","Attack Down","Petrify"] },
  { id:"radiation", short:"Radiation", icon:"rad", label:"Radiation and damage amp",blurb:"Make everything take more damage.", status:["Radiation","Tumor","Frostburn"] },
  { id:"sustain", short:"Lifesteal", icon:"cross",   label:"Lifesteal and healing",   blurb:"Stay alive longer by healing from hits and kills.", status:["Lifesteal","Heal","Lovestruck"] },
  { id:"summon", short:"Summons", icon:"balls",    label:"Baby balls and summons",  blurb:"Fill the screen with extra balls, bugs, bats and zombies.", status:["Baby Ball Spawn","Clone","Firework Spawn","Fleshy Baby Ball Spawn","Lightning Bug Spawn","Mosquito Spawn","Vampire Bat Spawn","Sniper Baby Ball Spawn","Time Bomb Spawn","Zombie Spawn","Infest"] },
  { id:"execute", short:"Boss killer", icon:"skull",   label:"Boss killer",             blurb:"Percent-health damage and instant kills.", status:["Instant Kill","Tumor"], test:e=>/% of (their|enemy's) current health|instantly kills?/i.test(e.description||"") }
];
const EFFECT = Object.fromEntries(EFFECTS.map(g=>[g.id,g]));
// keywords used to match passives to a path
const PASSIVE_WORDS = {
  aoe:/area-of-effect|nearby enemies|aoe/i, burn:/burn|flaming|fire/i, poison:/poison/i, freeze:/freez|frozen|slow/i,
  bleed:/bleed/i, curse:/curse/i, lightning:/lightning/i, control:/charm|blind/i, radiation:/radiation/i,
  sustain:/heal|health/i, summon:/baby ball/i, execute:/crit|instantly/i, damage:/damage/i
};

/* ---------------------------------------------------------------------
   Chains: which base balls (or base passives) an evolution needs,
   choosing the cheapest option given what you already have.
   --------------------------------------------------------------------- */
function chainNeeds(name, have = new Set(), depth = 0){
  if(depth > 6) return { bases:new Set(), steps:[] };
  if(BASE.has(name) || BASE_PAS.has(name)) return { bases:new Set([name]), steps:[] };
  const r = recipeOf(name); if(!r) return { bases:new Set([name]), steps:[] };
  const bases = new Set(), steps = [];
  r.slots.forEach(slot => {
    // pick the option that needs the fewest new things
    let best = null;
    slot.forEach(opt => {
      const sub = have.has(opt) ? { bases:new Set([opt]), steps:[] } : chainNeeds(opt, have, depth+1);
      const cost = [...sub.bases].filter(b=>!have.has(b) && !bases.has(b)).length + sub.steps.length*0.5;
      if(!best || cost < best.cost) best = { opt, sub, cost };
    });
    best.sub.bases.forEach(b=>bases.add(b));
    steps.push(...best.sub.steps);
    if(!have.has(best.opt) && recipeOf(best.opt)) steps.push(best.opt);
  });
  steps.push(name);
  return { bases, steps:[...new Set(steps)], recipe:r };
}
function chainContains(name, base){ const n = chainNeeds(name); return n.bases.has(base); }

/* ---------------------------------------------------------------------
   Estimated power: a rough read of each ball's description.
   Used only to rank options, and labeled as an estimate in the UI.
   --------------------------------------------------------------------- */
const powerCache = {};
function power(name){
  if(powerCache[name] != null) return powerCache[name];
  const e = EVO[name] || EPAS[name] || D.baseBalls.find(b=>b.name===name) || {};
  const d = e.description || "";
  let base = 0;
  for(const m of d.matchAll(/(\d+)\s*-\s*(\d+)/g)) base = Math.max(base, +m[2]);
  if(!base){ const m = d.match(/(\d+)\s*damage/); base = m ? +m[1] : 20; }
  if(/per second|every second|each second|every \d/i.test(d)) base *= 2.4;
  if((e.damageTypes||[]).includes("AOE")) base *= 1.6;
  if(/all enemies on screen|every enemy on screen|all active enemies|all enemies in view/i.test(d)) base *= 1.5;
  if(/receive \d+% more damage|more damage from all sources/i.test(d)) base *= 1.35;
  if(/instantly kills?|instantly dying/i.test(d)) base = Math.max(base, 260);
  if(/% of (their|enemy's) current health/i.test(d)) base = Math.max(base, 230);
  if(/spawn|explodes into|birthing|launches/i.test(d)) base *= 1.15;
  if(e.tier === 2) base *= 1.5;
  if(/destroys itself|destroys self|cooldown/i.test(d)) base *= 0.8;
  return powerCache[name] = Math.round(base);
}

function matchesEffect(name, id){
  const g = EFFECT[id]; const e = EVO[name]; if(!g || !e) return 0;
  let m = 0;
  if(g.test && g.test(e)) m += 1;
  (e.statusEffects||[]).forEach(s => { if(g.status && g.status.includes(s)) m += 1; });
  if(g.base && chainNeeds(name).bases.has(g.base)) m += 1;
  return m;
}

/* ---------------------------------------------------------------------
   Team fit: how each hunter's quirk changes what is worth building.
   --------------------------------------------------------------------- */
function teamTags(chars){ const t = new Set(); chars.forEach(c => (CHAR[c]?.tags||[]).forEach(x=>t.add(x))); return t; }
function teamFit(name, chars){
  const e = EVO[name]; if(!e) return { mult:1, notes:[] };
  const tags = teamTags(chars), st = e.statusEffects||[], aoe = (e.damageTypes||[]).includes("AOE");
  const dot = st.some(s=>["Burn","Poison","Bleed","Venom","Disease","Darkflame","Frostburn","Curse","Radiation"].includes(s));
  const baby = st.some(s=>/Spawn|Clone|Infest/.test(s));
  let mult = 1; const notes = [];
  if(tags.has("aoeAmp")){ if(aoe || dot){ mult *= 2; notes.push("4x AOE and status damage"); } else { mult *= 0.35; notes.push("no direct hit damage"); } }
  if(tags.has("noBabyBalls") && baby){ mult *= 0.3; notes.push("no baby balls"); }
  if(tags.has("moreBalls") && /chance/i.test(e.description||"")){ mult *= 1.2; notes.push("more balls means more procs"); }
  if(tags.has("pierce") && (aoe || /passes through/i.test(e.description||""))){ mult *= 1.15; }
  if(tags.has("backline") && /back|backstab/i.test(e.description||"")){ mult *= 1.4; notes.push("fires from the back"); }
  if(tags.has("wrap") && (dot || aoe)){ mult *= 1.1; }
  if(tags.has("fewerBalls") && e.tier === 2){ mult *= 0.75; notes.push("only 2 ball slots"); }
  // starters are free ingredients
  const starters = chars.map(c=>CHAR[c]?.ball).filter(Boolean);
  const nb = chainNeeds(name).bases;
  if(starters.some(s=>nb.has(s))){ mult *= 1.25; notes.push("uses a starting ball"); }
  return { mult, notes };
}
function teamSummary(chars){
  const tags = teamTags(chars), out = [];
  if(tags.has("aoeAmp")) out.push("Sisyphus multiplies AOE and status damage by 4 but deals no direct hit damage, so the coach favors AOE and damage over time.");
  if(tags.has("noBabyBalls")) out.push("No baby balls on this team, so summon builds are pushed down.");
  if(tags.has("moreBalls")) out.push("Lots of balls in the air, so chance-on-hit effects trigger more often.");
  if(tags.has("noPassives")) out.push("No passive slots, so the route is balls only.");
  if(tags.has("fewerBalls")) out.push("Only 2 ball slots, so the coach keeps the route short and leans on passives.");
  if(tags.has("backline")) out.push("Shots come from the back, so backstab balls get a boost.");
  if(tags.has("pierce")) out.push("Balls pierce, so AOE and pass-through balls sweep whole columns.");
  const starters = [...new Set(chars.map(c=>CHAR[c]?.ball).filter(b=>b && BASE.has(b)))];
  if(starters.length) out.push(`Starting with ${starters.join(" and ")}, so routes that use them get a head start.`);
  return out;
}
// passives tied to the team's hunters and what they evolve into
function teamPassiveGoals(chars){
  const out = [];
  D.basePassives.filter(p => p.character && (chars.includes(p.character) || chars.includes(p.alsoCharacter))).forEach(p => {
    D.evolvedPassives.filter(e => e.slots.some(s=>s.includes(p.name))).forEach(e => out.push({ name:e.name, from:p.name, hunter:p.character }));
  });
  return out;
}

/* ---------------------------------------------------------------------
   RNG awareness. Picks are random and rerolls cost something unless the
   player has free rerolls. Flexible routes use balls that feed many
   evolutions and recipes with "or" options, so a missed roll still leads
   somewhere.
   --------------------------------------------------------------------- */
function flexOf(base, spec, chars, on = ()=>true){
  return D.evolvedBalls.filter(e => on(e) && e.slots.some(sl=>sl.includes(base)) && (!spec || spec.mode==="custom" || valueFor(e.name, spec, chars) > 0)).length;
}
function altCount(name){ const r = recipeOf(name); return r ? r.slots.reduce((n,sl)=>n + (sl.length-1), 0) : 0; }
// rough odds label for a goal given how many fresh balls it still needs
function odds(fresh, alts, rerolls){
  const eff = Math.max(0, fresh - alts*0.5 - (rerolls==="free" ? 2 : 0));
  return eff <= 0.5 ? { id:"likely", label:"Likely" } : eff <= 1.5 ? { id:"possible", label:"Possible" } : { id:"long", label:"Long shot" };
}

/* ---------------------------------------------------------------------
   Route planner. spec = { mode:"damage"|"effect"|"element"|"custom", key, targets[] }
   Returns ranked goals that fit the slot budget and share ingredients.
   --------------------------------------------------------------------- */
function valueFor(name, spec, chars){
  const fit = teamFit(name, chars).mult, p = power(name);
  if(spec.mode === "damage") return p * fit;
  if(spec.mode === "effect"){ const m = matchesEffect(name, spec.key); return m ? (m*120 + p*0.6) * fit : 0; }
  if(spec.mode === "element"){ return chainNeeds(name).bases.has(spec.key) ? (120 + p*0.7) * fit : 0; }
  return 0;
}
function planRoute(spec, chars, opts = {}){
  const on = opts.on || (()=>true), owned = new Set(opts.owned || []), ballSlots = opts.ballSlots || 4;
  // Rerolls and reactor supply are the player's call, so the planner stays neutral about them.
  const exclude = new Set(opts.exclude || []);
  const tags = teamTags(chars);
  const have = new Set([...owned, ...chars.map(c=>CHAR[c]?.ball).filter(Boolean)]);
  let goals = [];
  if(spec.mode === "custom"){
    goals = (spec.targets||[]).map(n => { const nd = chainNeeds(n, have); const fresh = [...nd.bases].filter(b=>!have.has(b));
      return { name:n, ...nd, fresh, why:"Your pick" }; });
  } else {
    const maxGoals = ballSlots <= 2 ? 1 : ballSlots >= 8 ? 4 : 3;
    const pool = D.evolvedBalls.filter(e => on(e) && !exclude.has(e.name)).map(e => ({ name:e.name, v:valueFor(e.name, spec, chars) })).filter(x=>x.v>0);
    const chosen = [], used = new Set(have);
    for(let k=0; k<maxGoals; k++){
      let best = null;
      pool.forEach(c => {
        if(chosen.find(g=>g.name===c.name || g.steps.includes(c.name))) return;
        const need = chainNeeds(c.name, used);
        if(chosen.some(g => need.steps.includes(g.name))) return; // would eat a chosen goal
        const fresh = [...need.bases].filter(b=>!used.has(b));
        const total = new Set([...used, ...need.bases]).size - owned.size;
        if(total > ballSlots + 3) return;
        const shared = [...need.bases].filter(b=>used.has(b)).length;
        // every new ball holds a slot until a reactor consolidates it (balls cannot be dropped)
        const score = c.v / (1 + 0.5*fresh.length) * (1 + 0.15*shared) * (k ? 0.92 : 1);
        if(!best || score > best.score) best = { name:c.name, score, ...need, fresh };
      });
      if(!best) break;
      best.notes = teamFit(best.name, chars).notes;

      best.why = spec.mode === "damage" ? `Est. power ${power(best.name)}` :
                 spec.mode === "effect" ? `${EFFECT[spec.key].label}` : `Built from ${spec.key}`;
      chosen.push(best); best.bases.forEach(b=>used.add(b));
    }
    goals = chosen;
  }
  const passives = tags.has("noPassives") ? [] : teamPassiveGoals(chars);
  return { spec, goals, passives, team: teamSummary(chars) };
}

/* ---------------------------------------------------------------------
   Fusion Reactor. The player taps "Fusion Reactor dropped" and we rank the
   three choices the reactor offers. Rules (ballxpit.wiki.gg Fusion Reactor,
   Fusion Mechanics, Balls; PlayerEcho):
   - A ball can never be dropped; only evolution or fusion frees a slot.
   - Evolution: every named ingredient at level 3. The result starts at level 1
     and can be leveled, then evolved again or fused.
   - Fusion: two different, unfused, level 3 balls (base or evolved). Pairs that
     share a two-ball recipe can only evolve. A fused ball is final: it can not
     be fused again or evolved. It keeps both effects. Passives can not fuse.
   - Fission: always offered, random level-ups.
   - Furnace (Risen Ballbylon): fused balls can reach level 5.
   --------------------------------------------------------------------- */
function reactorOptions(state, goals, spec, chars, opts = {}){
  const on = opts.on || (()=>true);
  const balls = state.balls || [], pas = state.pas || [];
  const ownAll = new Set([...balls, ...pas].map(b=>b.n));
  const lv = {}; [...balls, ...pas].filter(b=>!b.fused).forEach(b => lv[b.n] = b.l);
  // what the route still needs, so we never spend an ingredient on the wrong thing
  const needFor = {};
  goals.forEach(g => { if(ownAll.has(g)) return; const nd = chainNeeds(g, ownAll);
    [...nd.bases, ...nd.steps.slice(0,-1)].forEach(x => { (needFor[x] = needFor[x] || []).push(g); }); });
  const evoAll = [...D.evolvedBalls.map(e=>({ ...e, kind:"evo" })), ...D.evolvedPassives.map(e=>({ ...e, kind:"epas" }))];
  const evolve = evoAll.filter(r => on(r) && !ownAll.has(r.name) && r.slots.every(sl => sl.some(o => (lv[o]||0) >= 3))).map(r => {
    const parts = r.slots.map(sl => sl.find(o => (lv[o]||0) >= 3));
    const gi = goals.indexOf(r.name), stepFor = needFor[r.name];
    let score = power(r.name) + (spec && spec.mode!=="custom" ? valueFor(r.name, spec, chars)*0.5 : 0), why = `Est. power ${power(r.name)}`;
    if(gi >= 0){ score += 2000 - gi*100; why = gi===0 ? "Your next route goal" : "On your route"; }
    else if(stepFor){ score += 1500; why = `Step toward ${stepFor[0]}`; }
    const clash = gi < 0 && !stepFor ? parts.find(p => needFor[p]) : null;
    if(clash){ score -= 800; why += `. Uses your ${clash}, which ${needFor[clash][0]} needs`; }
    return { kind:"evolve", name:r.name, rkind:r.kind, parts, score, why, clash: !!clash, frees: parts.length - 1 };
  }).sort((a,b)=>b.score-a.score);

  const l3 = balls.filter(b => !b.fused && b.l >= 3).map(b=>b.n);
  const fuse = [];
  const val = x => EVO[x] ? 300 + power(x) : power(x);
  for(let i=0;i<l3.length;i++) for(let j=i+1;j<l3.length;j++){
    const a = l3[i], b = l3[j];
    const shared = D.evolvedBalls.some(e => on(e) && e.slots.length===2 && e.slots.some(s=>s.includes(a)) && e.slots.some(s=>s.includes(b)));
    if(shared) continue; // the reactor only offers evolution for these two
    const warn = [a,b].filter(x=>needFor[x]).map(x=>`${x} is still needed for ${needFor[x][0]}`);
    const openEvo = x => !EVO[x] && D.evolvedBalls.some(e => on(e) && !ownAll.has(e.name) && e.slots.some(s=>s.includes(x)));
    let score = val(a) + val(b);
    if(spec && spec.mode==="effect") score += [a,b].filter(x=>EVO[x] && matchesEffect(x, spec.key)).length * 150;
    if(warn.length) score -= 1000;
    const superBall = !!(EVO[a] && EVO[b]);
    const order = ["Stone","Erosion"].every(x=>[a,b].includes(x)) ? "Unconfirmed: one wiki page says fusion order matters here (Stone first). Order follows which ball you got first." : "";
    fuse.push({ kind:"fuse", parts:[a,b], score, warn, superBall, final: !openEvo(a) && !openEvo(b), order,
      why: superBall ? "Super ball: two evolutions stacked in one slot" : "Keeps both effects and frees a slot" });
  }
  fuse.sort((x,y)=>y.score-x.score);

  // decision order: route evolution, then the better of a clean evolution or a clean fusion, else fission
  let best = { kind:"fission", why:"Nothing on your route is ready, and fusing now would spend balls you still need. Take the level-ups." };
  const goodFuse = fuse.find(f => !f.warn.length && f.final);
  const goodEvo = evolve.find(e => !e.clash);
  if(evolve[0] && evolve[0].score >= 1500) best = evolve[0];
  else if(goodFuse && (!goodEvo || goodFuse.score > goodEvo.score)) best = goodFuse;
  else if(goodEvo) best = goodEvo;
  return { evolve, fuse, best, furnace: !!opts.furnace };
}

window.COACH = { EFFECTS, EFFECT, PASSIVE_WORDS, valueFor, chainNeeds, chainContains, power, matchesEffect, teamFit, teamSummary, teamPassiveGoals, planRoute, reactorOptions, BASE, recipeOf };
})();
