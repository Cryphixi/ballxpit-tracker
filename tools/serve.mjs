// Tiny static server for local testing: serves the repo root. node serve.mjs [port]
import http from "node:http";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const TYPES = { ".html":"text/html; charset=utf-8", ".js":"text/javascript; charset=utf-8", ".mjs":"text/javascript", ".css":"text/css", ".json":"application/json", ".png":"image/png", ".ttf":"font/ttf", ".svg":"image/svg+xml", ".md":"text/plain; charset=utf-8" };
export function serve(port = 8765){
  const srv = http.createServer((req, res) => {
    let p = decodeURIComponent(new URL(req.url, "http://x").pathname);
    let f = path.join(ROOT, p);
    if(!f.startsWith(ROOT)){ res.writeHead(403); return res.end(); }
    if(fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, "index.html");
    fs.readFile(f, (err, buf) => {
      if(err){ res.writeHead(404); return res.end("not found"); }
      res.writeHead(200, { "Content-Type": TYPES[path.extname(f)] || "application/octet-stream", "Cache-Control":"no-store" });
      res.end(buf);
    });
  });
  return new Promise(r => srv.listen(port, "127.0.0.1", () => r(srv)));
}
if(process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])){
  const port = +process.argv[2] || 8765;
  serve(port).then(() => console.log(`Serving ${ROOT} at http://127.0.0.1:${port}/draft/`));
}
