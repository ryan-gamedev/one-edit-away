// A small indexed-colour PNG encoder for the link previews. They are nearly all flat colour, so the compressor only looks for
// two kinds of repetition (the pixel to the left, the row above), which is about three times faster than general zlib.

const CRC = new Uint32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(data.length + 12),
    view = new DataView(out.buffer);
  view.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  let crc = ~0;
  for (let i = 4; i < data.length + 8; i++) crc = (CRC[(crc ^ (out[i] ?? 0)) & 255] ?? 0) ^ (crc >>> 8);
  view.setUint32(data.length + 8, ~crc);
  return out;
}

// zlib stream, fixed Huffman codes, matches only at distance 1 (run) and distance `stride` (row above).
const LBASE = [
  3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258,
];
const LEXTRA = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
const DBASE = [
  1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145,
  8193, 12289, 16385, 24577,
];
const rev = (v: number, n: number) => {
  let r = 0;
  for (let i = 0; i < n; i++) r = (r << 1) | ((v >> i) & 1);
  return r;
};
const lit = new Uint16Array(288),
  litN = new Uint8Array(288);
for (let s = 0; s < 288; s++) {
  const [c = 0, n = 0] =
    s < 144 ? [0x30 + s, 8] : s < 256 ? [0x190 + s - 144, 9] : s < 280 ? [s - 256, 7] : [0xc0 + s - 280, 8];
  lit[s] = rev(c, n);
  litN[s] = n;
}
const lenSym = new Uint8Array(259);
for (let i = 0; i < 29; i++) for (let l = LBASE[i] ?? 0; l < (LBASE[i + 1] ?? 259); l++) lenSym[l] = i;
function deflate(d: Uint8Array, stride: number) {
  const out = new Uint8Array(d.length + (d.length >> 2) + 64);
  let o = 2,
    acc = 0,
    nb = 0;
  out[0] = 0x78;
  out[1] = 1;
  const put = (v: number, n: number) => {
    acc |= v << nb;
    nb += n;
    while (nb >= 8) {
      out[o++] = acc & 255;
      acc >>>= 8;
      nb -= 8;
    }
  };
  put(3, 3);
  let di = 0;
  while ((DBASE[di + 1] ?? 1e9) <= stride) di++;
  const rowCode = rev(di, 5),
    rowX = stride - (DBASE[di] ?? 0),
    rowXN = di < 4 ? 0 : (di >> 1) - 1;
  const n = d.length;
  for (let i = 0; i < n;) {
    const max = Math.min(258, n - i);
    let up = 0,
      run = 0;
    if (i >= stride) while (up < max && d[i + up] === d[i + up - stride]) up++;
    if (up < max && i > 0) {
      const p = d[i - 1];
      while (run < max && d[i + run] === p) run++;
    }
    const len = up > run ? up : run;
    if (len >= 3) {
      const s = lenSym[len] ?? 0;
      put(lit[257 + s] ?? 0, litN[257 + s] ?? 0);
      if (LEXTRA[s]) put(len - (LBASE[s] ?? 0), LEXTRA[s] ?? 0);
      if (up > run) {
        put(rowCode, 5);
        if (rowXN) put(rowX, rowXN);
      } else put(0, 5);
      i += len;
    } else {
      const b = d[i++] ?? 0;
      put(lit[b] ?? 0, litN[b] ?? 0);
    }
  }
  put(lit[256] ?? 0, litN[256] ?? 0);
  if (nb) out[o++] = acc & 255;
  let a = 1,
    b = 0;
  for (let i = 0; i < n;) {
    const e = Math.min(n, i + 3800);
    for (; i < e; i++) {
      a += d[i] ?? 0;
      b += a;
    }
    a %= 65521;
    b %= 65521;
  }
  out[o++] = b >> 8;
  out[o++] = b & 255;
  out[o++] = a >> 8;
  out[o++] = a & 255;
  return out.subarray(0, o);
}
/** Encode scanlines of palette indexes (each row starting with a 0 "no filter" byte) as a PNG. `palette` is r, g, b, r, g, b… */
export function encodePng(lines: Uint8Array, palette: number[], width: number, height: number): Uint8Array {
  const header = new Uint8Array(13),
    view = new DataView(header.buffer);
  view.setUint32(0, width);
  view.setUint32(4, height);
  header.set([8, 3], 8); // 8 bits per pixel, indexed colour
  const parts = [
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("PLTE", new Uint8Array(palette)),
    chunk("IDAT", deflate(lines, width + 1)),
    chunk("IEND", new Uint8Array()),
  ];
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((o, p) => (out.set(p, o), o + p.length), 0);
  return out;
}
