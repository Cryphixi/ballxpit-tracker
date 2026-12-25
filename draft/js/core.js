/* Ball x Pit Tracker core: storage, state, data index, shared UI pieces and the router.
   Plain script, no build step. Everything hangs off window.APP. */
(function(){
"use strict";
const D = window.GAME_DATA;
const A = window.APP = {};

/* ============================================================ helpers */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const slug = n => String(n).toLowerCase().replace(/'/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
const shortName = n => String(n).replace(/^The /,"");
const hue = n => { let h = 0; for(const c of String(n)) h = (h*31 + c.charCodeAt(0)) % 360; return h; };
const initials = n => shortName(n).split(/[\s()]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();
const fmt = n => Math.round(+n || 0).toLocaleString("en-US");
Object.assign(A, { $, $$, esc, slug, shortName, fmt });

/* ============================================================ storage
   Every read and write is wrapped: storage can be missing (private mode) or full. */
const K = A.KEYS = {
  checks: "bxp-tracker-v1",       // shared with the live site
  team: "bxp-tracker-team-v1",    // live format: [slugA, slugB], null for an empty slot
  settings: "bxp-settings-v1",
  run: "bxp-run-v1",
  undo: "bxp-undo-v1",
  runs: "bxp-runs-v1",
  learned: "bxp-learned-v1"
};
function load(k, d){ try { const raw = localStorage.getItem(k); if(raw == null) return d; const v = JSON.parse(raw); return v ?? d; } catch(e){ return d; } }
function save(k, v){ try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch(e){ A.storageError = true; return false; } }
A.load = load; A.save = save;

/* ============================================================ data index */
const ITEMS = {};
const addItems = (arr, kind) => arr.forEach(d => { ITEMS[d.name] = { name:d.name, kind, d }; });
addItems(D.baseBalls,"ball"); addItems(D.evolvedBalls,"evo"); addItems(D.basePassives,"pas"); addItems(D.evolvedPassives,"epas"); addItems(D.characters,"char");
const RECIPES = [...D.evolvedBalls.map(r=>({...r, kind:"evo"})), ...D.evolvedPassives.map(r=>({...r, kind:"epas"}))];
const CHAR_BY_SLUG = Object.fromEntries(D.characters.map(c=>[slug(c.name), c]));
Object.assign(A, { D, ITEMS, RECIPES, CHAR_BY_SLUG });
A.isBallKind = k => k === "ball" || k === "evo";
A.isDLC = x => ((x && x.d) ? x.d.dlc : x && x.dlc) === "ballbylon";

/* ============================================================ state */
const S = A.S = {};
S.checks = load(K.checks, {}); if(typeof S.checks !== "object" || Array.isArray(S.checks)) S.checks = {};
S.settings = Object.assign({ font:"pixel", dlc:true, furnace:false, wake:true, teamMode:null, mod:{ paired:false, token:null, port:null, host:null } }, load(K.settings, {}));
if(!S.settings.mod || typeof S.settings.mod !== "object") S.settings.mod = { paired:false, token:null };
S.run = load(K.run, null);
S.undo = load(K.undo, []); if(!Array.isArray(S.undo)) S.undo = [];
S.runs = load(K.runs, []); if(!Array.isArray(S.runs)) S.runs = [];
S.learned = load(K.learned, {}); if(typeof S.learned !== "object" || Array.isArray(S.learned)) S.learned = {};

/* Team: stored as slugs (live site format). Older drafts stored names, so accept both. */
function teamFromStore(){
  // first visit: start with the game's default hunter, The Warrior (edge 1)
  const raw = load(K.team, "missing") === "missing" ? ["the-warrior", null] : load(K.team, [null,null]);
  const arr = Array.isArray(raw) ? raw.slice(0,2) : [null,null];
  while(arr.length < 2) arr.push(null);
  return arr.map(v => { if(!v) return null; if(CHAR_BY_SLUG[v]) return CHAR_BY_SLUG[v].name; if(ITEMS[v] && ITEMS[v].kind === "char") return v; return null; });
}
S.teamNames = teamFromStore();
if(!S.settings.teamMode) S.settings.teamMode = S.teamNames[1] ? "duo" : "solo";
A.team = () => (S.settings.teamMode === "solo" ? [S.teamNames[0]] : S.teamNames).filter(Boolean);
A.setTeam = (names) => {
  S.teamNames = [names[0] || null, names[1] || null];
  save(K.team, S.teamNames.map(n => n ? slug(n) : null));
};
A.saveSettings = () => save(K.settings, S.settings);

/* Old run shape upgrade (draft used run.chars); keep fields the draft wrote. */
function upgradeRun(r){
  if(!r || typeof r !== "object") return null;
  r.balls = Array.isArray(r.balls) ? r.balls : []; r.pas = Array.isArray(r.pas) ? r.pas : [];
  r.chars = Array.isArray(r.chars) ? r.chars : []; r.offered = Array.isArray(r.offered) ? r.offered : [];
  r.goals = Array.isArray(r.goals) ? r.goals : (r.pin ? [r.pin] : []); r.pgoals = Array.isArray(r.pgoals) ? r.pgoals : [];
  r.made = Array.isArray(r.made) ? r.made : []; r.picks = Array.isArray(r.picks) ? r.picks : [];
  if(!("focus" in r)) r.focus = null;
  return r;
}
S.run = upgradeRun(S.run);

/* DLC filter: off hides DLC everywhere */
A.on = x => S.settings.dlc || !A.isDLC(x);

/* ============================================================ slots (rule 7: never hard-code 4) */
A.BASE_SLOTS = { b:4, p:4 };
A.slotLimits = (chars) => {
  // while the mod follows this run, the game's own slot counts win (town upgrades add slots)
  const g = A.MOD && A.MOD.status === "connected" && A.MOD.live;
  if(g && g.inRun && g.slotsBalls > 0 && S.run && S.run.modRunId === g.runId && chars.join("|") === S.run.chars.join("|"))
    return { b: g.slotsBalls, p: g.slotsPassives >= 0 ? g.slotsPassives : A.BASE_SLOTS.p };
  let b = A.BASE_SLOTS.b, p = A.BASE_SLOTS.p;
  if(chars.includes("The Ballbearer")){ b = b*2; p = 0; }
  if(chars.includes("The Hoary Hoarder")){ p = p + Math.max(0, b-2); b = 2; }
  return { b, p };
};
A.noFusion = (chars) => chars.includes("The Potager"); // rule 8
A.maxLvl = (name, run = S.run) => (S.settings.furnace && A.fusedParts(name, run)) ? 5 : 3;
A.fusedParts = (name, run = S.run) => { const b = run && run.balls.find(x=>x.n===name && x.fused); return b ? b.parts : null; };
A.ownedMap = (r = S.run) => { const m = {}; if(!r) return m; r.balls.forEach(x=>m[x.n]=x.l); r.pas.forEach(x=>m[x.n]=x.l); return m; };

/* ============================================================ inline SVG glyphs (the only drawn icons allowed) */
const G = A.GLYPH = {
  chevron: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M2 4l4 4 4-4"/></svg>`,
  close: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M2 2l8 8M10 2l-8 8"/></svg>`,
  info: `<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><circle cx="8" cy="8" r="6.5"/><path d="M8 7v4.5M8 4.5v.5"/></svg>`,
  down: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M6 1v9M2.5 6.5 6 10l3.5-3.5"/></svg>`,
  up: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M6 11V2M2.5 5.5 6 2l3.5 3.5"/></svg>`,
  left: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M11 6H2M5.5 2.5 2 6l3.5 3.5"/></svg>`,
  right: `<svg viewBox="0 0 12 12" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true" focusable="false"><path d="M1 6h9M6.5 2.5 10 6l-3.5 3.5"/></svg>`
};

/* ============================================================ sprites: real game art only */
const folder = k => A.isBallKind(k) ? "balls" : k === "char" ? "characters" : "passives";
A.IMG = "../img/";
A.spritePath = name => { const it = ITEMS[name]; return `${A.IMG}${folder(it ? it.kind : "ball")}/${slug(name)}.png`; };
// Icons for path and effect tiles reuse real sprites.
A.ICON = {
  build:"balls/satan", damage:"balls/nuclear-bomb", effect:"balls/flash", element:"balls/elemental", custom:"passives/magic-staff",
  aoe:"balls/bomb", burn:"balls/burn", poison:"balls/poison", freeze:"balls/freeze", bleed:"balls/bleed", curse:"balls/dark",
  lightning:"balls/lightning", control:"balls/charm", radiation:"balls/radiation-beam", sustain:"balls/vampire",
  summon:"balls/brood-mother", execute:"balls/reaper", reactor:"balls/elemental"
};
A.icon = (key, cls = "") => `<span class="spr ${cls}" aria-hidden="true"><img src="${A.IMG}${A.ICON[key]}.png" alt="" loading="lazy"></span>`;
/* spr(name, cls, run): sprite with initials fallback on a tinted square. Fused balls show both halves. */
A.spr = (name, cls = "", run = S.run) => {
  const parts = A.fusedParts(name, run) || (/ x /.test(name) && name.split(" x ").every(p => ITEMS[p]) ? name.split(" x ") : null);
  if(parts) return `<span class="spr fused ${cls}" aria-hidden="true">${parts.map(p=>`<img src="${A.spritePath(p)}" alt="" loading="lazy">`).join("")}</span>`;
  return `<span class="spr ${cls}" style="--c:hsl(${hue(name)} 40% 30%)" aria-hidden="true">${esc(initials(name))}<img src="${A.spritePath(name)}" alt="" loading="lazy" onerror="this.parentElement.classList.add('miss');this.remove()"></span>`;
};
A.pips = (l, max) => { let h = `<span class="pips" role="img" aria-label="Level ${l} of ${max}">`; for(let i=1;i<=max;i++) h += `<i class="${i<=l?"on":""}"></i>`; return h + "</span>"; };
A.dlcBadge = x => A.isDLC(x) ? `<span class="badge dlc">DLC</span>` : "";
A.unconfirmed = (x, label = "unconfirmed") => (x && (x.d || x).verify) ? `<span class="badge unconfirmed">${label}</span>` : "";
A.recipeText = slots => slots.map(s=>s.join(" or ")).join(" + ");
A.recipeHTML = slots => `<span class="recipe">${slots.map(s=>s.map(o=>A.spr(o,"xs")).join(`<span class="op">/</span>`)).join(`<span class="op">+</span>`)}</span>`;

/* ============================================================ recipe tree
   Ingredients on top (their own ingredients smaller above), arrows down, result at the bottom. */
function chooseOpt(slot, have){
  const h = slot.find(o=>have.has(o)); if(h) return h;
  return slot.slice().sort((a,b)=>window.COACH.chainNeeds(a,have).bases.size - window.COACH.chainNeeds(b,have).bases.size)[0];
}
function treeState(n, ctx){ return ctx.own[n] >= 3 ? "ready" : ctx.own[n] ? "have" : ctx.starters.has(n) ? "start" : "need"; }
function treeNode(name, ctx, depth){
  const r = window.COACH.recipeOf(name), st = treeState(name, ctx);
  const label = `<span class="tl">${esc(name)}</span>`;
  const href = `#codex/${encodeURIComponent(name)}`;
  const size = depth === 0 ? "lg" : ctx.small || depth > 1 ? "sm" : "md";
  if(!r || depth > 4){
    return `<a class="tleaf ${st}" href="${href}" title="${esc(name)}">${A.spr(name, size)}${label}${ctx.own[name]?`<i class="lv">${ctx.own[name] >= 3 ? "lvl 3" : `${ctx.own[name]}/3`}</i>`:""}</a>`;
  }
  const kids = r.slots.map(sl => {
    const opt = chooseOpt(sl, ctx.have), alts = sl.filter(o=>o!==opt);
    return `<div class="tkid">${treeNode(opt, ctx, depth+1)}${alts.length?`<span class="tor">or ${alts.map(esc).join(", ")}</span>`:""}</div>`;
  }).join("");
  return `<div class="tnode"><div class="tkids">${kids}</div><span class="arrow">${G.down}</span>
    <a class="tself ${st}${depth===0?" root":""}" href="${href}">${A.spr(name, size)}${label}</a></div>`;
}
A.treeHTML = (name, chars, opts = {}) => {
  const run = S.run;
  const own = opts.own || (run ? A.ownedMap(run) : {}), have = new Set(Object.keys(own));
  const starters = new Set((chars || (run ? run.chars : A.team())).map(c=>ITEMS[c] && ITEMS[c].d.ball).filter(Boolean));
  starters.forEach(b=>have.add(b));
  const leaves = window.COACH.chainNeeds(name, have).bases.size;
  const desc = opts.desc ? `<p class="tree-desc">${esc((ITEMS[name] && ITEMS[name].d.description) || "")}</p>` : "";
  return `<div class="tree" role="group" aria-label="Recipe tree for ${esc(name)}">${treeNode(name, { own, have, starters, small: leaves > 4 }, 0)}${desc}</div>`;
};

/* ============================================================ team row (links to Team) */
A.teamRow = (chars, opts = {}) => {
  if(!chars.length) return `<a class="team-row" href="#team"><span class="names">No hunters picked</span><span class="change">Pick hunters</span></a>`;
  return `<a class="team-row" href="#team" aria-label="Team: ${esc(chars.map(shortName).join(" and "))}. Change team">
    <span class="hunters">${chars.map(c=>A.spr(c, opts.size || "md")).join("")}</span>
    <span class="names">${esc(chars.map(shortName).join(" + "))}</span><span class="change">Change</span></a>`;
};

/* ============================================================ dropdown header */
A.dd = (id, title, meta, open, extra = "") =>
  `<button class="dd" type="button" data-act="dd" data-dd="${esc(id)}" aria-expanded="${open?"true":"false"}" aria-controls="dd-${esc(id)}" ${extra}>
    <span class="t">${esc(title)}</span>${meta?`<span class="meta">${meta}</span>`:""}<span class="chev">${G.chevron}</span></button>`;
A.open = {}; // which dropdowns are open, by id

/* ============================================================ toast */
let toastT;
A.toast = msg => { const t = $("#toast"); t.textContent = msg; t.classList.add("show"); clearTimeout(toastT); toastT = setTimeout(()=>t.classList.remove("show"), 2200); };
A.buzz = () => { try { navigator.vibrate && navigator.vibrate(10); } catch(e){} };

/* ============================================================ sheet (bottom sheet on phone, dialog on desktop) */
let sheetReturn = null;
A.openSheet = (title, body) => {
  sheetReturn = document.activeElement;
  const sh = $("#sheet");
  sh.innerHTML = `<div class="sheet-hd"><h2 id="sheet-title">${esc(title)}</h2><button class="icon-btn" type="button" data-act="sheet-close" aria-label="Close">${G.close}</button></div>${body}`;
  $("#scrim").classList.add("open"); sh.classList.add("open"); sh.scrollTop = 0;
  document.body.style.overflow = "hidden";
  $(".shell").setAttribute("inert", "");
  // focus once the sheet is visible (a hidden element can't take focus); touch devices skip the input so the keyboard doesn't pop up
  const coarse = matchMedia("(pointer: coarse)").matches;
  const f = (!coarse && sh.querySelector("input,select,textarea")) || sh.querySelector(".sheet-hd button");
  sh.getBoundingClientRect();
  if(f) f.focus({ preventScroll:true });
};
A.closeSheet = () => {
  const sh = $("#sheet"); if(!sh.classList.contains("open")) return;
  $("#scrim").classList.remove("open"); sh.classList.remove("open");
  document.body.style.overflow = ""; $(".shell").removeAttribute("inert");
  if(sheetReturn && sheetReturn.isConnected && sheetReturn.focus) sheetReturn.focus({ preventScroll:true });
};
A.sheetOpen = () => $("#sheet").classList.contains("open");

/* ============================================================ "opens under its row" helper
   Phone: the detail goes into the grid right after the last tile of the selected tile's row.
   Wide: the caller shows it in the side column instead. */
A.isWide = () => matchMedia("(min-width: 820px)").matches;
A.placeUnderRow = (grid, tile, html) => {
  $$(".detail-row", grid).forEach(n => n.remove());
  if(!tile || !html) return null;
  const cols = getComputedStyle(grid).gridTemplateColumns.split(" ").filter(Boolean).length || 1;
  const tiles = $$(":scope > :not(.detail-row)", grid);
  const i = tiles.indexOf(tile); if(i < 0) return null;
  const last = tiles[Math.min(tiles.length - 1, Math.floor(i / cols) * cols + cols - 1)];
  const row = document.createElement("div"); row.className = "detail-row"; row.innerHTML = html;
  last.after(row);
  return row;
};

/* ============================================================ router
   Hash routes: #run, #path, #effects, #custom, #route/..., #reactor, #codex[/name], #team, #log[/run|/credits] */
const VIEWS = A.VIEWS = {};
A.view = (name, def) => { VIEWS[name] = def; };
A.route = { name:"run", args:[] };
A.parseHash = () => {
  const h = (location.hash || "#run").slice(1);
  const parts = h.split("/").map(p => { try { return decodeURIComponent(p); } catch(e){ return p; } });
  return { name: parts[0] || "run", args: parts.slice(1) };
};
A.go = (hash) => { if(location.hash === hash) A.render(); else location.hash = hash; };
A.ACT = {};   // click actions: A.ACT[name] = (el, event) => {}
A.render = (opts = {}) => {
  const r = A.parseHash();
  const def = VIEWS[r.name] || VIEWS.run;
  if(!VIEWS[r.name]) r.name = "run";
  const changed = A.route.name !== r.name || A.route.args.join("/") !== r.args.join("/");
  A.route = r;
  // nav
  $$(".tabs a").forEach(a => { if(a.dataset.tab === def.tab) a.setAttribute("aria-current","page"); else a.removeAttribute("aria-current"); });
  $("#run-live").hidden = !S.run;
  $("#top-sub").textContent = (typeof def.sub === "function" ? def.sub(r) : def.sub) || "Run companion";
  A.renderPills();
  const keepScroll = !changed || opts.keepScroll;
  const y = window.scrollY;
  const scr = $("#screen");
  scr.innerHTML = def.render(r);
  document.title = `${(typeof def.title === "function" ? def.title(r) : def.title) || "Run"} | Ball x Pit Tracker`;
  if(def.after) def.after(r);
  if(changed && !opts.keepScroll){
    window.scrollTo(0, 0);
    // move focus to the screen title for keyboard and screen reader users
    if(A._navByUser){ const h = scr.querySelector("h2"); if(h){ h.setAttribute("tabindex","-1"); h.focus({ preventScroll:true }); } }
  } else if(keepScroll) window.scrollTo(0, y);
  A._navByUser = true;
};
A.refresh = () => A.render({ keepScroll:true });

/* header pills: DLC (links to the switch on the Log tab) and mod status */
A.modStatus = () => (A.MOD && A.MOD.status) || "off";
A.renderPills = () => {
  const dlc = S.settings.dlc;
  const ms = A.modStatus();
  const mod = ms === "connected" ? `<a class="pill ok" href="#log/mod"><span class="dot"></span>Mod</a>` : "";
  $("#top-pills").innerHTML = `${mod}<a class="pill${dlc?"":" off"}" href="#log/dlc" aria-label="Risen Ballbylon content ${dlc?"on":"off"}. Change on the Log tab">Ballbylon ${dlc?"on":"off"}</a>`;
};

/* font setting applies everywhere */
A.applyFont = () => { document.documentElement.classList.toggle("std", S.settings.font === "std"); };

/* ============================================================ global events */
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act]"); if(!el) return;
  if(el.getAttribute("aria-disabled") === "true"){ e.preventDefault(); if(el.dataset.why) A.toast(el.dataset.why); return; } // disabled with a reason: say why
  const fn = A.ACT[el.dataset.act]; if(!fn) return;
  e.preventDefault();
  fn(el, e);
});
A.ACT["sheet-close"] = () => A.closeSheet();
A.ACT.dd = (el) => { const id = el.dataset.dd; A.open[id] = !A.open[id]; A.refresh(); const b = document.querySelector(`[data-dd="${CSS.escape(id)}"]`); if(b) b.focus({ preventScroll:true }); };
document.addEventListener("keydown", e => {
  if(e.key === "Escape" && A.sheetOpen()){ A.closeSheet(); return; }
  // keep Tab inside an open sheet
  if(e.key === "Tab" && A.sheetOpen()){
    const f = $$("#sheet button, #sheet a[href], #sheet input, #sheet select, #sheet textarea").filter(x=>!x.disabled);
    if(!f.length) return;
    if(e.shiftKey && document.activeElement === f[0]){ e.preventDefault(); f[f.length-1].focus(); }
    else if(!e.shiftKey && document.activeElement === f[f.length-1]){ e.preventDefault(); f[0].focus(); }
  }
});
document.addEventListener("DOMContentLoaded", () => { $("#scrim").addEventListener("click", A.closeSheet); });

/* ============================================================ run model shared by views */
A.snapshot = () => { S.undo.push(JSON.stringify(S.run)); if(S.undo.length > 20) S.undo.shift(); save(K.undo, S.undo); };
A.commitRun = () => { save(K.run, S.run); A.refresh(); };
A.newRun = (chars, plan) => {
  chars = chars.filter(Boolean);
  const lim = A.slotLimits(chars);
  const balls = [];
  chars.forEach(c => { const b = ITEMS[c] && ITEMS[c].d.ball; if(b && ITEMS[b] && !balls.find(x=>x.n===b)) balls.push({ n:b, l:1 }); });
  S.run = upgradeRun({ id: Date.now(), start: new Date().toISOString(), chars, balls: balls.slice(0, lim.b), pas: [], offered: [], made: [], picks: [],
    goals: plan ? plan.goals.map(g=>g.name) : [], focus: plan ? plan.spec : null, pgoals: plan ? plan.passives.map(p=>p.name) : [] });
  S.undo = []; save(K.undo, S.undo); save(K.run, S.run);
  A.wake();
};

/* keep the screen awake during a run */
let lock = null;
A.wake = async () => {
  try {
    if(S.run && S.settings.wake && "wakeLock" in navigator && document.visibilityState === "visible"){ if(!lock) { lock = await navigator.wakeLock.request("screen"); lock.addEventListener("release", ()=>{ lock = null; }); } }
    else if(lock){ await lock.release(); lock = null; }
  } catch(e){}
};
document.addEventListener("visibilitychange", A.wake);
})();
