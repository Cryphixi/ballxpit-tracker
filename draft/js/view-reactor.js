/* Fusion Reactor screen: opened by the "Fusion Reactor dropped" button. Static starfield and grid, nothing moves. */
(function(){
"use strict";
const A = window.APP, S = A.S, C = window.COACH, R = window.RULES, esc = A.esc;

function options(){
  const run = S.run;
  const o = C.reactorOptions(run, run.goals||[], run.focus, run.chars, { on: A.on, furnace: S.settings.furnace });
  if(!R.canFuse(run.chars)){ o.fuse = []; if(o.best.kind === "fuse") o.best = o.evolve.find(e=>!e.clash) || { kind:"fission", why:"Nothing on your route is ready. Take the level-ups." }; }
  // belt and braces: only pairs the game really allows (rules 2 to 4)
  const legal = new Set(R.legalFusions(run, run.chars, A.on).map(p => p.slice().sort().join("|")));
  o.fuse = o.fuse.filter(f => legal.has(f.parts.slice().sort().join("|")));
  if(o.best.kind === "fuse" && !o.fuse.includes(o.best)) o.best = o.evolve[0] || { kind:"fission", why:"Nothing is ready. Take the level-ups." };
  return o;
}
function evoCard(e, top){
  return `<section class="card"${top?` style="border:2px solid var(--gold);background:var(--sel-bg);box-shadow:var(--glow-box)"`:""}>
    <div class="hd"><span class="label">Evolve</span><h3 class="grow" style="font-size:24px">${esc(e.name)}</h3>${e.frees?`<span class="badge ok">frees ${e.frees} slot${e.frees>1?"s":""}</span>`:""}</div>
    <p class="small">${esc(e.why)}. It starts at level 1.</p>
    ${e.clash ? `<div class="note warn">${esc(e.why.split(". ").slice(1).join(". "))}. Evolving now ends that route step.</div>` : ""}
    ${A.treeHTML(e.name)}
    <button class="btn wide${top?" primary":""}" type="button" data-act="rx-evolve" data-name="${esc(e.name)}">Evolve ${esc(e.name)}</button></section>`;
}
function fuseCard(f, top){
  return `<section class="card"${top?` style="border:2px solid var(--gold);background:var(--sel-bg);box-shadow:var(--glow-box)"`:""}>
    <div class="hd"><span class="label">Fuse</span><h3 class="grow" style="font-size:24px">${esc(f.parts.join(" x "))}</h3>${f.superBall?`<span class="badge best">super ball</span>`:""}<span class="badge ok">frees 1 slot</span></div>
    <div class="row" style="justify-content:center">${A.spr(f.parts[0],"md")}<span class="small">+</span>${A.spr(f.parts[1],"md")}<span class="small">=</span>${A.spr(f.parts.join(" x "),"lg")}</div>
    <p class="small">${esc(f.why)}. Final: it can't be fused again or evolved${S.settings.furnace?", and the Furnace lets it reach level 5 (how is unconfirmed)":""}.</p>
    ${f.warn.length ? `<div class="note warn">${esc(f.warn.join(". "))}. Fusing ends that route step.</div>` : ""}
    ${!f.final && !f.warn.length ? `<p class="small">One of these could still evolve into something else.</p>` : ""}
    ${f.order ? `<div class="note plain"><span class="badge unconfirmed">unconfirmed</span> ${esc(f.order)}</div>` : ""}
    <button class="btn wide${top?" primary":""}" type="button" data-act="rx-fuse" data-a="${esc(f.parts[0])}" data-b="${esc(f.parts[1])}">Fuse these</button></section>`;
}
function fissionCard(top, why){
  return `<section class="card"${top?` style="border:2px solid var(--gold);background:var(--sel-bg);box-shadow:var(--glow-box)"`:""}>
    <div class="hd"><span class="label">Fission</span><h3 class="grow" style="font-size:24px">Random level-ups</h3></div>
    <p class="small">${top ? esc(why) : "Always available."} The game spreads random level-ups over your balls and passives. After it rolls, tap your balls on the Run screen to set their new levels.</p>
    <button class="btn wide${top?" primary":""}" type="button" data-act="rx-fission">Took Fission</button></section>`;
}
A.view("reactor", {
  tab:"run", title:"Fusion Reactor", sub:"Fusion Reactor",
  render(){
    if(!S.run) return `<section class="fr"><h2>Fusion Reactor</h2><p class="lead">Start a run first. The reactor screen ranks what to do with the balls you have.</p><a class="btn primary" href="#run">Go to Run</a></section>`;
    const o = options(), b = o.best;
    const bestHTML = b.kind === "evolve" ? evoCard(b, true) : b.kind === "fuse" ? fuseCard(b, true) : fissionCard(true, b.why);
    const evoRest = o.evolve.filter(e=>e!==b).slice(0,6), fuseRest = o.fuse.filter(f=>f!==b).slice(0,6);
    const empty = R.fusionEmptyReason(S.run, S.run.chars, A.on);
    const noFuse = !o.fuse.length ? `<section class="card"><h3>No fusions right now</h3><p class="small">${esc(empty.reason)} ${esc(empty.nextTxt||"")}</p></section>` : "";
    return `<div class="reactor-bg" style="padding:8px;border:2px solid var(--copper)"><div class="cols"><div class="col">
      <section class="fr" aria-labelledby="rx-h">
        <div class="hd">${A.icon("reactor","lg")}<h2 id="rx-h">Fusion Reactor</h2></div>
        <p class="lead">Pick one. Balls can't be dropped, so this is how slots open up.</p>
        <span class="label">Recommended</span>${bestHTML}
        <a class="btn quiet" href="#run">Back to the run</a>
      </section></div>
      <div class="col side"><section class="fr">
        ${evoRest.length ? `<span class="label">Other evolutions</span>${evoRest.map(e=>evoCard(e,false)).join("")}` : ""}
        ${fuseRest.length ? `<span class="label">Fusions</span>${fuseRest.map(f=>fuseCard(f,false)).join("")}` : (b.kind === "fuse" ? "" : `<span class="label">Fusions</span>${noFuse}`)}
        ${b.kind !== "fission" ? `<span class="label">Or</span>${fissionCard(false)}` : ""}
        ${!o.evolve.length && !o.fuse.length ? `<p class="small">Nothing is at level 3 yet, so the reactor can only offer Fission.</p>` : ""}
      </section></div></div></div>`;
  }
});

A.doEvolve = (name) => {
  const r = A.RECIPES.find(x=>x.name===name); if(!r) return;
  const run = S.run; A.snapshot();
  const own = A.ownedMap(); run.balls.filter(b=>b.fused).forEach(b=>delete own[b.n]);
  r.slots.forEach(s => { const pick = s.find(o => (own[o]||0) >= 3); ["balls","pas"].forEach(k => run[k] = run[k].filter(x=>x.n!==pick || x.fused)); });
  (r.kind === "evo" ? run.balls : run.pas).push({ n:name, l:1 });
  run.made.push(name); run.goals = run.goals.filter(g=>g!==name); run.pgoals = run.pgoals.filter(g=>g!==name);
  A.save(A.KEYS.run, run); A.buzz(); A.toast(`Evolved ${name}. It starts at level 1`);
};
A.doFuse = (a, b) => {
  const run = S.run; A.snapshot();
  run.balls = run.balls.filter(x => !(x.n===a || x.n===b) || x.fused);
  const name = `${a} x ${b}`;
  run.balls.push({ n:name, l:3, fused:true, parts:[a,b] });
  run.made.push(name);
  A.save(A.KEYS.run, run); A.buzz(); A.toast(`Fused ${name}. It keeps both effects`);
};
A.ACT["rx-evolve"] = el => { A.doEvolve(el.dataset.name); A.go("#run"); };
A.ACT["rx-fuse"] = el => { A.doFuse(el.dataset.a, el.dataset.b); A.go("#run"); };
A.ACT["rx-fission"] = () => { A.toast("Set new levels by tapping your balls"); A.go("#run"); };
})();
