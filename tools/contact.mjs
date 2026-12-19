// Builds one contact sheet per viewport size from tools/out/shots, plus an HTML gallery of the full-page shots.
import { launch } from "./browser.mjs";
import fs from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
const DIR = fileURLToPath(new URL("./out/shots/", import.meta.url));
const files = fs.readdirSync(DIR).filter(f => f.endsWith(".png") && !f.startsWith("sheet-"));
const sizes = [...new Set(files.map(f => f.match(/-(\d+x\d+)\.png$/)[1]))];
const screens = [...new Set(files.map(f => f.replace(/-\d+x\d+\.png$/, "")))];
fs.writeFileSync(DIR + "index.html", `<!doctype html><meta charset=utf-8><title>Screens</title><body style="background:#111;color:#ddd;font:14px system-ui">` +
  sizes.map(s => `<h2>${s}</h2><div style="display:flex;flex-wrap:wrap;gap:12px;align-items:flex-start">` + screens.map(n => `<figure style="margin:0"><a href="${n}-${s}.png"><img src="${n}-${s}.png" style="width:${s.startsWith("390")?180:320}px"></a><figcaption>${n}</figcaption></figure>`).join("") + `</div>`).join(""));
const browser = await launch();
for(const s of sizes){
  const [w,h] = s.split("x").map(Number);
  const cols = w < 800 ? 8 : 4, cw = w < 800 ? 300 : 460, ch = Math.round(cw * (w < 800 ? 2.6 : h/w*1.6));
  const page = await browser.newPage({ viewport:{ width: cols*(cw+10)+10, height: 800 } });
  const html = `<body style="margin:0;background:#000;color:#ccc;font:13px system-ui;display:flex;flex-wrap:wrap;gap:10px;padding:10px">` +
    screens.map(n => `<div style="width:${cw}px"><div style="height:${ch}px;overflow:hidden;border:1px solid #444"><img src="${pathToFileURL(DIR + n + "-" + s + ".png")}" style="width:${cw}px;display:block"></div><div>${n} ${s}</div></div>`).join("") + `</body>`;
  fs.writeFileSync(DIR + "_tmp.html", html);
  await page.goto(pathToFileURL(DIR + "_tmp.html").href);
  await page.waitForLoadState("load");
  await page.screenshot({ path: DIR + `sheet-${s}.png`, fullPage: true });
  await page.close();
}
fs.unlinkSync(DIR + "_tmp.html");
await browser.close();
console.log("sheets:", sizes.map(s => `sheet-${s}.png`).join(", "));
