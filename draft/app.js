/* BALL x PIT Tracker: run companion draft
   One delegated click handler, bottom sheets instead of popups, everything in localStorage. */
(function(){
"use strict";
const D = window.GAME_DATA;

/* ============================================================ helpers */
const $ = s => document.querySelector(s);
const slug = n => n.toLowerCase().replace(/'/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
const esc = s => String(s ?? "").replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;");
const load = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v ?? d; } catch(e){ return d; } };
const save = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch(e){} };
const buzz = () => { try { navigator.vibrate && navigator.vibrate(10); } catch(e){} };
const shortName = n => n.replace(/^The /,"");

/* storage keys: LS_CHECKS is shared with the live site so checkoffs carry over */
const LS_CHECKS = "bxp-tracker-v1", LS_TEAM = "bxp-tracker-team-v1";
const LS_SET = "bxp-settings-v1", LS_RUN = "bxp-run-v1", LS_UNDO = "bxp-undo-v1", LS_RUNS = "bxp-runs-v1";

let checks   = load(LS_CHECKS, {});
let settings = Object.assign({ fusers:"limited", rerolls:"limited", dlc:true, furnace:false, wake:true, ballSlots:4, pasSlots:4 }, load(LS_SET, {}));
let run      = load(LS_RUN, null);
let undo     = load(LS_UNDO, []);
let runs     = load(LS_RUNS, []);
let team     = load(LS_TEAM, [null,null]);
if(run && !run.goals){ run.goals = run.pin ? [run.pin] : []; run.focus = null; run.pgoals = []; }
if(!Array.isArray(team)) team = [null,null];

/* ============================================================ data index */
const ITEMS = {};
const add = (arr, kind) => arr.forEach(d => { ITEMS[d.name] = { name:d.name, kind, d }; });
add(D.baseBalls,"ball"); add(D.evolvedBalls,"evo"); add(D.basePassives,"pas"); add(D.evolvedPassives,"epas"); add(D.characters,"char");
const RECIPES = [...D.evolvedBalls.map(r=>({...r, kind:"evo"})), ...D.evolvedPassives.map(r=>({...r, kind:"epas"}))];
const on = x => settings.dlc || (x.d ? x.d.dlc : x.dlc) !== "ballbylon";
const isBallKind = k => k==="ball" || k==="evo";
const folder = k => isBallKind(k) ? "balls" : k==="char" ? "characters" : "passives";
const hue = n => { let h=0; for(const c of n) h=(h*31+c.charCodeAt(0))%360; return h; };
const initials = n => shortName(n).split(/[\s()]+/).filter(Boolean).slice(0,2).map(w=>w[0]).join("").toUpperCase();

// Icons use the same real game sprites as everything else (img/), never drawn stand-ins.
const ICON = {
  build:"balls/satan", damage:"balls/nuclear-bomb", effect:"balls/flash", element:"balls/elemental", coach:"passives/magic-staff",
  aoe:"balls/bomb", burn:"balls/burn", poison:"balls/poison", freeze:"balls/freeze", bleed:"balls/bleed", curse:"balls/dark",
  lightning:"balls/lightning", control:"balls/charm", radiation:"balls/radiation-beam", sustain:"balls/vampire",
  summon:"balls/brood-mother", execute:"balls/reaper", reactor:"balls/elemental"
};
function icon(key, size = 40){ return `<img class="ico" src="../img/${ICON[key]}.png" width="${size}" height="${size}" alt="" loading="lazy">`; }
function fusedParts(name){ const b = run && run.balls.find(x=>x.n===name && x.fused); return b ? b.parts : null; }
function spr(name, cls=""){
  const parts = fusedParts(name);
  if(parts) return `<span class="spr fusedspr ${cls}" aria-hidden="true">${parts.map(p=>`<img src="../img/balls/${slug(p)}.png" alt="" loading="lazy" onerror="this.style.visibility='hidden'">`).join("")}</span>`;
  const it = ITEMS[name]; const k = it ? it.kind : "ball";
  const shape = k==="char" ? " char" : (k==="pas"||k==="epas") ? " sq" : "";
  return `<span class="spr${shape} ${cls}" style="--c:hsl(${hue(name)} 45% 38%)" aria-hidden="true">${esc(initials(name))}<img src="../img/${folder(k)}/${slug(name)}.png" alt="" loading="lazy" onload="this.parentElement.classList.add('ok')" onerror="this.remove()"></span>`;
}
function recipeHTML(slots){
  return `<span class="recipe">${slots.map(s=>s.map(o=>spr(o,"sm")).join(`<span class="op">/</span>`)).join(`<span class="op">+</span>`)}</span>`;
}
/* recipe tree: ingredients sit above and drop down into what they make */
function chooseOpt(slot, have){
  const h = slot.find(o=>have.has(o)); if(h) return h;
  return slot.slice().sort((a,b)=>window.COACH.chainNeeds(a,have).bases.size - window.COACH.chainNeeds(b,have).bases.size)[0];
}
function treeState(n, own, starters){ return own[n]>=3 ? "ready" : own[n] ? "have" : starters.has(n) ? "start" : "need"; }
function treeNode(name, ctx, depth){
  const r = window.COACH.recipeOf(name), st = treeState(name, ctx.own, ctx.starters);
  const label = `<span class="tl">${esc(name)}</span>`;
  if(!r || depth > 4){
    return `<button class="tleaf ${st}" data-act="codex-item" data-name="${esc(name)}" title="${esc(name)}">${spr(name, ctx.small?"sm":"md")}${label}${ctx.own[name]?`<i class="lv">${ctx.own[name]}</i>`:""}</button>`;
  }
  const kids = r.slots.map(sl => {
    const opt = chooseOpt(sl, ctx.have), alts = sl.filter(o=>o!==opt);
    return `<div class="tkid">${treeNode(opt, ctx, depth+1)}${alts.length?`<span class="tor">or ${alts.map(esc).join(", ")}</span>`:""}<span class="tline"></span></div>`;
  }).join("");
  return `<div class="tnode"><div class="tkids${r.slots.length===1?" solo":""}">${kids}</div><span class="tjoin"></span>
    <button class="tself ${st}${depth===0?" root":""}" data-act="codex-item" data-name="${esc(name)}">${spr(name, depth===0?"":"md")}${label}</button></div>`;
}
function treeHTML(name, chars){
  const own = run ? ownedMap() : {}, have = new Set(Object.keys(own));
  const starters = new Set((chars || (run ? run.chars : [])).map(c=>ITEMS[c]?.d.ball).filter(Boolean));
  starters.forEach(b=>have.add(b));
  const leaves = window.COACH.chainNeeds(name, have).bases.size;
  return `<div class="tree${leaves>4?" wide":""}">${treeNode(name, { own, have, starters, small: leaves>4 }, 0)}</div>`;
}
function recipeText(slots){ return slots.map(s=>s.join(" or ")).join(" + "); }
function dlcBadge(x){ return (x.d||x).dlc==="ballbylon" ? `<span class="badge mag">DLC</span>` : ""; }
function verifyBadge(x){ return (x.d||x).verify ? `<span class="badge lock">verify</span>` : ""; }

/* ============================================================ toast + sheet */
let toastT;
function toast(msg){ const t=$("#toast"); t.textContent=msg; t.classList.add("show"); clearTimeout(toastT); toastT=setTimeout(()=>t.classList.remove("show"),1800); }

let sheetScrollY = 0, sheetReturn = null;
function openSheet(html){
  sheetReturn = document.activeElement;
  $("#sheet-body").innerHTML = html;
  sheetScrollY = window.scrollY;
  document.body.style.overflow = "hidden";
  $("#scrim").classList.add("open"); $("#sheet").classList.add("open");
  $("#sheet").scrollTop = 0;
  const f = $("#sheet").querySelector("input,button,select,textarea"); if(f && !matchMedia("(pointer:coarse)").matches) f.focus();
}
function closeSheet(){
  $("#scrim").classList.remove("open"); $("#sheet").classList.remove("open");
  document.body.style.overflow = ""; window.scrollTo(0, sheetScrollY);
  if(sheetReturn && sheetReturn.focus) sheetReturn.focus({preventScroll:true});
}
// swipe down to close
(function(){
  const sh = $("#sheet"); let y0=null, dy=0;
  sh.addEventListener("pointerdown", e => { if(sh.scrollTop>0 && !e.target.closest(".grab")) return; y0=e.clientY; dy=0; });
  sh.addEventListener("pointermove", e => { if(y0===null) return; dy=Math.max(0,e.clientY-y0); if(dy>6) sh.style.transform=`translateY(${dy}px)`; });
  const end = () => { if(y0===null) return; sh.style.transform=""; if(dy>90) closeSheet(); y0=null; };
  sh.addEventListener("pointerup", end); sh.addEventListener("pointercancel", end);
  $("#scrim").addEventListener("click", closeSheet);
  document.addEventListener("keydown", e => { if(e.key==="Escape" && $("#sheet").classList.contains("open")) closeSheet(); });
})();

/* ============================================================ tabs */
let tab = run ? "run" : "run";
function setTab(t){
  tab = t;
  document.querySelectorAll(".tabs button").forEach(b=>b.classList.toggle("on", b.dataset.tab===t));
  document.querySelectorAll(".view").forEach(v=>v.classList.toggle("active", v.id==="view-"+t));
  render(); window.scrollTo(0,0);
}

/* ============================================================ run model */
function slotLimits(chars){
  let b = settings.ballSlots, p = settings.pasSlots;
  if(chars.includes("The Ballbearer")) { b = b*2; p = 0; }
  if(chars.includes("The Hoary Hoarder")) { p = p + Math.max(0,b-2); b = 2; }
  return { b, p };
}
const maxLvl = name => (settings.furnace && fusedParts(name)) ? 5 : 3;
function ownedMap(r=run){ const m={}; if(!r) return m; r.balls.forEach(x=>m[x.n]=x.l); r.pas.forEach(x=>m[x.n]=x.l); return m; }
function snapshot(){ undo.push(JSON.stringify(run)); if(undo.length>20) undo.shift(); save(LS_UNDO, undo); }
function commit(){ save(LS_RUN, run); render(); }

function startRun(chars, plan){
  chars = chars.filter(Boolean);
  const lim = slotLimits(chars);
  const balls = [];
  chars.forEach(c => { const b = ITEMS[c] && ITEMS[c].d.ball; if(b && ITEMS[b] && !balls.find(x=>x.n===b)) balls.push({n:b,l:1}); });
  run = { id: Date.now(), start: new Date().toISOString(), chars, balls: balls.slice(0,lim.b), pas: [], offered: [], made: [],
    goals: plan ? plan.goals.map(g=>g.name) : [], focus: plan ? plan.spec : null, pgoals: plan ? plan.passives.map(p=>p.name) : [] };
  undo = []; save(LS_UNDO, undo);
  commit(); wake(); setTab("run");
}
function takeItem(name){
  snapshot();
  const it = ITEMS[name]; const list = isBallKind(it.kind) ? run.balls : run.pas;
  const have = list.find(x=>x.n===name);
  if(have) have.l = Math.min(maxLvl(name), have.l+1); else list.push({n:name, l:1});
  run.offered = []; buzz(); commit();
  toast(have ? `${name} to level ${have.l}` : `Added ${name}`);
}
function evolutionsReady(){
  if(!run) return [];
  const own = ownedMap();
  run.balls.filter(b=>b.fused).forEach(b=>delete own[b.n]);
  return RECIPES.filter(r => on(r) && r.slots.every(s => s.some(o => (own[o]||0) >= 3)) && !run.balls.concat(run.pas).find(x=>x.n===r.name));
}
function doEvolve(name){
  const r = RECIPES.find(x=>x.name===name); if(!r) return;
  snapshot(); const own = ownedMap(); run.balls.filter(b=>b.fused).forEach(b=>delete own[b.n]);
  r.slots.forEach(s => { const pick = s.find(o => (own[o]||0)>=3); ["balls","pas"].forEach(k => run[k] = run[k].filter(x=>x.n!==pick || x.fused)); });
  (r.kind==="evo" ? run.balls : run.pas).push({ n:name, l:1 });
  run.made = (run.made||[]).concat(name);
  run.goals = (run.goals||[]).filter(g=>g!==name); run.pgoals = (run.pgoals||[]).filter(g=>g!==name);
  buzz(); commit(); toast(`Evolved ${name}. It starts at level 1`);
}
function doFuse(a, b){
  snapshot();
  run.balls = run.balls.filter(x => !(x.n===a || x.n===b) || x.fused);
  const name = `${a} x ${b}`;
  run.balls.push({ n:name, l:3, fused:true, parts:[a,b] });
  run.made = (run.made||[]).concat(name);
  buzz(); commit(); toast(`Fused ${name}. It keeps both effects`);
}

/* ============================================================ recommender
   weights live here so they are easy to tune */
const W = { goal:90, goalLevel:45, focus:30, crowd:-35, completes:100, readyNow:120, pin:60, pinLevel:30, starts:40, charPas:30, feeds:20, nearReady:10, plainLevel:8, slotsFull:-50, pinConflict:-30, wonBefore:15 };
function scorePick(name){
  const own = ownedMap(), it = ITEMS[name], reasons = [];
  let s = 0; const lvlNow = own[name]||0, lvlNext = Math.min(maxLvl(name), lvlNow+1);
  const lim = slotLimits(run.chars), list = isBallKind(it.kind) ? run.balls : run.pas, cap = isBallKind(it.kind) ? lim.b : lim.p;
  let feeds = 0, bestRec = null;
  const recHit = (v, t) => { feeds++; if(!bestRec || v>bestRec[0]) bestRec = [v,t]; };
  RECIPES.filter(on).forEach(r => {
    const idx = r.slots.findIndex(sl => sl.includes(name)); if(idx<0) return;
    const others = r.slots.filter((_,i)=>i!==idx);
    const otherLv = others.map(sl => Math.max(0, ...sl.map(o=>own[o]||0)));
    if(otherLv.every(l=>l>0)){
      const partner = others.map(sl => sl.find(o=>own[o])).join(" + ");
      if(lvlNext>=3 && otherLv.every(l=>l>=3)) recHit(W.readyNow, `Evolve-ready: ${r.name} with ${partner}`);
      else if(!lvlNow) recHit(W.completes, `Unlocks ${r.name} with your ${partner}`);
      else if(lvlNext===2) recHit(W.nearReady, `One level from ${r.name}`);
    } else if(otherLv.some(l=>l>0) && !lvlNow){
      recHit(W.starts, `Starts ${r.name} with ${others.flat().find(o=>own[o])}`);
    }
  });
  if(bestRec){ s += bestRec[0]; reasons.push(bestRec); }
  if(feeds>1){ const b = W.feeds*Math.min(3,feeds-1); s += b; reasons.push([b, `Feeds ${feeds} evolutions`]); if(bestRec) bestRec[1] += ` (+${feeds-1} more)`; }
  // route goals: needed base balls (and their chains) get a strong push
  const C = window.COACH, ownSet = new Set(Object.keys(own));
  const routeBases = new Set();
  (run.goals||[]).concat(run.pgoals||[]).forEach((g,i) => {
    if(own[g]) return;
    const need = C.chainNeeds(g, ownSet); need.bases.forEach(b=>routeBases.add(b));
    if(!need.bases.has(name)) return;
    const wgt = (run.pgoals||[]).includes(g) ? 0.6 : 1 - 0.2*Math.min(i,3);
    const via = need.steps.length > 1 ? ` (via ${need.steps.slice(0,-1).join(", ")})` : "";
    if(!lvlNow){ const v = Math.round(W.goal*wgt); s += v; reasons.push([v, `Route: needed for ${g}${via}`]); }
    else if(lvlNow<3){ const v = Math.round(W.goalLevel*wgt); s += v; reasons.push([v, `Route: get to lvl 3 for ${g}`]); }
  });
  // path focus: base balls that feed good evolutions for the chosen path
  const f = run.focus;
  if(f && f.mode!=="custom" && !lvlNow){
    if(it.kind==="ball"){
      const best = Math.max(0, ...D.evolvedBalls.filter(e=>on(e) && e.slots.some(sl=>sl.includes(name))).map(e=>C.valueFor(e.name, f, run.chars)));
      if(best>0){ const v = Math.min(W.focus, Math.round(best/30)); s += v; reasons.push([v, `Fits your ${pathLabel(f)} path`]); }
    } else if(it.kind==="pas"){
      const re = C.PASSIVE_WORDS[f.mode==="effect" ? f.key : "damage"];
      if(re && re.test(it.d.description||"")){ s += 15; reasons.push([15, `Boosts your ${pathLabel(f)} path`]); }
    }
  }
  // pivot: an offered ball that unlocks something as good as the route right now
  if(f && f.mode!=="custom" && (run.goals||[]).length){
    const routeMax = Math.max(...run.goals.map(g=>C.valueFor(g, f, run.chars)), 1);
    const piv = D.evolvedBalls.filter(e=>on(e) && !run.goals.includes(e.name) && e.slots.some(sl=>sl.includes(name)) && e.slots.every(sl=>sl.includes(name) || sl.some(o=>own[o])))
      .map(e=>({ e, v:C.valueFor(e.name, f, run.chars) })).sort((a,b)=>b.v-a.v)[0];
    if(piv && piv.v >= routeMax*0.8){ s += 25; reasons.push([25, `Pivot option: ${piv.e.name} is as strong as your route`]); }
  }
  // protect slots the route still needs
  if(!lvlNow && isBallKind(it.kind) && routeBases.size && !routeBases.has(name)){
    const missing = [...routeBases].filter(b=>!own[b] && C.BASE.has(b)).length;
    if(cap - list.length <= missing){ s += W.crowd; reasons.push([W.crowd, "Balls can't be dropped, so this would hold a slot your route needs"]); }
  }
  const ch = it.d.character, ch2 = it.d.alsoCharacter;
  if((ch && run.chars.includes(ch)) || (ch2 && run.chars.includes(ch2))){ s += W.charPas; reasons.push([W.charPas, `${shortName(run.chars.includes(ch)?ch:ch2)} passive`]); }
  if(lvlNow && !reasons.length){ s += W.plainLevel; reasons.push([W.plainLevel, `Levels ${name} to ${lvlNext}`]); }
  if(!lvlNow && list.length>=cap && s<W.starts){ s += W.slotsFull; reasons.push([W.slotsFull, "Slots are full and balls can't be dropped"]); }
  if(lvlNow>=maxLvl(name)){ s -= 40; reasons.push([-40, "Already max level"]); }
  // winning-history nudge
  const wins = runs.filter(r=>r.result==="win" && r.chars.some(c=>run.chars.includes(c)) && (r.made||[]).some(m=>RECIPES.find(x=>x.name===m && x.slots.some(sl=>sl.includes(name)))));
  if(wins.length){ s += W.wonBefore; reasons.push([W.wonBefore, `Part of ${wins.length} winning run${wins.length>1?"s":""} with this team`]); }
  reasons.sort((a,b)=>b[0]-a[0]);
  // route reasons lead, then the strongest other reason
  const route = reasons.find(r=>r[1].startsWith("Route:")), other = reasons.find(r=>!r[1].startsWith("Route:") && r[0]>0);
  const why = route ? route[1] + (other ? ". " + other[1] : "") : reasons.length ? reasons[0][1] : "No synergy with your build yet";
  return { name, s, why, lvlNow, onRoute: !!route };
}
function pathLabel(f){
  if(!f) return "";
  if(f.mode==="damage") return "most damage";
  if(f.mode==="effect") return window.COACH.EFFECT[f.key].label.toLowerCase();
  if(f.mode==="element") return f.key + " element";
  return "custom build";
}
function goalStatus(g){
  const own = ownedMap(), need = window.COACH.chainNeeds(g, new Set(Object.keys(own)));
  const bases = [...need.bases];
  const missing = bases.filter(b=>!own[b]);
  const low = bases.filter(b=>own[b] && own[b]<3);
  const done = bases.length - missing.length - low.length*0.5;
  let text = missing.length ? "Need " + missing.join(", ") : low.length ? low.map(b=>`${b} to lvl 3`).join(", ") : "Ready to evolve at the Fusion Reactor";
  if(missing.length && low.length) text += "; level " + low.join(", ");
  return { text, pct: bases.length ? Math.max(0, done/bases.length) : 0, steps: need.steps, missing, bases };
}

/* ============================================================ wake lock */
let lock = null;
async function wake(){
  try{
    if(run && settings.wake && "wakeLock" in navigator && document.visibilityState==="visible"){ lock = await navigator.wakeLock.request("screen"); }
    else if(lock){ await lock.release(); lock = null; }
  }catch(e){}
}
document.addEventListener("visibilitychange", wake);

/* ============================================================ RUN view */
function pips(l, max){ let h=`<span class="pips${l>=max?" max":""}">`; for(let i=1;i<=max;i++) h+=`<i class="${i<=l?"on":""}"></i>`; return h+"</span>"; }
function slotBar(list, cap, label, kind){
  const ready = new Set(); evolutionsReady().forEach(r=>r.slots.forEach(s=>s.forEach(o=>ready.add(o))));
  const ghosts = (run.goals||[]).length ? goalStatus(run.goals[0]).missing.filter(o => isBallKind(ITEMS[o]?.kind) === (kind==="balls")) : [];
  let h = `<div class="slot-label px"><span>${label}</span><span>${list.length}/${cap}</span></div><div class="slots">`;
  for(let i=0;i<Math.max(cap, list.length);i++){
    const x = list[i];
    if(x) h += `<button class="slot filled${ready.has(x.n)&&x.l>=3?" ready":""}" data-act="slot" data-name="${esc(x.n)}" aria-label="${esc(x.n)} level ${x.l}">${spr(x.n)}<span class="nm">${esc(x.n)}</span>${pips(x.l, maxLvl(x.n))}</button>`;
    else if(ghosts.length) { const g = ghosts.shift(); h += `<button class="slot ghost" data-act="codex-item" data-name="${esc(g)}" aria-label="Target ingredient ${esc(g)}">${spr(g)}<span class="nm">${esc(g)}</span><span class="px" style="font-size:9px">route</span></button>`; }
    else h += `<div class="slot empty"><span class="px" style="margin:auto;font-size:9px">empty</span></div>`;
  }
  return h + "</div>";
}
function renderRun(){
  const v = $("#view-run");
  $("#run-dot").hidden = !run;
  if(!run){
    const last = runs[0];
    v.innerHTML = `
      <div class="start-grid"><div>
      <div class="panel" style="text-align:center;padding:22px 14px">
        <h2 class="px" style="justify-content:center">Ready to drop in?</h2>
        <p style="color:var(--ink-dim);margin:0 0 16px;font-size:14px">Pick your hunters, then tap what the game offers at each level up. The coach ranks your choices and logs the run.</p>
        <button class="press gold big px" style="width:100%" data-act="start-sheet">Start a run</button>
        ${team.filter(Boolean).length ? `<button class="press ghost" style="width:100%;margin-top:10px" data-act="start-team">Start with ${team.filter(Boolean).map(shortName).join(" + ")}</button>` : ""}
      </div>
      ${last ? `<div class="panel"><h2 class="px">Last run</h2>${runCard(last)}</div>` : ""}
      </div><div class="panel"><h2 class="px">Run settings</h2>${settingsHTML()}</div></div>`;
    return;
  }
  const lim = slotLimits(run.chars);
  const ready = evolutionsReady();
  const ranked = run.offered.map(scorePick).sort((a,b)=>b.s-a.s);
  v.innerHTML = `<div class="run-grid"><div>
    <div class="panel">
      <h2 class="px run-h"><span class="grow">${run.chars.map(c=>spr(c,"sm")).join(" ")} ${esc(run.chars.map(shortName).join(" + "))}</span>
        <button class="press ghost" style="min-height:36px;padding:4px 10px;font-size:12px" data-act="undo" ${undo.length?"":"disabled"} aria-label="Undo">Undo${undo.length?` (${undo.length})`:""}</button></h2>
      ${slotBar(run.balls, lim.b, "Balls", "balls")}
      ${lim.p ? slotBar(run.pas, lim.p, "Passives", "pas") : `<p class="slot-label px">No passive slots for this character</p>`}
      <button class="press gold reactor-btn" data-act="reactor">${icon("reactor",34)}<span><b>Fusion Reactor dropped</b><small>${ready.length ? `${ready.length} evolution${ready.length>1?"s":""} ready` : "Tap when you pick one up"}</small></span></button>
    </div>

    ${routePanel()}
    <div class="row" style="margin-bottom:16px"><button class="press ghost" data-act="settings-sheet">Settings</button><button class="press danger px" data-act="end-sheet">End run</button></div>
    </div><div>
    <div class="panel">
      <h2 class="px"><span class="grow">Level up picks</span>${run.offered.length?`<button class="press ghost" style="min-height:36px;padding:4px 10px;font-size:12px" data-act="clear-offered">Clear</button>`:""}</h2>
      ${ranked.length ? ranked.map((p,i)=>`
        <div class="pick${i===0&&p.s>0?" best":""}">
          ${spr(p.name)}
          <div class="info"><div class="nm">${esc(p.name)}${i===0&&p.s>0?`<span class="badge px">Best</span>`:""}${p.onRoute?`<span class="badge mag">route</span>`:""}${p.lvlNow?`<span class="badge teal">lvl ${p.lvlNow}</span>`:""}</div><div class="why">${esc(p.why)}</div></div>
          <span class="score">${p.s}</span>
          <button class="press ${i===0&&p.s>0?"gold":"teal"} px" style="font-size:12px" data-act="take" data-name="${esc(p.name)}">Take</button>
        </div>`).join("") : `<p style="color:var(--ink-dim);font-size:14px;margin:0 0 10px">When the game offers upgrades, tap them here and I will rank them for your build.</p>`}
      <button class="press teal big px" style="width:100%;margin-top:4px" data-act="offer-sheet">${run.offered.length?"Change offered":"What did the game offer?"}</button>
    </div></div></div>`;
}
function routePanel(){
  const goals = run.goals||[], pg = run.pgoals||[];
  const lim = slotLimits(run.chars);
  const first = goals[0];
  return `<div class="target route">
    <div class="info">
      <div class="route-hd"><span class="px">Your route</span>${run.focus?`<span class="badge">${esc(pathLabel(run.focus))}</span>`:""}</div>
      ${first ? `<div class="goal-tree"><div class="rs-head"><b class="rs-name">Next: ${esc(first)}</b><button class="press ghost x" data-act="goal-remove" data-name="${esc(first)}">Drop</button></div>
          <div class="sub">${esc(goalStatus(first).text)}</div>${treeHTML(first)}</div>` : `<p class="miss">No route yet. Pick a path or aim for a specific ball and the picks will steer toward it.</p>`}
      ${goals.slice(1).map(g=>{ const st = goalStatus(g); return `
        <div class="goal">
          <button class="goal-main" data-act="goal-front" data-name="${esc(g)}" aria-label="Make ${esc(g)} the next goal">${spr(g,"sm")}
            <span class="goal-info"><b>${esc(g)}</b><span class="mini">${st.bases.map(b=>`<span class="dotb ${st.missing.includes(b)?"need":"have"}" title="${esc(b)}">${spr(b,"sm")}</span>`).join("")}</span>
            <span class="bar"><span style="width:${Math.round(st.pct*100)}%"></span></span></span>
          </button>
          <button class="press ghost x" data-act="goal-remove" data-name="${esc(g)}" aria-label="Drop ${esc(g)}">Drop</button>
        </div>`; }).join("")}
      ${pg.length && lim.p ? `<p class="pnote">Passive goal: ${pg.map(esc).join(", ")}</p>` : ""}
      <div class="row" style="margin-top:10px"><button class="press ghost" data-act="aim-sheet">Aim for a ball</button><button class="press mag" data-act="path-sheet">${goals.length?"Change path":"Pick a path"}</button></div>
    </div></div>`;
}
function reactorSheet(){
  const lim = slotLimits(run.chars);
  const o = window.COACH.reactorOptions(run, run.goals||[], run.focus, run.chars, { on, furnace: settings.furnace });
  const b = o.best;
  const evoRow = (e, top) => `<div class="rx-card${top?" best":""}">
      <div class="rx-head"><span class="rx-k">Evolve</span><b>${esc(e.name)}</b>${e.frees?`<span class="badge teal">frees ${e.frees} slot${e.frees>1?"s":""}</span>`:""}</div>
      <div class="sub">${esc(e.why)}. It starts at level 1.</div>
      ${treeHTML(e.name)}
      <button class="press ${top?"gold":"teal"} px" style="width:100%" data-act="rx-evolve" data-name="${esc(e.name)}">Evolve ${esc(e.name)}</button></div>`;
  const fuseRow = (f, top) => `<div class="rx-card${top?" best":""}">
      <div class="rx-head"><span class="rx-k">Fuse</span><b>${esc(f.parts.join(" x "))}</b>${f.superBall?`<span class="badge">super ball</span>`:""}<span class="badge teal">frees 1 slot</span></div>
      <div class="fuse-pair">${spr(f.parts[0],"md")}<span class="op">+</span>${spr(f.parts[1],"md")}<span class="op">=</span><span class="spr fusedspr md" aria-hidden="true">${f.parts.map(p=>`<img src="../img/balls/${slug(p)}.png" alt="">`).join("")}</span></div>
      <div class="sub">${esc(f.why)}. Final: it can't be fused again or evolved${settings.furnace?", and the Furnace lets it reach level 5":""}.</div>
      ${f.warn.length?`<div class="warn" style="margin-top:6px">${esc(f.warn.join(". "))}. Fusing ends that route step.</div>`:""}
      ${!f.final && !f.warn.length?`<div class="sub">One of these could still evolve into something else.</div>`:""}
      ${f.order?`<div class="sub" style="color:var(--candle)">${esc(f.order)}</div>`:""}
      <button class="press ${top?"gold":"ghost"} px" style="width:100%" data-act="rx-fuse" data-a="${esc(f.parts[0])}" data-b="${esc(f.parts[1])}">Fuse these</button></div>`;
  const fission = top => `<div class="rx-card${top?" best":""}"><div class="rx-head"><span class="rx-k">Fission</span><b>Random level-ups</b></div>
      <div class="sub">${top?esc(b.why):"Always available. Spreads 1 to 5 random level-ups over your balls and passives."} After the game rolls it, tap your balls to set their new levels.</div>
      <button class="press ${top?"gold":"ghost"} px" style="width:100%" data-act="close">Took Fission</button></div>`;
  const bestHTML = b.kind==="evolve" ? evoRow(b, true) : b.kind==="fuse" ? fuseRow(b, true) : fission(true);
  const evoRest = o.evolve.filter(e=>e!==b), fuseRest = o.fuse.filter(f=>f!==b);
  openSheet(`<div class="hd">${icon("reactor",48)}<div><h3 class="px" id="sheet-title">Fusion Reactor</h3><div class="sub">Pick one. Balls can't be dropped, so this is how slots open up.</div></div></div>
    <label>Recommended</label>${bestHTML}
    ${evoRest.length?`<label>Other evolutions</label>${evoRest.slice(0,6).map(e=>evoRow(e,false)).join("")}`:""}
    ${fuseRest.length?`<label>Fusions</label>${fuseRest.slice(0,6).map(f=>fuseRow(f,false)).join("")}`:""}
    ${b.kind!=="fission"?`<label>Or</label>${fission(false)}`:""}
    ${!o.evolve.length && !o.fuse.length ? `<p class="desc">Nothing is at level 3 yet, so the reactor can only offer Fission.</p>` : ""}`);
}
function settingsHTML(){
  const t = (k,label,sub) => `<div class="toggle"><span>${label}${sub?`<br><small style="color:var(--ink-faint)">${sub}</small>`:""}</span><button class="sw${settings[k]?" on":""}" data-act="set-toggle" data-k="${k}" role="switch" aria-checked="${!!settings[k]}" aria-label="${label}"></button></div>`;
  const n = (k,label) => `<div class="toggle"><span>${label}</span><span class="row" style="flex-wrap:nowrap"><button class="press ghost" style="min-width:44px" data-act="set-num" data-k="${k}" data-d="-1" aria-label="Fewer">-</button><b class="px" style="min-width:22px;text-align:center">${settings[k]}</b><button class="press ghost" style="min-width:44px" data-act="set-num" data-k="${k}" data-d="1" aria-label="More">+</button></span></div>`;
  return t("dlc","I own Risen Ballbylon","Shows DLC balls, passives and characters") +
         t("furnace","I have the Furnace","Fused balls can reach level 5") +
         t("wake","Keep screen on during runs") +
         n("ballSlots","Ball slots") + n("pasSlots","Passive slots");
}

/* ============================================================ CODEX view */
let cx = { mode:"evo", q:"", f:"all" };
// Ported from the EncyclopediaHighlighter mod: items in the current run are highlighted and moved to the top.
function runRank(name){
  if(!run) return 0;
  const own = ownedMap();
  if(own[name]) return 3;                                           // in your run now
  const r = RECIPES.find(x=>x.name===name);
  if(r && r.slots.every(sl=>sl.some(o=>own[o]))) return 2;         // you hold every ingredient
  if(r && r.slots.some(sl=>sl.some(o=>own[o]))) return 1;          // uses something you hold
  return 0;
}
const RUN_TAG = ["", "uses yours", "can make", "in run"];
function codexList(){
  const q = cx.q.trim().toLowerCase();
  const m = (x, extra="") => !q || (x.name+" "+(x.description||"")+" "+extra).toLowerCase().includes(q);
  let rows = [];
  if(cx.mode==="evo"){
    rows = [...D.evolvedBalls.map(x=>({x,k:"evo"})), ...D.evolvedPassives.map(x=>({x,k:"epas"}))]
      .filter(({x}) => on(x) && m(x, recipeText(x.slots))).sort((p,q)=>(runRank(q.x.name)-runRank(p.x.name)) || p.x.name.localeCompare(q.x.name))
      .filter(({x,k}) => cx.f==="all" || (cx.f==="run" && runRank(x.name)>=1) || (cx.f==="dlc" && x.dlc==="ballbylon") || (cx.f==="todo" && !checks[slug(x.name)]) || (cx.f==="t2" && x.tier===2) || (cx.f==="pas" && k==="epas") || (cx.f==="balls" && k==="evo"));
    return rows.map(({x}) => `
      <button class="item${checks[slug(x.name)]?" got":""}${runRank(x.name)?" inrun r"+runRank(x.name):""}" data-act="codex-item" data-name="${esc(x.name)}">
        ${spr(x.name)}<div class="info"><div class="nm">${esc(x.name)}${x.tier===2?`<span class="badge">T2</span>`:""}${dlcBadge(x)}${runRank(x.name)?`<span class="badge">${RUN_TAG[runRank(x.name)]}</span>`:""}</div><div class="sub">${recipeHTML(x.slots)}</div></div>
        <span class="check" data-act="check" data-id="${slug(x.name)}" role="checkbox" aria-checked="${!!checks[slug(x.name)]}" aria-label="Collected ${esc(x.name)}"></span>
      </button>`).join("");
  }
  const src = cx.mode==="balls" ? D.baseBalls : cx.mode==="pas" ? D.basePassives : D.characters;
  return src.filter(x=>on(x) && m(x, x.ability||"")).filter(x => (cx.f!=="dlc" || x.dlc==="ballbylon") && (cx.f!=="run" || runRank(x.name) || (run && run.chars.includes(x.name))))
    .sort((a,b)=>(runRank(b.name)+(run&&run.chars.includes(b.name)?3:0))-(runRank(a.name)+(run&&run.chars.includes(a.name)?3:0))).map(x => `
    <button class="item${runRank(x.name)||(run&&run.chars.includes(x.name))?" inrun r3":""}" data-act="codex-item" data-name="${esc(x.name)}">
      ${spr(x.name)}<div class="info"><div class="nm">${esc(x.name)}${dlcBadge(x)}${verifyBadge(x)}</div>
      <div class="sub">${esc(cx.mode==="chars" ? (x.ball && x.ball!=="None" ? "Starts with "+x.ball+". " : "")+x.ability : cx.mode==="pas" && x.character ? "Tied to "+shortName(x.character) : x.description)}</div></div>
    </button>`).join("");
}
function renderCodex(){
  const evoIds = RECIPES.filter(on).map(r=>slug(r.name)); const got = evoIds.filter(id=>checks[id]).length;
  const filters = cx.mode==="evo" ? [...(run?[["run","This run"]]:[]),["all","All"],["todo","Not collected"],["balls","Balls"],["pas","Passives"],["t2","Tier 2"],["dlc","Ballbylon"]] : [...(run?[["run","This run"]]:[]),["all","All"],["dlc","Ballbylon"]];
  const v = $("#view-codex");
  if(!v.querySelector(".search")){
    v.innerHTML = `
      <div class="seg" role="tablist">${[["evo","Evolve"],["balls","Balls"],["pas","Passive"],["chars","Hunters"]].map(([k,l])=>`<button class="px" data-act="cx-mode" data-m="${k}">${l}</button>`).join("")}</div>
      <input class="search" type="search" placeholder="Search name, recipe, effect" aria-label="Search codex">
      <div class="progress" id="cx-prog"></div><div class="filters" id="cx-f"></div><div id="cx-list"></div>`;
    v.querySelector(".search").addEventListener("input", e => { cx.q = e.target.value; $("#cx-list").innerHTML = codexList(); });
  }
  v.querySelectorAll(".seg button").forEach(b=>b.classList.toggle("on", b.dataset.m===cx.mode));
  $("#cx-prog").innerHTML = `<span class="px">${got}/${evoIds.length}</span><div class="bar"><span style="width:${evoIds.length?got/evoIds.length*100:0}%"></span></div><span>collected</span>`;
  $("#cx-prog").style.display = cx.mode==="evo" ? "" : "none";
  $("#cx-f").innerHTML = filters.map(([k,l])=>`<button class="press ghost${cx.f===k?" on":""}" data-act="cx-f" data-f="${k}">${l}</button>`).join("");
  $("#cx-list").innerHTML = codexList() || `<p class="empty-note">Nothing matches that search.</p>`;
}
function itemSheet(name){
  const it = ITEMS[name]; if(!it) return; const x = it.d;
  const usedIn = RECIPES.filter(r=>on(r) && r.slots.some(s=>s.includes(name)));
  let h = `<div class="hd">${spr(name,"lg")}<div><h3 class="px" id="sheet-title">${esc(name)}</h3>${dlcBadge(it)}${verifyBadge(it)}${x.tier===2?`<span class="badge">Tier 2</span>`:""}</div></div>`;
  if(x.slots) h += treeHTML(name);
  h += `<p class="desc">${esc(x.description || x.ability || "")}</p>`;

  if(x.character) h += `<p class="desc">Tied to ${esc(x.character)}${x.alsoCharacter?` (one guide also lists ${esc(x.alsoCharacter)})`:""}.</p>`;
  if(x.unlock) h += `<p class="desc"><b>Unlock:</b> ${esc(x.unlock)}</p>`;
  if(it.kind==="char"){
    h += `<button class="press gold px" style="width:100%" data-act="start-with" data-name="${esc(name)}">Start a run as ${esc(shortName(name))}</button>`;
  }
  if(usedIn.length) h += `<label class="px">Used in</label><div>${usedIn.map(r=>`<button class="item" data-act="codex-item" data-name="${esc(r.name)}">${spr(r.name,"sm")}<div class="info"><div class="nm">${esc(r.name)}</div><div class="sub">${esc(recipeText(r.slots))}</div></div></button>`).join("")}</div>`;
  if(x.slots){
    const id = slug(name);
    h += `<div class="row sticky-foot"><button class="press ${checks[id]?"ghost":"teal"} px" data-act="check" data-id="${id}">${checks[id]?"Uncheck":"Mark collected"}</button>
          ${run ? `<button class="press mag px" data-act="aim" data-name="${esc(name)}">${(run.goals||[])[0]===name?"Aiming":"Aim for this"}</button>` : ""}</div>`;
  }
  openSheet(h);
}

/* ============================================================ TEAM view */
function teamInsights(a, b){
  const A = ITEMS[a].d, B = ITEMS[b].d, out = [];
  const balls = [A.ball, B.ball].filter(x=>x && ITEMS[x]);
  if(balls.length===2){
    const ev = RECIPES.filter(r=>on(r) && r.slots.length===2 && r.slots[0].concat(r.slots[1]).includes(balls[0]) && r.slots.some(s=>s.includes(balls[1])) && balls[0]!==balls[1]);
    ev.forEach(r=>out.push(["good", `Starters evolve into ${r.name} (${balls.join(" + ")}), a free early evolution.`]));
  }
  [A,B].forEach(c => { const p = D.basePassives.filter(x=>on(x) && x.character===c.name); p.forEach(x=>out.push(["good", `${shortName(c.name)} passive to watch for: ${x.name}.`])); });
  const combo = D.curatedCombos.find(c=>c.chars.includes(a) && c.chars.includes(b));
  if(combo) out.push(["good", "Community pick: " + combo.why]);
  return out;
}
function renderTeam(){
  const [a,b] = team;
  const bad = a && b && (window.INCOMPATIBLE_SET.has([a,b].sort().join("||")) || a==="The False Messiah" || b==="The False Messiah");
  const ins = a && b && !bad ? teamInsights(a,b) : [];
  $("#view-team").innerHTML = `
    <div class="panel"><h2 class="px">Matchmaker</h2>
      <p style="color:var(--ink-dim);font-size:14px;margin:0 0 12px">Bring two hunters into one run. Tap a slot to choose.</p>
      <div class="duo">${[0,1].map(i=>`<button class="slot ${team[i]?"filled":"empty"} cslot" data-act="team-pick" data-i="${i}">${team[i]?spr(team[i],"lg")+`<span>${esc(shortName(team[i]))}</span>`:`<span class="px">Hunter ${i+1}</span>`}</button>`).join("")}</div>
      ${bad ? `<div class="warn" style="margin-top:12px">These two cannot be paired in the Matchmaker.</div>` : ""}
      ${ins.length ? `<div style="display:grid;gap:8px;margin-top:12px">${ins.map(([c,t])=>`<div class="${c}">${esc(t)}</div>`).join("")}</div>` : (a&&b&&!bad ? `<div class="good" style="margin-top:12px">No starter evolution between these two. Lean on your first picks.</div>`:"")}
      <div class="row" style="margin-top:12px"><button class="press ghost" data-act="team-clear">Clear</button><button class="press gold px" data-act="start-team" ${a&&!bad?"":"disabled"}>Start run</button></div>
    </div>
    <div class="panel"><h2 class="px">Community combos</h2>${D.curatedCombos.map(c=>`<button class="item" data-act="team-set" data-a="${esc(c.chars[0])}" data-b="${esc(c.chars[1])}">${spr(c.chars[0],"sm")}${spr(c.chars[1],"sm")}<div class="info"><div class="nm">${esc(c.chars.map(shortName).join(" + "))}</div><div class="sub">${esc(c.why)}</div></div></button>`).join("")}</div>`;
}
function charPicker(onPickAct, extra=""){
  return `<h3 class="px" id="sheet-title">Choose a hunter</h3><div class="grid" style="margin-top:10px">${D.characters.filter(on).map(c=>`<button class="tile" data-act="${onPickAct}" data-name="${esc(c.name)}" ${extra}>${spr(c.name)}<span>${esc(shortName(c.name))}</span></button>`).join("")}</div>`;
}

/* ============================================================ LOG view */
function runCard(r){
  return `<button class="item runcard" data-act="run-open" data-id="${r.id}">
    <span class="chars">${r.chars.map(c=>spr(c,"sm")).join("")}</span>
    <div class="info"><div class="nm"><span class="${r.result==="win"?"res-w":"res-l"} px">${r.result==="win"?"Win":"Loss"}</span>&nbsp;${esc(r.stage||"Stage not set")}</div>
      <div class="sub">${new Date(r.end||r.start).toLocaleDateString()} &middot; ${esc(r.chars.map(shortName).join(" + "))}</div>
      <div class="mini">${r.balls.concat(r.pas).map(x=>spr(x.n,"sm")).join("")}</div></div></button>`;
}
function renderLog(){
  const wins = runs.filter(r=>r.result==="win").length;
  const byChar = {}; runs.forEach(r=>r.chars.forEach(c=>{ byChar[c]=byChar[c]||{w:0,n:0}; byChar[c].n++; if(r.result==="win") byChar[c].w++; }));
  const top = Object.entries(byChar).sort((a,b)=>b[1].w-a[1].w || b[1].n-a[1].n)[0];
  $("#view-log").innerHTML = `
    <div class="stats"><div class="stat"><b>${runs.length}</b><span>runs</span></div><div class="stat"><b>${runs.length?Math.round(wins/runs.length*100):0}%</b><span>win rate</span></div><div class="stat"><b style="font-size:14px;line-height:24px">${top?esc(shortName(top[0])):"-"}</b><span>top hunter</span></div></div>
    ${runs.length ? `<div class="log-list">${runs.map(runCard).join("")}</div>` : `<p class="empty-note">No runs logged yet. Finish a run and it lands here.</p>`}
    <div class="row" style="margin-top:12px"><button class="press ghost" data-act="export">Export data</button><button class="press ghost" data-act="import">Import data</button></div>`;
}
function runSheet(r, isEnd){
  const stages = D.stages.filter(on);
  openSheet(`
    <h3 class="px" id="sheet-title">${isEnd?"End run":"Edit run"}</h3>
    <div class="mini" style="margin:8px 0">${r.chars.map(c=>spr(c)).join("")}${r.balls.concat(r.pas).map(x=>spr(x.n,"sm")).join("")}</div>
    <label for="f-stage">Stage reached</label>
    <select id="f-stage"><option value="">Choose a stage</option>${stages.map(s=>`<option ${r.stage===s.name?"selected":""}>${esc(s.name)}</option>`).join("")}</select>
    <label>Result</label>
    <div class="row"><button class="press ${r.result==="win"?"teal":"ghost"} px" data-act="f-res" data-v="win">Win</button><button class="press ${r.result!=="win"?"danger":"ghost"} px" data-act="f-res" data-v="loss">Loss</button></div>
    <label for="f-notes">Notes</label><textarea id="f-notes" rows="3" placeholder="What worked, what to try next">${esc(r.notes||"")}</textarea>
    ${r.made && r.made.length ? `<p class="desc">Evolved: ${esc(r.made.join(", "))}</p>` : ""}
    <div class="row sticky-foot">
      ${isEnd ? `<button class="press ghost" data-act="close">Keep playing</button><button class="press gold px" data-act="save-run" data-id="${r.id}" data-end="1">Save run</button>`
              : `<button class="press danger" data-act="del-run" data-id="${r.id}">Delete</button><button class="press ghost" data-act="dup-run" data-id="${r.id}">Run again</button><button class="press gold px" data-act="save-run" data-id="${r.id}">Save</button>`}
    </div>`);
  $("#sheet").dataset.result = r.result || "loss";
}

/* ============================================================ path + route sheets */
let pending = [], customSel = [], planExclude = [], lastSpec = null, lastPlan = null, midRun = false;
function backToPath(){ return `<button class="press ghost" style="width:100%;margin-top:12px" data-act="path-sheet">Back</button>`; }
function teamLine(chars){ return `<div class="mini" style="margin:6px 0 4px">${chars.map(c=>spr(c,"sm")).join("")} <span style="color:var(--dim);font-size:13px;align-self:center">${esc(chars.map(shortName).join(" + "))}</span></div>`; }
function pathSheet(){
  const chars = pending;
  openSheet(`<h3 class="px" id="sheet-title">${midRun?"Change your path":"What are you going for?"}</h3>${teamLine(chars)}
    <div class="sq-grid two">
      <button class="sq" data-act="path-custom">${icon("build",44)}<b>My build</b><span>Pick up to 3 targets</span></button>
      <button class="sq" data-act="path-plan" data-mode="damage">${icon("damage",44)}<b>Most damage</b><span>Strongest route</span></button>
      <button class="sq" data-act="path-effects">${icon("effect",44)}<b>Effect</b><span>Burn, poison, AOE...</span></button>
      <button class="sq" data-act="path-elements">${icon("element",44)}<b>Element</b><span>One base ball</span></button>
    </div>
    ${midRun ? "" : `<button class="sq wide" data-act="path-none">${icon("coach",32)}<b>Just coach me</b><span>No plan, rank by synergy</span></button>`}`);
}
function customSheet(){
  const draw = q => RECIPES.filter(r=>on(r) && (!q || r.name.toLowerCase().includes(q) || recipeText(r.slots).toLowerCase().includes(q))).sort((a,b)=>a.name.localeCompare(b.name)).map(r=>
    `<button class="item${customSel.includes(r.name)?" got":""}" data-act="cust-tog" data-name="${esc(r.name)}">${spr(r.name)}<div class="info"><div class="nm">${esc(r.name)}${r.tier===2?`<span class="badge">T2</span>`:""}${dlcBadge(r)}</div><div class="sub">${recipeHTML(r.slots)}</div></div><span class="check"></span></button>`).join("");
  openSheet(`<h3 class="px" id="sheet-title">Pick your targets</h3><p class="desc">Up to 3, in the order you want them. Tier 2 picks include every step in their chain.</p>
    <input class="search" type="search" id="cust-q" placeholder="Search balls and recipes" aria-label="Search evolutions">
    <div id="cust-list">${draw("")}</div>
    <div class="sticky-foot row"><button class="press ghost" data-act="path-sheet">Back</button><button class="press gold px" data-act="path-plan" data-mode="custom">Plan <span id="cust-n">${customSel.length}</span> target route</button></div>`);
  $("#cust-q").addEventListener("input", e => { $("#cust-list").innerHTML = draw(e.target.value.toLowerCase()); });
}
function routeSheet(spec){
  const chars = pending, own = midRun && run ? Object.keys(ownedMap()) : [];
  const lim = slotLimits(chars);
  const plan = lastPlan = window.COACH.planRoute(spec, chars, { on, owned: own, ballSlots: lim.b, exclude: planExclude });
  const starters = new Set(chars.map(c=>ITEMS[c]?.d.ball).filter(Boolean));
  const allBases = new Set(); plan.goals.forEach(g=>g.bases.forEach(b=>allBases.add(b)));
  openSheet(`<h3 class="px" id="sheet-title">${spec.mode==="custom"?"Your route":"Suggested route"}</h3>
    ${teamLine(chars)}<p class="desc" style="margin-top:2px">Path: ${esc(pathLabel(spec))}</p>
    <div class="legend"><span class="lg start"></span>starting ball <span class="lg have"></span>owned <span class="lg need"></span>needed</div>
    ${plan.goals.length ? plan.goals.map((g,i)=>`
      <div class="route-step">
        <div class="rs-head"><b class="rs-name">${i+1}. ${esc(g.name)}</b></div>
        <div class="sub">${esc(g.why||"")}${g.notes&&g.notes.length?" · "+esc(g.notes.join(", ")):""}</div>
        ${treeHTML(g.name, chars)}
      </div>`).join("") : `<p class="desc">Nothing fits that path for this team. Try another path.</p>`}
    ${plan.passives.length ? `<div class="route-step"><b class="rs-name">Hunter passives</b><div class="sub">${plan.passives.map(p=>`${esc(p.from)} &rsaquo; ${esc(p.name)}`).join("<br>")}</div></div>` : ""}
    <div class="route-step"><b class="rs-name">Ball budget</b><div class="sub">${allBases.size} base balls across the route with ${lim.b} ball slots. Evolving two balls into one frees a slot, so work through goals in order.</div></div>
    ${plan.team.length ? `<div class="good" style="margin-top:10px">${plan.team.map(esc).join("<br>")}</div>` : ""}
    <p class="desc" style="font-size:12px">Power ranks are estimates read from each ball's description, not exact in-game damage.</p>
    <div class="sticky-foot row">
      <button class="press ghost" data-act="path-sheet">Back</button>
      ${spec.mode!=="custom" && plan.goals.length ? `<button class="press ghost" data-act="path-reroll">Show another</button>` : ""}
      <button class="press gold px" data-act="path-accept" ${plan.goals.length?"":"disabled"}>${midRun?"Use this route":"Start run"}</button>
    </div>`);
}
function aimSheet(){
  const own = ownedMap(), have = new Set(Object.keys(own));
  const rows = RECIPES.filter(on).map(r => { const nd = window.COACH.chainNeeds(r.name, have); const miss = [...nd.bases].filter(b=>!own[b]).length; return { r, nd, miss }; })
    .filter(x=>!own[x.r.name]).sort((a,b)=>a.miss-b.miss || a.r.name.localeCompare(b.r.name));
  const draw = q => rows.filter(x=>!q || x.r.name.toLowerCase().includes(q)).slice(0,60).map(({r,nd,miss})=>
    `<button class="item" data-act="aim" data-name="${esc(r.name)}">${spr(r.name)}<div class="info"><div class="nm">${esc(r.name)}${r.tier===2?`<span class="badge">T2</span>`:""}${dlcBadge(r)}</div>
      <div class="sub">${miss?`Needs ${miss} more: ${esc([...nd.bases].filter(b=>!own[b]).join(", "))}`:"You have every base ball"}${nd.steps.length>1?` · via ${esc(nd.steps.slice(0,-1).join(", "))}`:""}</div></div></button>`).join("");
  openSheet(`<h3 class="px" id="sheet-title">Aim for a ball</h3><p class="desc">Closest to done first. It becomes your next route goal, and the picks steer toward every base ball it needs.</p>
    <input class="search" type="search" id="aim-q" placeholder="Search evolutions" aria-label="Search evolutions"><div id="aim-list">${draw("")}</div>`);
  $("#aim-q").addEventListener("input", e => { $("#aim-list").innerHTML = draw(e.target.value.toLowerCase()); });
}

/* ============================================================ offered picker */
let offerSel = [];
function offerSheet(){
  offerSel = run.offered.slice();
  const lim = slotLimits(run.chars);
  const pool = [...D.baseBalls, ...(lim.p ? D.basePassives : [])].filter(on);
  const own = ownedMap();
  const draw = q => pool.filter(x=>!q || x.name.toLowerCase().includes(q)).sort((a,b)=>(own[b.name]?1:0)-(own[a.name]?1:0)).map(x=>
    `<button class="tile${offerSel.includes(x.name)?" sel":""}" data-act="offer-tog" data-name="${esc(x.name)}" aria-pressed="${offerSel.includes(x.name)}">${spr(x.name)}<span>${esc(x.name)}</span>${own[x.name]?`<span class="badge teal">lvl ${own[x.name]}</span>`:""}</button>`).join("");
  openSheet(`<h3 class="px" id="sheet-title">What did the game offer?</h3><p class="desc">Tap up to 4. Items you own are listed first.</p>
    <input class="search" type="search" id="offer-q" placeholder="Search balls and passives" aria-label="Search offered items">
    <div class="grid" id="offer-grid">${draw("")}</div>
    <div class="sticky-foot"><button class="press gold big px" style="width:100%" data-act="offer-done">Rank <span id="offer-n">${offerSel.length}</span> picks</button></div>`);
  $("#offer-q").addEventListener("input", e => { $("#offer-grid").innerHTML = draw(e.target.value.toLowerCase()); });
}

/* ============================================================ render + events */
function render(){
  $("#dlc-chip").textContent = settings.dlc ? "Ballbylon on" : "Ballbylon off";
  $("#dlc-chip").classList.toggle("on", settings.dlc); $("#dlc-chip").setAttribute("aria-pressed", settings.dlc);
  if(tab==="run") renderRun(); else if(tab==="codex") renderCodex(); else if(tab==="team") renderTeam(); else renderLog();
}

function closeCredits(){ $("#credits").hidden = true; document.body.style.overflow = ""; }
// tap the blurred backdrop to close
document.addEventListener("click", e => { if(e.target.id==="credits") closeCredits(); });
document.addEventListener("keydown", e => { if(e.key==="Escape" && !$("#credits").hidden) closeCredits(); });

document.addEventListener("click", e => {
  const tb = e.target.closest("[data-tab]"); if(tb){ setTab(tb.dataset.tab); return; }
  const el = e.target.closest("[data-act]"); if(!el) return;
  const a = el.dataset.act, n = el.dataset.name;
  if(a==="check"){ e.stopPropagation(); }
  switch(a){
    case "toggle-dlc": settings.dlc = !settings.dlc; save(LS_SET, settings); render(); toast(settings.dlc?"Risen Ballbylon content shown":"Risen Ballbylon content hidden"); break;
    case "start-sheet": midRun = false; openSheet(`<h3 class="px" id="sheet-title">New run</h3><p class="desc">Going in alone or bringing a partner through the Matchmaker?</p>
        <div class="choice-grid"><button class="press big choice" data-act="mode-solo"><b>Solo run</b><span>One hunter</span></button><button class="press big choice" data-act="mode-team"><b>Team run</b><span>Two hunters</span></button></div>`); break;
    case "mode-solo": openSheet(charPicker("pick-solo")); break;
    case "mode-team": openSheet(charPicker("pick-t1").replace("Choose a hunter","First hunter")); break;
    case "pick-solo": pending = [n]; planExclude = []; pathSheet(); break;
    case "pick-t1": pending = [n]; openSheet(charPicker("pick-t2").replace("Choose a hunter","Second hunter")); break;
    case "pick-t2": {
      const a1 = pending[0];
      if(n===a1){ toast("Pick a different hunter"); break; }
      if(window.INCOMPATIBLE_SET.has([a1,n].sort().join("||")) || [a1,n].includes("The False Messiah")){ toast("Those two cannot be paired"); break; }
      pending = [a1,n]; planExclude = []; pathSheet(); break; }
    case "start-with": pending = [n]; midRun = false; openSheet(`<h3 class="px" id="sheet-title">Add a partner?</h3><p class="desc">Run solo as ${esc(shortName(n))}, or bring a second hunter through the Matchmaker.</p><button class="press ghost" style="width:100%;margin-bottom:10px" data-act="path-sheet">Solo run</button>` + charPicker("pick-t2").replace(/<h3[^>]*>.*?<\/h3>/,"")); break;
    case "start-team": pending = team.filter(Boolean); midRun = false; planExclude = []; pathSheet(); break;
    case "path-sheet": if(run && el.closest(".route")){ midRun = true; pending = run.chars; } planExclude = []; pathSheet(); break;
    case "path-effects": openSheet(`<h3 class="px" id="sheet-title">Focus an effect</h3><p class="desc">Every status effect in the game, grouped. The number is how many evolutions use it.</p><div class="sq-grid">${window.COACH.EFFECTS.map(g=>{
        const cnt = D.evolvedBalls.filter(e=>on(e) && window.COACH.matchesEffect(e.name,g.id)).length;
        return `<button class="sq" data-act="path-plan" data-mode="effect" data-key="${g.id}" title="${esc(g.blurb)}">${icon(g.id,40)}<b>${esc(g.short)}</b><span class="cnt">${cnt}</span></button>`; }).join("")}</div>${backToPath()}`); break;
    case "path-elements": openSheet(`<h3 class="px" id="sheet-title">Focus an element</h3><p class="desc">Build around one base ball and everything it evolves into.</p><div class="sq-grid">${D.baseBalls.filter(on).map(b=>{
        const cnt = D.evolvedBalls.filter(e=>on(e) && window.COACH.chainNeeds(e.name).bases.has(b.name)).length;
        return `<button class="sq" data-act="path-plan" data-mode="element" data-key="${esc(b.name)}">${spr(b.name)}<b>${esc(b.name)}</b><span class="cnt">${cnt}</span></button>`; }).join("")}</div>${backToPath()}`); break;
    case "path-custom": customSel = midRun ? (run.goals||[]).slice() : []; customSheet(); break;
    case "cust-tog": {
      const i = customSel.indexOf(n);
      if(i>=0) customSel.splice(i,1); else if(customSel.length<3) customSel.push(n); else { toast("Up to 3 targets"); break; }
      el.classList.toggle("got", customSel.includes(n)); $("#cust-n").textContent = customSel.length; buzz(); break; }
    case "path-plan": {
      const spec = el.dataset.mode==="custom" ? { mode:"custom", targets: customSel.slice() } : { mode:el.dataset.mode, key:el.dataset.key };
      if(spec.mode==="custom" && !spec.targets.length){ toast("Pick at least one target"); break; }
      if(!el.dataset.reroll) planExclude = [];
      lastSpec = spec; routeSheet(spec); break; }
    case "path-reroll": { if(lastPlan && lastPlan.goals[0]) planExclude.push(lastPlan.goals[0].name); routeSheet(lastSpec); break; }
    case "path-accept":
      if(midRun && run){ snapshot(); run.goals = lastPlan.goals.map(g=>g.name); run.focus = lastPlan.spec; run.pgoals = lastPlan.passives.map(p=>p.name); closeSheet(); commit(); toast("Route updated"); }
      else { closeSheet(); startRun(pending, lastPlan); }
      break;
    case "path-none": closeSheet(); startRun(pending, null); break;
    case "aim-sheet": aimSheet(); break;
    case "aim": if(run){ snapshot(); run.goals = [n, ...(run.goals||[]).filter(g=>g!==n)]; if(!run.focus) run.focus = { mode:"custom" }; closeSheet(); commit(); toast(`Aiming for ${n}`); if(tab!=="run") setTab("run"); } break;
    case "goal-remove": snapshot(); run.goals = run.goals.filter(g=>g!==n); commit(); break;
    case "goal-front": snapshot(); run.goals = [n, ...run.goals.filter(g=>g!==n)]; commit(); break;
    case "take": takeItem(n); break;
    case "evolve": doEvolve(n); break;
    case "reactor": reactorSheet(); break;
    case "rx-evolve": closeSheet(); doEvolve(n); break;
    case "rx-fuse": closeSheet(); doFuse(el.dataset.a, el.dataset.b); break;
    case "undo": if(undo.length){ run = JSON.parse(undo.pop()); save(LS_UNDO, undo); commit(); toast("Undone"); } break;
    case "clear-offered": snapshot(); run.offered = []; commit(); break;
    case "offer-sheet": offerSheet(); break;
    case "offer-tog": {
      const i = offerSel.indexOf(n);
      if(i>=0) offerSel.splice(i,1); else if(offerSel.length<4) offerSel.push(n); else { toast("Up to 4 picks"); break; }
      el.classList.toggle("sel", offerSel.includes(n)); el.setAttribute("aria-pressed", offerSel.includes(n)); $("#offer-n").textContent = offerSel.length; buzz(); break; }
    case "offer-done": snapshot(); run.offered = offerSel.slice(); closeSheet(); commit(); break;
    case "slot": {
      const own = ownedMap(), l = own[n];
      openSheet(`<div class="hd">${spr(n,"lg")}<div><h3 class="px" id="sheet-title">${esc(n)}</h3>${pips(l,maxLvl(n))}</div></div>
        <p class="desc">${fusedParts(n) ? `Fused from ${esc(fusedParts(n).join(" and "))}. Keeps both effects. It can't be fused again or evolved.` : esc(ITEMS[n]?.d.description||"")}</p>
        <div class="row"><button class="press ghost" data-act="lvl" data-name="${esc(n)}" data-d="-1" ${l<=1?"disabled":""}>Level down</button><button class="press teal px" data-act="lvl" data-name="${esc(n)}" data-d="1" ${l>=maxLvl(n)?"disabled":""}>Level up</button></div>
        <div class="row" style="margin-top:8px"><button class="press danger" data-act="remove" data-name="${esc(n)}">Remove (logged by mistake)</button>${fusedParts(n)?"":`<button class="press ghost" data-act="codex-item" data-name="${esc(n)}">Recipes</button>`}</div>
        <p class="desc" style="font-size:12px">In the game a ball can't be dropped. Remove only fixes a wrong tap here.</p>`); break; }
    case "lvl": { snapshot(); const x = run.balls.concat(run.pas).find(x=>x.n===n); x.l = Math.max(1, Math.min(maxLvl(n), x.l + (+el.dataset.d))); closeSheet(); commit(); buzz(); break; }
    case "remove": snapshot(); run.balls = run.balls.filter(x=>x.n!==n); run.pas = run.pas.filter(x=>x.n!==n); closeSheet(); commit(); break;
    case "end-sheet": runSheet({ ...run, result:"loss" }, true); break;
    case "f-res": $("#sheet").dataset.result = el.dataset.v; el.parentElement.querySelectorAll("button").forEach(b=>{ b.className = "press px " + (b===el ? (b.dataset.v==="win"?"teal":"danger") : "ghost"); }); break;
    case "save-run": {
      const vals = { stage: $("#f-stage").value, result: $("#sheet").dataset.result, notes: $("#f-notes").value };
      if(el.dataset.end){
        runs.unshift({ id: run.id, start: run.start, end: new Date().toISOString(), chars: run.chars, balls: run.balls, pas: run.pas, made: run.made||[], ...vals });
        run = null; undo = []; save(LS_RUN, null); save(LS_UNDO, undo); wake();
      } else { const r = runs.find(r=>r.id==el.dataset.id); Object.assign(r, vals); }
      save(LS_RUNS, runs); closeSheet(); render(); toast("Run saved"); break; }
    case "run-open": runSheet(runs.find(r=>r.id==el.dataset.id), false); break;
    case "del-run": if(confirm("Delete this run from your log?")){ runs = runs.filter(r=>r.id!=el.dataset.id); save(LS_RUNS, runs); closeSheet(); render(); } break;
    case "dup-run": { const r = runs.find(r=>r.id==el.dataset.id); pending = r.chars; midRun = false; planExclude = []; pathSheet(); break; }
    case "close": closeSheet(); break;
    case "credits": $("#credits").hidden = false; document.body.style.overflow = "hidden"; $(".credits-card").scrollTop = 0; $(".credits-card .link").focus({preventScroll:true}); break;
    case "credits-close": closeCredits(); break;
    case "settings-sheet": openSheet(`<h3 class="px" id="sheet-title">Run settings</h3>${settingsHTML()}`); break;
    case "set-toggle": settings[el.dataset.k] = !settings[el.dataset.k]; save(LS_SET, settings); el.classList.toggle("on"); el.setAttribute("aria-checked", settings[el.dataset.k]); if(el.dataset.k==="wake") wake(); render(); break;
    case "set-num": { const k = el.dataset.k; settings[k] = Math.max(k==="ballSlots"?1:0, Math.min(10, settings[k] + (+el.dataset.d))); save(LS_SET, settings); el.parentElement.querySelector("b").textContent = settings[k]; render(); break; }
    case "cx-mode": cx.mode = el.dataset.m; cx.f = "all"; renderCodex(); break;
    case "cx-f": cx.f = el.dataset.f; renderCodex(); break;
    case "codex-item": itemSheet(n); break;
    case "check": { const id = el.dataset.id; if(checks[id]) delete checks[id]; else checks[id] = true; save(LS_CHECKS, checks); buzz(); if($("#sheet").classList.contains("open") && el.closest("#sheet")) closeSheet(); render(); break; }
    case "team-pick": openSheet(charPicker("team-set1", `data-i="${el.dataset.i}"`)); break;
    case "team-set1": team[+el.dataset.i] = n; save(LS_TEAM, team); closeSheet(); render(); break;
    case "team-set": team = [el.dataset.a, el.dataset.b]; save(LS_TEAM, team); render(); window.scrollTo(0,0); break;
    case "team-clear": team = [null,null]; save(LS_TEAM, team); render(); break;
    case "export": {
      const blob = new Blob([JSON.stringify({ v:1, checks, settings, run, runs, team }, null, 2)], {type:"application/json"});
      const url = URL.createObjectURL(blob); const l = document.createElement("a"); l.href = url; l.download = "ballxpit-tracker-backup.json"; l.click(); setTimeout(()=>URL.revokeObjectURL(url), 1000); break; }
    case "import": {
      const inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/json";
      inp.onchange = () => { const f = inp.files[0]; if(!f) return; f.text().then(t => { try { const d = JSON.parse(t);
        if(d.checks) checks = d.checks; if(d.settings) settings = Object.assign(settings, d.settings); if(Array.isArray(d.runs)) runs = d.runs; if("run" in d) run = d.run; if(d.team) team = d.team;
        save(LS_CHECKS,checks); save(LS_SET,settings); save(LS_RUNS,runs); save(LS_RUN,run); save(LS_TEAM,team); render(); toast("Data imported"); } catch(err){ toast("That file could not be read"); } }); };
      inp.click(); break; }
  }
});

render(); wake();
})();
