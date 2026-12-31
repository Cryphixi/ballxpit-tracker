// Screenshots every screen at five sizes and checks for sideways scroll, clipped text, small touch targets and console errors.
// node shots.mjs [--only=name] [--sizes=390x844,...] [--port=8767, to run several at once]  Output: tools/out/shots/*.png and tools/out/shots/report.json
import { launch } from "./browser.mjs";
import { serve } from "./serve.mjs";
import fs from "node:fs";
const args = Object.fromEntries(process.argv.slice(2).map(a => a.replace(/^--/,"").split("=")));
import { fileURLToPath } from "node:url";
const OUT = fileURLToPath(new URL("./out/shots/", import.meta.url)); fs.mkdirSync(OUT, { recursive:true });
const SIZES = (args.sizes || "360x740,390x844,768x1024,1280x800,1920x1080").split(",").map(s => s.split("x").map(Number));
const now = Date.now();
const RUN = { id: now-1, start: new Date(now-18*60000).toISOString(), chars:["The Warrior","The Shieldbearer"],
  balls:[{n:"Bleed",l:3},{n:"Iron",l:3},{n:"Burn",l:2}], pas:[{n:"Magic Staff",l:1}], offered:["Freeze","Poison","Wind"], made:[], picks:[],
  goals:["Hemorrhage","Nuclear Bomb"], pgoals:[], focus:{ mode:"damage" } };
const RUN_START = { id: now-2, start: new Date(now-60000).toISOString(), chars:["The Warrior","The Shieldbearer"],
  balls:[{n:"Bleed",l:1},{n:"Iron",l:1}], pas:[], offered:[], made:[], picks:[], goals:["Hemorrhage"], pgoals:[], focus:{ mode:"custom", targets:["Hemorrhage"], starter:true } };
const RUN_MAGMA = { id: now-3, start: new Date(now-600000).toISOString(), chars:["The Warrior"],
  balls:[{n:"Burn",l:3},{n:"Earthquake",l:3},{n:"Poison",l:2}], pas:[], offered:[], made:[], picks:[], goals:["Magma"], pgoals:[], focus:{ mode:"damage" } };
const RUNS = [{ id: now-86400000, endedAt: new Date(now-86400000).toISOString(), hunters:["The Makeshift Sisyphus","The Tunneller"], stage:"The GORYxGRASSLANDS", result:"cleared", time:"18:42",
  balls:[{n:"Nuclear Bomb",dmg:61200},{n:"Magma",dmg:30100},{n:"Satan",dmg:14925},{n:"Freeze",dmg:10000}], source:"manual", made:["Magma","Nuclear Bomb"] }];
const base = { "bxp-tracker-team-v1": ["the-warrior","the-shieldbearer"], "bxp-settings-v1": { font:"pixel", dlc:true, teamMode:"duo" }, "bxp-runs-v1": RUNS, "bxp-tracker-v1": { "magma":true, "hemorrhage":true } };
const SCREENS = [
  ["team", "#team", base],
  ["team-one", "#team", { ...base, "bxp-tracker-team-v1": ["the-warrior", null] }],
  ["run-empty", "#run", base],
  ["path", "#path", base],
  ["effects", "#effects", base, "A.plan.effect='burn'"],
  ["element", "#element", base],
  ["build", "#build", base, "A.plan.build=['Satan','Magma']"],
  ["custom", "#custom", base, "A.plan.custom=['Satan','Incubus','Magma','Nuclear Bomb','Sun','Inferno'];A.plan.tree='Satan';A.plan.tier='t2'"],
  ["route", "#route/damage", { ...base, "bxp-tracker-team-v1": ["the-makeshift-sisyphus","the-tunneller"] }],
  ["run", "#run", { ...base, "bxp-run-v1": RUN }],
  ["run-start", "#run", { ...base, "bxp-run-v1": RUN_START }],
  ["reactor", "#reactor", { ...base, "bxp-run-v1": RUN }],
  ["reactor-none", "#reactor", { ...base, "bxp-run-v1": RUN_MAGMA }],
  ["codex", "#codex", { ...base, "bxp-run-v1": RUN }],
  ["codex-satan", "#codex/Satan", base],
  ["log", "#log", base, "A.open.mod=true;A.open.acc=true"],
  ["log-run", "#log/run", { ...base, "bxp-run-v1": RUN }, "A.startLog('manual')"],
  ["log-dup", "#log/run", { ...base, "bxp-run-v1": RUN, "bxp-runs-v1": [{ id: now-9, endedAt: new Date(now-5*60000).toISOString(), hunters:["The Warrior","The Shieldbearer"], stage:"", result:"cleared", time:"18:42", balls:[{n:"Bleed",dmg:48810}], source:"mod" }, ...RUNS] },
    "A.startLog('manual');const e=A.logDraft.entry;e.balls[0].dmg='48,810';e.balls[1].dmg='31,940';e.balls[2].dmg='9120';e.balls[2].conf=0.6"],
  ["std-font", "#run", { ...base, "bxp-run-v1": RUN, "bxp-settings-v1": { font:"std", dlc:true, teamMode:"duo" } }]
].filter(s => !args.only || args.only.split(",").includes(s[0]));
const PORT = +(args.port || 8767), srv = await serve(PORT);
const browser = await launch();
const report = [];
for(const [w,h] of SIZES){
  const ctx = await browser.newContext({ viewport:{ width:w, height:h }, deviceScaleFactor: 1, hasTouch: w < 820, isMobile: w < 820 });
  for(const [name, hash, store, js] of SCREENS){
    const page = await ctx.newPage();
    const errors = [];
    page.on("pageerror", e => errors.push(String(e)));
    page.on("console", m => { if(m.type() === "error") errors.push(m.text()); });
    page.on("dialog", d => d.accept());
    await page.addInitScript(s => { if(sessionStorage.getItem("seeded")) return; localStorage.clear(); for(const [k,v] of Object.entries(s)) localStorage.setItem(k, JSON.stringify(v)); sessionStorage.setItem("seeded","1"); }, store);
    const t0 = Date.now(); await page.goto(`http://127.0.0.1:${PORT}/index.html?nosw${hash}`, { waitUntil:"domcontentloaded", timeout:20000 }); await page.waitForLoadState("load", { timeout:8000 }).catch(()=>{});
    if(js){ await page.evaluate(`(()=>{const A=window.APP;${js};A.refresh();})()`); }
    await page.evaluate(() => document.fonts.ready);
    await page.evaluate(async () => { const imgs = [...document.images]; imgs.forEach(i => i.loading = "eager"); await Promise.all(imgs.map(i => i.complete ? 0 : new Promise(r => { i.addEventListener("load", r); i.addEventListener("error", r); setTimeout(r, 3000); }))); });
    await page.waitForTimeout(150);
    const checks = await page.evaluate(() => {
      const vw = document.documentElement.clientWidth;
      const sideways = document.documentElement.scrollWidth > vw + 1;
      const clipped = [], small = [];
      document.querySelectorAll("#screen *, .top *, .tabs *").forEach(el => {
        if(el.closest(".sr-only")) return;
        const cs = getComputedStyle(el); if(cs.display === "none" || cs.visibility === "hidden") return;
        const r = el.getBoundingClientRect(); if(!r.width) return;
        if(r.right > vw + 1 && !el.closest(".tree")) clipped.push((el.className||el.tagName) + ": " + (el.textContent||"").trim().slice(0,30));
        if(el.children.length === 0 && el.textContent.trim() && el.scrollWidth > el.clientWidth + 1 && ["hidden","clip"].includes(cs.overflowX) && !el.closest(".spr")) clipped.push("overflow " + el.className + ": " + el.textContent.trim().slice(0,30));
        if(el.matches("button, a[href], input, select, [role=switch]") && !el.closest(".tree") && !el.closest(".skip") && !el.matches(".info-btn")){
          if(r.height < 43.5 || (r.width < 43.5 && !el.closest(".foot") && !el.matches(".linkbtn") && !el.closest("p"))) small.push(`${el.tagName.toLowerCase()}.${(el.className||"").toString().split(" ")[0]} ${Math.round(r.width)}x${Math.round(r.height)} "${(el.textContent||el.getAttribute("aria-label")||"").trim().slice(0,20)}"`);
        }
      });
      return { sideways, clipped: clipped.slice(0,10), small: [...new Set(small)].slice(0,12) };
    });
    // full-page captures: pin the phone nav to the bottom of the page instead of the middle
    await page.addStyleTag({ content: "@media (max-width:819.98px){body{position:relative}.tabs{position:absolute!important}}" });
    const file = `${name}-${w}x${h}.png`;
    await page.screenshot({ path: OUT + file, fullPage: true });
    report.push({ screen:name, size:`${w}x${h}`, ...checks, errors });
    const bad = checks.sideways || checks.clipped.length || errors.length;
    console.log(`${bad?"FAIL":"ok  "} ${name} ${w}x${h}${checks.sideways?" SIDEWAYS":""}${checks.clipped.length?" clipped:"+checks.clipped.length:""}${checks.small.length?" small-targets:"+checks.small.length:""}${errors.length?" errors:"+errors.join(" | "):""}`);
    await page.close();
  }
  await ctx.close();
}
fs.writeFileSync(OUT + `report${args.port ? "-" + args.port : ""}.json`, JSON.stringify(report, null, 2));
await browser.close(); srv.close();
const failed = report.filter(r => r.sideways || r.clipped.length || r.errors.length).length;
console.log(`\n${report.length} screenshots, ${failed} with layout problems or errors.`);
process.exitCode = failed ? 1 : 0;
