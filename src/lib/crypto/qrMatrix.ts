/**
 * Compact, dependency-free ISO/IEC 18004 QR Code Matrix Encoder (Byte Mode, Error Correction Level L, Versions 1–8).
 * Generates scan-ready boolean matrices for otpauth:// TOTP enrollment URIs.
 */

interface QrVersionSpec {
  version: number;
  size: number;
  dataCodewords: number;
  eccPerBlock: number;
  numBlocks: number;
  alignmentCoords: number[];
}

const VERSION_SPECS_L: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 19, eccPerBlock: 7, numBlocks: 1, alignmentCoords: [] },
  { version: 2, size: 25, dataCodewords: 34, eccPerBlock: 10, numBlocks: 1, alignmentCoords: [6, 18] },
  { version: 3, size: 29, dataCodewords: 55, eccPerBlock: 15, numBlocks: 1, alignmentCoords: [6, 22] },
  { version: 4, size: 33, dataCodewords: 80, eccPerBlock: 20, numBlocks: 1, alignmentCoords: [6, 26] },
  { version: 5, size: 37, dataCodewords: 108, eccPerBlock: 26, numBlocks: 1, alignmentCoords: [6, 30] },
  { version: 6, size: 41, dataCodewords: 136, eccPerBlock: 18, numBlocks: 2, alignmentCoords: [6, 34] },
  { version: 7, size: 45, dataCodewords: 156, eccPerBlock: 20, numBlocks: 2, alignmentCoords: [6, 22, 38] },
  { version: 8, size: 49, dataCodewords: 194, eccPerBlock: 24, numBlocks: 2, alignmentCoords: [6, 24, 42] },
];

const VERSION_SPECS_H: QrVersionSpec[] = [
  { version: 1, size: 21, dataCodewords: 9, eccPerBlock: 17, numBlocks: 1, alignmentCoords: [] },
  { version: 2, size: 25, dataCodewords: 16, eccPerBlock: 28, numBlocks: 1, alignmentCoords: [6, 18] },
  { version: 3, size: 29, dataCodewords: 26, eccPerBlock: 22, numBlocks: 2, alignmentCoords: [6, 22] },
  { version: 4, size: 33, dataCodewords: 36, eccPerBlock: 16, numBlocks: 4, alignmentCoords: [6, 26] },
  { version: 6, size: 41, dataCodewords: 60, eccPerBlock: 28, numBlocks: 4, alignmentCoords: [6, 34] },
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);

(() => {
  let x = 1;
  for (let i = 0; i < 255; i++) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i++) {
    GF_EXP[i] = GF_EXP[i - 255];
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a] + GF_LOG[b]];
}

function buildGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i++) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i];
    for (let j = 0; j < poly.length; j++) {
      next[j] ^= poly[j];
      next[j + 1] ^= gfMul(poly[j], factor);
    }
    poly = next;
  }
  return poly;
}

function computeEcc(data: number[], eccCount: number): number[] {
  const gen = buildGeneratorPoly(eccCount);
  const res = new Array<number>(eccCount).fill(0);
  for (const byte of data) {
    const factor = byte ^ res[0];
    res.shift();
    res.push(0);
    if (factor !== 0) {
      for (let i = 0; i < eccCount; i++) {
        res[i] ^= gfMul(gen[i + 1], factor);
      }
    }
  }
  return res;
}

function pushBits(bits: number[], value: number, length: number): void {
  for (let i = length - 1; i >= 0; i--) {
    bits.push((value >>> i) & 1);
  }
}

function encodeDataCodewords(bytes: Uint8Array, spec: QrVersionSpec): number[] {
  const bits: number[] = [];
  // Byte mode (0100) + 8-bit character count (versions 1–9)
  pushBits(bits, 0b0100, 4);
  pushBits(bits, bytes.length, 8);
  for (const b of bytes) {
    pushBits(bits, b, 8);
  }

  const maxDataBits = spec.dataCodewords * 8;
  const terminatorLen = Math.min(4, maxDataBits - bits.length);
  pushBits(bits, 0, terminatorLen);

  while (bits.length % 8 !== 0) {
    bits.push(0);
  }

  const codewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let byte = 0;
    for (let j = 0; j < 8; j++) {
      byte = (byte << 1) | bits[i + j];
    }
    codewords.push(byte);
  }

  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (codewords.length < spec.dataCodewords) {
    codewords.push(padBytes[padIdx % 2]);
    padIdx++;
  }

  // Split into blocks and interleave data + ECC
  const blockSize = Math.floor(spec.dataCodewords / spec.numBlocks);
  const dataBlocks: number[][] = [];
  const eccBlocks: number[][] = [];
  for (let b = 0; b < spec.numBlocks; b++) {
    const slice = codewords.slice(b * blockSize, (b + 1) * blockSize);
    dataBlocks.push(slice);
    eccBlocks.push(computeEcc(slice, spec.eccPerBlock));
  }

  const interleaved: number[] = [];
  for (let i = 0; i < blockSize; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      interleaved.push(dataBlocks[b][i]);
    }
  }
  for (let i = 0; i < spec.eccPerBlock; i++) {
    for (let b = 0; b < spec.numBlocks; b++) {
      interleaved.push(eccBlocks[b][i]);
    }
  }

  return interleaved;
}

function getBchFormatInfo(maskPattern: number, eccLevel: "L" | "H" = "L"): number {
  // Error correction level L = 01, H = 10
  const eccBits = eccLevel === "H" ? 0b10 : 0b01;
  const data = (eccBits << 3) | maskPattern;
  let d = data << 10;
  const gen = 0b10100110111;
  while (bitLength(d) - bitLength(gen) >= 0) {
    d ^= gen << (bitLength(d) - bitLength(gen));
  }
  return ((data << 10) | d) ^ 0b101010000010010;
}

function getBchVersionInfo(version: number): number {
  let d = version << 12;
  const gen = 0b1111100100101;
  while (bitLength(d) - bitLength(gen) >= 0) {
    d ^= gen << (bitLength(d) - bitLength(gen));
  }
  return (version << 12) | d;
}

function bitLength(n: number): number {
  let len = 0;
  let x = n;
  while (x > 0) {
    x >>>= 1;
    len++;
  }
  return len;
}

function createEmptyGrid(size: number): (boolean | null)[][] {
  return Array.from({ length: size }, () => Array<boolean | null>(size).fill(null));
}

function placeFinderPattern(
  grid: (boolean | null)[][],
  isFunction: boolean[][],
  top: number,
  left: number
): void {
  const size = grid.length;
  for (let dy = -1; dy <= 7; dy++) {
    for (let dx = -1; dx <= 7; dx++) {
      const r = top + dy;
      const c = left + dx;
      if (r < 0 || r >= size || c < 0 || c >= size) continue;
      const inOuter = dy === 0 || dy === 6 || dx === 0 || dx === 6;
      const inInner = dy >= 2 && dy <= 4 && dx >= 2 && dx <= 4;
      const inBounds = dy >= 0 && dy <= 6 && dx >= 0 && dx <= 6;
      grid[r][c] = inBounds && (inOuter || inInner);
      isFunction[r][c] = true;
    }
  }
}

function placeAlignmentPattern(
  grid: (boolean | null)[][],
  isFunction: boolean[][],
  centerR: number,
  centerC: number
): void {
  for (let dy = -2; dy <= 2; dy++) {
    for (let dx = -2; dx <= 2; dx++) {
      const dist = Math.max(Math.abs(dy), Math.abs(dx));
      grid[centerR + dy][centerC + dx] = dist === 2 || dist === 0;
      isFunction[centerR + dy][centerC + dx] = true;
    }
  }
}

function applyMaskAndFormat(
  baseGrid: (boolean | null)[][],
  isFunction: boolean[][],
  maskId: number,
  eccLevel: "L" | "H" = "L"
): boolean[][] {
  const size = baseGrid.length;
  const out = baseGrid.map((row, r) =>
    row.map((val, c) => {
      const dark = Boolean(val);
      if (isFunction[r][c]) return dark;
      const invert =
        maskId === 0
          ? (r + c) % 2 === 0
          : maskId === 1
            ? r % 2 === 0
            : maskId === 2
              ? c % 3 === 0
              : maskId === 3
                ? (r + c) % 3 === 0
                : maskId === 4
                  ? (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0
                  : maskId === 5
                    ? ((r * c) % 2) + ((r * c) % 3) === 0
                    : maskId === 6
                      ? (((r * c) % 2) + ((r * c) % 3)) % 2 === 0
                      : (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
      return invert ? !dark : dark;
    })
  );

  // Format bits (15 bits, MSB first -> placed per spec)
  const fmt = getBchFormatInfo(maskId, eccLevel);
  for (let i = 0; i < 15; i++) {
    const bit = ((fmt >>> i) & 1) === 1;
    // Vertical strip near top-left & bottom-left
    if (i < 6) out[i][8] = bit;
    else if (i < 8) out[i + 1][8] = bit;
    else out[size - 15 + i][8] = bit;

    // Horizontal strip near top-left & top-right
    if (i < 8) out[8][size - 1 - i] = bit;
    else if (i < 9) out[8][15 - i] = bit;
    else out[8][14 - i] = bit;
  }

  return out;
}

function scoreMatrix(matrix: boolean[][]): number {
  const size = matrix.length;
  let penalty = 0;

  // Rule 1: 5+ consecutive same-color modules in row or column
  for (let i = 0; i < size; i++) {
    let runRow = 1;
    let runCol = 1;
    for (let j = 1; j < size; j++) {
      if (matrix[i][j] === matrix[i][j - 1]) runRow++;
      else {
        if (runRow >= 5) penalty += 3 + (runRow - 5);
        runRow = 1;
      }
      if (matrix[j][i] === matrix[j - 1][i]) runCol++;
      else {
        if (runCol >= 5) penalty += 3 + (runCol - 5);
        runCol = 1;
      }
    }
    if (runRow >= 5) penalty += 3 + (runRow - 5);
    if (runCol >= 5) penalty += 3 + (runCol - 5);
  }

  // Rule 2: 2x2 blocks of same color
  for (let r = 0; r < size - 1; r++) {
    for (let c = 0; c < size - 1; c++) {
      const v = matrix[r][c];
      if (v === matrix[r][c + 1] && v === matrix[r + 1][c] && v === matrix[r + 1][c + 1]) {
        penalty += 3;
      }
    }
  }

  // Rule 4: balance dark vs light
  let darkCount = 0;
  for (const row of matrix) {
    for (const cell of row) if (cell) darkCount++;
  }
  const pct = (darkCount * 100) / (size * size);
  penalty += Math.floor(Math.abs(pct - 50) / 5) * 10;

  return penalty;
}

export function generateQrMatrix(text: string, eccLevel: "L" | "H" = "L"): boolean[][] {
  const bytes = new TextEncoder().encode(text);
  const specs = eccLevel === "H" ? VERSION_SPECS_H : VERSION_SPECS_L;
  const spec = specs.find((s) => bytes.length + 2 <= s.dataCodewords);
  if (!spec) {
    throw new Error(`QR payload exceeds Version ${eccLevel === "H" ? "6-H" : "8-L"} capacity.`);
  }

  const size = spec.size;
  const grid = createEmptyGrid(size);
  const isFunction: boolean[][] = Array.from({ length: size }, () =>
    Array<boolean>(size).fill(false)
  );

  // 1. Finder patterns
  placeFinderPattern(grid, isFunction, 0, 0);
  placeFinderPattern(grid, isFunction, 0, size - 7);
  placeFinderPattern(grid, isFunction, size - 7, 0);

  // 2. Timing patterns
  for (let i = 8; i < size - 8; i++) {
    const bit = i % 2 === 0;
    grid[6][i] = bit;
    isFunction[6][i] = true;
    grid[i][6] = bit;
    isFunction[i][6] = true;
  }

  // 3. Dark module + reserved Format Information positions
  grid[size - 8][8] = true;
  isFunction[size - 8][8] = true;
  for (let i = 0; i < 9; i++) {
    if (i !== 6) {
      isFunction[8][i] = true;
      isFunction[i][8] = true;
    }
  }
  for (let i = 0; i < 8; i++) {
    isFunction[8][size - 1 - i] = true;
    isFunction[size - 1 - i][8] = true;
  }

  // 4. Alignment patterns
  for (const r of spec.alignmentCoords) {
    for (const c of spec.alignmentCoords) {
      const overlapsFinder =
        (r < 9 && c < 9) || (r < 9 && c >= size - 8) || (r >= size - 8 && c < 9);
      if (!overlapsFinder) {
        placeAlignmentPattern(grid, isFunction, r, c);
      }
    }
  }

  // 5. Version Information (Version >= 7)
  if (spec.version >= 7) {
    const verBits = getBchVersionInfo(spec.version);
    for (let i = 0; i < 18; i++) {
      const bit = ((verBits >>> i) & 1) === 1;
      const a = Math.floor(i / 3);
      const b = i % 3;
      grid[a][size - 11 + b] = bit;
      isFunction[a][size - 11 + b] = true;
      grid[size - 11 + b][a] = bit;
      isFunction[size - 11 + b][a] = true;
    }
  }

  // 6. Codewords zigzag placement
  const codewords = encodeDataCodewords(bytes, spec);
  const allBits: boolean[] = [];
  for (const cw of codewords) {
    for (let b = 7; b >= 0; b--) {
      allBits.push(((cw >>> b) & 1) === 1);
    }
  }

  let bitIdx = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol = 5;
    for (let step = 0; step < size; step++) {
      const r = upward ? size - 1 - step : step;
      for (const offset of [0, 1]) {
        const c = rightCol - offset;
        if (!isFunction[r][c]) {
          grid[r][c] = bitIdx < allBits.length ? allBits[bitIdx] : false;
          bitIdx++;
        }
      }
    }
    upward = !upward;
  }

  // 7. Pick lowest-penalty mask
  let bestMatrix = applyMaskAndFormat(grid, isFunction, 0, eccLevel);
  let bestScore = scoreMatrix(bestMatrix);
  for (let mask = 1; mask < 8; mask++) {
    const candidate = applyMaskAndFormat(grid, isFunction, mask, eccLevel);
    const s = scoreMatrix(candidate);
    if (s < bestScore) {
      bestScore = s;
      bestMatrix = candidate;
    }
  }

  return bestMatrix;
}

