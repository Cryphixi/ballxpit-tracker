/* Run planner (handoff section 6, layer 3). Pure functions, no DOM: the same code runs in the app and in Node tests.

   The run is a search problem.
     state   = { chars, balls:[{n,l,fused,parts}], pas:[{n,l}], goals:[names] }
     actions = take   one thing a level-up offers (a new base ball or passive, or a level on one you own)
               evolve at a Fusion Reactor (every ingredient at level 3; the ingredients are used up)
               fuse   at a Fusion Reactor (two different unfused level-3 balls with no recipe together)
   A beam search looks a few level-ups ahead and keeps the best plans at each depth. Each plan is scored by
   expected value: the gain from a take counts as much as the chance a level-up offers it, and a reactor
   step counts as much as the take that made it possible.

   Unconfirmed game facts, kept in one place and shown as unconfirmed in the UI:
     OFFER_SIZE  how many choices a level-up shows (3 assumed)
     equal odds  every eligible item is assumed equally likely to be offered
     re-offer    a base ball used up by an evolution is assumed to show up in offers again
     reactor     the plan assumes a Fusion Reactor is there when an evolution or fusion is ready
   Needs GAME_DATA, COACH and RULES. Exposes window.PLANNER (browser) or module.exports.make (Node). */
(function(root){
"use strict";
function make(D, C, R){
  const ASSUME = { OFFER_SIZE: 3, equalOdds: true, reoffer: true, reactorReady: true };
  // tuning weights for the value of a state (coach heuristics, not game facts)
  const W = { lvlBase: 0.6, lvlStep: 0.4, passive: 0.5, goalDone: 1.0, goalProgress: 0.6, goalDecay: 0.2 };

  const BASE_BALLS = D.baseBalls.map(b => b.name), BASE_PAS = D.basePassives.map(p => p.name);
  const BASE_BALL_SET = new Set(BASE_BALLS), BASE_PAS_SET = new Set(BASE_PAS);
  const EVO = Object.fromEntries(D.evolvedBalls.map(e => [e.name, e]));
  const EPAS = Object.fromEntries(D.evolvedPassives.map(e => [e.name, e]));
  const byName = Object.fromEntries([...D.baseBalls, ...D.basePassives, ...D.evolvedBalls, ...D.evolvedPassives].map(x => [x.name, x]));

  // s.slots, when given, are the run's real slot counts (from the game); otherwise they come from the team
  const limOf = s => s.slots || R.slotLimits(s.chars);
  const clone = s => ({ chars: s.chars.slice(), goals: (s.goals||[]).slice(), focus: s.focus || null, slots: s.slots || null,
    balls: s.balls.map(b => Object.assign({}, b, b.parts ? { parts: b.parts.slice() } : {})), pas: (s.pas||[]).map(p => Object.assign({}, p)) });
  const isPassiveName = n => BASE_PAS_SET.has(n) || !!EPAS[n];
  const maxLvl = (x, opts) => x.fused && opts.furnace ? 5 : 3;
  const ownedNames = s => new Set(s.balls.concat(s.pas).map(x => x.n));
  const find = (s, n) => s.balls.find(x => x.n === n) || s.pas.find(x => x.n === n);
  const sig = s => s.balls.map(b => b.n + ":" + b.l).sort().join(",") + "|" + s.pas.map(p => p.n + ":" + p.l).sort().join(",");

  /* ------------------------------------------------------------ legal actions */
  function takeOptions(s, opts){
    const on = opts.on || (() => true), lim = limOf(s), out = [];
    s.balls.concat(s.pas).forEach(x => { if(x.l < maxLvl(x, opts) && !x.fused) out.push(x.n); });
    if(s.balls.length < lim.b) BASE_BALLS.forEach(n => { if(on(byName[n]) && !find(s, n)) out.push(n); });
    if(s.pas.length < lim.p) BASE_PAS.forEach(n => { if(on(byName[n]) && !find(s, n)) out.push(n); });
    return out;
  }
  function reactorOptions(s, opts){
    const on = opts.on || (() => true), out = [];
    R.legalEvolutions(s, on).forEach(r => out.push({ t: "evolve", n: r.name }));
    if(opts.fuse !== false) R.legalFusions(s, s.chars, on).forEach(([a, b]) => out.push({ t: "fuse", a, b, n: `${a} x ${b}` }));
    return out;
  }
  // the ingredients an evolution uses up: per slot, the first option you own at level 3
  function ingredients(s, name){
    const r = EVO[name] || EPAS[name]; if(!r) return null;
    const picks = [];
    for(const sl of r.slots){
      const o = sl.find(opt => { const x = find(s, opt); return x && !x.fused && x.l >= 3 && !picks.includes(opt); });
      if(!o) return null; picks.push(o);
    }
    return picks;
  }
  function apply(s, a, opts){
    const t = clone(s);
    if(a.t === "take"){
      const have = find(t, a.n);
      if(have) have.l = Math.min(maxLvl(have, opts), have.l + 1);
      else (isPassiveName(a.n) ? t.pas : t.balls).push({ n: a.n, l: 1 });
    } else if(a.t === "evolve"){
      const used = ingredients(t, a.n);
      t.balls = t.balls.filter(x => x.fused || !used.includes(x.n));
      t.pas = t.pas.filter(x => !used.includes(x.n));
      (EVO[a.n] ? t.balls : t.pas).push({ n: a.n, l: 1 });
    } else if(a.t === "fuse"){
      t.balls = t.balls.filter(x => x.fused || (x.n !== a.a && x.n !== a.b));
      t.balls.push({ n: a.n, l: 3, fused: true, parts: [a.a, a.b] });
    }
    return t;
  }
  // independent check used by the tests and as a guard before a plan is shown
  function isLegal(s, a, opts){
    const lim = limOf(s), on = opts.on || (() => true);
    if(a.t === "take"){
      const x = find(s, a.n);
      if(x) return !x.fused && x.l < maxLvl(x, opts);
      if(!byName[a.n] || !on(byName[a.n])) return false;
      if(BASE_BALL_SET.has(a.n)) return s.balls.length < lim.b;
      if(BASE_PAS_SET.has(a.n)) return s.pas.length < lim.p;
      return false; // evolved things never come from a level-up
    }
    if(a.t === "evolve") return !find(s, a.n) && !!ingredients(s, a.n) && on(byName[a.n]);
    if(a.t === "fuse") return R.legalFusions(s, s.chars, on).some(([p, q]) => (p === a.a && q === a.b) || (p === a.b && q === a.a));
    return false;
  }

  /* ------------------------------------------------------------ chance and value */
  // equal odds (unconfirmed): each eligible item is in an offer of OFFER_SIZE with chance size / pool
  function offerChance(s, opts){
    const pool = takeOptions(s, opts).length;
    return pool ? Math.min(1, ASSUME.OFFER_SIZE / pool) : 0;
  }
  const needMemo = new Map();
  function needsOf(g, haveNames){
    const k = g + "|" + haveNames.slice().sort().join(",");
    let v = needMemo.get(k);
    if(!v){ v = C.chainNeeds(g, new Set(haveNames)); if(needMemo.size > 20000) needMemo.clear(); needMemo.set(k, v); }
    return v;
  }
  function progress(g, s){
    const own = {}; s.balls.concat(s.pas).forEach(x => { if(!x.fused) own[x.n] = Math.max(own[x.n] || 0, x.l); });
    const need = needsOf(g, Object.keys(own));
    const bases = [...need.bases]; if(!bases.length) return 0;
    // a step you still have to make counts half, so a route that is further along scores higher
    const done = bases.reduce((a, b) => a + Math.min(own[b] || 0, 3) / 3, 0) / bases.length;
    return done / (1 + 0.5 * Math.max(0, need.steps.length - 1));
  }
  function value(s, opts){
    const P = opts.power || C.power;
    const pw = x => x.fused ? (x.parts || []).reduce((a, p) => a + P(p), 0) : P(x.n);
    let v = 0;
    s.balls.concat(s.pas).forEach(x => {
      const lv = W.lvlBase + W.lvlStep * Math.min(x.l, 3) / 3;
      v += pw(x) * lv * (isPassiveName(x.n) ? W.passive : 1);
    });
    const have = ownedNames(s);
    (s.goals || []).forEach((g, i) => {
      const wi = Math.max(0.2, 1 - W.goalDecay * i);
      v += have.has(g) ? W.goalDone * P(g) * wi : W.goalProgress * P(g) * wi * progress(g, s);
    });
    return v;
  }

  /* ------------------------------------------------------------ beam search */
  // new things worth looking at: in a goal's chain, or in a recipe with something you own. Levels on what you own always count.
  const RECIPE_MATES = {};
  [...D.evolvedBalls, ...D.evolvedPassives].forEach(r => { const all = r.slots.flat(); all.forEach(a => { (RECIPE_MATES[a] = RECIPE_MATES[a] || new Set()); all.forEach(b => { if(b !== a) RECIPE_MATES[a].add(b); }); }); });
  function searchTakes(s, opts, goalBases){
    const have = ownedNames(s);
    return takeOptions(s, opts).filter(n => have.has(n) || goalBases.has(n) || [...have].some(h => RECIPE_MATES[h] && RECIPE_MATES[h].has(n)));
  }
  function search(start, opts = {}){
    const depth = opts.depth || 4, beam = opts.beam || 10;
    const goalBases = new Set(); (start.goals || []).forEach(g => C.chainNeeds(g).bases.forEach(b => goalBases.add(b)));
    const vMemo = new Map(), value_ = s => { const k = sig(s); let v = vMemo.get(k); if(v == null){ v = value(s, opts); vMemo.set(k, v); } return v; };
    const v0 = value_(start);
    let frontier = [{ s: start, steps: [], ev: v0, v: v0, p: 1 }];
    // q: the chance this step happens. A take: the chance a level-up offers it. A reactor step: the chance of the take before it.
    const extend = (node, a, p) => {
      const s2 = apply(node.s, a, opts), v2 = value_(s2);
      const q = a.t === "take" ? p : (node.q == null ? 1 : node.q);
      return { s: s2, steps: node.steps.concat([Object.assign({ p: q }, a)]), v: v2, q, p: node.p * q, ev: node.ev + q * (v2 - node.v) };
    };
    for(let d = 0; d < depth; d++){
      const next = [];
      for(const node of frontier){
        // one reactor action may come before this level-up (assumes a reactor is there; unconfirmed)
        // the next event is a level-up, so the first step is always a take
        const pre = [node, ...(d === 0 || node.steps[node.steps.length - 1].t !== "take" ? [] : reactorOptions(node.s, opts).map(a => extend(node, a, 1)))];
        for(const n of pre){
          // the first step always considers everything the level-up really offered
          let takes = d === 0 && (opts.first || (opts.offered && opts.offered.length)) ? takeOptions(n.s, opts) : searchTakes(n.s, opts, goalBases);
          if(d === 0 && opts.first) takes = takes.filter(t => t === opts.first);
          else if(d === 0 && opts.offered && opts.offered.length) takes = takes.filter(t => opts.offered.includes(t));
          const p = d === 0 && (opts.first || (opts.offered && opts.offered.length)) ? 1 : offerChance(n.s, opts);
          takes.forEach(t => next.push(extend(n, { t: "take", n: t }, p)));
        }
      }
      if(!next.length) break;
      const seen = new Set();
      frontier = next.sort((a, b) => b.ev - a.ev).filter(n => { const k = sig(n.s) + "#" + n.steps[0]?.n; if(seen.has(k)) return false; seen.add(k); return true; }).slice(0, beam);
    }
    // a final reactor action after the last level-up
    const last = [];
    frontier.forEach(n => { last.push(n); reactorOptions(n.s, opts).forEach(a => last.push(extend(n, a, 1))); });
    const best = last.sort((a, b) => b.ev - a.ev)[0];
    return best ? Object.assign(best, { notes: reuseNotes(start, best.steps, opts), chance: best.p, gain: best.ev - v0 }) : null;
  }

  /* ------------------------------------------------------------ what the plan has to tell the player
     "Hemorrhage uses your Iron, so Bomb needs Iron again." */
  function reuseNotes(start, steps, opts){
    const notes = [], seen = new Set();
    let s = clone(start);
    const goals = (start.goals || []).slice();
    steps.forEach(a => {
      if(a.t === "evolve"){
        const used = ingredients(s, a.n) || [];
        const after = apply(s, a, opts), have = ownedNames(after);
        used.forEach(u => {
          if(have.has(u)) return;
          // a later goal, or a later planned evolution, that needs this ball again
          const later = steps.slice(steps.indexOf(a) + 1).filter(x => x.t === "evolve").map(x => x.n)
            .concat(goals.filter(g => g !== a.n && !have.has(g)));
          const who = later.find(g => C.chainNeeds(g, have).bases.has(u));
          if(who && !seen.has(a.n + u + who)){ seen.add(a.n + u + who); notes.push({ by: a.n, ball: u, for: who, text: `${a.n} uses your ${u}, so ${who} needs ${u} again.` }); }
        });
        s = after;
      } else s = apply(s, a, opts);
    });
    return notes;
  }

  /* ------------------------------------------------------------ rank level-up picks */
  function rank(state, names, opts = {}){
    return names.map(n => {
      if(!isLegal(state, { t: "take", n }, opts)) return { name: n, ev: -Infinity, legal: false, plan: null };
      const plan = search(state, Object.assign({}, opts, { first: n }));
      return { name: n, ev: plan ? plan.ev : -Infinity, legal: true, plan };
    }).sort((a, b) => b.ev - a.ev);
  }
  function describe(step){
    if(step.t === "take") return step.n;
    if(step.t === "evolve") return `evolve ${step.n}`;
    return `fuse ${step.a} + ${step.b}`;
  }

  return { ASSUME, W, search, rank, apply, isLegal, takeOptions, reactorOptions, offerChance, value, progress, reuseNotes, describe, ingredients };
}
if(typeof module !== "undefined" && module.exports) module.exports = { make };
else root.PLANNER = make(root.GAME_DATA, root.COACH, root.RULES);
})(typeof window !== "undefined" ? window : globalThis);
