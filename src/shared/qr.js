/**
 * Minimal, zero-dependency QR Code (Model 2, Byte mode, ECC Level L, Versions 1–6)
 * SVG generator for device pairing links (up to 134 UTF-8 bytes).
 */

const VERSION_SPECS = [
  null,
  { size: 21, totalCodewords: 26, ecCodewords: 7, dataCodewords: 19, align: [] },
  { size: 25, totalCodewords: 44, ecCodewords: 10, dataCodewords: 34, align: [6, 18] },
  { size: 29, totalCodewords: 70, ecCodewords: 15, dataCodewords: 55, align: [6, 22] },
  { size: 33, totalCodewords: 100, ecCodewords: 20, dataCodewords: 80, align: [6, 26] },
  { size: 37, totalCodewords: 134, ecCodewords: 26, dataCodewords: 108, align: [6, 30] },
  { size: 41, totalCodewords: 172, ecCodewords: 36, dataCodewords: 136, align: [6, 34], blocks: 2 },
];

// GF(256) with primitive polynomial 0x11d
const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a, b) {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function rsGeneratorPoly(degree) {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j += 1) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function rsComputeEcc(data, ecCount) {
  const gen = rsGeneratorPoly(ecCount);
  const res = new Uint8Array(ecCount);
  for (let i = 0; i < data.length; i += 1) {
    const factor = data[i] ^ res[0];
    res.copyWithin(0, 1);
    res[ecCount - 1] = 0;
    if (factor !== 0) {
      for (let j = 0; j < ecCount; j += 1) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
  }
  return res;
}

function encodeDataBytes(text) {
  const bytes = new TextEncoder().encode(text);
  let version = -1;
  for (let v = 1; v < VERSION_SPECS.length; v += 1) {
    // Byte mode overhead: 4-bit mode + 8-bit count = 12 bits -> 2 bytes margin
    if (bytes.length <= VERSION_SPECS[v].dataCodewords - 2) {
      version = v;
      break;
    }
  }
  if (version === -1) {
    throw new Error('QR payload exceeds supported length');
  }
  const spec = VERSION_SPECS[version];
  const bits = [];
  const pushBits = (value, length) => {
    for (let i = length - 1; i >= 0; i -= 1) {
      bits.push((value >>> i) & 1);
    }
  };

  pushBits(0b0100, 4); // Byte mode
  pushBits(bytes.length, 8);
  for (const byte of bytes) pushBits(byte, 8);

  const capacityBits = spec.dataCodewords * 8;
  const terminator = Math.min(4, capacityBits - bits.length);
  pushBits(0, terminator);
  while (bits.length % 8 !== 0) bits.push(0);

  const data = new Uint8Array(spec.dataCodewords);
  let offset = 0;
  for (let i = 0; i < bits.length; i += 8) {
    let val = 0;
    for (let j = 0; j < 8; j += 1) val = (val << 1) | bits[i + j];
    data[offset++] = val;
  }
  const pads = [0xec, 0x11];
  let padIdx = 0;
  while (offset < spec.dataCodewords) {
    data[offset++] = pads[padIdx++ & 1];
  }

  const blockCount = spec.blocks ?? 1;
  const dataPerBlock = spec.dataCodewords / blockCount;
  const ecPerBlock = spec.ecCodewords / blockCount;
  const dataBlocks = [];
  const ecBlocks = [];
  for (let b = 0; b < blockCount; b += 1) {
    const slice = data.subarray(b * dataPerBlock, (b + 1) * dataPerBlock);
    dataBlocks.push(slice);
    ecBlocks.push(rsComputeEcc(slice, ecPerBlock));
  }

  const interleaved = [];
  for (let i = 0; i < dataPerBlock; i += 1) {
    for (let b = 0; b < blockCount; b += 1) interleaved.push(dataBlocks[b][i]);
  }
  for (let i = 0; i < ecPerBlock; i += 1) {
    for (let b = 0; b < blockCount; b += 1) interleaved.push(ecBlocks[b][i]);
  }

  return { version, spec, codewords: Uint8Array.from(interleaved) };
}

function buildMatrix(version, spec, codewords) {
  const n = spec.size;
  const grid = Array.from({ length: n }, () => new Int8Array(n).fill(-1));
  const reserved = Array.from({ length: n }, () => new Uint8Array(n));

  const setFixed = (r, c, val) => {
    if (r < 0 || c < 0 || r >= n || c >= n) return;
    grid[r][c] = val ? 1 : 0;
    reserved[r][c] = 1;
  };

  const placeFinder = (top, left) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = top + dr;
        const c = left + dc;
        if (r < 0 || c < 0 || r >= n || c >= n) continue;
        const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const onBorder = dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const inCenter = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setFixed(r, c, inOuter && (onBorder || inCenter));
      }
    }
  };

  placeFinder(0, 0);
  placeFinder(0, n - 7);
  placeFinder(n - 7, 0);

  // Timing patterns
  for (let i = 8; i < n - 8; i += 1) {
    setFixed(6, i, i % 2 === 0);
    setFixed(i, 6, i % 2 === 0);
  }

  // Alignment patterns
  const centers = spec.align;
  for (const r of centers) {
    for (const c of centers) {
      if (reserved[r][c]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setFixed(r + dr, c + dc, dist !== 1);
        }
      }
    }
  }

  // Dark module & format info placeholders
  setFixed(n - 8, 8, 1);
  for (let i = 0; i < 9; i += 1) {
    if (i !== 6) {
      reserved[8][i] = 1;
      reserved[i][8] = 1;
    }
  }
  for (let i = 0; i < 8; i += 1) {
    reserved[8][n - 1 - i] = 1;
    reserved[n - 1 - i][8] = 1;
  }

  // Place data bits in upward/downward zigzag
  let bitIndex = 0;
  const totalBits = codewords.length * 8;
  let upward = true;
  for (let col = n - 1; col > 0; col -= 2) {
    if (col === 6) col -= 1;
    for (let step = 0; step < n; step += 1) {
      const row = upward ? n - 1 - step : step;
      for (let dc = 0; dc < 2; dc += 1) {
        const c = col - dc;
        if (reserved[row][c]) continue;
        let bit = 0;
        if (bitIndex < totalBits) {
          bit = (codewords[bitIndex >>> 3] >>> (7 - (bitIndex & 7))) & 1;
          bitIndex += 1;
        }
        // Apply mask pattern 0: (row + c) % 2 === 0
        grid[row][c] = bit ^ ((row + c) % 2 === 0 ? 1 : 0);
      }
    }
    upward = !upward;
  }

  // Write format info for ECC Level L (01) + Mask 0 (000) -> 5-bit data 0b01000
  // Precomputed BCH(15,5) + mask 0x5412 => 0b111011111000100 (0x77c4)
  const formatBits = 0x77c4;
  const bitAt = (i) => (formatBits >>> i) & 1;
  for (let i = 0; i <= 5; i += 1) grid[8][i] = bitAt(14 - i);
  grid[8][7] = bitAt(8);
  grid[8][8] = bitAt(7);
  grid[7][8] = bitAt(6);
  for (let i = 0; i <= 5; i += 1) grid[5 - i][8] = bitAt(5 - i);

  for (let i = 0; i <= 6; i += 1) grid[n - 1 - i][8] = bitAt(14 - i);
  for (let i = 0; i <= 7; i += 1) grid[8][n - 8 + i] = bitAt(7 - i);

  return { size: n, grid };
}

/**
 * Generates a QR Code matrix `{ size, grid }` for the given string.
 */
export function generateQrMatrix(text) {
  const { version, spec, codewords } = encodeDataBytes(String(text ?? ''));
  return buildMatrix(version, spec, codewords);
}

/**
 * Renders a crisp, scannable inline SVG string for the given QR payload.
 */
export function renderQrSvg(text, { label = 'QR-Code zur Geräteverbindung', quietZone = 3 } = {}) {
  const { size, grid } = generateQrMatrix(text);
  const full = size + quietZone * 2;
  const paths = [];
  for (let r = 0; r < size; r += 1) {
    let c = 0;
    while (c < size) {
      if (grid[r][c] === 1) {
        const start = c;
        while (c < size && grid[r][c] === 1) c += 1;
        paths.push(`M${start + quietZone} ${r + quietZone}h${c - start}v1h-${c - start}z`);
      } else {
        c += 1;
      }
    }
  }
  const safeLabel = String(label).replaceAll('&', '&amp;').replaceAll('"', '&quot;').replaceAll('<', '&lt;');
  return `<svg class="sync-qr" viewBox="0 0 ${full} ${full}" role="img" aria-label="${safeLabel}" shape-rendering="crispEdges">`
    + `<rect width="${full}" height="${full}" rx="2" fill="#ffffff"/>`
    + `<path fill="#123450" d="${paths.join('')}"/>`
    + `</svg>`;
}
