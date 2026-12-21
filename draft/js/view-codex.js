/* Codex: every ball, evolution, passive and hunter. Recipe tree for any ball, Mark collected, Aim for this.
   "This run" ordering is ported from the EncyclopediaHighlighter mod. */
(function(){
"use strict";
const A = window.APP, S = A.S, D = A.D, ITEMS = A.ITEMS, esc = A.esc;
const cx = A.cx = { mode:"evo", q:"", f:"all" };

function runRank(name){
  if(!S.run) return 0;
  const own = A.ownedMap();
  if(own[name] || S.run.chars.includes(name)) return 3;
  const r = A.RECIPES.find(x=>x.name===name);
  if(r && r.slots.every(sl=>sl.some(o=>own[o]))) return 2;
  if(r && r.slots.some(sl=>sl.some(o=>own[o]))) return 1;
  return 0;
}
const RUN_TAG = ["", "uses yours", "can make", "in run"];
function rows(){
  const q = cx.q.trim().toLowerCase();
  const m = (x, extra = "") => !q || (x.name + " " + (x.description||"") + " " + extra).toLowerCase().includes(q);
  let src;
  if(cx.mode === "evo") src = A.RECIPES.filter(x => A.on(x) && m(x, A.recipeText(x.slots)))
    .filter(x => cx.f==="all" || (cx.f==="run" && runRank(x.name)>=1) || (cx.f==="dlc" && A.isDLC(x)) || (cx.f==="todo" && !S.checks[A.slug(x.name)]) || (cx.f==="t2" && x.tier===2) || (cx.f==="pas" && x.kind==="epas") || (cx.f==="balls" && x.kind==="evo"));
  else src = (cx.mode==="balls" ? D.baseBalls : cx.mode==="pas" ? D.basePassives : D.characters).filter(x => A.on(x) && m(x, x.ability||""))
    .filter(x => cx.f==="all" || (cx.f==="dlc" && A.isDLC(x)) || (cx.f==="run" && runRank(x.name)));
  return src.sort((a,b)=>(runRank(b.name)-runRank(a.name)) || a.name.localeCompare(b.name));
}
function rowHTML(x){
  const sel = A.route.args[0] === x.name, rr = runRank(x.name), got = S.checks[A.slug(x.name)];
  const sub = cx.mode === "evo" ? A.recipeHTML(x.slots) : esc(cx.mode==="chars" ? (x.ball && x.ball!=="None" ? `Starts with ${x.ball}. ` : "") + (x.ability||"") : cx.mode==="pas" && x.character ? `Tied to ${A.shortName(x.character)}` : (x.description||""));
  return `<a class="item${sel?" on":""}${rr===3?" best":""}" href="#codex/${encodeURIComponent(x.name)}" ${sel?`aria-current="true"`:""}>${A.spr(x.name)}
    <span class="info"><span class="nm">${esc(x.name)}${x.tier===2?`<span class="badge lvl">T2</span>`:""}${A.dlcBadge(x)}${A.unconfirmed(x)}${rr?`<span class="badge best">${RUN_TAG[rr]}</span>`:""}${got?`<span class="badge ok">collected</span>`:""}</span>
    <span class="sub">${sub}</span></span></a>`;
}
function detail(name){
  const it = ITEMS[name]; if(!it) return `<p class="lead">Not found.</p>`;
  const x = it.d, id = A.slug(name), got = !!S.checks[id];
  const usedIn = A.RECIPES.filter(r => A.on(r) && r.slots.some(s=>s.includes(name)));
  const isRecipe = !!x.slots;
  return `<div class="row">${A.spr(name, "xl glow-ok")}<div class="grow stack" style="gap:6px"><h2 style="font-size:32px">${esc(name)}</h2>
      <div class="row">${x.tier===2?`<span class="badge best">Tier 2</span>`:isRecipe?`<span class="badge best">Tier 1</span>`:""}${A.dlcBadge(x)}${A.unconfirmed(x, "unconfirmed: check the wiki")}</div></div></div>
    ${isRecipe ? A.treeHTML(name) : ""}
    ${it.kind==="char" && x.flavor ? `<p class="lead"><i>"${esc(x.flavor)}"</i></p>` : ""}
    <p class="lead" style="font-size:var(--fs-body);color:var(--text)">${esc(x.description || x.ability || "")}</p>
    ${x.numbersPending ? `<p class="small"><span class="badge unconfirmed">unconfirmed</span> Text from the game. Each ? is a number the game fills in that the tracker doesn't have yet.</p>` : ""}
    ${it.kind==="char" ? `<p class="small">Starting ball: ${esc(x.ball || "None")}. ${esc(x.unlock || "")}</p>` : ""}
    ${x.character ? `<p class="small">Tied to ${esc(x.character)}${x.alsoCharacter?` (one guide also lists ${esc(x.alsoCharacter)})`:""}.</p>` : ""}
    ${x.unlock && it.kind!=="char" ? `<p class="small">Unlock: ${esc(x.unlock)}</p>` : ""}
    ${isRecipe ? `<div class="btn-row"><button class="btn ok" type="button" data-act="check" data-id="${id}" aria-pressed="${got}">${got?"Collected (undo)":"Mark collected"}</button>
       ${S.run ? `<button class="btn" style="color:var(--rose);border-color:var(--rose)" type="button" data-act="aim" data-name="${esc(name)}">${S.run.goals[0]===name?"Aiming":"Aim for this"}</button>` : `<span class="why-off">Start a run to aim for this.</span>`}</div>` : ""}
    ${it.kind==="char" ? `<button class="btn primary wide" type="button" data-act="hunter-start" data-name="${esc(name)}">Pick ${esc(A.shortName(name))} on Team</button>` : ""}
    ${usedIn.length ? `<span class="label">Used in</span><div class="list">${usedIn.map(r=>`<a class="item" href="#codex/${encodeURIComponent(r.name)}">${A.spr(r.name,"md")}<span class="info"><span class="nm">${esc(r.name)}</span><span class="sub">${esc(A.recipeText(r.slots))}</span></span></a>`).join("")}</div>` : ""}`;
}
A.view("codex", {
  tab:"codex", title: r => r.args[0] || "Codex", sub:"Codex",
  render(r){
    const name = r.args[0] && ITEMS[r.args[0]] ? r.args[0] : null;
    const evoIds = A.RECIPES.filter(A.on).map(x=>A.slug(x.name)), got = evoIds.filter(id=>S.checks[id]).length;
    const filters = cx.mode === "evo" ? [...(S.run?[["run","This run"]]:[]),["all","All"],["todo","Not collected"],["balls","Balls"],["pas","Passives"],["t2","Tier 2"],["dlc","Ballbylon"]] : [...(S.run?[["run","This run"]]:[]),["all","All"],["dlc","Ballbylon"]];
    const list = rows();
    return `<div class="cols even"><div class="col ${name?"narrow-hide":""}">
      <section class="fr" aria-labelledby="cx-h">
        <h2 id="cx-h">Codex</h2>
        <div class="seg" role="group" aria-label="Kind">${[["evo","Evolve"],["balls","Balls"],["pas","Passive"],["chars","Hunters"]].map(([k,l])=>`<button type="button" data-act="cx-mode" data-m="${k}" aria-pressed="${cx.mode===k}">${l}</button>`).join("")}</div>
        <label class="field">Search name, recipe or effect<input class="input" type="search" id="cx-q" value="${esc(cx.q)}" autocomplete="off"></label>
        ${cx.mode==="evo" ? `<div class="row"><span class="num">${got}/${evoIds.length}</span><span class="bar grow" aria-hidden="true"><i class="top" style="width:${evoIds.length?got/evoIds.length*100:0}%"></i></span><span class="small">collected</span></div>` : ""}
        <div class="row" role="group" aria-label="Filter">${filters.map(([k,l])=>`<button class="btn sm${cx.f===k?" primary":" quiet"}" type="button" data-act="cx-f" data-f="${k}" aria-pressed="${cx.f===k}">${l}</button>`).join("")}</div>
        <div class="list" id="cx-list">${list.slice(0,200).map(rowHTML).join("") || `<p class="small">Nothing matches that search.</p>`}</div>
      </section></div>
      <div class="col side ${name?"":"narrow-hide"}">
        <section class="fr" aria-label="Details">${name ? `<a class="btn sm quiet wide-hide" href="#codex">${A.GLYPH.left} Back to the list</a>${detail(name)}` : `<h2>Pick anything</h2><p class="lead">Tap a ball, passive or hunter to see its recipe tree.</p>`}</section>
      </div></div>`;
  },
  after(){
    const q = A.$("#cx-q");
    if(q) q.addEventListener("input", e => { cx.q = e.target.value; A.$("#cx-list").innerHTML = rows().slice(0,200).map(rowHTML).join("") || `<p class="small">Nothing matches that search.</p>`; });
  }
});
A.ACT["cx-mode"] = el => { cx.mode = el.dataset.m; cx.f = "all"; A.go("#codex"); };
A.ACT["cx-f"] = el => { cx.f = el.dataset.f; A.refresh(); };
A.ACT.check = el => { const id = el.dataset.id; if(S.checks[id]) delete S.checks[id]; else S.checks[id] = true; A.save(A.KEYS.checks, S.checks); A.buzz(); A.refresh(); };
A.ACT["hunter-start"] = el => { const n = el.dataset.name; const t = S.teamNames; if(t[0] && t[0] !== n && S.settings.teamMode === "duo" && !t[1]) A.setTeam([t[0], n]); else A.setTeam([n, t[1] === n ? null : t[1]]); A.go("#team"); };
})();
