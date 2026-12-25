/* Run screen: team row, mod status, balls and passives, Fusion Reactor button, Current Run, level-up picks, history. */
(function(){
"use strict";
const A = window.APP, S = A.S, D = A.D, C = window.COACH, ITEMS = A.ITEMS, esc = A.esc;

/* ------------------------------------------------------------ recommender weights (easy to tune) */
const W = A.W = { goal:90, goalLevel:60, focus:30, crowd:-35, completes:100, readyNow:120, starts:40, charPas:30, feeds:20, nearReady:10, plainLevel:8, slotsFull:-50, wonBefore:15 };

A.evolutionsReady = (run = S.run) => {
  if(!run) return [];
  const own = A.ownedMap(run);
  run.balls.filter(b=>b.fused).forEach(b=>delete own[b.n]);
  return A.RECIPES.filter(r => A.on(r) && r.slots.every(s => s.some(o => (own[o]||0) >= 3)) && !run.balls.concat(run.pas).find(x=>x.n===r.name));
};

A.pathLabel = f => {
  if(!f) return "";
  if(f.mode === "damage") return "most damage";
  if(f.mode === "effect") return C.EFFECT[f.key] ? C.EFFECT[f.key].short.toLowerCase() : "effect";
  if(f.mode === "element") return f.key + " element";
  if(f.starter) return "from your team";
  return "custom build";
};

A.scorePick = (name, run = S.run) => {
  const own = A.ownedMap(run), it = ITEMS[name], reasons = [];
  let s = 0; const lvlNow = own[name]||0, lvlNext = Math.min(A.maxLvl(name, run), lvlNow+1);
  const lim = A.slotLimits(run.chars), list = A.isBallKind(it.kind) ? run.balls : run.pas, cap = A.isBallKind(it.kind) ? lim.b : lim.p;
  let feeds = 0, bestRec = null;
  const recHit = (v, t) => { feeds++; if(!bestRec || v > bestRec[0]) bestRec = [v, t]; };
  A.RECIPES.filter(A.on).forEach(r => {
    const idx = r.slots.findIndex(sl => sl.includes(name)); if(idx < 0) return;
    // another ball you own already fills this slot, or you already made it: taking this one unlocks nothing new
    if(!lvlNow && r.slots[idx].some(o => o !== name && own[o])) return;
    if(own[r.name]) return;
    const others = r.slots.filter((_,i)=>i!==idx);
    const otherLv = others.map(sl => Math.max(0, ...sl.map(o=>own[o]||0)));
    if(otherLv.every(l=>l>0)){
      const partner = others.map(sl => sl.find(o=>own[o])).join(" + ");
      if(lvlNext >= 3 && otherLv.every(l=>l>=3)) recHit(W.readyNow, `Evolve-ready: ${r.name} with ${partner}`);
      else if(!lvlNow) recHit(W.completes, `Unlocks ${r.name} with your ${partner}`);
      else if(lvlNext === 2) recHit(W.nearReady, `One level from ${r.name}`);
    } else if(otherLv.some(l=>l>0) && !lvlNow){
      recHit(W.starts, `Starts ${r.name} with ${others.flat().find(o=>own[o])}`);
    }
  });
  if(bestRec){ s += bestRec[0]; reasons.push(bestRec); }
  if(feeds > 1){ const b = W.feeds*Math.min(3, feeds-1); s += b; reasons.push([b, `Feeds ${feeds} evolutions`]); if(bestRec) bestRec[1] += ` (+${feeds-1} more)`; }
  const ownSet = new Set(Object.keys(own)), routeBases = new Set();
  (run.goals||[]).concat(run.pgoals||[]).forEach((g,i) => {
    if(own[g]) return;
    const need = C.chainNeeds(g, ownSet); need.bases.forEach(b=>routeBases.add(b));
    if(!need.bases.has(name)) return;
    const wgt = (run.pgoals||[]).includes(g) ? 0.6 : 1 - 0.2*Math.min(i,3);
    const via = need.steps.length > 1 ? ` (via ${need.steps.slice(0,-1).join(", ")})` : "";
    if(!lvlNow){ const v = Math.round(W.goal*wgt); s += v; reasons.push([v, `Route: needed for ${g}${via}`]); }
    else if(lvlNow < 3){ const v = Math.round(W.goalLevel*wgt); s += v; reasons.push([v, run.focus && run.focus.starter && i === 0 ? `Route: levels a starter, ${g} gets closer` : `Route: get to lvl 3 for ${g}`]); }
  });
  const f = run.focus;
  if(f && f.mode !== "custom" && !lvlNow){
    if(it.kind === "ball"){
      const best = Math.max(0, ...A.D.evolvedBalls.filter(e=>A.on(e) && e.slots.some(sl=>sl.includes(name))).map(e=>C.valueFor(e.name, f, run.chars)));
      if(best > 0){ const v = Math.min(W.focus, Math.round(best/30)); s += v; reasons.push([v, `Fits your ${A.pathLabel(f)} path`]); }
    } else if(it.kind === "pas"){
      const re = C.PASSIVE_WORDS[f.mode === "effect" ? f.key : "damage"];
      if(re && re.test(it.d.description||"")){ s += 15; reasons.push([15, `Boosts your ${A.pathLabel(f)} path`]); }
    }
  }
  if(f && f.mode !== "custom" && (run.goals||[]).length){
    const routeMax = Math.max(...run.goals.map(g=>C.valueFor(g, f, run.chars)), 1);
    const piv = A.D.evolvedBalls.filter(e=>A.on(e) && !run.goals.includes(e.name) && e.slots.some(sl=>sl.includes(name)) && e.slots.every(sl=>sl.includes(name) || sl.some(o=>own[o])))
      .map(e=>({ e, v:C.valueFor(e.name, f, run.chars) })).sort((a,b)=>b.v-a.v)[0];
    if(piv && piv.v >= routeMax*0.8){ s += 25; reasons.push([25, `Pivot option: ${piv.e.name} is as strong as your route`]); }
  }
  if(!lvlNow && A.isBallKind(it.kind) && routeBases.size && !routeBases.has(name)){
    const missing = [...routeBases].filter(b=>!own[b] && C.BASE.has(b)).length;
    if(cap - list.length <= missing){ s += W.crowd; reasons.push([W.crowd, "Balls can't be dropped, so this would hold a slot your route needs"]); }
  }
  const ch = it.d.character, ch2 = it.d.alsoCharacter;
  if((ch && run.chars.includes(ch)) || (ch2 && run.chars.includes(ch2))){ s += W.charPas; reasons.push([W.charPas, `${A.shortName(run.chars.includes(ch)?ch:ch2)} passive`]); }
  if(lvlNow && !reasons.length){ s += W.plainLevel; reasons.push([W.plainLevel, `Levels ${name} to ${lvlNext}`]); }
  if(!lvlNow && list.length >= cap && s < W.starts){ s += W.slotsFull; reasons.push([W.slotsFull, "Slots are full and balls can't be dropped"]); }
  if(lvlNow >= A.maxLvl(name, run)){ s -= 40; reasons.push([-40, "Already max level"]); }
  const wins = S.runs.filter(r=>r.result==="win" && (r.chars||r.hunters||[]).some(c=>run.chars.includes(c)) && (r.made||[]).some(m=>A.RECIPES.find(x=>x.name===m && x.slots.some(sl=>sl.includes(name)))));
  if(wins.length){ s += W.wonBefore; reasons.push([W.wonBefore, `Part of ${wins.length} winning run${wins.length>1?"s":""} with this team`]); }
  reasons.sort((a,b)=>b[0]-a[0]);
  // a recipe this pick unlocks needs a ball a route goal will use up first: say so (handoff edge 7)
  let reuse = "";
  if(!lvlNow && A.isBallKind(it.kind)){
    const goalUses = new Map();
    (run.goals||[]).forEach(g => { if(own[g]) return; C.chainNeeds(g, ownSet).bases.forEach(b => { if(own[b] && !goalUses.has(b)) goalUses.set(b, g); }); });
    A.RECIPES.filter(A.on).some(r => {
      if((run.goals||[]).includes(r.name)) return false;
      const idx = r.slots.findIndex(sl => sl.includes(name)); if(idx < 0) return false;
      const used = r.slots.filter((_,i)=>i!==idx).map(sl => sl.find(o=>goalUses.has(o))).find(Boolean);
      if(used && r.slots.every((sl,i)=>i===idx || sl.some(o=>own[o]))){ reuse = `${goalUses.get(used)} uses your ${used}, so ${r.name} needs ${used} again later.`; return true; }
      return false;
    });
  }
  if(reuse && bestRec && bestRec[0] > W.starts){ s -= bestRec[0] - W.starts; bestRec[0] = W.starts; reasons.sort((a,b)=>b[0]-a[0]); }
  const route = reasons.find(r=>r[1].startsWith("Route:")), other = reasons.find(r=>!r[1].startsWith("Route:") && r[0] > 0);
  const plain = A.isBallKind(it.kind) ? "Nothing in your route uses it. It would hold a slot for the rest of the run." : "Nothing in your route uses it yet.";
  const why = route ? route[1] + (other ? ". " + other[1] : "") : reasons.length ? reasons[0][1] : plain;
  return { name, s, why, lvlNow, onRoute: !!route, reuse };
};

A.goalStatus = (g, run = S.run) => {
  const own = A.ownedMap(run), need = C.chainNeeds(g, new Set(Object.keys(own)));
  const bases = [...need.bases];
  const missing = bases.filter(b=>!own[b]), low = bases.filter(b=>own[b] && own[b] < 3);
  const done = bases.length - missing.length - low.length*0.5;
  let text = missing.length ? "Need " + missing.join(", ") : low.length ? low.map(b=>`${b} to lvl 3`).join(", ") : "Ready to evolve at the Fusion Reactor";
  if(missing.length && low.length) text += "; level " + low.join(", ");
  return { text, pct: bases.length ? Math.max(0, done/bases.length) : 0, steps: need.steps, missing, bases };
};

/* ------------------------------------------------------------ pieces */
function slotGrid(list, cap, kind){
  const run = S.run;
  const ready = new Set(); A.evolutionsReady().forEach(r=>r.slots.forEach(s=>s.forEach(o=>ready.add(o))));
  const ghosts = (run.goals||[]).length ? A.goalStatus(run.goals[0]).missing.filter(o => A.isBallKind(ITEMS[o] && ITEMS[o].kind) === (kind === "balls")) : [];
  let h = `<div class="slots">`;
  for(let i=0; i<Math.max(cap, list.length); i++){
    const x = list[i];
    if(x) h += `<button class="slot filled${ready.has(x.n) && x.l>=3 ? " ready":" owned"}" type="button" data-act="slot" data-name="${esc(x.n)}" aria-label="${esc(x.n)}, level ${x.l}">${A.spr(x.n)}<span class="nm">${esc(x.n)}</span>${A.pips(x.l, A.maxLvl(x.n))}</button>`;
    else if(ghosts.length){ const g = ghosts.shift(); h += `<a class="slot ghost" href="#codex/${encodeURIComponent(g)}" aria-label="Route needs ${esc(g)}">${A.spr(g)}<span class="nm">${esc(g)}</span><span class="badge route">route</span></a>`; }
    else h += `<div class="slot empty">empty</div>`;
  }
  return h + `</div>`;
}
function modLine(){
  const st = A.modStatus();
  if(st === "connected") return `<div class="note ok mod-line"><span class="grow"><b>Mod connected.</b> Balls, passives and levels update from the game.</span><a class="linkbtn" href="#log/mod">Manage</a></div>`;
  if(st === "pairing") return `<div class="note plain mod-line"><span class="grow">Pairing with the mod.</span><a class="linkbtn" href="#log/mod">Open</a></div>`;
  return "";
}
// the first goal is the team's starter evolution and nothing has been picked yet
function starterGoal(g){ const run = S.run; return !!(run.focus && run.focus.starter && run.goals[0] === g); }
function starterHint(g){
  const r = A.RECIPES.find(x=>x.name===g); if(!r) return "";
  const own = A.ownedMap(), ins = r.slots.map(sl => sl.find(o=>own[o]) || sl[0]);
  const ready = ins.every(n => (own[n]||0) >= 3);
  return ready ? `${ins.join(" and ")} are level 3. Evolve them at the next Fusion Reactor; it frees a slot.`
               : `Level ${ins.join(" and ")} to 3, then evolve them at the next Fusion Reactor. It frees a slot for your next ball.`;
}
function currentRunPanel(){
  const run = S.run, goals = run.goals||[], first = goals[0], lim = A.slotLimits(run.chars);
  const rest = goals.slice(1).map(g => { const st = A.goalStatus(g); return `
    <div class="item"><a class="row grow" href="#codex/${encodeURIComponent(g)}" style="text-decoration:none">${A.spr(g,"md")}
      <span class="info"><span class="nm">${esc(g)}</span><span class="mini">${st.bases.map(b=>`<span class="${st.missing.includes(b)?"":"glow-ok"}" title="${esc(b)}">${A.spr(b,"xs")}</span>`).join("")}</span>
      <span class="bar" aria-label="${Math.round(st.pct*100)} percent ready"><i style="width:${Math.round(st.pct*100)}%"></i></span></span></a>
      <button class="btn sm quiet" type="button" data-act="goal-front" data-name="${esc(g)}" aria-label="Make ${esc(g)} the next goal">${A.GLYPH.up}</button>
      <button class="btn sm quiet" type="button" data-act="goal-remove" data-name="${esc(g)}" aria-label="Drop goal ${esc(g)}">Drop</button></div>`; }).join("");
  return `<section class="fr" aria-labelledby="cr-h">
    <div class="hd"><h2 id="cr-h">Current Run</h2>${run.focus?`<span class="badge best">${esc(A.pathLabel(run.focus))}</span>`:""}</div>
    ${first ? `<div class="card"><div class="hd"><h3 style="font-size:22px">${starterGoal(first) ? "Free starter evolution" : "Next"}: ${esc(first)}</h3><button class="btn sm quiet" type="button" data-act="goal-remove" data-name="${esc(first)}">Drop</button></div>
      <p class="small">${esc(A.goalStatus(first).text)}</p>${A.treeHTML(first)}${starterGoal(first) ? `<p class="small">${esc(starterHint(first))}</p>` : ""}</div>` : `<p class="lead">No goal yet. Pick a path or aim for a ball and the level-up picks steer toward it.</p>`}
    ${rest ? `<div class="list">${rest}</div>` : ""}
    ${(run.pgoals||[]).length && lim.p ? `<p class="small">Passive goal: ${run.pgoals.map(esc).join(", ")}</p>` : ""}
    <div class="btn-row"><button class="btn" type="button" data-act="aim-sheet">Aim for a ball</button><a class="btn" href="#path">${goals.length?"Change goal":"Pick a path"}</a></div>
  </section>`;
}
/* the planner looks ahead from the run as it is now (handoff section 6, layer 3) */
A.planState = (run = S.run) => ({ chars: run.chars, slots: A.slotLimits(run.chars), balls: run.balls, pas: run.pas, goals: (run.goals||[]).concat(run.pgoals||[]) });
A.planOpts = (extra = {}) => Object.assign({ on: A.on, power: A.powerOf || C.power, furnace: !!S.settings.furnace, depth: 4, beam: 10 }, extra);
// rank names by the planner's expected value; the coach's scorePick still writes the reason in words
// re-rank only when the run, the offer, the goals or the settings change (a phone re-renders on every tap)
let rankMemo = { key: null, val: null };
A.rankPicks = (names, run = S.run, extra = {}) => {
  const key = JSON.stringify([names, run.chars, run.balls, run.pas, run.goals, run.pgoals, run.focus, extra, S.settings.dlc, S.settings.furnace, S.learned]);
  if(rankMemo.key === key) return rankMemo.val;
  const val = rankPicksNow(names, run, extra);
  rankMemo = { key, val };
  return val;
};
function rankPicksNow(names, run, extra){
  const P = window.PLANNER;
  const words = Object.fromEntries(names.map(n => [n, A.scorePick(n, run)]));
  if(!P) return names.map(n => Object.assign({ plan:null, ev:words[n].s }, words[n])).sort((a,b)=>b.s-a.s);
  return P.rank(A.planState(run), names, A.planOpts(extra)).filter(r => r.legal).map(r => Object.assign({}, words[r.name], { plan: r.plan, ev: r.ev }));
}
function planLine(p){
  const P = window.PLANNER; if(!p.plan || !P) return "";
  const rest = p.plan.steps.slice(1).map(P.describe);
  return rest.length ? `<span class="sub plan-line">Then: ${esc(rest.join(", "))}</span>` : "";
}
function picksPanel(){
  const run = S.run;
  const offered = run.offered.filter(n => ITEMS[n]);
  let ranked, intro = "";
  if(offered.length) ranked = A.rankPicks(offered);
  else {
    // nothing offered yet: rank what connects to the run, so the first level-up already has an answer
    const P = window.PLANNER, st = A.planState(run);
    const pool = P ? P.takeOptions(st, A.planOpts()) : [...A.D.baseBalls, ...A.D.basePassives].filter(A.on).map(x=>x.name);
    const short = pool.map(n => A.scorePick(n)).sort((a,b)=>b.s-a.s).slice(0, 8).map(x => x.name);
    ranked = A.rankPicks(short, run, { depth: 3, beam: 8 }).slice(0, 3);
    intro = `<p class="small">Nothing logged yet. Look for these first:</p>`;
  }
  // notes that hold whatever you pick show once above the list; the rest stay with their pick
  const planNotes = p => ((p.plan && p.plan.notes) || []).map(n => n.text);
  const shared = ranked.length ? planNotes(ranked[0]).filter(t => ranked.every(p => planNotes(p).includes(t))) : [];
  const rows = ranked.map((p,i)=>{
    const notes = [...new Set([p.reuse, ...planNotes(p)].filter(t => t && !shared.includes(t)))];
    return `
    <div class="item pick${i===0?" best":""}">${A.spr(p.name)}
      <span class="info"><span class="nm">${esc(p.name)}${i===0?`<span class="badge best">Best</span>`:""}${p.onRoute?`<span class="badge route">route</span>`:""}${p.lvlNow?`<span class="badge lvl">lvl ${p.lvlNow}</span>`:""}</span><span class="sub">${esc(p.why)}</span>${planLine(p)}${notes.map(t=>`<span class="note gold reuse">${esc(t)}</span>`).join("")}</span>
      ${offered.length ? `<button class="btn sm${i===0?" primary":" ok"}" type="button" data-act="take" data-name="${esc(p.name)}">Take</button>` : ""}
    </div>`; }).join("");
  const P = window.PLANNER;
  return `<section class="fr" aria-labelledby="lu-h">
    <div class="hd"><h2 id="lu-h">${run.picks.length ? "Level up picks" : "First level-up"}</h2>${offered.length?`<button class="btn sm quiet" type="button" data-act="clear-offered">Clear</button>`:`<span class="small">what did the game offer?</span>`}</div>
    ${intro}${shared.map(t=>`<div class="note gold">${esc(t)}</div>`).join("")}<div class="list">${rows}</div>
    ${P ? `<p class="small">Looks ${A.planOpts().depth} level-ups ahead. <span class="badge unconfirmed">unconfirmed</span> Assumes a level-up shows ${P.ASSUME.OFFER_SIZE} choices, every ball is equally likely, a used-up ball can be offered again, and a Fusion Reactor turns up when an evolution is ready.</p>` : ""}
    <button class="btn wide ok" type="button" data-act="offer-sheet">${offered.length?"Change what was offered":"What did the game offer?"}</button>
  </section>`;
}
function historyPanel(){
  const open = !!A.open.hist, last = S.runs.slice(0,3);
  return `<section class="fr">
    ${A.dd("hist", "Run history", `${S.runs.length} logged`, open)}
    <div id="dd-hist" class="dd-body" ${open?"":"hidden"}>
      ${last.length ? last.map(A.runCard).join("") : `<p class="small">No runs logged yet.</p>`}
      <a class="btn wide" href="#log/run">Log a finished run</a>
    </div></section>`;
}

/* ------------------------------------------------------------ views */
function renderNoRun(){
  const chars = A.team();
  return `<div class="cols"><div class="col">
    <section class="fr" aria-labelledby="ready-h">
      <h2 id="ready-h">Ready to drop in?</h2>
      ${A.teamRow(chars)}
      <p class="lead">Pick a goal for this team, then tap what the game offers at each level up. The coach ranks your choices and logs the run.</p>
      ${chars.length ? `<a class="btn primary wide" href="#path">Plan a run with ${esc(chars.map(A.shortName).join(" + "))}</a>`
                     : `<a class="btn primary wide" href="#team">Pick your hunters</a>`}
    </section></div>
    <div class="col side">
      ${S.runs[0] ? `<section class="fr"><h2>Last run</h2>${A.runCard(S.runs[0])}<a class="btn" href="#log">All runs</a></section>` : ""}
      <section class="fr"><h2>How it works</h2>
        <p class="lead">Team: choose one or two hunters. Path: pick a goal and see the route as recipe trees. Run: log level-up picks, and tap Fusion Reactor dropped when you pick one up. Log: record the end screen so the coach learns how hard your balls really hit.</p></section>
    </div></div>`;
}
A.view("run", {
  tab:"run", title:"Run", sub: () => S.run ? "Run companion" : "New run",
  render(){
    const run = S.run;
    if(!run) return renderNoRun();
    const lim = A.slotLimits(run.chars), ready = A.evolutionsReady();
    return `<div class="cols"><div class="col">
      <section class="fr" aria-labelledby="run-h">
        <h2 id="run-h" class="sr-only">Current loadout</h2>
        <div class="row">${A.teamRow(run.chars)}</div>
        <div class="row"><span class="grow small">Started ${new Date(run.start).toLocaleTimeString([], { hour:"2-digit", minute:"2-digit" })}</span>
          <button class="btn sm quiet" type="button" data-act="undo" ${S.undo.length?"":"disabled"}>Undo${S.undo.length?` (${S.undo.length})`:""}</button></div>
        ${modLine()}
        <div class="hd"><h3>Balls</h3><span class="count">${run.balls.length}/${lim.b}</span></div>
        ${slotGrid(run.balls, lim.b, "balls")}
        ${lim.p ? `<div class="hd"><h3>Passives</h3><span class="count">${run.pas.length}/${lim.p}</span></div>${slotGrid(run.pas, lim.p, "pas")}`
                : `<p class="small">No passive slots for this team.</p>`}
        <a class="btn primary wide reactor-btn" href="#reactor">${A.icon("reactor","md")}<span><b>Fusion Reactor dropped</b><small>${ready.length ? `${ready.length} evolution${ready.length>1?"s":""} ready` : "Tap when you pick one up"}</small></span></a>
      </section>
      ${currentRunPanel()}
    </div><div class="col side">
      ${picksPanel()}
      ${historyPanel()}
      <div class="btn-row"><button class="btn danger" type="button" data-act="end-run">End run</button></div>
    </div></div>`;
  }
});

/* ------------------------------------------------------------ actions */
A.takeItem = (name) => {
  const run = S.run; A.snapshot();
  const it = ITEMS[name]; const list = A.isBallKind(it.kind) ? run.balls : run.pas;
  const have = list.find(x=>x.n===name);
  if(have) have.l = Math.min(A.maxLvl(name), have.l+1); else list.push({ n:name, l:1 });
  run.picks.push({ t: Date.now(), took: name, offered: run.offered.slice() });
  run.offered = []; A.buzz(); A.commitRun();
  A.toast(have ? `${name} to level ${have.l}` : `Added ${name}`);
};
A.ACT.take = el => A.takeItem(el.dataset.name);
A.ACT["clear-offered"] = () => { A.snapshot(); S.run.offered = []; A.commitRun(); };
A.ACT.undo = () => { if(S.undo.length){ S.run = JSON.parse(S.undo.pop()); A.save(A.KEYS.undo, S.undo); A.commitRun(); A.toast("Undone"); } };
A.ACT["goal-remove"] = el => { A.snapshot(); S.run.goals = S.run.goals.filter(g=>g!==el.dataset.name); A.commitRun(); };
A.ACT["goal-front"] = el => { const n = el.dataset.name; A.snapshot(); S.run.goals = [n, ...S.run.goals.filter(g=>g!==n)]; A.commitRun(); };
A.ACT["end-run"] = () => A.go("#log/run");

let offerSel = [];
function offerGrid(q){
  const run = S.run, lim = A.slotLimits(run.chars), own = A.ownedMap();
  const pool = [...A.D.baseBalls, ...(lim.p ? A.D.basePassives : [])].filter(A.on);
  return pool.filter(x=>!q || x.name.toLowerCase().includes(q)).sort((a,b)=>(own[b.name]?1:0)-(own[a.name]?1:0) || a.name.localeCompare(b.name)).map(x=>
    `<button class="tile${own[x.name]?" owned":""}" type="button" data-act="offer-tog" data-name="${esc(x.name)}" aria-pressed="${offerSel.includes(x.name)}">${A.spr(x.name)}<span class="nm">${esc(x.name)}</span>${own[x.name]?`<span class="meta">lvl ${own[x.name]}</span>`:""}</button>`).join("");
}
A.ACT["offer-sheet"] = () => {
  offerSel = S.run.offered.slice();
  A.openSheet("What did the game offer?", `<p class="lead">Tap up to 4. Things you own are listed first.</p>
    <label class="field">Search<input class="input" type="search" id="offer-q" autocomplete="off"></label>
    <div class="tiles" id="offer-grid">${offerGrid("")}</div>
    <button class="btn primary wide" type="button" data-act="offer-done">Rank <span id="offer-n">${offerSel.length}</span> picks</button>`);
  A.$("#offer-q").addEventListener("input", e => { A.$("#offer-grid").innerHTML = offerGrid(e.target.value.toLowerCase()); });
};
A.ACT["offer-tog"] = el => {
  const n = el.dataset.name, i = offerSel.indexOf(n);
  if(i >= 0) offerSel.splice(i,1); else if(offerSel.length < 4) offerSel.push(n); else { A.toast("Up to 4 picks"); return; }
  el.setAttribute("aria-pressed", offerSel.includes(n)); A.$("#offer-n").textContent = offerSel.length; A.buzz();
};
A.ACT["offer-done"] = () => { A.snapshot(); S.run.offered = offerSel.slice(); A.closeSheet(); A.commitRun(); };

A.ACT.slot = el => {
  const n = el.dataset.name, own = A.ownedMap(), l = own[n], parts = A.fusedParts(n);
  A.openSheet(n, `<div class="row">${A.spr(n,"lg")}${A.pips(l, A.maxLvl(n))}</div>
    <p class="lead">${parts ? `Fused from ${esc(parts.join(" and "))}. Keeps both effects. It can't be fused again or evolved.` : esc((ITEMS[n] && ITEMS[n].d.description) || "")}</p>
    <div class="btn-row"><button class="btn quiet" type="button" data-act="lvl" data-name="${esc(n)}" data-d="-1" ${l<=1?"disabled":""}>Level down</button>
      <button class="btn ok" type="button" data-act="lvl" data-name="${esc(n)}" data-d="1" ${l>=A.maxLvl(n)?"disabled":""}>Level up</button></div>
    <div class="btn-row"><button class="btn danger" type="button" data-act="remove" data-name="${esc(n)}">Remove (logged by mistake)</button>${parts?"":`<a class="btn" href="#codex/${encodeURIComponent(n)}" data-act="sheet-nav">Recipes</a>`}</div>
    <p class="small">In the game a ball can't be dropped. Remove only fixes a wrong tap here.</p>`);
};
A.ACT["sheet-nav"] = el => { A.closeSheet(); A.go(el.getAttribute("href")); };
A.ACT.lvl = el => { A.snapshot(); const n = el.dataset.name; const x = S.run.balls.concat(S.run.pas).find(x=>x.n===n); x.l = Math.max(1, Math.min(A.maxLvl(n), x.l + (+el.dataset.d))); A.closeSheet(); A.commitRun(); A.buzz(); };
A.ACT.remove = el => { A.snapshot(); const n = el.dataset.name; S.run.balls = S.run.balls.filter(x=>x.n!==n); S.run.pas = S.run.pas.filter(x=>x.n!==n); A.closeSheet(); A.commitRun(); };

function aimList(q){
  const own = A.ownedMap(), have = new Set(Object.keys(own));
  return A.RECIPES.filter(A.on).filter(r=>!own[r.name] && (!q || r.name.toLowerCase().includes(q))).map(r => { const nd = C.chainNeeds(r.name, have); const miss = [...nd.bases].filter(b=>!own[b]); return { r, nd, miss }; })
    .sort((a,b)=>a.miss.length-b.miss.length || a.r.name.localeCompare(b.r.name)).slice(0,60).map(({r,nd,miss})=>
    `<button class="item" type="button" data-act="aim" data-name="${esc(r.name)}">${A.spr(r.name)}<span class="info"><span class="nm">${esc(r.name)}${r.tier===2?`<span class="badge lvl">T2</span>`:""}${A.dlcBadge(r)}</span>
      <span class="sub">${miss.length?`Needs ${miss.length} more: ${esc(miss.join(", "))}`:"You have every base ball"}${nd.steps.length>1?`. Via ${esc(nd.steps.slice(0,-1).join(", "))}`:""}</span></span></button>`).join("");
}
A.ACT["aim-sheet"] = () => {
  A.openSheet("Aim for a ball", `<p class="lead">Closest to done first. It becomes your next goal and the picks steer toward every base ball it needs.</p>
    <label class="field">Search evolutions<input class="input" type="search" id="aim-q" autocomplete="off"></label><div class="list" id="aim-list">${aimList("")}</div>`);
  A.$("#aim-q").addEventListener("input", e => { A.$("#aim-list").innerHTML = aimList(e.target.value.toLowerCase()); });
};
A.ACT.aim = el => {
  const n = el.dataset.name; if(!S.run){ A.toast("Start a run first"); return; }
  A.snapshot(); S.run.goals = [n, ...S.run.goals.filter(g=>g!==n)]; if(!S.run.focus) S.run.focus = { mode:"custom" };
  A.closeSheet(); A.save(A.KEYS.run, S.run); A.toast(`Aiming for ${n}`); A.go("#run");
};
})();
