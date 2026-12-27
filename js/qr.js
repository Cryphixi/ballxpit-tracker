/* QR code encoder for the phone address on the Log tab. Byte mode, error correction level M,
   versions 1 to 10 (up to 213 bytes; addresses need about 40). No libraries; follows ISO/IEC 18004.
   window.QR.matrix(text) -> { size, get(x,y) }   window.QR.svg(text) -> SVG markup (currentColor). */
(function(root){
  "use strict";
  // [error correction codewords per block, [blocks, data codewords] ...] for level M
  const EC_M = [null,
    [10, [[1,16]]], [16, [[1,28]]], [26, [[1,44]]], [18, [[2,32]]], [24, [[2,43]]],
    [16, [[4,27]]], [18, [[4,31]]], [22, [[2,38],[2,39]]], [22, [[3,36],[2,37]]], [26, [[4,43],[1,44]]]];
  const ALIGN = [null, [], [6,18], [6,22], [6,26], [6,30], [6,34], [6,22,38], [6,24,42], [6,26,46], [6,28,50]];

  // GF(256) with polynomial 0x11D
  const EXP = new Array(512), LOG = new Array(256);
  for(let i = 0, x = 1; i < 255; i++){ EXP[i] = x; LOG[x] = i; x <<= 1; if(x & 256) x ^= 0x11D; }
  for(let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  const mul = (a, b) => (a && b) ? EXP[LOG[a] + LOG[b]] : 0;

  function rsGenerator(deg){
    let g = [1];
    for(let i = 0; i < deg; i++){
      const n = new Array(g.length + 1).fill(0);
      for(let j = 0; j < g.length; j++){ n[j] ^= g[j]; n[j+1] ^= mul(g[j], EXP[i]); }
      g = n;
    }
    return g; // g[0] = 1 (highest power first)
  }
  function rsRemainder(data, deg){
    const g = rsGenerator(deg), r = new Array(deg).fill(0);
    for(const b of data){
      const f = b ^ r[0];
      r.shift(); r.push(0);
      for(let i = 0; i < deg; i++) r[i] ^= mul(g[i+1], f);
    }
    return r;
  }

  const utf8 = s => Array.from(new TextEncoder().encode(s));
  const capacity = v => EC_M[v][1].reduce((a, [n, k]) => a + n * k, 0);

  function codewords(bytes){
    let v = 1;
    for(; v <= 10; v++){ const cc = v < 10 ? 8 : 16; if(4 + cc + bytes.length * 8 <= capacity(v) * 8) break; }
    if(v > 10) throw new Error("Text too long for this QR encoder");
    const cap = capacity(v) * 8, bits = [];
    const put = (val, n) => { for(let i = n - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    put(4, 4); put(bytes.length, v < 10 ? 8 : 16); bytes.forEach(b => put(b, 8));
    put(0, Math.min(4, cap - bits.length));
    while(bits.length % 8) bits.push(0);
    const data = [];
    for(let i = 0; i < bits.length; i += 8) data.push(bits.slice(i, i + 8).reduce((a, b) => (a << 1) | b, 0));
    for(let pad = 0xEC; data.length < capacity(v); pad ^= 0xEC ^ 0x11) data.push(pad);
    // split into blocks, add error correction, interleave
    const [ec, groups] = EC_M[v], blocks = [];
    let k = 0;
    groups.forEach(([n, len]) => { for(let i = 0; i < n; i++){ const d = data.slice(k, k + len); k += len; blocks.push({ d, e: rsRemainder(d, ec) }); } });
    const out = [], maxD = Math.max(...blocks.map(b => b.d.length));
    for(let i = 0; i < maxD; i++) blocks.forEach(b => { if(i < b.d.length) out.push(b.d[i]); });
    for(let i = 0; i < ec; i++) blocks.forEach(b => out.push(b.e[i]));
    return { v, data, out };
  }

  function bch(val, poly, polyBits){ let r = val << (polyBits - 1); for(let i = 31; i >= polyBits - 1; i--) if((r >>> i) & 1) r ^= poly << (i - polyBits + 1); return (val << (polyBits - 1)) | r; }
  const formatBits = mask => bch((0 << 3) | mask, 0x537, 11) ^ 0x5412;   // level M = 00
  const versionBits = v => bch(v, 0x1F25, 13);

  const MASKS = [
    (x, y) => (x + y) % 2 === 0, (x, y) => y % 2 === 0, (x, y) => x % 3 === 0, (x, y) => (x + y) % 3 === 0,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0, (x, y) => (x * y) % 2 + (x * y) % 3 === 0,
    (x, y) => ((x * y) % 2 + (x * y) % 3) % 2 === 0, (x, y) => ((x + y) % 2 + (x * y) % 3) % 2 === 0];

  function build(text, forceMask){
    const { v, out } = codewords(utf8(text));
    const size = v * 4 + 17;
    const m = [], fn = [];
    for(let i = 0; i < size; i++){ m.push(new Array(size).fill(false)); fn.push(new Array(size).fill(false)); }
    const set = (x, y, dark) => { m[y][x] = dark; fn[y][x] = true; };

    for(let i = 0; i < size; i++){ set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }      // timing
    [[3,3],[size-4,3],[3,size-4]].forEach(([cx, cy]) => {                               // finders + separators
      for(let dy = -4; dy <= 4; dy++) for(let dx = -4; dx <= 4; dx++){
        const x = cx + dx, y = cy + dy; if(x < 0 || y < 0 || x >= size || y >= size) continue;
        const d = Math.max(Math.abs(dx), Math.abs(dy)); set(x, y, d !== 2 && d !== 4);
      }
    });
    const al = ALIGN[v];                                                                 // alignment
    al.forEach((ay, i) => al.forEach((ax, j) => {
      if((i === 0 && j === 0) || (i === 0 && j === al.length - 1) || (i === al.length - 1 && j === 0)) return;
      for(let dy = -2; dy <= 2; dy++) for(let dx = -2; dx <= 2; dx++) set(ax + dx, ay + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
    const drawFormat = mask => {
      const f = formatBits(mask), bit = i => ((f >>> i) & 1) === 1;
      for(let i = 0; i <= 5; i++) set(8, i, bit(i));
      set(8, 7, bit(6)); set(8, 8, bit(7)); set(7, 8, bit(8));
      for(let i = 9; i < 15; i++) set(14 - i, 8, bit(i));
      for(let i = 0; i < 8; i++) set(size - 1 - i, 8, bit(i));
      for(let i = 8; i < 15; i++) set(8, size - 15 + i, bit(i));
      set(8, size - 8, true);                                                            // dark module
    };
    drawFormat(0);
    if(v >= 7){
      const vb = versionBits(v);
      for(let i = 0; i < 18; i++){ const b = ((vb >>> i) & 1) === 1, a = size - 11 + (i % 3), c = Math.floor(i / 3); set(a, c, b); set(c, a, b); }
    }
    // data, zigzag from the bottom right, two columns at a time, skipping the timing column
    let bi = 0;
    for(let right = size - 1; right >= 1; right -= 2){
      if(right === 6) right = 5;
      for(let vert = 0; vert < size; vert++){
        for(let j = 0; j < 2; j++){
          const x = right - j, up = ((right + 1) & 2) === 0, y = up ? size - 1 - vert : vert;
          if(fn[y][x]) continue;
          if(bi < out.length * 8) m[y][x] = ((out[bi >>> 3] >>> (7 - (bi & 7))) & 1) === 1;
          bi++;
        }
      }
    }
    const applyMask = k => { for(let y = 0; y < size; y++) for(let x = 0; x < size; x++) if(!fn[y][x] && MASKS[k](x, y)) m[y][x] = !m[y][x]; };
    let best = forceMask;
    if(best == null){
      let low = Infinity;
      for(let k = 0; k < 8; k++){ applyMask(k); drawFormat(k); const p = penalty(m, size); if(p < low){ low = p; best = k; } applyMask(k); }
    }
    applyMask(best); drawFormat(best);
    return { size, version: v, mask: best, get: (x, y) => m[y][x], rows: m };
  }

  function penalty(m, n){
    let p = 0;
    for(let pass = 0; pass < 2; pass++){
      for(let a = 0; a < n; a++){
        let run = 1, line = [];
        for(let b = 0; b < n; b++){
          const c = pass ? m[b][a] : m[a][b]; line.push(c ? 1 : 0);
          if(b > 0 && c === (pass ? m[b-1][a] : m[a][b-1])){ run++; if(run === 5) p += 3; else if(run > 5) p++; } else run = 1;
        }
        const s = line.join("");
        for(const pat of ["10111010000", "00001011101"]) for(let i = s.indexOf(pat); i >= 0; i = s.indexOf(pat, i + 1)) p += 40;
      }
    }
    for(let y = 0; y < n - 1; y++) for(let x = 0; x < n - 1; x++){ const c = m[y][x]; if(c === m[y][x+1] && c === m[y+1][x] && c === m[y+1][x+1]) p += 3; }
    let dark = 0; m.forEach(r => r.forEach(c => { if(c) dark++; }));
    p += Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
    return p;
  }

  function svg(text, label){
    const q = build(text), quiet = 4, n = q.size + quiet * 2;
    let d = "";
    for(let y = 0; y < q.size; y++) for(let x = 0; x < q.size; x++) if(q.get(x, y)) d += `M${x + quiet} ${y + quiet}h1v1h-1z`;
    return `<svg class="qr" viewBox="0 0 ${n} ${n}" role="img" aria-label="${(label || "QR code").replace(/"/g, "&quot;")}" shape-rendering="crispEdges"><rect width="${n}" height="${n}" class="qr-bg"/><path d="${d}" class="qr-fg"/></svg>`;
  }

  const api = { matrix: build, svg, _rsRemainder: rsRemainder, _codewords: t => codewords(utf8(t)), _formatBits: formatBits };
  if(typeof module !== "undefined" && module.exports) module.exports = api;
  root.QR = api;
})(typeof window !== "undefined" ? window : globalThis);
