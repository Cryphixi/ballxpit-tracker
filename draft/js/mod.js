/* Connection to the BallxPitTracker mod (mod/ in this repo).
   States: "off" (Not connected), "pairing", "connected".
   - On the PC: this page talks to http://127.0.0.1:PORT. Chrome may ask to allow local network access.
   - On a phone: the mod serves its own copy of this site at http://PC-IP:PORT/, so the page and the mod
     share an address and no permission is needed.
   The game wins: balls, passives, levels, hunters and stage from the mod replace what was typed.
   History is shared through the mod, so runs logged on one device show up on the others. */
(function(){
"use strict";
const A = window.APP, S = A.S, R = window.RULES, esc = A.esc;
const DEFAULT_PORT = 47821;
const DELETED_KEY = "bxp-runs-deleted-v1";
const M = A.MOD = { status:"off", info:null, error:null, live:null, lastEnd:null, unknown:[], dlcFromGame:null, sameOrigin:false, shared:null };

const set = () => S.settings.mod;
const port = () => +set().port || DEFAULT_PORT;
M.base = () => M.sameOrigin ? location.origin : `http://127.0.0.1:${port()}`;

async function call(path, { method = "GET", body = null, auth = true, timeout = 5000 } = {}){
  const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout);
  const headers = {};
  if(auth && set().token) headers.Authorization = "Bearer " + set().token;
  if(body != null) headers["Content-Type"] = "application/json";
  const opts = { method, headers, body: body != null ? JSON.stringify(body) : undefined, signal: ctl.signal, cache:"no-store" };
  if(!M.sameOrigin) opts.targetAddressSpace = "loopback";      // Chrome's local network access
  try {
    const r = await fetch(M.base() + path, opts);
    let j = null; try { j = await r.json(); } catch(e){}
    return { ok: r.ok, status: r.status, json: j };
  } catch(e){ return { ok:false, status:0, json:null, error:e }; }
  finally { clearTimeout(t); }
}
M.call = call;

/* repaint without wiping what someone is typing */
function touch(){
  A.renderPills();
  const r = A.route, el = document.activeElement, typing = el && /INPUT|TEXTAREA|SELECT/.test(el.tagName);
  if(r.name === "log" && r.args[0] === "run" && A.logDraft && A.logDraft.step !== "source") return;   // Check and Saved steps: never re-render under the player
  if(typing) return;
  if(["run","reactor","log","team"].includes(r.name)) A.refresh();
}
function setStatus(s, err){
  M.status = s; M.error = err || null;
  // the mod panel's own fields (code, port) must not hold back the panel's change of state
  const el = document.activeElement; if(el && /^mod-/.test(el.id)) el.blur();
  touch();
  if(s === "pairing"){ const c = document.getElementById("mod-code"); if(c) c.focus(); }
}

/* ---------------------------------------------------------------- start */
M.init = async () => {
  // served by the mod itself (the phone copy)? Then the mod is this page's own address.
  // Only asked where that's possible: a network address, or this PC at the mod's port.
  const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  if(location.protocol === "http:" && (!local || location.port === String(port()))){
    const r = await fetch("/status", { cache:"no-store" }).then(x => x.ok ? x.json() : null).catch(() => null);
    if(r && r.app === "ballxpit-tracker-mod") M.sameOrigin = true;
  }
  if(set().token) M.connect();
  else touch();
  document.addEventListener("visibilitychange", () => { if(document.visibilityState === "visible" && set().token && M.status !== "connected") M.connect(); });
};

/* ---------------------------------------------------------------- pairing */
M.find = async () => {
  M.error = null;
  const st = await call("/status", { auth:false });
  if(!st.ok || !st.json || st.json.app !== "ballxpit-tracker-mod"){
    setStatus("off", M.sameOrigin ? "The mod didn't answer. Is the game still running?"
      : `No mod answered at 127.0.0.1:${port()}. Start the game with the mod installed, then try again. If your browser asked about devices on your network, allow it.`);
    return;
  }
  const p = await call("/pair/start", { method:"POST", auth:false });
  if(!p.ok){ setStatus("off", "The mod refused to start pairing. Try again."); return; }
  M.info = st.json; setStatus("pairing");
  setTimeout(() => { const i = A.$("#mod-code"); if(i) i.focus(); }, 0);
};

M.pair = async (code) => {
  const device = /Mobi|Android|iPhone|iPad/.test(navigator.userAgent) ? "Phone browser" : "PC browser";
  const r = await call("/pair", { method:"POST", body:{ code, device }, auth:false });
  if(!r.ok || !r.json || !r.json.token){
    const e = r.json && r.json.error;
    const msg = e === "wrong-code" ? "That code doesn't match the one in the game. Check it and try again."
      : e === "too-many" || e === "no-code" ? "That code has expired. Press Find the mod for a new one."
      : "Pairing failed. Is the game still running?";
    setStatus(e === "wrong-code" ? "pairing" : "off", msg); return false;
  }
  Object.assign(set(), { paired:true, token:r.json.token, port:port(), host: M.sameOrigin ? location.host : "127.0.0.1" });
  A.saveSettings();
  await M.connect();
  return true;
};

M.cancel = () => setStatus("off");

M.disconnect = async () => {
  if(set().token) await call("/unpair", { method:"POST" });
  close();
  Object.assign(set(), { paired:false, token:null });
  A.saveSettings(); M.info = null; M.live = null; M.shared = null;
  setStatus("off");
};

/* ---------------------------------------------------------------- connected */
let es = null, retry = null;
function close(){ if(es){ es.close(); es = null; } clearTimeout(retry); }

M.connect = async () => {
  close();
  const st = await call("/status");
  if(!st.ok || !st.json){ setStatus("off", "The mod isn't answering. This page reconnects when the game is running."); retry = setTimeout(M.connect, 15000); return; }
  if(!st.json.authorized){
    Object.assign(set(), { paired:false, token:null }); A.saveSettings();
    setStatus("off", "The mod no longer knows this browser. Pair again."); return;
  }
  M.info = st.json;
  applyDlc(st.json.dlc);
  es = new EventSource(M.base() + "/events?token=" + encodeURIComponent(set().token));
  es.addEventListener("run", ev => { try { applyRun(JSON.parse(ev.data)); } catch(e){ console.warn("[mod] run update failed:", e && e.message); } });
  es.addEventListener("end", ev => { try { applyEnd(JSON.parse(ev.data), true); } catch(e){ console.warn("[mod] end of run failed:", e && e.message); } });
  // each time the stream opens (first time or after a drop), catch up on a run that ended meanwhile
  // and, after a drop, on runs saved or deleted here while the mod was away
  es.onopen = () => { if(M.status !== "connected"){ setStatus("connected"); M.syncHistory(); } catchUp(); };
  es.onerror = () => {
    if(!es) return;
    if(es.readyState === EventSource.CLOSED){ setStatus("off", "Lost the mod. Trying again."); retry = setTimeout(M.connect, 10000); }
    else if(M.status === "connected") setStatus("off", "Lost the mod. Trying again.");
  };
  setStatus("connected");
  M.syncHistory();
};
async function catchUp(){
  const last = await call("/runs/last");
  if(last.ok && last.json && last.json.runId && !(M.lastEnd && M.lastEnd.modRunId === last.json.runId)) applyEnd(last.json, !!M.lastEnd);
}

function applyDlc(d){
  if(!d || typeof d.owned !== "boolean") return;
  M.dlcFromGame = d.owned;
  if(S.settings.dlc !== d.owned){ S.settings.dlc = d.owned; A.saveSettings(); }
}

/* the run being played: the game wins */
function applyRun(snap){
  M.live = snap;
  if(!snap || !snap.inRun){ touch(); return; }
  const m = R.fromModRun(snap);
  M.unknown = m.unknown;
  if(!S.run || S.run.modRunId !== snap.runId){
    const key = a => (a || []).slice().sort().join("|");
    const adopt = S.run && !S.run.modRunId && key(S.run.chars) === key(m.chars);
    if(!adopt) A.newRun(m.chars, null);          // a run planned here with the same team is adopted, keeping its goals
    S.run.modRunId = snap.runId;
  }
  const before = new Set(S.run.balls.map(b => b.n).concat(S.run.pas.map(p => p.n)));
  Object.assign(S.run, R.mergeModState(S.run, { balls:m.balls, pas:m.pas, chars:m.chars, stage:m.stage }));
  S.run.offered = m.offered;
  // evolutions and fusions the game made since the last update count as "made" this run
  const evolved = n => { const it = A.ITEMS[n]; return !!it && (it.kind === "evo" || it.kind === "epas"); };
  m.balls.concat(m.pas).forEach(x => {
    if(before.has(x.n) || !(x.fused || evolved(x.n)) || S.run.made.includes(x.n)) return;
    S.run.made.push(x.n); S.run.goals = S.run.goals.filter(g => g !== x.n); S.run.pgoals = S.run.pgoals.filter(g => g !== x.n);
  });
  A.save(A.KEYS.run, S.run);
  touch();
}

/* end of a run: ready for the Check step */
function applyEnd(e, notify){
  if(!e || !e.runId) return;
  const entry = R.fromModEnd(e);
  if(S.run && S.run.modRunId === e.runId){ entry.id = S.run.id; entry.made = S.run.made.slice(); }
  M.lastEnd = entry;
  if(notify) A.toast("Run finished. Check it on the Log tab.");
  touch();
}
M.lastRunEntry = () => M.lastEnd ? JSON.parse(JSON.stringify(M.lastEnd)) : null;

/* ---------------------------------------------------------------- shared history */
let syncing = false, again = false, fails = 0, later = null;
M.deleted = () => { const d = A.load(DELETED_KEY, []); return Array.isArray(d) ? d.map(String) : []; };
M.noteDeleted = id => { const d = M.deleted(); if(!d.includes(String(id))) d.push(String(id)); A.save(DELETED_KEY, d.slice(-2000)); M.syncHistory(); };
M.syncHistory = async () => {
  if(M.status !== "connected") return;
  if(syncing){ again = true; return; }
  syncing = true; clearTimeout(later);
  try {
    const local = () => JSON.stringify([S.runs, M.deleted()]), sent = local();
    const r = await call("/history", { method:"POST", body:{ runs:S.runs, deleted:M.deleted() }, timeout:10000 });
    if(!r.ok || !r.json || !Array.isArray(r.json.runs)){
      // no answer: try again after 3 s, 6 s, 12 s, up to a minute. A refusal (4xx) would only be refused again.
      if(!(r.status >= 400 && r.status < 500)) later = setTimeout(M.syncHistory, Math.min(60000, 3000 * 2 ** fails++));
      return;
    }
    fails = 0;
    // a run was saved, edited or deleted while waiting: this answer doesn't know about it, so sync again instead of applying it
    if(local() !== sent){ again = true; return; }
    const gone = new Set((r.json.deleted || []).map(String));
    const have = new Set(S.runs.map(x => String(x.id)));
    const merged = r.json.runs.filter(x => x && !gone.has(String(x.id)));
    const fresh = merged.filter(x => !have.has(String(x.id)));
    const end = x => { const v = x.endedAt || x.end || x.start; return typeof v === "number" ? v : Date.parse(v) || 0; };
    merged.sort((a, b) => end(b) - end(a));
    M.shared = merged.length;
    A.save(DELETED_KEY, [...gone].slice(-2000));
    if(JSON.stringify(merged) !== JSON.stringify(S.runs)){
      S.runs = merged; A.save(A.KEYS.runs, S.runs);
      fresh.forEach(x => { if(Array.isArray(x.balls)) A.learnFrom(x); });     // runs logged on another device teach the coach here too
    }
    touch();
  } finally { syncing = false; if(again){ again = false; M.syncHistory(); } }
};

/* ---------------------------------------------------------------- Log tab panel */
M.panelHTML = () => {
  const err = M.error ? `<div class="note warn" role="alert">${esc(M.error)}</div>` : "";
  if(M.status === "pairing") return `
    <p class="small">Look at the top right of the game. Type the 6-digit code shown there. It lasts 2 minutes.</p>${err}
    <label class="field">Code from the game<input class="input" id="mod-code" inputmode="numeric" autocomplete="one-time-code" maxlength="7" placeholder="123 456"></label>
    <div class="btn-row"><button class="btn quiet" type="button" data-act="mod-cancel">Cancel</button><button class="btn primary" type="button" data-act="mod-pair">Pair</button></div>`;
  if(M.status === "connected"){
    const i = M.info || {}, live = M.live, lr = live && live.inRun ? R.fromModRun(live) : null;
    const run = lr ? `${esc(lr.chars.join(" + "))}${lr.stage ? `, ${esc(lr.stage)}` : ""}, level ${esc(live.level ?? "?")}` : "No run right now. Start one in the game.";
    const d = i.dlc || {};
    const dlc = typeof d.owned === "boolean" ? `Risen Ballbylon: ${d.owned ? "owned" : "not owned"} (from Steam). The switch below follows it.`
      : `Steam didn't say whether you own Risen Ballbylon${d.note ? ` (${esc(d.note)})` : ""}. Your switch below decides.`;
    const phone = M.sameOrigin ? `<p class="small">You're on the mod's own copy of the tracker. Keep the game running on your PC.</p>`
      : (i.lan && i.lan.length) ? `<h3>On your phone</h3>
        <div class="card qr-card">${window.QR ? window.QR.svg(i.lan[0] + "draft/", "QR code for " + i.lan[0] + "draft/") : ""}
          <span class="info"><span class="nm">${esc(i.lan[0])}draft/</span><span class="sub">Scan or type this on your phone, on the same Wi-Fi as this PC, then pair the phone with its own code. Windows may ask once to let the game through the firewall.</span></span></div>`
      : `<p class="small">The mod listens on this PC only. To use a phone, set AllowLan = true in the mod's config file.</p>`;
    return `${err}
      <div class="note ok"><b>Connected to the mod${i.version ? ` ${esc(i.version)}` : ""}.</b> Balls, passives, levels, offers and end-of-run stats come from the game. If they differ from what you typed, the game wins.</div>
      <p class="small"><b>Run:</b> ${run}</p>
      <p class="small">${dlc}</p>
      ${M.unknown.length ? `<div class="note gold">The game sent names the tracker doesn't know yet: ${esc(M.unknown.join(", "))}. They show as the game wrote them.</div>` : ""}
      <p class="small">History is shared through the mod${M.shared != null ? `: ${M.shared} run${M.shared === 1 ? "" : "s"}` : ""}. Runs you log on any paired device show up here too.</p>
      ${phone}
      <div class="btn-row"><button class="btn" type="button" data-act="mod-disconnect">Disconnect this browser</button></div>`;
  }
  return `
    <p class="small">With the mod, you never type stats or take photos. It reads the game on your PC and sends the run here. It never changes the game or your saves.</p>
    <ol class="steps small">
      <li>Install BallxPitTracker in the game's BepInEx plugins folder. <a class="linkbtn" href="https://github.com/Cryphixi/ballxpit-tracker/tree/ui-overhaul-draft/mod" target="_blank" rel="noopener">How to install</a></li>
      <li>Start the game.</li>
      <li>Press Find the mod. A code appears in the top right of the game. Type it here.</li>
    </ol>${err}
    <label class="field">Port<input class="input" id="mod-port" inputmode="numeric" value="${port()}" maxlength="5" aria-describedby="mod-port-help"></label>
    <p class="small" id="mod-port-help">Only change the port if you changed it in the mod's config.</p>
    <div class="btn-row"><button class="btn primary" type="button" data-act="mod-find">Find the mod</button></div>
    <p class="small">Pairing from this page works in a browser on the same PC as the game. On a phone, open the address the mod shows instead (press F9 in the game; same Wi-Fi) and pair there.</p>`;
};

A.ACT["mod-find"] = () => {
  const p = A.$("#mod-port"); if(p){ const v = parseInt(p.value, 10); if(v > 0 && v < 65536){ set().port = v; A.saveSettings(); } }
  M.find();
};
A.ACT["mod-pair"] = () => { const i = A.$("#mod-code"); const code = i ? i.value.replace(/\D/g, "") : ""; if(code.length !== 6){ A.toast("The code has 6 digits"); return; } M.pair(code); };
A.ACT["mod-cancel"] = () => M.cancel();
A.ACT["mod-disconnect"] = () => M.disconnect();
document.addEventListener("keydown", e => { if(e.key === "Enter" && e.target && e.target.id === "mod-code"){ e.preventDefault(); A.ACT["mod-pair"](); } });
})();
