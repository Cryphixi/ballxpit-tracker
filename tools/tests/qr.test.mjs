/* QR encoder (draft/js/qr.js) checked two ways:
   1. Reed-Solomon against the worked example in ISO/IEC 18004 (version 1-M, "01234567").
   2. An independent reader written here from the standard: it finds the format bits, unmasks, reads
      the zigzag, checks every block's error correction syndromes are zero, and decodes the bytes. */
import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
const QR = require("../../draft/js/qr.js");

test("Reed-Solomon matches the ISO 18004 worked example", () => {
  const data = [0x10,0x20,0x0C,0x56,0x61,0x80,0xEC,0x11,0xEC,0x11,0xEC,0x11,0xEC,0x11,0xEC,0x11];
  assert.deepEqual(QR._rsRemainder(data, 10), [0xA5,0x24,0xD4,0xC1,0xED,0x36,0xC7,0x87,0x2C,0x55]);
});

test("format bits for level M match the standard's table", () => {
  // ISO 18004 Table C.1: level M, masks 0..7
  const table = [0x5412, 0x5125, 0x5E7C, 0x5B4B, 0x45F9, 0x40CE, 0x4F97, 0x4AA0];
  table.forEach((v, mask) => assert.equal(QR._formatBits(mask), v, `mask ${mask}`));
});

// ---------------------------------------------------------------- independent reader
const EXP = [], LOG = [];
for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x = (x << 1) ^ (x & 128 ? 0x11D : 0); }
const gmul = (a, b) => (a && b) ? EXP[(LOG[a] + LOG[b]) % 255] : 0;
const BLOCKS = { 1:[10,[16]], 2:[16,[28]], 3:[26,[44]], 4:[18,[32,32]], 5:[24,[43,43]], 6:[16,[27,27,27,27]], 7:[18,[31,31,31,31]], 8:[22,[38,38,39,39]], 9:[22,[36,36,36,37,37]], 10:[26,[43,43,43,43,44]] };
const ALIGN = { 1:[], 2:[6,18], 3:[6,22], 4:[6,26], 5:[6,30], 6:[6,34], 7:[6,22,38], 8:[6,24,42], 9:[6,26,46], 10:[6,28,50] };

function read(q) {
  const n = q.size, v = (n - 17) / 4, at = (x, y) => q.get(x, y) ? 1 : 0;
  // format: 15 bits around the top-left finder, bit 14 first in reading order (ISO 7.9)
  const coords = [[8,0],[8,1],[8,2],[8,3],[8,4],[8,5],[8,7],[8,8],[7,8],[5,8],[4,8],[3,8],[2,8],[1,8],[0,8]];
  let raw = 0; coords.forEach(([x, y], i) => { raw |= at(x, y) << i; });
  let fmt = null;
  for (let d = 0; d < 32; d++) {           // brute force the 32 legal format words
    let r = d << 10; for (let i = 14; i >= 10; i--) if (r >> i & 1) r ^= 0x537 << (i - 10);
    if ((((d << 10) | r) ^ 0x5412) === raw) fmt = d;
  }
  assert.notEqual(fmt, null, "format bits are a legal codeword");
  assert.equal(fmt >> 3, 0, "error correction level M");
  const mask = fmt & 7;
  // which modules are function patterns
  const isFn = (x, y) => {
    if ((x < 9 && y < 9) || (x >= n - 8 && y < 9) || (x < 9 && y >= n - 8)) return true;
    if (x === 6 || y === 6) return true;
    if (v >= 7 && ((x >= n - 11 && y < 6) || (y >= n - 11 && x < 6))) return true;
    const al = ALIGN[v];
    for (const ay of al) for (const ax of al) {
      if ((ax === 6 && ay === 6) || (ax === 6 && ay === al[al.length - 1]) || (ay === 6 && ax === al[al.length - 1])) continue;
      if (Math.abs(x - ax) <= 2 && Math.abs(y - ay) <= 2) return true;
    }
    return false;
  };
  const maskFn = [(i,j)=>(i+j)%2===0,(i)=>i%2===0,(i,j)=>j%3===0,(i,j)=>(i+j)%3===0,(i,j)=>(Math.floor(i/2)+Math.floor(j/3))%2===0,(i,j)=>(i*j)%2+(i*j)%3===0,(i,j)=>((i*j)%2+(i*j)%3)%2===0,(i,j)=>((i*j)%3+(i+j)%2)%2===0][mask]; // i = row, j = column (the standard's notation)
  const bits = [];
  let col = n - 1, upward = true;
  while (col > 0) {
    if (col === 6) col--;
    for (let k = 0; k < n; k++) {
      const y = upward ? n - 1 - k : k;
      for (const x of [col, col - 1]) if (!isFn(x, y)) bits.push(at(x, y) ^ (maskFn(y, x) ? 1 : 0));
    }
    upward = !upward; col -= 2;
  }
  const bytes = []; for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8).join(""), 2));
  // de-interleave
  const [ec, lens] = BLOCKS[v], blocks = lens.map(() => []);
  let k = 0;
  for (let i = 0; i < Math.max(...lens); i++) lens.forEach((L, b) => { if (i < L) blocks[b].push(bytes[k++]); });
  const eccs = lens.map(() => []);
  for (let i = 0; i < ec; i++) lens.forEach((L, b) => eccs[b].push(bytes[k++]));
  // every block must have zero syndromes
  blocks.forEach((d, b) => {
    const cw = d.concat(eccs[b]);
    for (let s = 0; s < ec; s++) {
      let acc = 0; const a = EXP[s];
      for (const c of cw) acc = gmul(acc, a) ^ c;
      assert.equal(acc, 0, `block ${b} syndrome ${s}`);
    }
  });
  const data = blocks.flat();
  const dbits = data.map(b => b.toString(2).padStart(8, "0")).join("");
  assert.equal(dbits.slice(0, 4), "0100", "byte mode");
  const cc = v < 10 ? 8 : 16, len = parseInt(dbits.slice(4, 4 + cc), 2), out = [];
  for (let i = 0; i < len; i++) out.push(parseInt(dbits.slice(4 + cc + i * 8, 12 + cc + i * 8), 2));
  return { text: new TextDecoder().decode(new Uint8Array(out)), version: v, mask };
}

test("phone addresses decode back exactly, every mask and several versions", () => {
  const texts = ["http://192.168.1.20:47821/draft/", "http://10.0.0.5:47821/", "http://172.16.254.199:47821/draft/#run",
    "x".repeat(60), "http://192.168.100.200:47821/draft/" + "a".repeat(100), "y".repeat(180)];
  const seen = new Set();
  for (const t of texts) {
    for (let mask = 0; mask < 8; mask++) {
      const q = QR.matrix(t, mask);
      const r = read(q);
      assert.equal(r.text, t); assert.equal(r.mask, mask);
      seen.add(r.version);
    }
    const auto = QR.matrix(t); assert.equal(read(auto).text, t);
  }
  assert.ok([...seen].some(v => v >= 7), "a version with version-info blocks was covered");
  assert.ok(seen.size >= 4, `versions covered: ${[...seen]}`);
});

test("svg uses classes, not colours", () => {
  const s = QR.svg("http://192.168.1.20:47821/draft/", "Phone address");
  assert.match(s, /class="qr-fg"/); assert.doesNotMatch(s, /#[0-9a-f]{3,6}\b/i);
});
