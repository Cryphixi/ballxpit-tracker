/* Boot: font, first render, router, service worker. */
(function(){
"use strict";
const A = window.APP;
A.applyFont();
A._navByUser = false;
window.addEventListener("hashchange", () => { A.closeSheet(); A.render(); });
A.render();
if(A.MOD && A.MOD.init) A.MOD.init();
A.wake();
// Offline support. Only on secure origins (GitHub Pages, localhost); the mod's LAN copy runs without it.
if("serviceWorker" in navigator && window.isSecureContext && !/[?&]nosw\b/.test(location.search)){
  window.addEventListener("load", () => { navigator.serviceWorker.register("sw.js").catch(() => {}); });
}
})();
