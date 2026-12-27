/* Service worker: caches the app shell, game data and every sprite for offline use.
   Shell and data: network first, fall back to cache (so updates arrive when online).
   Sprites: cache first (they never change). Bump VERSION when shell files change.
   Other projects share this origin (github.io), so only caches named bxp-* are ever removed. */
const VERSION = "bxp-v7";
const SHELL = [
  "./", "./index.html", "./app.css", "./manifest.json",
  "./coach.js", "./js/rules.js", "./js/planner.js", "./js/core.js", "./js/qr.js", "./js/mod.js", "./js/view-run.js", "./js/view-plan.js",
  "./js/view-reactor.js", "./js/view-codex.js", "./js/view-team.js", "./js/view-log.js", "./js/boot.js",
  "./fonts/Jacquard12-Regular.ttf", "./fonts/PixelifySans.ttf",
  "./icons/icon-192.png", "./icons/icon-512.png", "./icons/maskable-512.png", "./icons/apple-touch-icon.png",
  "./design-system/tokens.css", "./data/game-data.js", "./data/ballbylon.js"
];
// Read the sprite names from the game data itself so the list never drifts.
// importScripts must run while the worker script is first evaluated.
let SPRITES = [];
try { self.window = self; importScripts("./data/game-data.js", "./data/ballbylon.js"); SPRITES = spriteList(); } catch(e){}
function spriteList(){
  try {
    const D = self.GAME_DATA;
    const slug = n => String(n).toLowerCase().replace(/'/g,"").replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");
    const out = [];
    [...D.baseBalls, ...D.evolvedBalls].forEach(x => out.push(`./img/balls/${slug(x.name)}.png`));
    [...D.basePassives, ...D.evolvedPassives].forEach(x => out.push(`./img/passives/${slug(x.name)}.png`));
    D.characters.forEach(x => out.push(`./img/characters/${slug(x.name)}.png`));
    return [...new Set(out)];
  } catch(e){ return []; }
}
self.addEventListener("install", ev => {
  ev.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await Promise.all(SHELL.map(u => c.add(u).catch(() => {})));
    // sprites: best effort, some names have no sprite yet
    await Promise.all(SPRITES.map(u => c.add(u).catch(() => {})));
    await self.skipWaiting();
  })());
});
self.addEventListener("activate", ev => {
  ev.waitUntil((async () => {
    for(const k of await caches.keys()) if(k.startsWith("bxp-") && k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});
self.addEventListener("fetch", ev => {
  const req = ev.request;
  if(req.method !== "GET") return;
  const url = new URL(req.url);
  if(url.origin !== location.origin) return; // never touch the mod's local server or other sites
  if(url.pathname.includes("/img/")){
    ev.respondWith(caches.match(req).then(hit => hit || fetch(req).then(res => { if(res.ok){ const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); } return res; })));
    return;
  }
  ev.respondWith(fetch(req).then(res => {
    if(res.ok){ const copy = res.clone(); caches.open(VERSION).then(c => c.put(req, copy)); }
    return res;
  }).catch(() => caches.match(req, { ignoreSearch:true }).then(hit => hit || caches.match("./index.html"))));
});
