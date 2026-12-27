/* Team: the live site's Team Builder in the new look. Solo or Duo, swap, clear, blocked pairs with the reason,
   partner scores on tiles, best partners with tabs, pair report, Start run. */
(function(){
"use strict";
const A = window.APP, S = A.S, D = A.D, R = window.RULES, ITEMS = A.ITEMS, esc = A.esc, G = A.GLYPH;
const T = A.teamUI = { slot:0, tab:"overall" };
const CH = n => ITEMS[n] && ITEMS[n].d;
const solo = () => S.settings.teamMode === "solo";

function slotCard(i){
  const n = S.teamNames[i], c = n && CH(n);
  const active = T.slot === i && !(solo() && i === 1);
  const label = `Hunter ${i+1}`;
  if(!c) return `<button class="card" type="button" data-act="team-slot" data-i="${i}" aria-pressed="${active}" style="min-height:150px;align-items:center;justify-content:center;${active?"border:2px solid var(--gold)":"border-style:dashed"}">
      <span class="label">${label}</span><span class="small">${active ? "Tap a hunter below" : "Empty"}</span></button>`;
  const ball = c.ball && c.ball !== "None" ? c.ball : null;
  return `<div class="card" style="position:relative;align-items:center;text-align:center;${active?"border:2px solid var(--gold);background:var(--sel-bg)":"border-color:var(--copper)"}">
    <span class="label">${label}</span>
    <button class="icon-btn" type="button" style="position:absolute;top:6px;right:6px" data-act="team-rm" data-i="${i}" aria-label="Remove ${esc(A.shortName(n))}">${G.close}</button>
    <button type="button" data-act="team-slot" data-i="${i}" aria-label="Change ${label}" style="background:none;border:0;padding:0;display:flex;flex-direction:column;align-items:center;gap:4px;min-height:var(--touch)">
      ${A.spr(n, "lg glow")}<span class="display" style="font-size:24px">${esc(A.shortName(n))}</span></button>
    ${c.flavor ? `<span class="small" style="font-style:italic">"${esc(c.flavor)}"</span>` : ""}
    <span class="row small" style="justify-content:center;gap:4px">${ball ? `${A.spr(ball,"xs")}${esc(ball)}` : "No starting ball"}</span>
  </div>`;
}
function partnerRows(a){
  const all = D.characters.filter(A.on).filter(c => c.name !== a.name && !R.pairBlock(a.name, c.name)).map(c => ({ c, ...R.scorePartner(a, c, A.on) }));
  const byName = (x,y) => x.c.name.localeCompare(y.c.name);
  if(T.tab === "ball") return all.filter(x=>x.ballScore>0).sort((x,y)=>y.ballScore-x.ballScore || byName(x,y)).slice(0,5).map(x=>({ ...x, show:x.ballScore, why:x.ballReasons[0] }));
  if(T.tab === "ability") return all.filter(x=>x.abilityScore>0).sort((x,y)=>y.abilityScore-x.abilityScore || byName(x,y)).slice(0,5).map(x=>({ ...x, show:x.abilityScore, why:x.abilityReasons.join(", ") }));
  return all.sort((x,y)=>y.score-x.score || byName(x,y)).slice(0,5).map(x=>({ ...x, show:x.score, why:x.reasons[0] || "Flexible partner" }));
}
function bestPartners(a){
  const rows = partnerRows(a);
  return `<section class="card" aria-labelledby="bp-h"><h3 id="bp-h">Best partners for ${esc(A.shortName(a.name))}</h3>
    <div class="seg" role="group" aria-label="Rank partners by">${[["overall","Overall"],["ball","Ball fusion"],["ability","Ability"]].map(([k,l])=>`<button type="button" data-act="team-tab" data-k="${k}" aria-pressed="${T.tab===k}">${l}</button>`).join("")}</div>
    <div class="list">${rows.length ? rows.map((r,i)=>`<button class="item${i===0?" best":""}" type="button" data-act="team-pick" data-name="${esc(r.c.name)}">${A.spr(r.c.name,"md")}
      <span class="info"><span class="nm">${esc(A.shortName(r.c.name))}${r.community?`<span class="badge best">community</span>`:""}</span><span class="sub">${esc(r.why)}</span></span><b class="num">${r.show}</b></button>`).join("")
      : `<p class="small">No partner scores above zero on this axis.</p>`}</div></section>`;
}
function pairReport(a, b){
  const sp = R.scorePartner(a, b, A.on);
  const noBall = !a.ball || a.ball === "None" || !b.ball || b.ball === "None";
  const dup = a.ball === b.ball && !noBall;
  let starter;
  if(noBall){ const who = (!a.ball || a.ball === "None") ? a : b; starter = `<p class="small">${esc(A.shortName(who.name))} starts with no ball, so there is no starter evolution. Build around ${esc(A.shortName((who===a?b:a).name))}'s ${esc((who===a?b:a).ball)}.</p>`; }
  else if(dup) starter = `<div class="note warn">Both start with ${esc(a.ball)}. A ball can't combine with itself, so there is no free starter evolution.</div>`;
  else if(sp.evos.length) starter = sp.evos.map(e => A.treeHTML(e.name, [a.name, b.name], { desc:true, own:{} })).join("");
  else starter = `<p class="small">${esc(a.ball)} and ${esc(b.ball)} don't evolve together. See what one more ball unlocks below.</p>`;
  const away = noBall ? [] : [...R.oneBallAway(a.ball, b.ball, A.on).entries()].sort((x,y)=>x[0].localeCompare(y[0]));
  const combo = R.curatedFor(a, b);
  return `<section class="card" aria-labelledby="pr-h" style="border-color:var(--copper)">
    <div class="hd"><h3 id="pr-h">${esc(A.shortName(a.name))} + ${esc(A.shortName(b.name))}</h3><span class="small">pair rating</span><b class="num" style="font-size:28px">${sp.score}</b></div>
    <p class="small">Ball fusion ${sp.ballScore} · Ability synergy ${sp.abilityScore}${sp.community?" · Community pick +10":""}</p>
    <span class="label">Starter evolution</span>${starter}
    <span class="label">How their abilities play together</span>
    ${sp.syn.length ? `<ul class="small" style="margin:0;padding-left:18px">${sp.syn.map(s=>`<li><b style="color:var(--title)">${esc(s.label)}.</b> ${esc(s.sentence)}</li>`).join("")}</ul>` : `<p class="small">Their abilities work on their own, so judge this pair on its balls.</p>`}
    <span class="label">One ball away</span>
    ${away.length ? `<p class="small">Evolutions you unlock by picking up one more base ball</p><div class="stack" style="gap:0">${away.map(([third, evos])=>`<div class="link-row"><a href="#codex/${encodeURIComponent(third)}" style="min-width:110px">${A.spr(third,"xs")}${esc(third)}</a><span style="color:var(--gold)">unlocks</span>${[...evos].sort().map(e=>`<a href="#codex/${encodeURIComponent(e)}">${A.spr(e,"xs")}${esc(e)}</a>`).join("")}</div>`).join("")}</div>` : `<p class="small">Nothing is one ball away for these starters.</p>`}
    ${combo ? `<span class="label">Community pick</span><div class="note gold">${esc(combo.why)}<br><span class="small">Balls: ${esc(combo.balls.join(", "))}. Passives: ${esc(combo.passives.join(", "))}.</span></div>` : ""}
  </section>`;
}
function hunterTile(c, sel){
  const n = c.name, picked = S.teamNames.includes(n) && !(solo() && S.teamNames[1] === n);
  const other = sel && sel.name !== n ? sel : null;
  const block = other && !solo() ? R.pairBlock(other.name, n) : null;
  const score = other && !solo() && !block && !S.teamNames[1] ? R.scorePartner(other, c, A.on).score : null;
  const ball = c.ball && c.ball !== "None" ? c.ball : null;
  return `<button class="tile" type="button" data-act="team-pick" data-name="${esc(n)}" aria-pressed="${picked}" ${block?`aria-disabled="true" data-why="${esc(block)}"`:""}
      aria-label="${esc(A.shortName(n))}${ball?`, starts with ${esc(ball)}`:""}${block?`. Blocked: ${esc(block)}`:""}${score!=null?`. Partner score ${score}`:""}">
    ${score!=null ? `<span class="pw">${score}</span>` : A.isDLC(c) ? `<span class="tag badge dlc">DLC</span>` : ""}
    <span style="position:relative;display:inline-flex">${A.spr(n,"lg")}${ball?`<span style="position:absolute;right:-6px;bottom:-4px">${A.spr(ball,"xs")}</span>`:""}</span>
    <span class="nm">${esc(A.shortName(n))}</span>${block ? `<span class="meta" style="color:var(--warn-text)">Can't pair</span>` : ""}</button>`;
}
A.view("team", {
  tab:"team", title:"Team", sub:"Team",
  render(){
    const names = S.teamNames, sel = names[0] ? CH(names[0]) : null, sel2 = names[1] ? CH(names[1]) : null;
    const chars = A.team();
    const block = !solo() && sel && sel2 ? R.pairBlock(sel.name, sel2.name) : null;
    const canStart = chars.length && !block && (solo() || (sel && sel2));
    const anchor = sel || sel2;
    const right = solo() ? (sel ? `<section class="card"><h3>${esc(A.shortName(sel.name))}</h3><p class="small">${esc(sel.ability)}</p></section>` : "")
      : block ? `<div class="note warn">${esc(block)}. Pick a different partner.</div>`
      : sel && sel2 ? pairReport(sel, sel2)
      : anchor ? bestPartners(anchor) : `<p class="lead">Pick a hunter to see the best partners for them.</p>`;
    return `<div class="cols"><div class="col">
      <section class="fr" aria-labelledby="tm-h">
        <h2 id="tm-h">Team</h2>
        <div class="seg" role="group" aria-label="Team size"><button type="button" data-act="team-mode" data-k="solo" aria-pressed="${solo()}">Solo</button><button type="button" data-act="team-mode" data-k="duo" aria-pressed="${!solo()}">Duo</button></div>
        <p class="lead">${solo() ? "One hunter, one starting ball." : "The Matchmaker brings two hunters into one run. Both abilities are active and you start with both starting balls. Some hunters can't team up: the game blocks those pairs."}</p>
        <div class="tiles g2">${slotCard(0)}${solo() ? "" : slotCard(1)}</div>
        ${solo() ? `<button class="btn quiet" type="button" data-act="team-clear">Clear</button>` : `<div class="btn-row"><button class="btn" type="button" data-act="team-swap" ${sel||sel2?"":"disabled"}>Swap</button><button class="btn quiet" type="button" data-act="team-clear">Clear</button></div>`}
        <div class="narrow-hide-not">${right ? `<div class="wide-hide">${right}</div>` : ""}</div>
        <h3>Hunters</h3>
        <div class="tiles g4" id="hunter-grid">${D.characters.filter(A.on).map(c => hunterTile(c, anchor)).join("")}</div>
        ${canStart ? `<button class="btn primary wide" type="button" data-act="team-start">Start run with ${esc(chars.map(A.shortName).join(" + "))}</button>`
          : `<button class="btn wide" type="button" aria-disabled="true">Start run</button><p class="why-off">${block ? "This pair is blocked by the game." : solo() ? "Pick a hunter to start." : "Pick two hunters, or switch to Solo."}</p>`}
      </section></div>
      <div class="col side narrow-hide">${right ? `<section class="fr">${right}</section>` : ""}</div></div>`;
  }
});
A.ACT["team-mode"] = el => { S.settings.teamMode = el.dataset.k; A.saveSettings(); if(solo()) T.slot = 0; A.refresh(); };
A.ACT["team-slot"] = el => { T.slot = +el.dataset.i; A.refresh(); };
A.ACT["team-rm"] = el => { const i = +el.dataset.i, t = S.teamNames.slice(); t[i] = null; A.setTeam(t); T.slot = i; A.refresh(); };
A.ACT["team-swap"] = () => { A.setTeam([S.teamNames[1], S.teamNames[0]]); A.refresh(); };
A.ACT["team-clear"] = () => { A.setTeam([null, null]); T.slot = 0; A.refresh(); };
A.ACT["team-tab"] = el => { T.tab = el.dataset.k; A.refresh(); };
A.ACT["team-pick"] = el => {
  const n = el.dataset.name, t = S.teamNames.slice();
  if(el.getAttribute("aria-disabled") === "true"){ A.toast(el.dataset.why || "Can't pair"); return; }
  const at = t.indexOf(n);
  if(at >= 0 && !(solo() && at === 1)){ t[at] = null; A.setTeam(t); T.slot = at; A.refresh(); return; }
  let i = solo() ? 0 : T.slot;
  if(!solo() && t[i] && !t[1-i]) i = 1 - i;
  const other = solo() ? null : t[1-i];
  const block = other ? R.pairBlock(other, n) : null;
  if(block){ A.toast(block); return; }
  t[i] = n; A.setTeam(t);
  if(!solo()) T.slot = t[0] && t[1] ? i : (t[0] ? 1 : 0);
  A.buzz(); A.refresh();
};
A.ACT["team-start"] = () => {
  const chars = A.team(); if(!chars.length) return;
  // Run start: both hunters, both starting balls, and the starter evolution goal set
  const balls = chars.map(c => CH(c).ball).filter(b => b && b !== "None");
  const starterEvos = balls.length === 2 ? R.directEvos(balls[0], balls[1], A.on) : [];
  const plan = starterEvos.length ? { goals: starterEvos.map(e => ({ name:e.name })), spec:{ mode:"custom", targets: starterEvos.map(e=>e.name), starter:true }, passives:[] } : null;
  if(S.run && !confirm("Replace the run in progress? It will not be saved to your log.")) return;
  A.newRun(chars, plan);
  A.go("#run");
};
})();
