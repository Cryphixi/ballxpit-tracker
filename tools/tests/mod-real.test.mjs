// Phase 4: the mod's real C# server (mod/src/HttpServer.cs, Store.cs) run outside the game by
// mod/harness, with the site in a real browser. Checks what the mock can't prove: the C# HTTP parsing,
// CORS and private-network preflight, pairing, the event stream, history files, and the phone copy.
// Needs the .NET SDK; skipped without it. Game reading is not covered here (it needs the game).
import { test, before, after } from "node:test";
import assert from "node:assert/strict";
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { launch } from "../browser.mjs";
import { serve } from "../serve.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../..");
const PORT = 47991, SITE = 8773;
const rec = JSON.parse(fs.readFileSync(path.join(here, "../mock-mod/recordings/solo-warrior.json"), "utf8"));
const hasDotnet = spawnSync("dotnet", ["--version"], { shell: true }).status === 0;
let proc, srv, browser, dataDir, lines = [];

async function cmd(c){
  const n = lines.length; proc.stdin.write(c + "\n");
  const t = Date.now();
  while(lines.length === n){ if(Date.now() - t > 5000) throw new Error("harness did not answer " + c); await new Promise(r => setTimeout(r, 20)); }
  return lines[lines.length - 1];
}

before(async () => {
  if(!hasDotnet) return;
  const b = spawnSync("dotnet", ["build", "-c", "Release", path.join(repo, "mod/harness/Harness.csproj")], { shell: true, encoding: "utf8" });
  assert.equal(b.status, 0, b.stdout.slice(-2000));
  const dll = path.join(repo, "mod/harness/bin/Release/net8.0/TrackerHarness.dll");
  dataDir = fs.mkdtempSync(path.join(os.tmpdir(), "bxp-harness-"));
  proc = spawn("dotnet", [dll, String(PORT), dataDir, repo], { stdio: ["pipe", "pipe", "pipe"] });
  proc.stdout.setEncoding("utf8");
  let buf = ""; proc.stdout.on("data", d => { buf += d; let i; while((i = buf.indexOf("\n")) >= 0){ lines.push(buf.slice(0, i).trim()); buf = buf.slice(i + 1); } });
  const t = Date.now(); while(!lines.includes("ready")){ if(Date.now() - t > 15000) throw new Error("harness did not start"); await new Promise(r => setTimeout(r, 50)); }
  srv = await serve(SITE); browser = await launch();
});
after(async () => { if(!hasDotnet) return; proc.stdin.write("quit\n"); proc.kill(); await browser.close(); srv.close(); fs.rmSync(dataDir, { recursive: true, force: true }); });

// raw request, so the path reaches the server exactly as written (fetch would tidy "../" away)
const raw = target => new Promise((res, rej) => { const s = net.connect(PORT, "127.0.0.1", () => s.write(`GET ${target} HTTP/1.1\r\nHost: x\r\n\r\n`)); let d = ""; s.on("data", c => d += c); s.on("end", () => res(+d.split(" ")[1])); s.on("error", rej); });
const api = (p, o = {}) => fetch(`http://127.0.0.1:${PORT}${p}`, o);

test("C# server: CORS for the site only, private-network preflight, no data without a token, no files outside the site", { skip: !hasDotnet && "no .NET SDK" }, async () => {
  const pre = await api("/run", { method: "OPTIONS", headers: { Origin: "https://cryphixi.github.io", "Access-Control-Request-Method": "GET", "Access-Control-Request-Private-Network": "true" } });
  assert.equal(pre.status, 204);
  assert.equal(pre.headers.get("access-control-allow-origin"), "https://cryphixi.github.io");
  assert.equal(pre.headers.get("access-control-allow-private-network"), "true");
  const evil = await api("/status", { headers: { Origin: "https://evil.example" } });
  assert.equal(evil.status, 403); assert.equal(evil.headers.get("access-control-allow-origin"), null);
  assert.equal((await api("/run")).status, 401, "run data needs a token");
  assert.equal((await api("/run?token=nope")).status, 401);
  const st = await (await api("/status")).json();
  assert.equal(st.app, "ballxpit-tracker-mod"); assert.equal(st.authorized, false); assert.equal(st.dlc, undefined, "nothing private without a token");
  // a real file next to the served folder, reached with ../ in several spellings
  const sib = fs.readdirSync(path.dirname(repo)).find(d => d !== path.basename(repo) && fs.existsSync(path.join(path.dirname(repo), d, "README.md")));
  if(sib) for(const bad of [`/../${sib}/README.md`, `/%2e%2e/${sib}/README.md`, `/js/../../${sib}/README.md`, `/..%5c${sib}%5cREADME.md`]) assert.equal(await raw(bad), 404, bad);
  assert.equal(await raw("/index.html"), 200, "raw requests work");
  assert.equal((await api("/index.html")).status, 200, "the site copy is served");
  const home = await api("/"); assert.equal(home.status, 200); assert.match(await home.text(), /<title>Ball x Pit Tracker/, "the bare address opens the site");
  // five wrong codes end the code
  await api("/pair/start", { method: "POST" });
  for(let i = 0; i < 4; i++) assert.equal((await (await api("/pair", { method: "POST", body: JSON.stringify({ code: "000000" }) })).json()).error, (await cmd("code")) === "code 000000" ? undefined : "wrong-code");
  assert.equal((await (await api("/pair", { method: "POST", body: JSON.stringify({ code: "000000" }) })).json()).error, "too-many");
  assert.equal(await cmd("code"), "code none");
});

test("C# server + site: pair, live run, end of run, history kept in the mod's file, phone copy sees it", { skip: !hasDotnet && "no .NET SDK" }, async () => {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const p = await ctx.newPage(); const errors = []; p.on("pageerror", e => errors.push(String(e)));
  await p.addInitScript(port => { if(sessionStorage.getItem("s")) return; localStorage.setItem("bxp-settings-v1", JSON.stringify({ dlc: true, mod: { port } })); localStorage.setItem("bxp-tracker-team-v1", JSON.stringify(["the-warrior", null])); sessionStorage.setItem("s", "1"); }, PORT);
  await p.goto(`http://127.0.0.1:${SITE}/index.html?nosw#log/mod`); await p.waitForSelector("#screen h2");
  await p.click('[data-act="mod-find"]'); await p.waitForSelector("#mod-code");
  const code = (await cmd("code")).split(" ")[1];
  await p.fill("#mod-code", code); await p.click('[data-act="mod-pair"]');
  await p.waitForFunction(() => /Connected to the mod harness/.test(document.getElementById("screen").innerText));
  await p.waitForFunction(() => APP.MOD.live);
  for(const f of rec.frames) await cmd("run " + JSON.stringify(f.run));
  await p.waitForFunction(() => APP.S.run && APP.S.run.balls.some(b => b.n === "Hemorrhage"));
  await cmd("end " + JSON.stringify(rec.end));
  await p.waitForFunction(() => APP.MOD.lastEnd && APP.MOD.lastEnd.modRunId === "5eed0001-1766257200000");
  await p.evaluate(() => { location.hash = "#log/run"; APP.startLog("mod", APP.MOD.lastRunEntry()); });
  await p.waitForSelector('[data-dmg="0"]');
  assert.equal(await p.inputValue('[data-dmg="0"]'), "98123");
  await p.click('[data-act="lg-save"]');
  await p.waitForFunction(() => /Run saved/.test(document.getElementById("screen").innerText));
  const file = path.join(dataDir, "history.json");
  const t = Date.now(); while(!(fs.existsSync(file) && JSON.parse(fs.readFileSync(file, "utf8")).runs.length === 1)){ if(Date.now() - t > 5000) throw new Error("history.json not written"); await new Promise(r => setTimeout(r, 100)); }
  assert.ok(!fs.readFileSync(path.join(dataDir, "devices.json"), "utf8").includes(await p.evaluate(() => APP.S.settings.mod.token)), "tokens are stored hashed");
  assert.deepEqual(errors, []);

  // phone: the mod's own copy of the site
  const ph = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true });
  const q = await ph.newPage(); const qerr = []; q.on("pageerror", e => qerr.push(String(e)));
  await q.addInitScript(port => { if(!localStorage.getItem("bxp-settings-v1")) localStorage.setItem("bxp-settings-v1", JSON.stringify({ mod: { port } })); }, PORT);
  await q.goto(`http://127.0.0.1:${PORT}/index.html?nosw#log/mod`); await q.waitForSelector("#screen h2");
  await q.waitForFunction(() => APP.MOD.sameOrigin === true);
  await q.click('[data-act="mod-find"]'); await q.waitForSelector("#mod-code");
  await q.fill("#mod-code", (await cmd("code")).split(" ")[1]); await q.click('[data-act="mod-pair"]');
  await q.waitForFunction(() => APP.S.runs.length === 1 && APP.S.runs[0].modRunId === "5eed0001-1766257200000");
  assert.deepEqual(qerr, []);
  await ctx.close(); await ph.close();
});

test("C# server: a run still reaches history.json when another program had the file open during the save", { skip: !hasDotnet && "no .NET SDK" }, async () => {
  await api("/pair/start", { method: "POST" });
  const { token } = await (await api("/pair", { method: "POST", body: JSON.stringify({ code: (await cmd("code")).split(" ")[1], device: "locked" }) })).json();
  const file = path.join(dataDir, "history.json"), ids = () => JSON.parse(fs.readFileSync(file, "utf8")).runs.map(r => r.id);
  const save = id => api("/history", { method: "POST", headers: { Authorization: "Bearer " + token }, body: JSON.stringify({ runs: [{ id, balls: [] }] }) });
  await save(1); assert.ok(ids().includes(1));
  const fd = fs.openSync(file, "r");      // on Windows this makes the mod's write fail, as antivirus or a backup tool would
  try { assert.equal((await save(2)).status, 200); await new Promise(r => setTimeout(r, 300)); } finally { fs.closeSync(fd); }
  const t = Date.now(); while(!ids().includes(2)){ if(Date.now() - t > 4000) throw new Error("the run never reached history.json"); await new Promise(r => setTimeout(r, 150)); }
});
