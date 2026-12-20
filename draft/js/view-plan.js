/* Planning screens: Choose a path, Effects, Element, My build, Custom, Suggested route. */
(function(){
"use strict";
const A = window.APP, S = A.S, D = A.D, C = window.COACH, R = window.RULES, ITEMS = A.ITEMS, esc = A.esc, G = A.GLYPH;

/* in-memory planning state (not saved: a plan becomes part of the run when accepted) */
const P = A.plan = { exclude:[], build:[], custom:[], sort:"high", effect:null, effSel:[], tier:"t2", tree:null, memTab:"freq" };

/* coach power, later blended with learned damage (Phase 3 hook) */
/* Coach power blended with what your logged runs taught it (edge 17): w = runs / (runs + 3).
   Your damage share for a ball is compared with your average share across logged balls, so one
   ball that hits twice as hard as your usual ball counts as roughly twice the guess. */
A.learnedFor = (n) => {
  const L = S.learned[n]; if(!L || !L.runs) return null;
  const all = Object.values(S.learned).filter(x => x && x.runs && x.avgShare > 0);
  if(all.length < 2) return null; // nothing to compare against yet
  const mean = all.reduce((a,x)=>a+x.avgShare,0) / all.length;
  const ratio = Math.max(0.25, Math.min(4, L.avgShare / mean));
  return { runs: L.runs, power: C.power(n) * ratio };
};
A.powerInfo = (n) => R.blendPower(C.power(n), A.learnedFor(n));
A.powerOf = (n) => A.powerInfo(n).power;
A.powerNote = (n) => { const p = A.powerInfo(n); return p.runs ? ` (from ${p.runs} run${p.runs>1?"s":""})` : ""; };
A.planChars = () => S.run ? S.run.chars : A.team();
const midRun = () => !!S.run;

/* --------------------------------------------------------------------- Choose a path */
A.view("path", {
  tab:"run", title:"Choose a path", sub: () => midRun() ? "Change path" : "New run",
  render(){
    const chars = A.planChars();
    if(!chars.length) return noTeam();
    return `<section class="fr" aria-labelledby="path-h">
      <h2 id="path-h">${midRun() ? "Change your path" : "What are you going for?"}</h2>
      ${A.teamRow(chars)}
      <div class="tiles g2">
        <a class="tile big" href="#build">${A.icon("build","xl")}<span class="nm">My build</span><span class="meta">Pick up to 3 targets</span></a>
        <a class="tile big" href="#route/damage">${A.icon("damage","xl")}<span class="nm">Most damage</span><span class="meta">Strongest route</span></a>
        <a class="tile big" href="#effects">${A.icon("effect","xl")}<span class="nm">Effect</span><span class="meta">Burn, poison, AOE...</span></a>
        <a class="tile big" href="#element">${A.icon("element","xl")}<span class="nm">Element</span><span class="meta">One base ball</span></a>
        <a class="tile wide" href="#custom">${A.icon("custom","lg")}<span class="nm">Custom</span><span class="meta">Pick your own balls, by effect or tier</span></a>
      </div>
      ${midRun() ? `<a class="btn quiet" href="#run">Back to the run</a>` : `<button class="btn quiet" type="button" data-act="start-no-plan">Skip: just coach my picks</button>`}
    </section>`;
  }
});
function noTeam(){
  return `<section class="fr"><h2>Pick your hunters first</h2><p class="lead">The route depends on who you bring.</p><a class="btn primary" href="#team">Go to Team</a></section>`;
}
A.ACT["start-no-plan"] = () => { A.newRun(A.team(), null); A.go("#run"); };

/* --------------------------------------------------------------------- Effects */
const effCount = id => D.evolvedBalls.filter(e => A.on(e) && C.matchesEffect(e.name, id)).length;
const effEvos = id => D.evolvedBalls.filter(e => A.on(e) && C.matchesEffect(e.name, id)).sort((a,b)=>A.powerOf(b.name)-A.powerOf(a.name));
function effectPanel(id){
  const g = C.EFFECT[id]; if(!g) return "";
  const evos = effEvos(id);
  return `<div class="card" style="border-color:var(--gold)">
    <div class="hd">${A.icon(id,"md")}<h3>${esc(g.short)}</h3><span class="count" style="color:var(--moss)">${evos.length} evolutions</span>
      <button class="icon-btn" type="button" data-act="eff-close" aria-label="Close ${esc(g.short)} list">${G.close}</button></div>
    <p class="small">${esc(g.blurb)}</p>
    <div class="tiles g4">${evos.map(e=>`<a class="tile" href="#codex/${encodeURIComponent(e.name)}">${A.spr(e.name)}<span class="nm">${esc(e.name)}</span></a>`).join("") || `<p class="small">None with the current DLC setting.</p>`}</div>
    <div class="btn-row"><a class="btn" href="#custom" data-act="eff-custom" data-id="${id}">Pick my own balls</a><a class="btn primary" href="#route/effect/${id}">Plan a ${esc(g.short)} route</a></div>
  </div>`;
}
A.view("effects", {
  tab:"run", title:"Effects", sub: () => midRun() ? "Change path" : "New run",
  render(){
    const cur = P.effect;
    const list = C.EFFECTS;
    const sel = list.findIndex(g => g.id === cur);
    const rowEnd = sel >= 0 ? Math.min(list.length-1, Math.floor(sel/3)*3 + 2) : -1;
    let tiles = "";
    list.forEach((g,i) => {
      tiles += `<button class="tile" type="button" data-act="eff" data-id="${g.id}" aria-expanded="${cur===g.id}" aria-pressed="${cur===g.id}" aria-label="${esc(g.short)}, ${effCount(g.id)} evolutions">
        <span class="chev" style="position:absolute;top:6px;right:6px">${G.chevron}</span>${A.icon(g.id,"lg")}<span class="nm" style="font-size:var(--fs-body)">${esc(g.short)}</span></button>`;
      if(i === rowEnd) tiles += `<div class="detail-row wide-hide">${effectPanel(cur)}</div>`;
    });
    const g = C.EFFECT[cur];
    return `<div class="cols"><div class="col">
      <section class="fr" aria-labelledby="eff-h">
        <h2 id="eff-h">Focus an effect</h2>
        ${A.teamRow(A.planChars(), { size:"sm" })}
        <p class="lead">Every status effect in the game, grouped. Tap a tile to see every ball that uses it.</p>
        <div class="tiles g3">${tiles}</div>
        <div class="btn-row"><a class="btn quiet" href="#path">Back</a>
          ${g ? `<a class="btn primary" href="#route/effect/${cur}">Next</a>` : `<a class="btn" aria-disabled="true" href="#effects">Next</a>`}</div>
        ${g ? "" : `<p class="why-off">Pick an effect to go on.</p>`}
      </section></div>
      <div class="col side narrow-hide">${g ? `<section class="fr">${effectPanel(cur)}</section>` : `<section class="fr"><h2>Pick an effect</h2><p class="lead">Its evolutions show here.</p></section>`}</div>
    </div>`;
  }
});
A.ACT.eff = el => { const id = el.dataset.id; P.effect = P.effect === id ? null : id; A.refresh(); const b = A.$(`[data-act="eff"][data-id="${id}"]`); if(b) b.focus({ preventScroll:true }); };
A.ACT["eff-close"] = () => { const id = P.effect; P.effect = null; A.refresh(); const b = A.$(`[data-act="eff"][data-id="${id}"]`); if(b) b.focus({ preventScroll:true }); };
A.ACT["eff-custom"] = el => { P.effSel = [el.dataset.id]; A.open.ceff = true; A.open.ctier = false; A.go("#custom"); };

/* --------------------------------------------------------------------- Element */
A.view("element", {
  tab:"run", title:"Element", sub: () => midRun() ? "Change path" : "New run",
  render(){
    const chars = A.planChars();
    const starters = new Set(R.starters(chars));
    return `<section class="fr" aria-labelledby="el-h"><h2 id="el-h">Focus an element</h2>
      ${A.teamRow(chars, { size:"sm" })}
      <p class="lead">Build around one base ball and everything it evolves into. The number is how many evolutions use it.</p>
      <div class="tiles g4">${D.baseBalls.filter(A.on).map(b => {
        const cnt = D.evolvedBalls.filter(e => A.on(e) && C.chainNeeds(e.name).bases.has(b.name)).length;
        return `<a class="tile${starters.has(b.name)?" owned":""}" href="#route/element/${encodeURIComponent(b.name)}">${A.spr(b.name)}<span class="nm">${esc(b.name)}</span><span class="meta">${cnt} evolutions${starters.has(b.name)?", starting ball":""}</span></a>`; }).join("")}</div>
      <a class="btn quiet" href="#path">Back</a></section>`;
  }
});

/* --------------------------------------------------------------------- My build (up to 3 targets) */
function buildList(q){
  return A.RECIPES.filter(A.on).filter(r => !q || r.name.toLowerCase().includes(q) || A.recipeText(r.slots).toLowerCase().includes(q)).sort((a,b)=>a.name.localeCompare(b.name)).map(r =>
    `<button class="item${P.build.includes(r.name)?" on":""}" type="button" data-act="build-tog" data-name="${esc(r.name)}" aria-pressed="${P.build.includes(r.name)}">${A.spr(r.name)}
      <span class="info"><span class="nm">${esc(r.name)}${r.tier===2?`<span class="badge lvl">T2</span>`:""}${A.dlcBadge(r)}${P.build.includes(r.name)?`<span class="badge best">#${P.build.indexOf(r.name)+1}</span>`:""}</span><span class="sub">${A.recipeHTML(r.slots)}</span></span></button>`).join("");
}
A.view("build", {
  tab:"run", title:"My build", sub: () => midRun() ? "Change path" : "New run",
  render(){
    return `<section class="fr" aria-labelledby="b-h"><h2 id="b-h">My build</h2>
      <p class="lead">Pick up to 3 targets in the order you want them. Tier 2 picks include every step of their chain.</p>
      <label class="field">Search balls and recipes<input class="input" type="search" id="build-q" autocomplete="off"></label>
      <div class="list" id="build-list">${buildList("")}</div>
      <div class="btn-row"><a class="btn quiet" href="#path">Back</a>${P.build.length ? `<a class="btn primary" href="#route/build">Plan ${P.build.length} target route</a>` : `<a class="btn" aria-disabled="true" href="#build">Plan route</a>`}</div>
      ${P.build.length ? "" : `<p class="why-off">Pick at least one target.</p>`}
    </section>`;
  },
  after(){ const q = A.$("#build-q"); if(q){ q.value = P.buildQ || ""; if(P.buildQ) A.$("#build-list").innerHTML = buildList(P.buildQ); q.addEventListener("input", e => { P.buildQ = e.target.value.toLowerCase(); A.$("#build-list").innerHTML = buildList(P.buildQ); }); } }
});
A.ACT["build-tog"] = el => {
  const n = el.dataset.name, i = P.build.indexOf(n);
  if(i >= 0) P.build.splice(i,1); else if(P.build.length < 3) P.build.push(n); else { A.toast("Up to 3 targets"); return; }
  A.buzz(); A.refresh(); const b = A.$(`[data-act="build-tog"][data-name="${CSS.escape(n)}"]`); if(b) b.focus({ preventScroll:true });
};

/* --------------------------------------------------------------------- Custom */
const TIERS = { base: () => D.baseBalls.filter(A.on), t1: () => D.evolvedBalls.filter(e=>A.on(e) && e.tier !== 2), t2: () => D.evolvedBalls.filter(e=>A.on(e) && e.tier === 2) };
function ballTile(n, i, picked){
  const on = picked.includes(n);
  return `<div class="tile-wrap" style="position:relative;display:flex">
    <button class="tile" style="flex:1" type="button" data-act="cust-tog" data-name="${esc(n)}" aria-pressed="${on}"><span class="pw">${A.powerOf(n)}</span>${A.spr(n)}<span class="nm">${esc(n)}</span></button>
    ${on ? `<button class="info-btn wide-hide" type="button" data-act="cust-tree" data-name="${esc(n)}" aria-expanded="${P.tree===n}" aria-label="Recipe tree for ${esc(n)}">${G.info}</button>` : ""}
  </div>`;
}
function treeCard(n){
  if(!n) return "";
  return `<div class="card" style="background:var(--bar);border-color:var(--gold)"><div class="hd"><span class="label">Recipe tree</span><span class="grow"></span>
    <button class="icon-btn wide-hide" type="button" data-act="cust-tree" data-name="${esc(n)}" aria-label="Close recipe tree">${G.close}</button></div>
    ${C.recipeOf(n) ? A.treeHTML(n, A.planChars(), { desc:true }) : `<div class="tree">${A.spr(n,"lg")}<p class="tree-desc">${esc(n)} is a base ball. ${esc((ITEMS[n]&&ITEMS[n].d.description)||"")}</p></div>`}</div>`;
}
function gridWithTree(names, cols){
  // phone: the tree opens directly under the row of the tile that opened it
  const picked = P.custom;
  const idx = names.indexOf(P.tree);
  const rowEnd = idx >= 0 ? Math.min(names.length-1, Math.floor(idx/cols)*cols + cols - 1) : -1;
  return `<div class="tiles g4">${names.map((n,i) => ballTile(n, i, picked) + (i === rowEnd ? `<div class="detail-row wide-hide">${treeCard(P.tree)}</div>` : "")).join("")}</div>`;
}
function pathCards(an){
  if(!an.steps.length) return `<p class="small">Tap balls above to add them to your path.</p>`;
  const top = an.top;
  return `<div class="tiles path-cards">${an.steps.map((s,i) => {
    const dim = s.usedBy || s.outOfOrder;
    const r = C.recipeOf(s.name), ingr = r ? r.slots.map(sl => sl[0]) : [];
    const isTop = !dim && s.power === top && top > 0;
    return `<div class="card" style="padding:8px;gap:4px;${isTop?"border:2px solid var(--gold);box-shadow:var(--glow-box);":""}${dim?"opacity:.7;border-color:var(--line-off);":""}">
      <div class="row" style="font-size:var(--fs-2xs)"><span class="grow" style="color:var(--gold)">#${i+1}</span><b class="num">${s.power}</b></div>
      ${ingr.length ? `<div class="row" style="justify-content:center;gap:2px">${ingr.map(x=>A.spr(x,"xs")).join("")}</div><span class="tree" style="padding:0;border:0;background:none;box-shadow:none"><span class="arrow">${G.down}</span></span>` : ""}
      <div style="display:flex;justify-content:center">${A.spr(s.name, isTop ? "md glow" : "md")}</div>
      <span class="small" style="text-align:center;color:var(--title)">${esc(s.name)}</span>
      ${s.usedBy ? `<span class="small" style="text-align:center;color:var(--faint)">Used up making ${esc(s.usedBy)}</span>` : ""}
      ${s.outOfOrder ? `<span class="small" style="text-align:center;color:var(--warn-text)">Move before ${esc(s.outOfOrder)}</span>` : ""}
      ${dim ? "" : `<span class="bar" aria-hidden="true"><i class="${isTop?"top":""}" style="width:${top?Math.round(s.power/top*100):0}%"></i></span>`}
      <div class="row" style="gap:2px;justify-content:space-between;flex-wrap:nowrap">
        <button class="icon-btn" type="button" data-act="cust-move" data-i="${i}" data-d="-1" ${i===0?"disabled":""} aria-label="Move ${esc(s.name)} earlier">${G.left}</button>
        <button class="icon-btn" type="button" data-act="cust-move" data-i="${i}" data-d="1" ${i===an.steps.length-1?"disabled":""} aria-label="Move ${esc(s.name)} later">${G.right}</button>
        <button class="icon-btn" type="button" data-act="cust-tog" data-name="${esc(s.name)}" aria-label="Remove ${esc(s.name)}">${G.close}</button>
      </div></div>`; }).join("")}</div>`;
}
function runMemory(){
  const open = !!A.open.cmem, runs = S.runs;
  const tabs = [["freq","Frequent"],["past","Past runs"],["team","Ran with this"]];
  let body;
  const chars = A.planChars();
  const made = list => { const c = {}; list.forEach(r => (r.made||[]).forEach(m => c[m] = (c[m]||0)+1)); return Object.entries(c).sort((a,b)=>b[1]-a[1]).slice(0,8); };
  if(!runs.length) body = `<p class="small">Nothing logged yet. Log a run after you play a path and it shows here.</p>`;
  else if(P.memTab === "past") body = runs.slice(0,5).map(A.runCard).join("");
  else {
    const list = P.memTab === "team" ? runs.filter(r => (r.hunters||r.chars||[]).some(c => chars.includes(c))) : runs;
    const top = made(list);
    body = top.length ? `<div class="tiles g4">${top.map(([n,c])=>`<button class="tile" type="button" data-act="cust-tog" data-name="${esc(n)}" aria-pressed="${P.custom.includes(n)}">${A.spr(n)}<span class="nm">${esc(n)}</span><span class="meta">${c} run${c>1?"s":""}</span></button>`).join("")}</div>` : `<p class="small">No evolutions recorded in these runs.</p>`;
  }
  return `<section class="card">${A.dd("cmem","Run memory", `${runs.length} logged`, open)}
    <div id="dd-cmem" class="dd-body" ${open?"":"hidden"}>
      <div class="seg" role="group" aria-label="Run memory view">${tabs.map(([k,l])=>`<button type="button" data-act="mem-tab" data-k="${k}" aria-pressed="${P.memTab===k}">${l}</button>`).join("")}</div>${body}</div></section>`;
}
A.view("custom", {
  tab:"run", title:"Custom", sub: () => midRun() ? "Change path" : "New run",
  render(){
    const chars = A.planChars();
    const an = R.analyzePath(P.custom, chars, { power: A.powerOf });
    const effOpen = !!A.open.ceff, tierOpen = A.open.ctier !== false;
    const effList = C.EFFECTS;
    const effBalls = P.effSel.length ? D.evolvedBalls.filter(e => A.on(e) && P.effSel.some(id => C.matchesEffect(e.name, id))).sort((a,b)=>A.powerOf(b.name)-A.powerOf(a.name)).map(e=>e.name) : [];
    const tierBalls = TIERS[P.tier]().map(x=>x.name).sort((a,b)=>A.powerOf(b)-A.powerOf(a));
    const counts = { base: TIERS.base().length, t1: TIERS.t1().length, t2: TIERS.t2().length };
    const sideTree = P.tree || P.custom[P.custom.length-1];
    return `<div class="cols"><div class="col">
      <section class="fr" aria-labelledby="c-h">
        <h2 id="c-h">Custom</h2>
        ${A.teamRow(chars, { size:"sm" })}
        <p class="lead">Build your own path. Browse by status effect or by ball tier, tap balls to add them, and check the total below.</p>
        ${A.dd("ceff", "Status Effects", `<span style="color:var(--moss)">${P.effSel.length ? P.effSel.length + " picked" : effList.length + " effects"}</span>`, effOpen)}
        <div id="dd-ceff" class="dd-body" ${effOpen?"":"hidden"}>
          <div class="tiles g4">${effList.map(g=>`<button class="tile" type="button" data-act="ceff-tog" data-id="${g.id}" aria-pressed="${P.effSel.includes(g.id)}">${A.icon(g.id,"md")}<span class="nm">${esc(g.short)}</span><span class="meta">${effCount(g.id)}</span></button>`).join("")}</div>
          ${P.effSel.length ? gridWithTree(effBalls, 4) : `<p class="small">Pick one or more effects, then pick balls.</p>`}
        </div>
        ${A.dd("ctier", "Balls by Tiers", `<span style="color:var(--moss)">${counts.base+counts.t1+counts.t2} balls</span>`, tierOpen)}
        <div id="dd-ctier" class="dd-body" ${tierOpen?"":"hidden"}>
          <div class="seg" role="group" aria-label="Tier">${[["base","Base"],["t1","Tier 1"],["t2","Tier 2"]].map(([k,l])=>`<button type="button" data-act="tier" data-k="${k}" aria-pressed="${P.tier===k}">${l} (${counts[k]})</button>`).join("")}</div>
          <p class="small">Tap a ball to add it. Picked balls show an info button that opens their recipe tree.</p>
          ${gridWithTree(tierBalls, 4)}
        </div>
      </section></div>
      <div class="col side">
        <div class="narrow-hide">${sideTree ? `<section class="fr">${treeCard(sideTree)}</section>` : ""}</div>
        <section class="fr" aria-labelledby="yp-h">
          <div class="hd"><h2 id="yp-h">Your path</h2><span class="small">est. power</span><b class="${an.total?"rainbow":"num"}" style="font-size:24px">${A.fmt(an.total)}</b></div>
          <p class="small">Build order, left to right. Use the arrows to move a ball earlier or later.</p>
          ${pathCards(an)}
          ${an.warnings.map(w=>`<div class="note warn">${esc(w)}</div>`).join("")}
          ${an.bases.length ? `<p class="small">Base balls to find: <span style="color:var(--title)">${esc(an.bases.join(", "))}</span></p>` : ""}
          <p class="small">Power is an estimate read from each ball's description, not exact in-game damage.</p>
        </section>
        ${runMemory()}
        <div class="btn-row"><a class="btn quiet" href="#path">Back</a>${P.custom.length ? `<a class="btn primary" href="#route/custom">Use this path</a>` : `<a class="btn" aria-disabled="true" href="#custom">Use this path</a>`}</div>
        ${P.custom.length ? "" : `<p class="why-off">Add at least one ball to use this path.</p>`}
      </div></div>`;
  }
});
function refocus(sel){ A.refresh(); const b = A.$(sel); if(b) b.focus({ preventScroll:true }); }
A.ACT["cust-tog"] = el => {
  const n = el.dataset.name, i = P.custom.indexOf(n);
  if(i >= 0){ P.custom.splice(i,1); if(P.tree === n) P.tree = null; } else P.custom.push(n);
  A.buzz(); refocus(`[data-act="cust-tog"][data-name="${CSS.escape(n)}"]`);
};
A.ACT["cust-tree"] = el => { const n = el.dataset.name; P.tree = P.tree === n ? null : n; refocus(`[data-act="cust-tree"][data-name="${CSS.escape(n)}"]`); };
A.ACT["cust-move"] = el => { const i = +el.dataset.i, j = i + (+el.dataset.d); if(j < 0 || j >= P.custom.length) return; [P.custom[i], P.custom[j]] = [P.custom[j], P.custom[i]]; refocus(`[data-act="cust-move"][data-i="${j}"][data-d="${el.dataset.d}"]`); };
A.ACT["ceff-tog"] = el => { const id = el.dataset.id, i = P.effSel.indexOf(id); if(i >= 0) P.effSel.splice(i,1); else P.effSel.push(id); refocus(`[data-act="ceff-tog"][data-id="${id}"]`); };
A.ACT.tier = el => { P.tier = el.dataset.k; refocus(`[data-act="tier"][data-k="${P.tier}"]`); };
A.ACT["mem-tab"] = el => { P.memTab = el.dataset.k; refocus(`[data-act="mem-tab"][data-k="${P.memTab}"]`); };

/* --------------------------------------------------------------------- Suggested route */
function specFromArgs(args){
  const [mode, key] = args;
  if(mode === "damage") return { mode:"damage" };
  if(mode === "effect" && C.EFFECT[key]) return { mode:"effect", key };
  if(mode === "element" && ITEMS[key]) return { mode:"element", key };
  if(mode === "build") return { mode:"custom", targets: P.build.slice(), from:"build" };
  if(mode === "custom") return { mode:"custom", targets: P.custom.slice(), from:"custom" };
  return null;
}
A.currentPlan = null;
A.view("route", {
  tab:"run", title: r => (r.args[0]==="custom"||r.args[0]==="build") ? "Your route" : "Suggested route", sub: () => midRun() ? "Change path" : "New run",
  render(r){
    const chars = A.planChars();
    if(!chars.length) return noTeam();
    const spec = specFromArgs(r.args);
    if(!spec) return `<section class="fr"><h2>No path picked</h2><a class="btn primary" href="#path">Choose a path</a></section>`;
    const lim = A.slotLimits(chars), own = S.run ? Object.keys(A.ownedMap()) : [];
    const plan = C.planRoute(spec, chars, { on: A.on, owned: own, ballSlots: lim.b, exclude: P.exclude });
    if(spec.mode !== "custom" || spec.from === "build"){
      if(P.sort === "low") plan.goals.sort((a,b)=>A.powerOf(a.name)-A.powerOf(b.name));
      else plan.goals.sort((a,b)=>A.powerOf(b.name)-A.powerOf(a.name));
    }
    A.currentPlan = plan;
    const notes = R.routeReuseNotes(plan.goals.map(g=>g.name), chars);
    const top = Math.max(0, ...plan.goals.map(g=>A.powerOf(g.name)));
    const back = spec.from === "custom" ? "#custom" : spec.from === "build" ? "#build" : spec.mode === "effect" ? "#effects" : spec.mode === "element" ? "#element" : "#path";
    const steps = plan.goals.map((g,i) => { const p = A.powerOf(g.name); return `
      <section class="card" aria-labelledby="rs-${i}">
        <h3 id="rs-${i}" style="font-size:24px">${i+1}. ${esc(g.name)}</h3>
        <p class="small"><b class="${p===top&&top>0?"rainbow":"num"}">Est. power ${p}</b>${esc(A.powerNote(g.name))}${g.notes&&g.notes.length?" · "+esc(g.notes.join(" · ")):""}</p>
        ${notes[i].map(n=>`<div class="note gold">${esc(n.text)}</div>`).join("")}
        ${A.treeHTML(g.name, chars)}
      </section>`; }).join("");
    return `<div class="cols"><div class="col">
      <section class="fr" aria-labelledby="rt-h">
        <h2 id="rt-h">${spec.mode==="custom" ? "Your route" : "Suggested route"}</h2>
        ${A.teamRow(chars, { size:"sm" })}
        <p class="small">Path: ${esc(A.pathLabel(spec))}</p>
        <div class="legend" aria-label="Tree colors"><span class="start">Gold: starting ball</span><span class="have">Green: owned</span><span class="need">Faded: needed</span></div>
        ${spec.mode !== "custom" || spec.from === "build" ? `<div class="row"><span class="small">Sort by power</span><div class="seg grow" role="group" aria-label="Sort by power">
          <button type="button" data-act="sort" data-k="low" aria-pressed="${P.sort==="low"}">Low to high</button><button type="button" data-act="sort" data-k="high" aria-pressed="${P.sort==="high"}">High to low</button></div></div>` : ""}
        ${steps || `<p class="lead">Nothing fits that path for this team. Try another path.</p>`}
      </section></div>
      <div class="col side"><section class="fr">
        <h2>Plan notes</h2>
        ${plan.passives.length && lim.p ? `<div class="card"><h3>Hunter passives</h3><p class="small">${plan.passives.map(p=>`${esc(p.from)} evolves into ${esc(p.name)} (${esc(A.shortName(p.hunter))})`).join("<br>")}</p></div>` : ""}
        <div class="card"><h3>Ball budget</h3><p class="small">${new Set(plan.goals.flatMap(g=>[...g.bases])).size} base balls across the route with ${lim.b} ball slots. Balls can't be dropped; evolving two balls into one frees a slot, so work through the goals in order.</p></div>
        ${plan.team.length ? `<div class="note ok">${plan.team.map(esc).join("<br>")}</div>` : ""}
        <p class="small">Power is an estimate read from each ball's description, not exact in-game damage.</p>
        <div class="btn-row"><a class="btn quiet" href="${back}">Back</a>
          ${spec.mode !== "custom" && plan.goals.length ? `<button class="btn" type="button" data-act="route-another">Show another</button>` : ""}
          ${plan.goals.length ? `<button class="btn primary" type="button" data-act="route-accept">${midRun() ? "Use this route" : "Start run"}</button>` : `<button class="btn" type="button" aria-disabled="true">Start run</button>`}</div>
      </section></div></div>`;
  }
});
A.ACT.sort = el => { P.sort = el.dataset.k; refocus(`[data-act="sort"][data-k="${P.sort}"]`); };
A.ACT["route-another"] = () => { const p = A.currentPlan; if(p && p.goals[0]) P.exclude.push(p.goals[0].name); A.refresh(); };
A.ACT["route-accept"] = () => {
  const plan = A.currentPlan; if(!plan) return;
  if(S.run){ A.snapshot(); S.run.goals = plan.goals.map(g=>g.name); S.run.focus = plan.spec; S.run.pgoals = plan.passives.map(p=>p.name); A.save(A.KEYS.run, S.run); A.toast("Route updated"); }
  else A.newRun(A.team(), plan);
  P.exclude = [];
  A.go("#run");
};
})();
