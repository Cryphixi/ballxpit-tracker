// Renders the app icons from a real game sprite (img/balls/elemental.png), pixelated, on the --bar color.
import { launch } from "./browser.mjs";
import { serve } from "./serve.mjs";
import fs from "node:fs";
const srv = await serve(8766);
const browser = await launch();
const page = await browser.newPage();
await page.goto("http://127.0.0.1:8766/design-system/index.html");
const sizes = [["icon-192.png",192,0.78],["icon-512.png",512,0.78],["maskable-512.png",512,0.56],["apple-touch-icon.png",180,0.72]];
for(const [name, size, frac] of sizes){
  const data = await page.evaluate(async ([size, frac]) => {
    const img = new Image(); img.src = "../img/balls/elemental.png"; await img.decode();
    const c = document.createElement("canvas"); c.width = c.height = size; const g = c.getContext("2d");
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue("--bar").trim(); g.fillRect(0,0,size,size);
    g.imageSmoothingEnabled = false;
    const s = Math.floor(size*frac / img.width) * img.width || size*frac; const o = (size - s)/2;
    g.drawImage(img, o, o, s, s * img.height / img.width);
    return c.toDataURL("image/png");
  }, [size, frac]);
  fs.writeFileSync(new URL(`../draft/icons/${name}`, import.meta.url), Buffer.from(data.split(",")[1], "base64"));
  console.log("wrote", name);
}
await browser.close(); srv.close();
