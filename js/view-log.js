/* Log tab: log a finished run, connect the mod, game content (DLC), accessibility (font), history, credits.
   #log/run is the Source, Check, Saved flow. */
(function(){
"use strict";
const A = window.APP, S = A.S, D = A.D, R = window.RULES, ITEMS = A.ITEMS, esc = A.esc;

/* ------------------------------------------------------------ run cards (old and new run formats) */
const huntersOf = r => r.hunters || r.chars || [];
const endOf = r => r.endedAt || r.end || r.start;
const resultLabel = r => r.result === "win" || r.result === "cleared" ? "Cleared" : r.result === "loss" ? "Died" : (r.result || "Not set");
/* balls used up by an evolution or fusion (from the mod): their damage before it, for the ball they became */
const mergedLine = (r, into) => { const m = (r.merged || []).filter(x => (x.into || null) === into); return m.length ? m.map(x => `${esc(x.n)} ${x.dmg != null ? Number(x.dmg).toLocaleString("en-US") : "(no number)"}`).join(", ") : ""; };
A.runTotal = r => (r.balls||[]).reduce((a,b)=>a + (+b.dmg||0), 0);
A.runCard = (r) => {
  const total = A.runTotal(r), best = (r.balls||[]).slice().sort((a,b)=>(+b.dmg||0)-(+a.dmg||0))[0];
  const i = S.runs.indexOf(r);
  return `<a class="item" href="#log/edit/${encodeURIComponent(r.id)}" style="flex-direction:column;align-items:stretch">
    <span class="row"><b class="grow" style="color:var(--title)">Run #${S.runs.length - (i < 0 ? 0 : i)}</b><span class="small" style="color:${resultLabel(r)==="Cleared"?"var(--moss)":"var(--muted)"}">${esc(resultLabel(r))}</span></span>
    <span class="mini row" style="gap:3px">${(r.balls||[]).concat(r.pas||[]).slice(0,10).map(x=>A.spr(x.n,"sm")).join("")}</span>
    <span class="small">${esc(huntersOf(r).map(A.shortName).join(" + "))}${r.stage?`, ${esc(r.stage)}`:""}${r.time?`, ${esc(r.time)}`:""} · ${new Date(endOf(r)).toLocaleDateString()}</span>
    ${total ? `<span class="small">Total damage <b class="num">${A.fmt(total)}</b>${best?`, best ball ${esc(best.n)}`:""}${r.source?` · from ${esc(r.source)}`:""}</span>` : ""}
  </a>`;
};

/* ------------------------------------------------------------ learned damage share (edge 17) */
A.learnFrom = (entry) => {
  const total = A.runTotal(entry); if(!total) return [];
  const out = [];
  entry.balls.forEach(b => {
    const share = (+b.dmg||0) / total;
    const L = S.learned[b.n] || { runs:0, avgShare:0 };
    L.avgShare = (L.avgShare*L.runs + share) / (L.runs + 1); L.runs += 1;
    S.learned[b.n] = L; out.push({ n:b.n, share, runs:L.runs, w: R.learnWeight(L.runs) });
  });
  A.save(A.KEYS.learned, S.learned);
  return out;
};

/* ------------------------------------------------------------ Log tab */
const open = id => !!A.open[id];
function logOptions(){
  const ms = A.modStatus();
  return `<section class="fr" aria-labelledby="lg-h">
    <h2 id="lg-h">Log</h2>
    <h3>Log a finished run</h3>
    <p class="lead">When a run ends, the game shows its stats screen. Bring those numbers here and they go into your run history and teach the coach how hard your balls really hit.</p>
    <div class="list">
      <button class="item best" type="button" data-act="log-src" data-src="photo">${A.spr("Flash","md")}<span class="info"><span class="nm" style="color:var(--gold)">Take a photo of the screen</span><span class="sub">Point your phone at the stats screen, then type the numbers beside it</span></span></button>
      <button class="item" type="button" data-act="log-src" data-src="screenshot">${A.spr("X-Ray","md")}<span class="info"><span class="nm">Upload a screenshot</span><span class="sub">F12 on Steam, or any saved capture</span></span></button>
      <button class="item" type="button" data-act="log-src" data-src="manual">${A.spr("Magic Staff","md")}<span class="info"><span class="nm">Type it in</span><span class="sub">${S.run ? "Your run's balls are already filled in" : "Pick the hunters and balls, then add numbers"}</span></span></button>
      ${ms === "connected" ? `<button class="item" type="button" data-act="log-src" data-src="mod">${A.spr("Elemental","md")}<span class="info"><span class="nm">Send from the mod</span><span class="sub">Uses the end-of-run stats the mod read</span></span></button>`
        : `<div class="item" style="border-style:dashed" aria-disabled="true">${A.spr("Elemental","md")}<span class="info"><span class="nm" style="color:var(--faint)">Send from the mod</span><span class="sub">Connect the mod below and finished runs arrive on their own</span></span><span class="badge soon">Not connected</span></div>`}
    </div>
    <p class="small">Photos stay on your device and are not uploaded anywhere. Reading numbers from photos automatically comes later; for now you type them next to the picture.</p>
  </section>`;
}
function modSection(){
  const st = A.modStatus(), o = open("mod") || A.route.args[0] === "mod";
  const chip = st === "connected" ? `<span class="badge ok">Connected</span>` : st === "pairing" ? `<span class="badge best">Pairing</span>` : `<span class="badge soon">Not connected</span>`;
  const body = A.MOD && A.MOD.panelHTML ? A.MOD.panelHTML() : `
    <p class="small">With the mod, you never type stats or take photos. It runs on your PC and talks to this page.</p>
    <p class="small">The mod isn't released yet. These steps show how connecting will work.</p>
    <p class="small">Pairing works in a browser on the same PC as the game. To follow along on your phone, open the address the mod shows on that PC.</p>`;
  return `<section class="fr" id="log-mod">${A.dd("mod","Connect the mod", chip, o)}<div id="dd-mod" class="dd-body" ${o?"":"hidden"}>${body}</div></section>`;
}
function accessSection(){
  const o = open("acc");
  return `<section class="fr">${A.dd("acc","Accessibility","",o)}<div id="dd-acc" class="dd-body" ${o?"":"hidden"}>
    <span class="label">Font</span>
    <div class="seg font" role="group" aria-label="Font"><button type="button" data-act="font" data-k="pixel" aria-pressed="${S.settings.font!=="std"}"><span class="aa px">Aa</span>Pixel</button><button type="button" data-act="font" data-k="std" aria-pressed="${S.settings.font==="std"}"><span class="aa std">Aa</span>Standard</button></div>
    <p class="small">Applies to every screen. Ball sprites stay pixel art either way.</p>
    <div class="switch-row"><span class="grow"><b>Keep the screen on during runs</b><span class="small">Uses the browser's wake lock where it is supported.</span></span><button class="switch" type="button" role="switch" aria-checked="${!!S.settings.wake}" data-act="set-switch" data-k="wake" aria-label="Keep the screen on during runs"></button></div>
  </div></section>`;
}
function contentSection(){
  const o = A.open.game !== false || A.route.args[0] === "dlc";
  const modOwned = A.MOD && A.MOD.dlcFromGame != null;
  return `<section class="fr" id="log-dlc">${A.dd("game","Game content","",o)}<div id="dd-game" class="dd-body" ${o?"":"hidden"}>
    <div class="card"><div class="switch-row"><span class="grow"><b>I own Risen Ballbylon</b><span class="small">Off hides DLC balls, passives and hunters from picks and the coach.${modOwned?" Read from the game by the mod.":""}</span></span>
      <button class="switch" type="button" role="switch" aria-checked="${!!S.settings.dlc}" data-act="set-switch" data-k="dlc" aria-label="I own Risen Ballbylon"></button></div></div>
    <div class="card"><div class="switch-row"><span class="grow"><b>I have the Furnace</b><span class="small">Fused balls can reach level 5. How they get there is unconfirmed.</span></span>
      <button class="switch" type="button" role="switch" aria-checked="${!!S.settings.furnace}" data-act="set-switch" data-k="furnace" aria-label="I have the Furnace"></button></div></div>
  </div></section>`;
}
function historySection(){
  const runs = S.runs, wins = runs.filter(r=>r.result==="win"||r.result==="cleared").length;
  const o = A.open.lhist !== false;
  return `<section class="fr">${A.dd("lhist","Run history", `${runs.length} logged`, o)}<div id="dd-lhist" class="dd-body" ${o?"":"hidden"}>
    <div class="tiles g3"><div class="card" style="align-items:center"><b class="num" style="font-size:22px">${runs.length}</b><span class="small">runs</span></div>
      <div class="card" style="align-items:center"><b class="num" style="font-size:22px">${runs.length?Math.round(wins/runs.length*100):0}%</b><span class="small">cleared</span></div>
      <div class="card" style="align-items:center"><b class="num" style="font-size:22px">${Object.keys(S.learned).length}</b><span class="small">balls learned</span></div></div>
    ${runs.length ? `<div class="list">${runs.map(A.runCard).join("")}</div>` : `<p class="small">No runs logged yet. Finish a run and log it above.</p>`}
    <div class="btn-row"><button class="btn quiet" type="button" data-act="export">Export data</button><button class="btn quiet" type="button" data-act="import">Import data</button></div>
  </div></section>`;
}
function creditsSection(){
  const o = open("cred") || A.route.args[0] === "credits";
  return `<section class="fr" id="log-credits">${A.dd("cred","Credits","",o)}<div id="dd-cred" class="dd-body" ${o?"":"hidden"}>
    <dl class="credits">
      <dt>Created by</dt><dd>Allena Oglivie. This came out of a mid-run necessity: one place for every ball, passive and evolution, open on my phone while I play. <a href="https://cryphixi.github.io" target="_blank" rel="noopener">cryphixi.github.io</a></dd>
      <dt>The game</dt><dd>BALL x PIT by Kenny Sun and Friends, published by Devolver Digital. All game names, item art and characters belong to them. <a href="https://www.ballxpit.com" target="_blank" rel="noopener">ballxpit.com</a></dd>
      <dt>Run tracker inspiration</dt><dd>Pit Crew by yjay18. <a href="https://github.com/yjay18/ballxpit-run-tracker" target="_blank" rel="noopener">View on GitHub</a></dd>
      <dt>Data</dt><dd><a href="https://ballxpit.wiki.gg" target="_blank" rel="noopener">ballxpit.wiki.gg</a> and its editors. Risen Ballbylon sprites and hunter data from the game files by <a href="https://github.com/tomaskir/ball-x-pit-companion" target="_blank" rel="noopener">Tomas Kirnak</a>.</dd>
      <dt>Type</dt><dd>Jacquard 12 and Pixelify Sans, SIL Open Font License.</dd>
    </dl></div></section>`;
}
A.view("log", {
  tab:"log", title:"Log", sub:"Run log",
  render(r){
    if(r.args[0] === "run") return logFlow();
    if(r.args[0] === "edit") return editRun(r.args[1]);
    return `<div class="cols"><div class="col">${logOptions()}${historySection()}</div>
      <div class="col side">${modSection()}${contentSection()}${accessSection()}${creditsSection()}</div></div>`;
  },
  after(r){
    if(r.args[0] === "dlc" || r.args[0] === "mod" || r.args[0] === "credits"){ const t = A.$(`#log-${r.args[0]}`); if(t) t.scrollIntoView({ block:"start" }); }
    if(r.args[0] === "run") flowAfter();
    if(A.MOD && A.MOD.after) A.MOD.after(r);
  }
});
A.ACT["set-switch"] = el => {
  const k = el.dataset.k; S.settings[k] = !S.settings[k]; A.saveSettings();
  if(k === "wake") A.wake();
  if(k === "dlc") A.toast(S.settings.dlc ? "Risen Ballbylon content shown" : "Risen Ballbylon content hidden");
  A.refresh(); const b = A.$(`[data-act="set-switch"][data-k="${k}"]`); if(b) b.focus({ preventScroll:true });
};
A.ACT.font = el => { S.settings.font = el.dataset.k; A.saveSettings(); A.applyFont(); A.refresh(); const b = A.$(`[data-act="font"][data-k="${S.settings.font}"]`); if(b) b.focus({ preventScroll:true }); };
A.ACT.export = () => {
  const blob = new Blob([JSON.stringify({ v:2, checks:S.checks, settings:Object.assign({}, S.settings, { mod:{ paired:false } }), run:S.run, runs:S.runs, team:S.teamNames.map(n=>n?A.slug(n):null), learned:S.learned }, null, 2)], { type:"application/json" });
  const url = URL.createObjectURL(blob), l = document.createElement("a"); l.href = url; l.download = "ballxpit-tracker-backup.json"; document.body.appendChild(l); l.click(); l.remove(); setTimeout(()=>URL.revokeObjectURL(url), 1000);
};
A.ACT.import = () => {
  const inp = document.createElement("input"); inp.type = "file"; inp.accept = "application/json";
  inp.onchange = () => { const f = inp.files[0]; if(!f) return; f.text().then(t => { try { const d = JSON.parse(t);
    if(d.checks && typeof d.checks === "object") S.checks = d.checks;
    if(d.settings) Object.assign(S.settings, d.settings, { mod: S.settings.mod });
    if(Array.isArray(d.runs)) S.runs = d.runs;
    if("run" in d) S.run = d.run;
    if(d.learned) S.learned = d.learned;
    if(Array.isArray(d.team)) { A.save(A.KEYS.team, d.team); S.teamNames = d.team.map(v => v && (A.CHAR_BY_SLUG[v] ? A.CHAR_BY_SLUG[v].name : ITEMS[v] ? v : null)); }
    ["checks","runs","run","learned"].forEach(k => A.save(A.KEYS[k], S[k])); A.saveSettings(); A.applyFont(); A.refresh(); A.toast("Data imported");
  } catch(err){ A.toast("That file could not be read"); } }); };
  inp.click();
};

/* ------------------------------------------------------------ Log a finished run: Source, Check, Saved */
const L = A.logDraft = { step:"source", entry:null, img:null, saved:null, dupOf:null };
function freshEntry(src){
  const run = S.run;
  const hunters = run ? run.chars.slice() : A.team();
  const balls = run ? run.balls.map(b => ({ n:b.n, dmg:"", conf:null })) : [];
  return { id: run ? run.id : Date.now(), startedAt: run ? run.start : null, endedAt: new Date().toISOString(), hunters, stage:"", result:"", time:"",
    balls, pas: run ? run.pas.map(p=>({ n:p.n, l:p.l })) : [], made: run ? run.made.slice() : [], source: src };
}
A.startLog = (src, entry) => { L.step = "check"; L.entry = entry || freshEntry(src); L.img = null; L.saved = null; L.dupOf = null; A.go("#log/run"); };
A.ACT["log-src"] = el => {
  const src = el.dataset.src;
  if(src === "mod"){ const e = A.MOD && A.MOD.lastRunEntry && A.MOD.lastRunEntry(); if(e){ A.startLog("mod", e); return; } A.toast("No finished run from the mod yet"); return; }
  if(src === "photo" || src === "screenshot"){
    const inp = document.createElement("input"); inp.type = "file"; inp.accept = "image/*"; if(src === "photo") inp.capture = "environment";
    inp.onchange = () => { const f = inp.files[0]; if(!f) return; A.startLog(src); L.img = URL.createObjectURL(f); A.refresh(); };
    inp.click(); return;
  }
  A.startLog("manual");
};
function stepper(){
  const steps = [["source","Source"],["check","Check"],["saved","Saved"]], idx = steps.findIndex(s=>s[0]===L.step);
  return `<div class="stepper" aria-label="Step ${idx+1} of 3">${steps.map(([k,l],i)=>`<span class="${i<idx?"done":i===idx?"now":""}" ${i===idx?`aria-current="step"`:""}>${i+1} ${l}</span>`).join("")}</div>`;
}
function checkStep(){
  const e = L.entry, v = R.validateLog(e), dup = R.findDuplicate(e, S.runs);
  const stages = D.stages ? D.stages.filter(A.on) : [];
  const ballOpts = [...D.baseBalls, ...D.evolvedBalls].filter(A.on).map(b=>b.name).sort();
  return `<div class="cols"><div class="col"><section class="fr" aria-labelledby="ck-h">
    <h2 id="ck-h">Log a finished run</h2>${stepper()}
    ${L.img ? `<div class="card shot-row"><img src="${L.img}" alt="Your end-of-run screenshot"><p class="small">Type each ball's damage from your picture. Reading numbers from pictures comes later; nothing leaves your device.</p></div>` : ""}
    ${e.source === "mod" ? `<div class="note ok"><b>From the mod.</b> These numbers came from the game. If you change one, the game's number still wins when the mod sends it again.${e.baby ? ` Baby balls did ${Number(e.baby).toLocaleString("en-US")} damage together. They aren't a ball you pick, so they aren't listed below.` : ""}</div>` : ""}
    ${A.teamRow(e.hunters, { size:"sm" })}
    <div class="tiles g2">
      <label class="field">Stage<select class="input" id="lg-stage"><option value="">Choose a stage</option>${stages.map(s=>`<option ${e.stage===s.name?"selected":""}>${esc(s.name)}</option>`).join("")}</select></label>
      <label class="field">Result<select class="input" id="lg-result"><option value="">Choose</option><option value="cleared" ${e.result==="cleared"?"selected":""}>Cleared</option><option value="loss" ${e.result==="loss"?"selected":""}>Died</option></select></label>
      <label class="field">Run time (mm:ss)<input class="input" id="lg-time" inputmode="numeric" value="${esc(e.time)}" placeholder="18:42" autocomplete="off"></label>
      <label class="field">Ended<input class="input" id="lg-end" type="datetime-local" value="${esc(toLocalInput(e.endedAt))}"></label>
    </div>
    </section></div><div class="col side"><section class="fr" aria-labelledby="dm-h">
    <h2 id="dm-h">Damage per ball</h2>
    <p class="small">Digits and commas only. Use 0 if a ball did nothing.</p>
    ${(e.merged || []).length ? `<p class="small">"Before merging" is what a ball's parts did on their own. It isn't added to the ball's number.${mergedLine(e, null) ? ` Also used up in this run: ${mergedLine(e, null)}.` : ""}</p>` : ""}
    ${dup ? `<div class="note gold">You already logged a run with this team that ended ${new Date(endOf(dup)).toLocaleString([], { dateStyle:"short", timeStyle:"short" })}${dup.stage?` on ${esc(dup.stage)}`:""}${dup.source==="mod"?" (from the mod)":""}. Saving again would count it twice. <b>Update that run</b> instead.</div>` : ""}
    <div class="list" id="lg-balls">${e.balls.map((b,i)=>{ const bad = R.parseDamage(b.dmg) === null && b.dmg !== ""; const unsure = R.needsCheck(b.conf);
      return `<div class="card dmg-row${unsure||bad?" warn":""}">${A.spr(b.n,"md")}
        <span class="info"><span class="nm">${esc(b.n)}</span>${mergedLine(e, b.n) ? `<span class="small">Before merging: ${mergedLine(e, b.n)}</span>` : ""}<span id="dm-w${i}" class="sub warn-text">${unsure ? "Blurry here, check the number." : bad ? "Digits and commas only." : ""}</span></span>
        <label class="field dmg">Damage<input class="input${unsure||bad?" warn":""}" data-dmg="${i}" inputmode="numeric" value="${esc(b.dmg)}" autocomplete="off" aria-label="Damage for ${esc(b.n)}" aria-describedby="dm-w${i}"></label>
        <button class="icon-btn" type="button" data-act="lg-rm" data-i="${i}" aria-label="Remove ${esc(b.n)} from this log">${A.GLYPH.close}</button></div>`; }).join("")}</div>
    <label class="field">Add a ball<select class="input" id="lg-add"><option value="">Choose a ball</option>${ballOpts.map(n=>`<option>${esc(n)}</option>`).join("")}</select></label>
    <div id="lg-why">${v.ok ? "" : `<div class="note warn">${esc(v.problems.join(" "))}</div>`}</div>
    <div class="btn-row"><a class="btn quiet" href="#log">Cancel</a>
      ${dup ? `<button class="btn primary" type="button" data-act="lg-save" data-mode="update" data-id="${esc(dup.id)}" ${v.ok?"":`aria-disabled="true"`}>Update that run</button><button class="btn" type="button" data-act="lg-save" data-mode="new" ${v.ok?"":`aria-disabled="true"`}>Save as new</button>`
            : `<button class="btn primary" type="button" data-act="lg-save" data-mode="new" ${v.ok?"":`aria-disabled="true"`}>Save run</button>`}</div>
  </section></div></div>`;
}
function toLocalInput(iso){ try { const d = new Date(iso); d.setMinutes(d.getMinutes() - d.getTimezoneOffset()); return d.toISOString().slice(0,16); } catch(e){ return ""; } }
function savedStep(){
  const s = L.saved;
  const total = A.runTotal(s.entry);
  return `<section class="fr" aria-labelledby="sv-h"><h2 id="sv-h">Run saved</h2>${stepper()}
    <div class="note ok"><b>${s.updated ? "Updated your earlier log of this run." : "Added to your run history."}</b> Total damage ${A.fmt(total)}.</div>
    <h3>What this run taught the coach</h3>
    <div class="list">${s.learned.sort((a,b)=>b.share-a.share).map(x=>`<div class="item">${A.spr(x.n,"md")}<span class="info"><span class="nm">${esc(x.n)}</span>
      <span class="sub">${Math.round(x.share*100)}% of your damage. From ${x.runs} run${x.runs>1?"s":""}, the coach now trusts your numbers ${Math.round(x.w*100)}% and its own guess ${100-Math.round(x.w*100)}%.</span></span></div>`).join("")}</div>
    <p class="small">One run moves the coach only a little. The more runs you log, the more your real numbers count.</p>
    <div class="btn-row"><a class="btn" href="#log">Back to Log</a><a class="btn primary" href="#team">Plan the next run</a></div></section>`;
}
function logFlow(){
  if(L.step === "saved" && L.saved) return savedStep();
  if(L.step === "check" && L.entry) return checkStep();
  return `<div class="cols"><div class="col">${logOptions().replace(`<h2 id="lg-h">Log</h2>`, `<h2 id="lg-h">Log a finished run</h2>${stepper()}`)}</div><div class="col side"></div></div>`;
}
function readForm(){
  const e = L.entry; if(!e) return;
  const g = id => A.$(id);
  if(g("#lg-stage")) e.stage = g("#lg-stage").value;
  if(g("#lg-result")) e.result = g("#lg-result").value;
  if(g("#lg-time")) e.time = g("#lg-time").value.trim();
  if(g("#lg-end") && g("#lg-end").value){ const d = new Date(g("#lg-end").value); if(!isNaN(d)) e.endedAt = d.toISOString(); }
  A.$$("[data-dmg]").forEach(inp => { e.balls[+inp.dataset.dmg].dmg = inp.value.trim(); });
}
let flowBound = false;
function flowAfter(){
  if(flowBound) return; flowBound = true;
  const scr = A.$("#screen");
  scr.addEventListener("change", ev => {
    if(!L.entry || A.route.args[0] !== "run") return;
    if(ev.target.id === "lg-add" && ev.target.value){ readForm(); L.entry.balls.push({ n: ev.target.value, dmg:"", conf:null }); A.refresh(); return; }
    if(ev.target.matches("#lg-stage,#lg-result,#lg-end")){ readForm(); A.refresh(); }
  });
  scr.addEventListener("input", ev => {
    if(!L.entry || !ev.target.matches("[data-dmg],#lg-time")) return;
    readForm();
    // live validation without a full re-render, so typing isn't interrupted
    const v = R.validateLog(L.entry);
    A.$$('[data-act="lg-save"]').forEach(b => { if(v.ok) b.removeAttribute("aria-disabled"); else b.setAttribute("aria-disabled","true"); });
    A.$("#lg-why").innerHTML = v.ok ? "" : `<div class="note warn">${esc(v.problems.join(" "))}</div>`;
    if(ev.target.dataset.dmg != null){ const i = +ev.target.dataset.dmg, b = L.entry.balls[i]; const bad = b.dmg !== "" && R.parseDamage(b.dmg) === null;
      ev.target.classList.toggle("warn", bad || R.needsCheck(b.conf)); const row = ev.target.closest(".dmg-row"); if(row) row.classList.toggle("warn", bad || R.needsCheck(b.conf)); A.$(`#dm-w${i}`).textContent = R.needsCheck(b.conf) ? "Blurry here, check the number." : bad ? "Digits and commas only." : ""; }
  });
}
A.ACT["lg-rm"] = el => { readForm(); L.entry.balls.splice(+el.dataset.i, 1); A.refresh(); };
A.saveLogEntry = (entry, mode, dupId) => {
  const clean = Object.assign({}, entry, { balls: entry.balls.map(b => ({ n:b.n, dmg: R.parseDamage(b.dmg) })), updatedAt: new Date().toISOString() });
  delete clean.unknown;
  let updated = false;
  if(mode === "update"){ const i = S.runs.findIndex(r => String(r.id) === String(dupId)); if(i >= 0){ clean.id = S.runs[i].id; S.runs[i] = Object.assign({}, S.runs[i], clean); updated = true; } }
  if(!updated) S.runs.unshift(clean);
  A.save(A.KEYS.runs, S.runs);
  const learned = updated ? clean.balls.map(b => ({ n:b.n, share: A.runTotal(clean) ? b.dmg/A.runTotal(clean) : 0, runs:(S.learned[b.n]||{runs:0}).runs, w:R.learnWeight((S.learned[b.n]||{runs:0}).runs) })) : A.learnFrom(clean);
  if(S.run && String(S.run.id) === String(entry.id)){ S.run = null; S.undo = []; A.save(A.KEYS.run, null); A.save(A.KEYS.undo, []); A.wake(); }
  if(A.MOD && A.MOD.syncHistory) A.MOD.syncHistory();
  return { entry: clean, learned, updated };
};
A.ACT["lg-save"] = el => {
  readForm();
  const v = R.validateLog(L.entry); if(!v.ok){ A.toast(v.problems[0]); return; }
  const same = S.runs.find(r => String(r.id) === String(L.entry.id));
  L.saved = same ? A.saveLogEntry(L.entry, "update", same.id) : A.saveLogEntry(L.entry, el.dataset.mode, el.dataset.id);
  L.step = "saved"; A.refresh(); A.toast("Run saved");
};

/* edit an existing run */
function editRun(id){
  const r = S.runs.find(x => String(x.id) === String(id));
  if(!r) return `<section class="fr"><h2>Run not found</h2><a class="btn" href="#log">Back to Log</a></section>`;
  return `<section class="fr"><h2>Run details</h2>${A.runCard(r).replace(/<a class="item"[^>]*>/, '<div class="item" style="flex-direction:column;align-items:stretch">').replace(/<\/a>\s*$/, "</div>")}
    ${r.notes ? `<p class="lead">${esc(r.notes)}</p>` : ""}
    <div class="btn-row"><a class="btn quiet" href="#log">Back</a><button class="btn" type="button" data-act="run-edit" data-id="${esc(r.id)}">Edit numbers</button><button class="btn danger" type="button" data-act="run-del" data-id="${esc(r.id)}">Delete</button></div></section>`;
}
A.ACT["run-edit"] = el => { const r = S.runs.find(x => String(x.id) === el.dataset.id); if(!r) return;
  const e = JSON.parse(JSON.stringify(r)); e.hunters = huntersOf(r); e.endedAt = endOf(r); e.balls = (r.balls||[]).map(b => ({ n:b.n, dmg: b.dmg != null ? String(b.dmg) : "", conf:null })); e.result = r.result === "win" ? "cleared" : r.result;
  A.startLog(r.source || "manual", e); };
A.ACT["run-del"] = el => { if(!confirm("Delete this run from your log?")) return; S.runs = S.runs.filter(r => String(r.id) !== el.dataset.id); A.save(A.KEYS.runs, S.runs); if(A.MOD && A.MOD.noteDeleted) A.MOD.noteDeleted(el.dataset.id); A.go("#log"); };
})();
