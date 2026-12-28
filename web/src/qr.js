// Draws a QR code, so nothing has to be sent to a website that makes them.
// Byte mode, error levels L and M, all 40 sizes, following ISO/IEC 18004.

const EC = {
  L: [
    1,
    [
      7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28,
      30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30,
    ],
    [
      1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17,
      18, 19, 19, 20, 21, 22, 24, 25,
    ],
  ],
  M: [
    0,
    [
      10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28,
      28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28,
    ],
    [
      1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28,
      29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49,
    ],
  ],
};
const EXP = new Uint8Array(512),
  LOG = new Uint8Array(256);
for (let i = 0, x = 1; i < 255; i++) {
  EXP[i] = EXP[i + 255] = x;
  LOG[x] = i;
  x = (x << 1) ^ (x & 128 ? 0x11d : 0);
}
const mul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0);

function room(v) {
  let n = (16 * v + 128) * v + 64;
  if (v > 1) {
    const a = Math.floor(v / 7) + 2;
    n -= (25 * a - 10) * a - 55;
    if (v > 6) n -= 36;
  }
  return n;
}
function remainder(data, degree) {
  let gen = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array(gen.length + 1).fill(0);
    gen.forEach((g, j) => {
      next[j] ^= g;
      next[j + 1] ^= mul(g, EXP[i]);
    });
    gen = next;
  }
  const rest = new Array(degree).fill(0);
  for (const b of data) {
    const f = b ^ rest.shift();
    rest.push(0);
    for (let i = 0; i < degree; i++) rest[i] ^= mul(gen[i + 1], f);
  }
  return rest;
}

/** → { size, dark(x, y) } or null when the text is too long for one code. */
export function qr(text, level = "M") {
  const bytes = new TextEncoder().encode(text),
    [bitsOf, perBlock, blocks] = EC[level];
  let v = 1;
  const fits = () => (room(v) >> 3) - perBlock[v - 1] * blocks[v - 1];
  while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > fits() * 8) v++;
  if (v > 40) return null;
  const bits = [],
    push = (value, n) => {
      for (let i = n - 1; i >= 0; i--) bits.push((value >>> i) & 1);
    },
    most = fits() * 8;
  push(4, 4);
  push(bytes.length, v < 10 ? 8 : 16);
  for (const b of bytes) push(b, 8);
  push(0, Math.min(4, most - bits.length));
  while (bits.length % 8) bits.push(0);
  for (let pad = 0xec; bits.length < most; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data = Array.from({ length: bits.length / 8 }, (_, i) =>
    bits.slice(i * 8, i * 8 + 8).reduce((a, b) => a * 2 + b, 0),
  );

  const nb = blocks[v - 1],
    ec = perBlock[v - 1],
    raw = room(v) >> 3,
    short = nb - (raw % nb),
    size = Math.floor(raw / nb),
    parts = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = data.slice(k, k + size - ec + (i < short ? 0 : 1));
    k += d.length;
    const e = remainder(d, ec);
    if (i < short) d.push(null);
    parts.push([...d, ...e]);
  }
  const code = [];
  for (let i = 0; i < parts[0].length; i++) for (const p of parts) if (p[i] !== null) code.push(p[i]);

  const n = v * 4 + 17,
    dark = Array.from({ length: n }, () => new Uint8Array(n)),
    fixed = Array.from({ length: n }, () => new Uint8Array(n));
  const put = (x, y, on) => {
    if (x >= 0 && y >= 0 && x < n && y < n) {
      dark[y][x] = on ? 1 : 0;
      fixed[y][x] = 1;
    }
  };
  for (let i = 0; i < n; i++) {
    put(6, i, i % 2 === 0);
    put(i, 6, i % 2 === 0);
  }
  for (const [cx, cy] of [
    [3, 3],
    [n - 4, 3],
    [3, n - 4],
  ])
    for (let y = -4; y <= 4; y++)
      for (let x = -4; x <= 4; x++) {
        const d = Math.max(Math.abs(x), Math.abs(y));
        put(cx + x, cy + y, d !== 2 && d !== 4);
      }
  if (v > 1) {
    const count = Math.floor(v / 7) + 2,
      step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (count * 2 - 2)) * 2,
      spots = [6];
    for (let p = n - 7; spots.length < count; p -= step) spots.splice(1, 0, p);
    spots.forEach((a, i) =>
      spots.forEach((b, j) => {
        if ((i === 0 && j === 0) || (i === 0 && j === count - 1) || (i === count - 1 && j === 0)) return;
        for (let y = -2; y <= 2; y++)
          for (let x = -2; x <= 2; x++) put(a + x, b + y, Math.max(Math.abs(x), Math.abs(y)) !== 1);
      }),
    );
  }
  const format = (mask) => {
    let d = (bitsOf << 3) | mask,
      r = d;
    for (let i = 0; i < 10; i++) r = (r << 1) ^ ((r >>> 9) * 0x537);
    const f = ((d << 10) | r) ^ 0x5412,
      bit = (i) => (f >>> i) & 1;
    for (let i = 0; i <= 5; i++) put(8, i, bit(i));
    put(8, 7, bit(6));
    put(8, 8, bit(7));
    put(7, 8, bit(8));
    for (let i = 9; i < 15; i++) put(14 - i, 8, bit(i));
    for (let i = 0; i < 8; i++) put(n - 1 - i, 8, bit(i));
    for (let i = 8; i < 15; i++) put(8, n - 15 + i, bit(i));
    put(8, n - 8, 1);
  };
  format(0);
  if (v > 6) {
    let r = v;
    for (let i = 0; i < 12; i++) r = (r << 1) ^ ((r >>> 11) * 0x1f25);
    const f = (v << 12) | r;
    for (let i = 0; i < 18; i++) {
      const a = n - 11 + (i % 3),
        b = Math.floor(i / 3);
      put(a, b, (f >>> i) & 1);
      put(b, a, (f >>> i) & 1);
    }
  }

  let i = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let k = 0; k < n; k++)
      for (let j = 0; j < 2; j++) {
        const x = right - j,
          up = ((right + 1) & 2) === 0,
          y = up ? n - 1 - k : k;
        if (!fixed[y][x] && i < code.length * 8) {
          dark[y][x] = (code[i >>> 3] >>> (7 - (i & 7))) & 1;
          i++;
        }
      }
  }
  const MASKS = [
    (x, y) => (x + y) % 2,
    (x, y) => y % 2,
    (x) => x % 3,
    (x, y) => (x + y) % 3,
    (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => ((x * y) % 2) + ((x * y) % 3),
    (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2,
    (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2,
  ];
  const flip = (m) => {
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) if (!fixed[y][x] && MASKS[m](x, y) === 0) dark[y][x] ^= 1;
  };
  let best = 0,
    least = Infinity;
  for (let m = 0; m < 8; m++) {
    flip(m);
    format(m);
    const p = penalty(dark, n);
    if (p < least) {
      least = p;
      best = m;
    }
    flip(m);
  }
  flip(best);
  format(best);
  return { size: n, dark: (x, y) => dark[y][x] === 1 };
}
function penalty(d, n) {
  let p = 0,
    on = 0;
  for (let a = 0; a < n; a++)
    for (const get of [(b) => d[a][b], (b) => d[b][a]]) {
      let run = 0,
        last = -1,
        line = "";
      for (let b = 0; b < n; b++) {
        const c = get(b);
        line += c;
        if (c === last) {
          run++;
          if (run === 5) p += 3;
          else if (run > 5) p++;
        } else {
          run = 1;
          last = c;
        }
      }
      for (const m of ["10111010000", "00001011101"])
        for (let k = line.indexOf(m); k >= 0; k = line.indexOf(m, k + 1)) p += 40;
    }
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      on += d[y][x];
      if (x && y && d[y][x] === d[y - 1][x] && d[y][x] === d[y][x - 1] && d[y][x] === d[y - 1][x - 1]) p += 3;
    }
  return p + Math.floor(Math.abs(on * 20 - n * n * 10) / (n * n)) * 10;
}
