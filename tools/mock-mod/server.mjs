/* Mock of the BallxPitTracker mod: same endpoints, CORS and pairing as mod/src/HttpServer.cs,
   replaying a recorded run instead of reading the game.

     node mock-mod/server.mjs [--port 47821] [--rec solo-warrior] [--speed 1] [--site ..]
     npm run mock

   The pairing code prints here (the real mod shows it in game). Test-only controls, which the real mod
   does not have, live under /__mock/: GET code, POST step, POST play, POST reset?rec=NAME, POST end.
   It also serves the site from the repo root, like the mod's phone copy. */
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const arg = (k, d) => { const i = process.argv.indexOf("--" + k); return i > 0 ? process.argv[i + 1] : d; };

export function createMock({ port = 47821, rec = "solo-warrior", speed = 1, site = path.resolve(here, "../.."), origins = ["https://cryphixi.github.io"], log = console.log, autoplay = true } = {}) {
  const S = { code: null, codeUntil: 0, tries: 0, tokens: new Set(), lastRun: null, history: [], deleted: [], subs: new Set(), frame: -1, timer: null, recording: null, run: { protocol: 1, inRun: false } };
  const load = name => JSON.parse(fs.readFileSync(path.join(here, "recordings", name.replace(/[^a-z0-9-]/gi, "") + ".json"), "utf8"));

  function publish(ev, obj) { const msg = `event: ${ev}\ndata: ${JSON.stringify(obj)}\n\n`; for (const r of S.subs) { try { r.write(msg); } catch (e) {} } }
  function step() {
    const fr = S.recording.frames;
    if (S.frame >= fr.length - 1) return false;
    S.frame++;
    S.run = fr[S.frame].run;
    publish("run", S.run);
    if (S.frame === fr.length - 1) { S.lastRun = S.recording.end; publish("end", S.lastRun); }
    return true;
  }
  function play() {
    clearTimeout(S.timer);
    const next = () => { if (!step()) return; const f = S.recording.frames[S.frame + 1]; if (f) S.timer = setTimeout(next, f.after / speed); };
    S.timer = setTimeout(next, (S.recording.frames[0] || { after: 300 }).after / speed);
  }
  function reset(name) { clearTimeout(S.timer); S.recording = load(name || rec); S.frame = -1; S.run = { protocol: 1, inRun: false }; publish("run", S.run); }
  reset(rec);

  const lan = Object.values(os.networkInterfaces()).flat().filter(a => a && a.family === "IPv4" && !a.internal && /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a.address)).map(a => `http://${a.address}:${port}/`);

  function allowed(req) {
    const o = (req.headers.origin || "").replace(/\/$/, "");
    if (!o) return null;
    if (origins.includes(o)) return o;
    try { const u = new URL(o); if (u.protocol === "http:" && (u.hostname === "localhost" || u.hostname === "127.0.0.1" || (+u.port === port && lan.some(l => l.startsWith(o + "/"))))) return o; } catch (e) {}
    return null;
  }
  function cors(req) {
    const o = allowed(req); if (!o) return {};
    const h = { "Access-Control-Allow-Origin": o, "Vary": "Origin" };
    if (req.method === "OPTIONS") {
      Object.assign(h, { "Access-Control-Allow-Methods": "GET, POST, OPTIONS", "Access-Control-Allow-Headers": "Authorization, Content-Type", "Access-Control-Max-Age": "600" });
      if (req.headers["access-control-request-private-network"] === "true") h["Access-Control-Allow-Private-Network"] = "true";
    }
    return h;
  }
  const send = (res, code, obj, h = {}) => { res.writeHead(code, Object.assign({ "Content-Type": "application/json", "Cache-Control": "no-cache" }, h)); res.end(typeof obj === "string" ? obj : JSON.stringify(obj)); };
  const tokenOf = (req, url) => { const a = req.headers.authorization || ""; return a.toLowerCase().startsWith("bearer ") ? a.slice(7).trim() : url.searchParams.get("token"); };
  const stamp = r => { const s = r && (r.updatedAt || r.endedAt || r.end); if (s == null) return ""; const d = typeof s === "number" ? new Date(s) : new Date(s); return isNaN(d) ? String(s) : d.toISOString(); };
  function merge(body) {
    if (body) {
      for (const id of body.deleted || []) if (!S.deleted.includes(String(id))) S.deleted.push(String(id));
      for (const r of body.runs || []) {
        if (!r || r.id == null) continue;
        const i = S.history.findIndex(x => String(x.id) === String(r.id));
        if (i < 0) S.history.push(r); else if (stamp(r) > stamp(S.history[i])) S.history[i] = r;
      }
      S.history = S.history.filter(r => !S.deleted.includes(String(r.id)));
    }
    return { runs: S.history, deleted: S.deleted };
  }
  const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".css": "text/css; charset=utf-8", ".json": "application/json", ".png": "image/png", ".svg": "image/svg+xml", ".ttf": "font/ttf", ".woff2": "font/woff2" };

  const server = http.createServer((req, res) => {
    const url = new URL(req.url, "http://x");
    const p = url.pathname.replace(/\/$/, "") || "/";
    const h = cors(req);
    let body = "";
    req.on("data", c => { body += c; if (body.length > 4e6) req.destroy(); });
    req.on("end", () => {
      if (req.method === "OPTIONS") { res.writeHead(204, h); res.end(); return; }

      // test-only controls
      if (p.startsWith("/__mock/")) {
        const what = p.slice(8);
        if (what === "code") return send(res, 200, { code: S.code && Date.now() < S.codeUntil ? S.code : null }, h);
        if (what === "step") return send(res, 200, { ok: step(), frame: S.frame }, h);
        if (what === "play") { play(); return send(res, 200, { ok: true }, h); }
        if (what === "reset") { reset(url.searchParams.get("rec")); return send(res, 200, { ok: true }, h); }
        if (what === "end") { while (step()); return send(res, 200, { ok: true }, h); }
        if (what === "history") return send(res, 200, merge(null), h);
        return send(res, 404, { error: "not-found" }, h);
      }

      const api = ["/status", "/pair", "/pair/start", "/unpair", "/run", "/runs/last", "/events", "/history"].includes(p);
      if (!api) return serveFile(req, res, url);
      if (req.headers.origin && !Object.keys(h).length && !sameOrigin(req)) return send(res, 403, { error: "origin-not-allowed" });

      const tok = tokenOf(req, url), authed = !!tok && S.tokens.has(tok);
      let json = {}; try { json = body ? JSON.parse(body) : {}; } catch (e) { return send(res, 400, { error: "bad-json" }, h); }

      if (p === "/status") return send(res, 200, { app: "ballxpit-tracker-mod", version: "mock", protocol: 1, authorized: authed, pairing: !!S.code && Date.now() < S.codeUntil, inRun: !!S.run.inRun, lan, dlc: authed ? { owned: true, name: "BALL x PIT - Risen Ballbylon", source: "steam" } : undefined, devices: authed ? S.tokens.size : undefined }, h);
      if (p === "/pair/start") { if (req.method !== "POST") return send(res, 405, { error: "use-post" }, h); S.code = String(crypto.randomInt(0, 1e6)).padStart(6, "0"); S.codeUntil = Date.now() + 120000; S.tries = 0; log(`[mock-mod] pairing code: ${S.code}`); return send(res, 200, { ok: true, seconds: 120 }, h); }
      if (p === "/pair") {
        if (req.method !== "POST") return send(res, 405, { error: "use-post" }, h);
        if (!S.code || Date.now() > S.codeUntil) return send(res, 403, { error: "no-code" }, h);
        if (String(json.code || "").replace(/\D/g, "") !== S.code) { if (++S.tries >= 5) { S.code = null; return send(res, 403, { error: "too-many" }, h); } return send(res, 403, { error: "wrong-code" }, h); }
        S.code = null; const t = crypto.randomBytes(24).toString("hex"); S.tokens.add(t); return send(res, 200, { token: t }, h);
      }
      if (!authed) return send(res, 401, { error: "not-paired" }, h);
      if (p === "/unpair") { S.tokens.delete(tok); return send(res, 200, { ok: true }, h); }
      if (p === "/run") return send(res, 200, S.run, h);
      if (p === "/runs/last") return S.lastRun ? send(res, 200, S.lastRun, h) : send(res, 404, { error: "no-finished-run" }, h);
      if (p === "/history") return send(res, 200, merge(req.method === "POST" ? json : null), h);
      if (p === "/events") {
        res.writeHead(200, Object.assign({ "Content-Type": "text/event-stream", "Cache-Control": "no-cache", "Connection": "keep-alive" }, h));
        res.write(`retry: 3000\nevent: run\ndata: ${JSON.stringify(S.run)}\n\n`);
        S.subs.add(res);
        const beat = setInterval(() => { try { res.write(": still here\n\n"); } catch (e) {} }, 15000);
        res.on("close", () => { clearInterval(beat); S.subs.delete(res); });
        return;
      }
      send(res, 404, { error: "not-found" }, h);
    });
  });
  const sameOrigin = req => { try { return new URL(req.headers.origin).host === req.headers.host; } catch (e) { return false; } };
  function serveFile(req, res, url) {
    let rel = decodeURIComponent(url.pathname).replace(/^\/+/, "");
    if (rel === "") { res.writeHead(301, { Location: "/draft/" }); res.end(); return; }
    let full = path.resolve(site, rel);
    if (!full.startsWith(path.resolve(site) + path.sep)) { res.writeHead(404); res.end("Not found"); return; }
    if (fs.existsSync(full) && fs.statSync(full).isDirectory()) { if (!url.pathname.endsWith("/")) { res.writeHead(301, { Location: url.pathname + "/" }); res.end(); return; } full = path.join(full, "index.html"); }
    if (!fs.existsSync(full)) { res.writeHead(404); res.end("Not found"); return; }
    res.writeHead(200, { "Content-Type": TYPES[path.extname(full)] || "application/octet-stream", "Cache-Control": "no-cache" });
    res.end(fs.readFileSync(full));
  }

  return {
    S, lan,
    listen: () => new Promise(r => server.listen(port, "0.0.0.0", () => { log(`[mock-mod] listening on http://127.0.0.1:${port}/ ${lan.join(" ")} (recording: ${rec})`); if (autoplay) play(); r(); })),
    close: () => new Promise(r => { clearTimeout(S.timer); for (const s of S.subs) try { s.end(); } catch (e) {} server.closeAllConnections?.(); server.close(() => r()); }),
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const m = createMock({ port: +arg("port", 47821), rec: arg("rec", "solo-warrior"), speed: +arg("speed", 1), site: path.resolve(arg("site", path.resolve(here, "../.."))) });
  m.listen();
}
