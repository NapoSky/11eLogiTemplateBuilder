import { FACILITY_TIER_TECH, techKey, type TechBranch, type TechChange } from './techTracking';

export interface TechIconReference { name: string; url: string; branch: TechBranch; }
export interface TechScreenshotRow {
  state: 'complete' | 'in-progress' | 'locked' | 'unverified';
  cells: Array<{ suggestion: string }>;
}

interface Tile { x: number; y: number; size: number; }

const GRID_SAMPLE = 32;
const ARTWORK_SAMPLE = 24;
const DETAIL_SAMPLE = 64;
const BADGE_CORNER = 25;
const ARTWORK_BACKGROUNDS = [86, 152] as const;
const ICON_SIZES = [23, 25, 27, 29, 31];
const MAX_IMAGE_EDGE = 1600;
const MIN_TILE = 22;
const MAX_TILE = 220;
const WALL_TIERS: readonly string[] = ['Wall (Tier 2)', 'Wall (Tier 3)'];
const edgeChecks = [0.2, 0.4, 0.6, 0.8];

function median(values: number[]): number {
  return values.sort((a, b) => a - b)[Math.floor(values.length / 2)];
}

function brightness(data: Uint8ClampedArray, index: number): number {
  return Math.round((data[index] * 2 + data[index + 1] * 3 + data[index + 2]) / 6);
}

function findPanelSplit({ width, height, data }: ImageData): number {
  // Wiki images sometimes join the two branches with a full-height white seam.
  for (let x = Math.floor(width * 0.32); x <= Math.floor(width * 0.68); x++) {
    let bright = 0;
    for (let y = 0; y < height; y++) if (brightness(data, (y * width + x) * 4) > 170) bright++;
    if (bright >= height * 0.82) return x;
  }
  return 0;
}

/** The narrow divider survives JPEG compression even when the tile borders stop being uniform. */
function rowsFromDivider(levels: Uint8Array, width: number, height: number, start: number, end: number): Tile[][] {
  const panelWidth = end - start;
  const sampleGap = Math.max(2, Math.round(panelWidth * .004));
  const minSize = Math.max(MIN_TILE - 4, panelWidth * .055);
  const maxSize = Math.min(MAX_TILE, panelWidth * .11);
  let best: { x: number; runs: Array<{ y: number; length: number }> } | undefined;
  const level = (x: number, y: number) => levels[y * width + x];
  for (let x = start + Math.round(panelWidth * .07); x <= start + Math.round(panelWidth * .17); x++) {
    const runs: Array<{ y: number; length: number }> = [];
    let begin = 0;
    for (let y = 0; y <= height; y++) {
      if (y < height && level(x, y) - Math.max(level(x - sampleGap, y), level(x + sampleGap, y)) >= 12) continue;
      if (y - begin >= minSize && y - begin <= maxSize) runs.push({ y: begin, length: y - begin });
      begin = y + 1;
    }
    if (runs.length > (best?.runs.length ?? 0)) best = { x, runs };
  }
  if (!best) return [];
  const { x: divider, runs } = best;
  const sizes = runs.map(run => run.length).sort((a, b) => a - b);
  const estimate = sizes[Math.floor(sizes.length / 2)];
  const range = Math.max(3, Math.round(estimate * .09));
  const edgeStep = Math.max(1, Math.round(estimate * .024));
  const edgeAt = (expected: number, y: number, direction: 1 | -1, distanceWeight = .45): number | undefined => {
    let bestEdge: number | undefined;
    let peak = 9;
    for (let x = expected - range; x <= expected + range; x++) {
      if (x - edgeStep < start || x + edgeStep >= end) continue;
      const score = edgeChecks.map(fraction => {
        const row = y + Math.floor(fraction * estimate);
        return direction * (level(x + edgeStep, row) - level(x - edgeStep, row));
      }).sort((a, b) => a - b)[1];
      const weighted = score - Math.abs(expected - x) * distanceWeight;
      if (weighted > peak) { peak = weighted; bestEdge = x; }
    }
    return bestEdge;
  };
  return runs.flatMap(({ y, length }) => {
    if (length < estimate * .72 || length > estimate * 1.14 || y + estimate * .75 > height) return [];
    const lead = edgeAt(divider - Math.round(estimate * 1.12), y, 1);
    const leadEnd = edgeAt(divider - Math.round(estimate * .12), y, -1);
    // The divider anchors the next tile even when its artwork has a stronger interior edge.
    const second = edgeAt(divider + Math.round(estimate * .14), y, 1, 2);
    if (lead === undefined || leadEnd === undefined || second === undefined) return [];
    const size = leadEnd - lead;
    if (Math.abs(size - estimate) > range || second - leadEnd < estimate * .15) return [];
    let top = y, strength = 0;
    for (let candidate = Math.max(2, y - 2); candidate <= Math.min(height - 2, y + 3); candidate++) {
      const score = [.06, .12, .88, .94].reduce((sum, fraction) => {
        const x = second + Math.floor(size * fraction);
        return sum + level(x, candidate + 1) - level(x, candidate - 2);
      }, 0) - Math.abs(candidate - y) * 2;
      if (score > strength) { strength = score; top = candidate; }
    }
    const row = [{ x: lead, y: top, size }];
    const gap = Math.max(2, Math.round(size * .055));
    for (let x = second; x + size <= end;) {
      const right = edgeAt(x + size, y, -1);
      if (right === undefined || Math.abs(right - x - size) > range) break;
      row.push({ x, y: top, size: right - x });
      const next = edgeAt(right + gap, y, 1);
      if (next === undefined || next - right < 2) break;
      x = next;
    }
    return row.length >= 2 ? [row] : [];
  });
}

/** Research tiles have a solid square border even when artwork fills the middle. */
export function findTechRows(image: ImageData, split = findPanelSplit(image)): Tile[][] {
  const { width, height, data } = image;
  const levels = new Uint8Array(width * height);
  for (let index = 0; index < levels.length; index++) levels[index] = brightness(data, index * 4);
  const hasSideBorders = ({ x, y, size }: Tile): boolean => edgeChecks.filter(fraction => {
    const start = (y + Math.round(fraction * size)) * width;
    const leftEdge = x < 2 || Math.abs(levels[start + x + 1] - levels[start + x - 2]) >= 5;
    const last = x + size - 1;
    const rightEdge = last > width - 3 || Math.abs(levels[start + last - 1] - levels[start + last + 2]) >= 5;
    return leftEdge && rightEdge;
  }).length >= 3;
  const runs = new Map<number, Array<{ x: number; size: number }>>();
  for (let y = 0; y < height; y++) {
    const row: Array<{ x: number; size: number }> = [];
    let left = 0;
    for (let x = 1; x <= width; x++) {
      if (x < width && Math.abs(levels[y * width + x] - levels[y * width + left]) <= 3) continue;
      const size = x - left;
      if (size >= MIN_TILE && size <= MAX_TILE) row.push({ x: left, size });
      left = x;
    }
    if (row.length) runs.set(y, row);
  }

  const rows: Tile[][] = [];
  for (const [y, edges] of runs) {
    const tiles = edges.filter(({ x, size }) => {
      const hasBottom = [-3, -2, -1, 0, 1, 2, 3].some(offset =>
        runs.get(y + size - 1 + offset)?.some(edge => Math.abs(edge.x - x) <= 2 && Math.abs(edge.size - size) <= 4));
      if (!hasBottom) return false;
      return hasSideBorders({ x, y, size });
    }).map(({ x, size }) => ({ x, size, y }));

    for (let index = 0; index < tiles.length; index++) {
      const first = tiles[index];
      const contiguous = [first];
      for (const tile of tiles.slice(index + 1)) {
        const previous = contiguous.at(-1)!;
        const gap = tile.x - previous.x - previous.size;
        if (gap < 1 || gap > first.size * 0.55 || Math.abs(tile.size - first.size) > 4) break;
        contiguous.push(tile);
      }
      index += contiguous.length - 1;
      const previous = rows.findIndex(row => Math.abs(first.x - row[0].x) <= first.size * 0.18 &&
        Math.abs(first.size - row[0].size) <= 5 && y - row[0].y < first.size * 0.75);
      if (previous < 0) rows.push(contiguous);
      else if (contiguous.length > rows[previous].length) rows[previous] = contiguous;
    }
  }

  const sameColumn = (one: Tile, other: Tile) => Math.abs(one.x - other.x) <= one.size * 0.18 &&
    Math.abs(one.size - other.size) <= 5;

  const panels = split ? [[0, split], [split + Math.max(3, Math.round(width * 0.006)), width]] : [[0, width]];
  return panels.flatMap(([start, limit]) => {
    const dividers = rowsFromDivider(levels, width, height, start, limit);
    const detected = rows.filter(([tile]) => tile.x >= start && tile.x < limit);
    const sizes = detected.flat().map(tile => tile.size);
    const sizeCounts = new Map<number, number>();
    for (const size of sizes) {
      for (let candidate = size - 3; candidate <= size + 3; candidate++) {
        sizeCounts.set(candidate, (sizeCounts.get(candidate) ?? 0) + 1);
      }
    }
    const commonSize = [...sizeCounts].sort((a, b) => b[1] - a[1])[0]?.[0];
    if (commonSize === undefined) return dividers;
    const groups = detected.filter(([tile]) => Math.abs(tile.size - commonSize) <= 6);
    const seeds = groups.filter(([tile], _, candidates) =>
      candidates.filter(([other]) => sameColumn(tile, other)).length >= Math.min(3, groups.length));
    const firstColumn = [...(seeds.length ? seeds : groups)].sort((a, b) => a[0].x - b[0].x)[0]?.[0];
    if (!firstColumn) return dividers;
    const anchored = groups.filter(([tile]) => sameColumn(tile, firstColumn));
    const tileSize = median(anchored.map(([tile]) => tile.size));
    const tiles = groups.flat();
    const offsets = tiles.map(tile => tile.x - firstColumn.x).filter(offset => offset >= tileSize * 1.12 && offset <= tileSize * 1.6);
    if (!offsets.length) return dividers.length ? dividers : anchored.filter(row => row.length >= 2);
    const secondX = firstColumn.x + median(offsets);
    const strideSamples = groups.flatMap(row => row.slice(1).map((tile, index) => tile.x - row[index].x))
      .filter(distance => distance >= tileSize && distance <= tileSize * 1.2);
    const stride = strideSamples.length ? median(strideSamples) : Math.round(tileSize * 1.1);

    // At low resolution JPEG blocks can break every uniform run across the
    // research tile. Its upper border still starts where most pixels brighten.
    const topEdges: Tile[] = [];
    for (let y = 2; y + tileSize <= height; y++) {
      if (topEdges.length && y - topEdges.at(-1)!.y < tileSize * 0.75) continue;
      const line = Array.from({ length: 7 }, (_, index) => firstColumn.x + Math.round((index + 1) * tileSize / 8));
      const brightening = line.filter(x => levels[(y + 1) * width + x] - levels[(y - 2) * width + x] > 15);
      if (brightening.length < 5) continue;
      const x = firstColumn.x;
      const top = Array.from({ length: Math.ceil(tileSize * 0.21) }, (_, index) => y + index).find(candidate => {
        const row = candidate * width;
        if (x + 4 >= width) return false;
        const interior = Math.min(levels[row + x + 2], levels[row + x + 4]);
        const exterior = x < 3 ? 0 : Math.max(levels[row + x - 2], levels[row + x - 3]);
        return interior - exterior >= 14;
      });
      if (top === undefined || top + tileSize > height) continue;
      const estimate = { x, y: top, size: tileSize };
      if (hasSideBorders(estimate)) topEdges.push(estimate);
    }
    const starts = [...topEdges, ...anchored.map(row => row[0])
      .filter(tile => !topEdges.some(edge => Math.abs(edge.y - tile.y) < tileSize * 0.57))];

    const restored = starts.map(first => {
      const row = anchored.find(candidate => Math.abs(candidate[0].y - first.y) <= tileSize * 0.25) ?? [first];
      const nearby = tiles.filter(tile => Math.abs(tile.y - first.y) <= tileSize * 0.21);
      const recovered = [first];
      for (let x = secondX; x + tileSize <= limit; x += stride) {
        const observed = nearby.filter(tile => Math.abs(tile.x - x) <= 4 && Math.abs(tile.size - tileSize) <= 5)
          .sort((a, b) => Math.abs(a.x - x) - Math.abs(b.x - x) || b.size - a.size)[0];
        if (observed) { recovered.push(observed); continue; }
        // Compression can hide the flat border of one cell without hiding its sides.
        const tentative = { x, y: first.y, size: tileSize };
        const shifted = [-2, 0, 2].map(dx => ({ ...tentative, x: x + dx }))
          .find(tile => hasSideBorders(tile));
        if (!shifted) break;
        recovered.push(shifted);
      }
      return recovered.length >= row.length ? recovered : [first, ...row.slice(1)];
    });
    if (!dividers.length) return restored;
    const nearby = (first: Tile, second: Tile) => Math.abs(first.y - second.y) < second.size * .44 &&
      Math.abs(first.x - second.x) < second.size * .2;
    return [...dividers.map(row => {
      const detectedRow = restored.find(other => nearby(other[0], row[0]));
      return detectedRow?.length === row.length && Math.abs(detectedRow[0].y - row[0].y) <= 3 ? detectedRow : row;
    }), ...restored.filter(row => sameColumn(row[0], dividers[0][0]) &&
      !dividers.some(other => nearby(row[0], other[0])))];
  }).sort((first, second) => first[0].y - second[0].y || first[0].x - second[0].x);

}

export function techRowFill(data: ImageData, tiles: readonly Tile[], comparison?: Tile): TechScreenshotRow['state'] {
  const edge = (tile: Tile) => [0.06, 0.15, 0.24, 0.39, 0.55, 0.7, 0.86, 0.94].map(fraction => {
    const y = tile.y + Math.floor(tile.size * fraction);
    const start = (y * data.width + tile.x) * 4;
    return [
      Math.min(brightness(data.data, start + 8), brightness(data.data, start + 16)),
      Math.min(brightness(data.data, start + (tile.size - 3) * 4), brightness(data.data, start + (tile.size - 5) * 4)),
    ];
  });
  const first = tiles[0];
  const right = tiles[1] ?? comparison;
  if (!first || !right) return 'unverified';
  const levels = edge(first);
  const sideMeans = levels.map(([left, end]) => (left + end) / 2);
  const split = levels.some(([left, end], index) => index > 0 &&
    left - levels[index - 1][0] >= 12 && end - levels[index - 1][1] >= 12);
  if (split) return 'in-progress';
  const rightLevels = edge(right).flat().sort((a, b) => a - b);
  const rightMiddle = rightLevels[Math.floor(rightLevels.length / 2)];
  return Math.min(...sideMeans) - rightMiddle >= 14 ? 'complete' : 'unverified';
}

// Cropped alpha masks of the vanilla research icons from the Foxhole Wiki's Tech tree icons category.
const rowSymbols = [
  { state: 'complete', aspect: 86 / 113, mask: [
    '.....####...', '...#######..', '.........##.', '.........##.', '..........##', '..........##', '..........#.',
    '############', '############', '############', '#####..#####', '#####..#####', '#####..#####', '############', '############', '############',
  ] },
  { state: 'locked', aspect: 86 / 112, mask: [
    '....####....', '...######...', '..##....##..', '.##......##.', '.##......##.', '.##......##.', '.##......##.',
    '############', '############', '############', '#####..#####', '#####..#####', '#####..#####', '############', '############', '############',
  ] },
  { state: 'in-progress', aspect: 110 / 101, mask: [
    '..######....', '.#######....', '########....', '########....', '########....', '#########...', '##########..',
    '##########..', '##########..', '##########..', '##########..', '##########..', '###########.', '########..##', '########..##', '########....',
  ] },
] as const;

/** Use the row's icon when it is legible, with the lead tile's fill as a fallback for cropped screenshots. */
export function techRowStatus(image: ImageData, tiles: readonly Tile[], panelRight = image.width, comparison?: Tile): TechScreenshotRow['state'] {
  return researchRowSymbol(image, tiles, panelRight) ?? techRowFill(image, tiles, comparison);
}

function researchRowSymbol(image: ImageData, tiles: readonly Tile[], panelRight = image.width): TechScreenshotRow['state'] | undefined {
  const first = tiles[0];
  if (!first) return undefined;
  const last = tiles.at(-1)!;
  const { size } = first;
  const left = Math.max(last.x + last.size + Math.round(size * .07), panelRight - Math.round(size * 1.2));
  const top = Math.max(0, first.y + Math.round(size * .1));
  const width = panelRight - left;
  const height = Math.min(image.height, first.y + Math.round(size * .9)) - top;
  if (width < size * .24 || height < size * .4) return undefined;

  const levels = Uint8Array.from({ length: width * height }, (_, i) =>
    brightness(image.data, ((top + Math.floor(i / width)) * image.width + left + i % width) * 4));
  const ordered = levels.slice().sort();
  const threshold = Math.max(83, ordered[Math.floor(ordered.length / 2)] + 35);
  // JPEG can leave a fringe around the marker and distort its bounding box.
  return matchRowSymbol(levels, width, height, size, threshold)?.state ??
    matchRowSymbol(levels, width, height, size, threshold + 15)?.state;
}

function matchRowSymbol(levels: Uint8Array, width: number, height: number, size: number, threshold: number) {
  const foreground = levels.map(level => Number(level >= threshold));
  const remaining = foreground.slice();
  let best: { state: TechScreenshotRow['state']; score: number } | undefined;
  for (let start = 0; start < remaining.length; start++) {
    if (!remaining[start]) continue;
    const queue = [start];
    remaining[start] = 0;
    let xMin = width, xMax = 0, yMin = height, yMax = 0;
    for (let index = 0; index < queue.length; index++) {
      const current = queue[index];
      const x = current % width, y = Math.floor(current / width);
      xMin = Math.min(xMin, x); xMax = Math.max(xMax, x);
      yMin = Math.min(yMin, y); yMax = Math.max(yMax, y);
      for (const neighbor of [x > 0 ? current - 1 : -1, x + 1 < width ? current + 1 : -1, current - width, current + width]) {
        if (!remaining[neighbor]) continue;
        remaining[neighbor] = 0;
        queue.push(neighbor);
      }
    }
    const w = xMax - xMin + 1;
    const lastRow = queue.filter(index => index >= yMax * width).length;
    const precedingRow = queue.filter(index => Math.floor(index / width) === yMax - 1).length;
    // Drop a sparse JPEG fringe below a solid marker body before normalizing the shape.
    if (lastRow <= w * .25 && precedingRow >= w * .75) yMax--;
    const h = yMax - yMin + 1;
    if (w < size * .22 || w > size * .55 || h < size * .26 || h > size * .57 || queue.length < w * h * .37) continue;
    const aspect = w / h;
    const sample = Array.from({ length: 16 }, (_, y) => Array.from({ length: 12 }, (_, x) =>
      foreground[(yMin + Math.floor((y + .5) * h / 16)) * width + xMin + Math.floor((x + .5) * w / 12)]));
    const matches = rowSymbols.filter(symbol => Math.abs(symbol.aspect - aspect) < .24).map(symbol => {
      let overlap = 0, union = 0;
      sample.forEach((row, y) => row.forEach((pixel, x) => {
        const present = symbol.mask[y][x] === '#';
        const weight = y < 7 ? 2 : 1;
        if (present || pixel) union += weight;
        if (present && pixel) overlap += weight;
      }));
      return { state: symbol.state, score: overlap / union };
    }).sort((a, b) => b.score - a.score);
    const [match, other] = matches;
    // At small scales the locks can score similarly. The open shackle has a right stem only.
    const shackle = sample.slice(4, 7);
    const leftStem = shackle.filter(row => row.slice(0, 4).some(Boolean)).length;
    const rightStem = shackle.filter(row => row.slice(8).some(Boolean)).length;
    const distinctShackle = match?.state === 'complete' && other?.state === 'locked' &&
      match.score >= .84 && match.score > other.score && leftStem === 0 && rightStem === shackle.length;
    if (match && match.score >= .74 && (match.score - (other?.score ?? 0) >= .055 || distinctShackle) &&
      match.score > (best?.score ?? 0)) best = match;
  }
  return best;
}

function silhouette(pixels: ImageData, reference: boolean): Float32Array {
  const values = new Float32Array(GRID_SAMPLE ** 2);
  const image = pixels.data;
  const border: number[] = [];
  if (!reference) {
    for (let y = 0; y < GRID_SAMPLE; y++) {
      const row = y * GRID_SAMPLE * 4;
      border.push(brightness(image, row + 4), brightness(image, row + (GRID_SAMPLE - 2) * 4));
    }
    border.sort((a, b) => a - b);
  }
  const threshold = Math.max(145, (border[Math.floor(border.length / 2)] ?? 0) + 20);
  for (let index = 0; index < values.length; index++) {
    const position = index * 4;
    const light = Math.min(image[position], image[position + 1], image[position + 2]);
    const alpha = reference ? image[position + 3] / 255 : 1;
    values[index] = Math.max(0, light - threshold) * alpha;
  }
  return reference ? values : normalize(values);
}

function normalize(values: Float32Array): Float32Array {
  let total = 0;
  for (const value of values) total += value ** 2;
  const norm = Math.sqrt(total) || 1;
  return values.map(value => value / norm);
}

interface IconTemplate { size: number; vector: Float32Array; channels: number; }
interface ArtworkTemplate { aspect: number; background: number; vector: Float32Array; }
interface IconMatch {
  name: string; branch: TechBranch; score: number; color: number; neutral: number; appearance?: number;
}
type IconIndex = Array<{
  name: string; branch: TechBranch; templates: IconTemplate[]; colors?: IconTemplate[];
  url?: string; artworks?: (ArtworkTemplate | undefined)[];
}>;

function chroma(pixels: ImageData): Float32Array | undefined {
  const image = pixels.data;
  const color = new Float32Array(GRID_SAMPLE ** 2 * 2);
  let painted = 0;
  for (let index = 0; index < color.length / 2; index++) {
    const position = index * 4;
    const alpha = image[position + 3] / 255;
    const blue = image[position + 2];
    color[index * 2] = (image[position] - blue) * alpha;
    color[index * 2 + 1] = (image[position + 1] - blue) * alpha;
    if (Math.max(Math.abs(color[index * 2]), Math.abs(color[index * 2 + 1])) >= 32) painted++;
  }
  return painted >= GRID_SAMPLE ** 2 * 0.08 ? color : undefined;
}

/** Align the artwork by its bounds and retain midtones below the silhouette threshold. */
function artwork(pixels: ImageData, referenceBackground?: number): ArtworkTemplate | undefined {
  const { data } = pixels;
  const reference = referenceBackground !== undefined;
  const background = reference ? [referenceBackground, referenceBackground, referenceBackground] : [0, 1, 2].map(channel => {
    const border: number[] = [];
    const inset = 2, edge = GRID_SAMPLE - inset - 1;
    for (let i = inset; i <= edge; i++) {
      border.push(data[(inset * GRID_SAMPLE + i) * 4 + channel], data[(edge * GRID_SAMPLE + i) * 4 + channel],
        data[(i * GRID_SAMPLE + inset) * 4 + channel], data[(i * GRID_SAMPLE + edge) * 4 + channel]);
    }
    return border.sort((a, b) => a - b)[Math.floor(border.length / 2)];
  });
  const contrast = (x: number, y: number, channel: number): number => {
    const index = (y * GRID_SAMPLE + x) * 4;
    return (data[index + channel] - background[channel]) * (reference ? data[index + 3] / 255 : 1);
  };
  let left = GRID_SAMPLE, top = GRID_SAMPLE, right = 0, bottom = 0, count = 0;
  const inset = reference ? 0 : 2;
  for (let y = inset; y < GRID_SAMPLE - inset; y++) for (let x = inset; x < GRID_SAMPLE - inset; x++) {
    if (Math.max(Math.abs(contrast(x, y, 0)), Math.abs(contrast(x, y, 1)), Math.abs(contrast(x, y, 2))) < 40) continue;
    left = Math.min(x, left); right = Math.max(x, right);
    top = Math.min(y, top); bottom = Math.max(y, bottom);
    count++;
  }
  const width = right - left + 1, height = bottom - top + 1;
  if (width < 6 || height < 6 || count < 32) return;
  const values = new Float32Array(ARTWORK_SAMPLE ** 2 * 3);
  for (let y = 0; y < ARTWORK_SAMPLE; y++) for (let x = 0; x < ARTWORK_SAMPLE; x++) {
    const sx = left + x * (width - 1) / (ARTWORK_SAMPLE - 1);
    const sy = top + y * (height - 1) / (ARTWORK_SAMPLE - 1);
    const x0 = Math.floor(sx), y0 = Math.floor(sy), dx = sx - x0, dy = sy - y0;
    const x1 = Math.min(x0 + 1, right), y1 = Math.min(y0 + 1, bottom);
    for (let c = 0; c < 3; c++) {
      values[(y * ARTWORK_SAMPLE + x) * 3 + c] =
        (1 - dy) * ((1 - dx) * contrast(x0, y0, c) + dx * contrast(x1, y0, c)) +
        dy * ((1 - dx) * contrast(x0, y1, c) + dx * contrast(x1, y1, c));
    }
  }
  return {
    aspect: width / height, background: (background[0] + background[1] + background[2]) / 3,
    vector: normalize(values),
  };
}

function compareArtwork(sample: ArtworkTemplate | undefined, reference: ArtworkTemplate | undefined): number {
  if (!sample || !reference) return 0;
  const aspect = Math.min(sample.aspect / reference.aspect, reference.aspect / sample.aspect);
  if (aspect < .8) return 0;
  let score = 0;
  for (let i = 0; i < sample.vector.length; i++) score += sample.vector[i] * reference.vector[i];
  return score * (.8 + .2 * aspect);
}

function scaledTemplates(values: ArrayLike<number>, channels = 1): IconTemplate[] {
  return ICON_SIZES.map(size => {
    const vector = new Float32Array(size ** 2 * channels);
    for (let y = 0; y < size; y++) {
      for (let x = 0; x < size; x++) {
        const sampleX = (x + .5) * GRID_SAMPLE / size - .5;
        const sampleY = (y + .5) * GRID_SAMPLE / size - .5;
        const x0 = Math.floor(sampleX), y0 = Math.floor(sampleY);
        const dx = sampleX - x0, dy = sampleY - y0;
        for (let channel = 0; channel < channels; channel++) {
          const start = (y0 * GRID_SAMPLE + x0) * channels + channel;
          vector[(y * size + x) * channels + channel] = (1 - dy) * ((1 - dx) * values[start] + dx * values[start + channels]) +
            dy * ((1 - dx) * values[start + GRID_SAMPLE * channels] + dx * values[start + (GRID_SAMPLE + 1) * channels]);
        }
      }
    }
    return { size, vector: normalize(vector), channels };
  });
}

function compareIcon(vector: Float32Array, template: IconTemplate, dx: number, dy: number): number {
  const { size, vector: reference, channels } = template;
  const start = Math.floor((GRID_SAMPLE - size) / 2);
  if (start + dx < 0 || start + dy < 0 || start + dx + size > GRID_SAMPLE || start + dy + size > GRID_SAMPLE) return 0;
  let score = 0;
  for (let y = 0; y < size; y++) {
    const top = ((start + dy + y) * GRID_SAMPLE + start + dx) * channels;
    for (let x = 0; x < size * channels; x++) score += reference[y * size * channels + x] * vector[top + x];
  }
  return score;
}

function canvas(width: number, height: number): CanvasRenderingContext2D {
  const element = document.createElement('canvas');
  element.width = width;
  element.height = height;
  const context = element.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Image analysis is unavailable in this browser.');
  return context;
}

function loadReference(url: string): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = url;
  return image.decode().then(() => image, () => null);
}

async function decodeScreenshot(url: string): Promise<{ image: HTMLImageElement; context: CanvasRenderingContext2D }> {
  const image = await loadReference(url);
  if (!image) throw new Error('Could not read this image.');
  const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const context = canvas(Math.max(1, Math.round(image.naturalWidth * scale)), Math.max(1, Math.round(image.naturalHeight * scale)));
  context.drawImage(image, 0, 0, context.canvas.width, context.canvas.height);
  return { image, context };
}

export async function screenshotFingerprint(url: string): Promise<string> {
  const { context } = await decodeScreenshot(url);
  const { width, height } = context.canvas;
  // Clipboard PNGs may be re-encoded by the browser. Compare decoded pixels.
  const pixels = context.getImageData(0, 0, width, height);
  const digest = await crypto.subtle.digest('SHA-256', new Uint8Array(pixels.data));
  return `${width}x${height}:${Array.from(new Uint8Array(digest)).join(',')}`;
}

async function loadVanillaReferences(url: string, names: ReadonlyMap<string, TechBranch>): Promise<IconIndex> {
  if (!url) return [];
  try {
    const response = await fetch(url);
    if (!response.ok) return [];
    const data = await response.json();
    if (data.sampleSize !== GRID_SAMPLE || !Array.isArray(data.icons)) return [];
    return data.icons.flatMap((entry: unknown) => {
      if (!Array.isArray(entry) || typeof entry[0] !== 'string' || typeof entry[1] !== 'string' ||
        !names.has(techKey(entry[0]))) return [];
      const pixels = Uint8Array.from(atob(entry[1]), character => character.charCodeAt(0));
      return pixels.length === GRID_SAMPLE ** 2 ? [{ name: entry[0], branch: names.get(techKey(entry[0]))!, templates: scaledTemplates(pixels) }] : [];
    });
  } catch { return []; }
}

export async function buildTechIconIndex(references: readonly TechIconReference[], vanillaUrl = ''): Promise<IconIndex> {
  const vanilla = loadVanillaReferences(vanillaUrl, new Map(references.map(reference => [techKey(reference.name), reference.branch])));
  const context = canvas(GRID_SAMPLE, GRID_SAMPLE);
  const index: IconIndex = [];
  for (let offset = 0; offset < references.length; offset += 24) {
    const batch = references.slice(offset, offset + 24);
    const images = await Promise.all(batch.map(reference => loadReference(reference.url)));
    images.forEach((image, position) => {
      if (!image) return;
      context.clearRect(0, 0, GRID_SAMPLE, GRID_SAMPLE);
      context.drawImage(image, 0, 0, GRID_SAMPLE, GRID_SAMPLE);
      const pixels = context.getImageData(0, 0, GRID_SAMPLE, GRID_SAMPLE);
      const colors = chroma(pixels);
      index.push({
        ...batch[position], templates: scaledTemplates(silhouette(pixels, true)),
        colors: colors ? scaledTemplates(colors, 2) : undefined,
        artworks: ARTWORK_BACKGROUNDS.map(background => artwork(pixels, background)),
      });
    });
  }
  return index.concat(await vanilla);
}

function matchIcon(pixels: ImageData, references: IconIndex, nearTop = false): IconMatch[] {
  const vector = silhouette(pixels, false);
  const colored = chroma(pixels);
  const colors = colored ? normalize(colored) : undefined;
  const sampleArtwork = artwork(pixels);
  const backgroundIndex = Number((sampleArtwork?.background ?? 0) > (ARTWORK_BACKGROUNDS[0] + ARTWORK_BACKGROUNDS[1]) / 2);
  // A clipped first row moves the visible icon above the usual position.
  const offsets = !colors || nearTop ? [-2, 0, 1, 2] : [1];
  const coarse = references.map(reference => {
    const appearance = compareArtwork(sampleArtwork, reference.artworks?.[backgroundIndex]);
    const aligned = Math.max(...reference.templates.map((template, index) => {
      let aligned = 0;
      for (const dy of offsets) {
        const neutral = compareIcon(vector, template, 0, dy);
        const color = colors && reference.colors ? compareIcon(colors, reference.colors[index], 0, dy) : 0;
        aligned = Math.max(aligned, colors ? .65 * neutral + .35 * color : neutral);
      }
      return aligned;
    }));
    return { reference, appearance, score: Math.max(aligned, .9 * appearance) };
  }).sort((a, b) => b.score - a.score);
  const sorted = new Map<string, IconMatch>();
  for (const { reference, appearance } of coarse.slice(0, 18)) {
    let best = { score: 0, neutral: 0, color: 0 };
    for (const [index, template] of reference.templates.entries()) {
      for (const dx of [-2, -1, 0, 1, 2]) {
        for (const dy of [-2, -1, 0, 1, 2]) {
          const neutral = compareIcon(vector, template, dx, dy);
          const color = colors && reference.colors ? compareIcon(colors, reference.colors[index], dx, dy) : 0;
          const score = colors ? .65 * neutral + .35 * color : neutral;
          if (score > best.score) best = { score, color, neutral };
        }
      }
    }
    const key = techKey(reference.name);
    const previous = sorted.get(key);
    const scores = previous && previous.score > best.score ? previous : best;
    sorted.set(key, {
      name: reference.name, branch: reference.branch, score: scores.score, color: scores.color, neutral: scores.neutral,
      appearance: Math.max(previous?.appearance ?? 0, appearance),
    });
  }
  return [...sorted.values()].sort((a, b) => b.score - a.score);
}

export function confidentMatch(matches: readonly IconMatch[], branch?: TechBranch): IconMatch | undefined {
  const candidates = branch ? matches.filter(match => match.branch === branch) : matches;
  const [best, alternative] = candidates;
  if (!best) return undefined;
  // Cropping to the artwork bounds can make two white hulls look alike at different scales.
  const appearanceCandidates = best.score >= .93
    ? candidates.filter(match => match.color || match.score >= best.score - .04)
    : candidates;
  const [visual, rival] = [...appearanceCandidates].sort((a, b) => (b.appearance ?? 0) - (a.appearance ?? 0));
  if (visual && (visual.appearance ?? 0) >= .9) {
    const gap = (visual.appearance ?? 0) - (rival?.appearance ?? 0);
    if (gap >= .045 || (gap >= .035 && visual.color >= .95 && visual.color - (rival?.color ?? 0) >= .02)) return visual;
  }
  const [combined, competitor] = appearanceCandidates.map(match => ({
    match, score: .5 * (match.appearance ?? 0) + (match.color ? .35 * match.color + .15 * match.neutral : .5 * match.neutral),
  })).sort((a, b) => b.score - a.score);
  if (combined && combined.score - (competitor?.score ?? 0) >= .04) {
    const { match } = combined;
    const appearance = match.appearance ?? 0;
    if (match.color >= .93 && match.neutral >= .4 && appearance >= .75) return match;
    if (match.color >= .83 && match.neutral >= .7 && appearance >= .82) return match;
    if (!match.color && match.neutral >= .86 && appearance >= .82) return match;
  }
  const gap = best.score - (alternative?.score ?? 0);
  if (best.color >= 0.88 && best.neutral >= 0.53 && gap >= 0.028) return best;
  return best.score >= 0.90 && gap >= 0.023 ? best : undefined;
}

function clearCorner(values: Float32Array, width: number, channels: number, corner: number): void {
  for (let y = 0; y < corner; y++) values.fill(0, y * width * channels, (y * width + corner) * channels);
}

/** Both vectors are normalized. Remove the hidden energy from the aligned reference as well. */
function alignedContrast(
  target: Float32Array, width: number, template: IconTemplate, x: number, y: number, ignoredCorner: number,
): number {
  const { size, vector, channels } = template;
  const stride = size * channels;
  let score = 0, excludedEnergy = 0;
  for (let dy = 0; dy < size; dy++) {
    const start = ((y + dy) * width + x) * channels;
    const row = dy * stride;
    const omit = y + dy < ignoredCorner ? Math.max(0, ignoredCorner - x) * channels : 0;
    for (let dx = 0; dx < omit; dx++) excludedEnergy += vector[row + dx] ** 2;
    for (let dx = omit; dx < stride; dx++) score += vector[row + dx] * target[start + dx];
  }
  return excludedEnergy <= .4 ? score / Math.sqrt(1 - excludedEnergy) : 0;
}

/** Compare internal edges after alignment when two otherwise similar structures are close. */
function alignedEdges(target: Float32Array, reference: Float32Array, originX: number, originY: number, size: number, ignoredCorner: number): number {
  const luminance = (pixels: Float32Array, index: number) => pixels[index] + 2 * pixels[index + 1] + pixels[index + 2];
  let product = 0, sampleEnergy = 0, referenceEnergy = 0;
  for (let y = 1; y < size - 1; y++) for (let x = 1; x < size - 1; x++) {
    if (originX + x <= ignoredCorner && originY + y <= ignoredCorner) continue;
    const sample = ((originY + y) * DETAIL_SAMPLE + originX + x) * 3;
    const original = (y * size + x) * 3;
    const sx = luminance(target, sample + 3) - luminance(target, sample - 3);
    const sy = luminance(target, sample + DETAIL_SAMPLE * 3) - luminance(target, sample - DETAIL_SAMPLE * 3);
    const rx = luminance(reference, original + 3) - luminance(reference, original - 3);
    const ry = luminance(reference, original + size * 3) - luminance(reference, original - size * 3);
    product += sx * rx + sy * ry;
    sampleEnergy += sx * sx + sy * sy;
    referenceEnergy += rx * rx + ry * ry;
  }
  return product / (Math.sqrt(sampleEnergy * referenceEnergy) || 1);
}

function detailScore(image: HTMLImageElement, target: Float32Array, background: readonly number[], context: CanvasRenderingContext2D, ignoredCorner = 0) {
  let best: { score: number; x: number; y: number; size: number; template?: IconTemplate } = { score: 0, x: 0, y: 0, size: 50 };
  const search = (size: number, xPositions: number[], yPositions: number[], phaseX = 0, phaseY = 0) => {
    const extent = Math.ceil(size + Math.max(phaseX, phaseY));
    if (extent > DETAIL_SAMPLE) return;
    context.clearRect(0, 0, extent, extent);
    context.drawImage(image, phaseX, phaseY, size, size);
    const ref = context.getImageData(0, 0, extent, extent).data;
    const vector = normalize(Float32Array.from({ length: extent * extent * 3 }, (_, i) => {
      const start = Math.floor(i / 3) * 4;
      return (ref[start + i % 3] - background[i % 3]) * ref[start + 3] / 255;
    }));
    const template = { size: extent, vector, channels: 3 };
    for (const x of xPositions) for (const y of yPositions) {
      if (x < 0 || y < 0 || x + extent > DETAIL_SAMPLE || y + extent > DETAIL_SAMPLE) continue;
      const score = alignedContrast(target, DETAIL_SAMPLE, template, x, y, ignoredCorner);
      if (score > best.score) best = { score, size, x, y, template };
    }
  };
  for (const size of [42, 46, 50, 54, 58, 62]) {
    const center = Math.floor((DETAIL_SAMPLE - size) / 2);
    const positions = [-4, -2, 0, 2, 4, 6].map(delta => center + delta);
    search(size, positions, positions);
  }
  const { size, x, y } = best;
  for (const refinement of [-2, -1, 0, 1, 2]) search(size + refinement, [x - 1, x, x + 1], [y - 1, y, y + 1]);
  // Half-pixel fits preserve fine outlines once the original image has been scaled into a compact tile.
  const refined = best;
  for (const size of [refined.size - .5, refined.size, refined.size + .5]) {
    for (const [phaseX, phaseY] of [[0, 0], [.5, 0], [0, .5], [.5, .5]]) {
      search(size, [refined.x - 1, refined.x], [refined.y - 1, refined.y], phaseX, phaseY);
    }
  }
  return {
    score: best.score,
    edges: best.template ? alignedEdges(target, best.template.vector, best.x, best.y, best.template.size, ignoredCorner) : 0,
    fit: best.template && { x: best.x, y: best.y, size: best.size },
  };
}

export function wallFaceTier(contrast: Float32Array, fit: { x: number; y: number; size: number }): string | undefined {
  const { x, y, size } = fit;
  const luminance = (column: number, row: number) => {
    const index = (row * DETAIL_SAMPLE + column) * 3;
    return contrast[index] + 2 * contrast[index + 1] + contrast[index + 2];
  };
  const face: number[] = [];
  for (let column = Math.ceil(x + size * .14); column <= Math.floor(x + size * .83); column++) {
    const slope = (column - x) / size;
    for (let row = Math.ceil(y + size * (.34 + .16 * slope)); row <= Math.floor(y + size * (.51 + .21 * slope)); row++) {
      face.push(luminance(column, row));
    }
  }
  const post: number[] = [];
  for (let column = Math.ceil(x + size * .87); column <= Math.floor(x + size * .95); column++) {
    for (let row = Math.ceil(y + size * .43); row <= Math.floor(y + size * .68); row++) {
      post.push(luminance(column, row));
    }
  }
  // The concrete face is as bright as its post. The wooden face is darker even when the slats blur.
  post.sort((a, b) => a - b);
  const brightPost = post[Math.floor(post.length * .8)];
  if (brightPost <= 0) return;
  const ratio = median(face) / brightPost;
  if (ratio >= .7 && ratio <= .955) return WALL_TIERS[0];
  if (ratio >= .975 && ratio <= 1.12) return WALL_TIERS[1];
}

export function confidentDetailedMatch(matches: readonly { name: string; score: number; edges: number; appearance?: number }[]): string | undefined {
  const scored = [...matches].sort((a, b) => b.score - a.score);
  const [best, alternative] = scored;
  if (!best) return;
  const gap = best.score - (alternative?.score ?? 0);
  if (best.score >= .88 && (gap >= .045 || best.score >= .95 && gap >= .025)) return best.name;
  if (best.score >= .86 && best.edges >= .78 && (best.appearance ?? 0) >= .8 && gap >= .07) return best.name;
  if (best.score >= .84 && best.edges >= .65 && (best.appearance ?? 0) >= .88 && gap >= .12) return best.name;
  // A near tie needs agreement from the full icon and its interior edges.
  const closestEdges = Math.max(...scored.slice(1).filter(match => best.score - match.score < .025).map(match => match.edges));
  if (best.score >= .96 && best.edges >= .75 && gap >= .008 && best.edges - closestEdges >= .05) return best.name;
  if (best.score >= .975 && best.edges >= .8 && best.edges - closestEdges >= .045) return best.name;
}

/** Compare original icon artwork at a higher resolution when quick matching is inconclusive. */
async function verifyIcon(
  pixels: ImageData, matches: readonly IconMatch[], branch: TechBranch | undefined, references: ReadonlyMap<string, string[]>,
  findBadgeCandidates: () => readonly string[],
): Promise<string | undefined> {
  const candidates = matches.filter(match => (!branch || match.branch === branch) &&
        references.has(techKey(match.name)) && (match.score >= .56 || (match.appearance ?? 0) >= .74))
    .sort((a, b) => Math.max(b.score, b.appearance ?? 0) - Math.max(a.score, a.appearance ?? 0)).slice(0, 4);
  const { data } = pixels;
  const background = [0, 1, 2].map(channel => {
    const border: number[] = [];
    for (let i = 4; i < DETAIL_SAMPLE - 4; i++) {
      for (const offset of [3, DETAIL_SAMPLE - 4]) {
        border.push(data[(offset * DETAIL_SAMPLE + i) * 4 + channel], data[(i * DETAIL_SAMPLE + offset) * 4 + channel]);
      }
    }
    return border.sort((a, b) => a - b)[Math.floor(border.length / 2)];
  });
  const target = new Float32Array(DETAIL_SAMPLE ** 2 * 3);
  for (let y = 2; y < DETAIL_SAMPLE - 2; y++) for (let x = 2; x < DETAIL_SAMPLE - 2; x++) {
    const i = y * DETAIL_SAMPLE + x;
    for (let c = 0; c < 3; c++) target[i * 3 + c] = data[i * 4 + c] - background[c];
  }
  const context = canvas(DETAIL_SAMPLE, DETAIL_SAMPLE);
  const scoreCandidates = async (names: readonly string[], ignoredCorner = 0) => {
    const vector = normalize(target);
    return Promise.all(names.map(async name => {
      const images = await Promise.all((references.get(techKey(name)) ?? []).map(loadReference));
      let best: ReturnType<typeof detailScore> = { score: 0, edges: 0, fit: undefined };
      for (const image of images) {
        if (!image) continue;
        const fit = detailScore(image, vector, background, context, ignoredCorner);
        if (fit.score > best.score) best = fit;
      }
      return { name, ...best };
    }));
  };
  const namesToVerify = candidates.map(({ name }) => name);
  if (namesToVerify.some(name => WALL_TIERS.includes(name))) namesToVerify.push(...WALL_TIERS);
  const scores = await scoreCandidates([...new Set(namesToVerify)]);
  const [bestFit, alternative, other] = [...scores].sort((a, b) => b.score - a.score);
  // Ask the wall surface to break a tie only once both silhouettes have been fitted.
  if (bestFit?.fit && alternative && WALL_TIERS.includes(bestFit.name) &&
      WALL_TIERS.includes(alternative.name) && alternative.score >= .92 &&
      bestFit.score - alternative.score <= .045 && alternative.score - (other?.score ?? 0) >= .055) {
    return wallFaceTier(target, bestFit.fit);
  }
  const verified = confidentDetailedMatch(scores.map(score => ({
    ...score, appearance: candidates.find(candidate => candidate.name === score.name)?.appearance,
  })));
  if (verified || branch === 'vehicles') return verified;
  const badgeCandidates = findBadgeCandidates();
  if (!badgeCandidates.length) return;
  clearCorner(target, DETAIL_SAMPLE, 3, BADGE_CORNER);
  const names = [...new Set([...badgeCandidates, ...candidates.map(({ name }) => name)])];
  const [best, rival] = (await scoreCandidates(names, BADGE_CORNER)).sort((a, b) => b.score - a.score);
  const gap = best.score - (rival?.score ?? 0);
  if ((best.score >= .90 && best.edges >= .65 && gap >= .055) ||
      (best.score >= .88 && best.edges >= .80 && gap >= .08) ||
      (best.score >= .865 && best.edges >= .78 && gap >= .15)) return best.name;
}

function badgeCandidates(pixels: ImageData, references: IconIndex): string[] {
  const chromatic = chroma(pixels);
  if (!chromatic) return [];
  const corner = Math.ceil(BADGE_CORNER * GRID_SAMPLE / DETAIL_SAMPLE);
  const neutral = silhouette(pixels, false);
  clearCorner(neutral, GRID_SAMPLE, 1, corner);
  clearCorner(chromatic, GRID_SAMPLE, 2, corner);
  const shape = normalize(neutral), color = normalize(chromatic);
  const ranked = references.filter(ref => ref.branch === 'equipment' && ref.url && ref.colors).map(ref => {
    let score = 0;
    for (const [index, template] of ref.templates.entries()) {
      const center = Math.floor((GRID_SAMPLE - template.size) / 2);
      for (const x of [center - 2, center, center + 2]) for (const y of [center - 2, center, center + 2]) {
        if (x < 0 || y < 0 || x + template.size > GRID_SAMPLE || y + template.size > GRID_SAMPLE) continue;
        const shapeScore = alignedContrast(shape, GRID_SAMPLE, template, x, y, corner);
        const colorScore = alignedContrast(color, GRID_SAMPLE, ref.colors![index], x, y, corner);
        score = Math.max(score, .5 * shapeScore + .5 * colorScore);
      }
    }
    return { name: ref.name, score };
  }).sort((a, b) => b.score - a.score).map(({ name }) => name);
  return [...new Set(ranked)].slice(0, 5);
}

/** The two facility tiers share a sprite. An isolated completed occurrence guarantees at least Tier 2. */
export function resolveFacilityTiers(rows: readonly (TechScreenshotRow & { panel: number })[]): TechScreenshotRow[] {
  const seen = new Set<number>();
  return rows.map(({ panel, state, cells }) => {
    if (state !== 'complete' || !cells.some(cell => cell.suggestion === FACILITY_TIER_TECH[2])) return { state, cells };
    if (seen.has(panel)) {
      return { state, cells: cells.map(cell => cell.suggestion === FACILITY_TIER_TECH[2]
        ? { suggestion: FACILITY_TIER_TECH[3] } : cell) };
    }
    seen.add(panel);
    return { state, cells };
  });
}

function alignTechColumns(row: readonly Tile[], rows: readonly Tile[][]): Tile[] {
  const peers = rows.filter(other => Math.abs(row[0].x - other[0].x) <= 8);
  if (peers.length < 3) return [...row];
  const size = median(peers.flatMap(other => other.map(tile => tile.size)));
  return row.map((tile, column) => {
    const starts = peers.flatMap(other => {
      const peer = other[column];
      return peer && Math.abs(peer.x - tile.x) <= size * .12 ? [peer.x] : [];
    });
    // Repeated columns give a steadier crop when an icon obscures the side of its own tile.
    return starts.length >= 3 ? { x: median(starts), y: tile.y, size } : tile;
  });
}

interface ResearchPanel {
  x: number;
  y: number;
  pixels: ImageData;
  rows: Tile[][];
  states: TechScreenshotRow['state'][];
}

/** Find the grey title strip, then require research symbols next to its tile rows. */
function findResearchPanel(source: CanvasRenderingContext2D, image: ImageData): ResearchPanel | undefined {
  const { width, height, data } = image;
  const strips: Array<{ left: number; right: number; top: number; bottom: number }> = [];
  const tolerance = Math.max(3, Math.round(width * .008));
  const gap = Math.max(2, Math.round(width * .004));
  for (let y = 0; y < height; y += 2) {
    let left = -1, right = -1;
    for (let x = 0; x <= width; x++) {
      const i = (y * width + x) * 4;
      if (x < width && data[i] >= 100 &&
          Math.max(data[i], data[i + 1], data[i + 2]) - Math.min(data[i], data[i + 1], data[i + 2]) <= 18) {
        if (left < 0) left = x;
        right = x;
        continue;
      }
      if (left < 0 || (x < width && x - right <= gap)) continue;
      if (right - left >= width * .19 && right - left <= width * .86) {
        const previous = strips.find(strip => y - strip.bottom <= 4 &&
          Math.abs(strip.left - left) <= tolerance && Math.abs(strip.right - right) <= tolerance);
        if (previous) previous.bottom = y;
        else strips.push({ left, right, top: y, bottom: y });
      }
      left = -1;
    }
  }
  const headers = strips.filter(strip => strip.bottom - strip.top >= Math.max(6, (strip.right - strip.left) * .012))
    .sort((a, b) => (b.right - b.left) * Math.min(32, b.bottom - b.top) - (a.right - a.left) * Math.min(32, a.bottom - a.top));
  for (const { left, right, bottom } of headers.slice(0, 10)) {
    const panelWidth = right - left + 1;
    const y = bottom + 1;
    const panelHeight = Math.min(height - y, Math.ceil(panelWidth * .66));
    if (panelHeight < panelWidth * .25) continue;
    const pixels = source.getImageData(left, y, panelWidth, panelHeight);
    const rows = findTechRows(pixels, 0).filter(row => row[0].x < panelWidth * .09);
    const states = rows.map(row => researchRowSymbol(pixels, row) ?? 'unverified');
    const marked = states.flatMap((state, index) => state === 'unverified' ? [] : [index]);
    if (marked.length < 2 || rows[marked[0]][0].y > panelWidth * .24) continue;
    const end = marked.at(-1)! + 1;
    return { x: left, y, pixels, rows: rows.slice(marked[0], end), states: states.slice(marked[0], end) };
  }
}

export async function scanTechImage(url: string, references: IconIndex): Promise<TechScreenshotRow[]> {
  const { image, context: source } = await decodeScreenshot(url);
  const full = source.getImageData(0, 0, source.canvas.width, source.canvas.height);
  const panel = findResearchPanel(source, full);
  const pixels = panel?.pixels ?? full;
  const sample = canvas(GRID_SAMPLE, GRID_SAMPLE);
  const detail = canvas(DETAIL_SAMPLE, DETAIL_SAMPLE);
  const scaleX = image.naturalWidth / full.width, scaleY = image.naturalHeight / full.height;
  const split = panel ? 0 : findPanelSplit(pixels);
  const rows = panel?.rows ?? findTechRows(pixels, split);
  const drawTile = (context: CanvasRenderingContext2D, { x, y, size }: Tile, resolution: number) => {
    context.clearRect(0, 0, resolution, resolution);
    context.drawImage(image, (x + (panel?.x ?? 0)) * scaleX, (y + (panel?.y ?? 0)) * scaleY,
      size * scaleX, size * scaleY, 0, 0, resolution, resolution);
  };
  const referenceUrls = new Map<string, string[]>();
  for (const { name, url } of references) {
    if (!url) continue;
    const key = techKey(name);
    const urls = referenceUrls.get(key) ?? [];
    urls.push(url);
    referenceUrls.set(key, urls);
  }
  const results = rows.map((row, index) => {
    const first = row[0];
    const comparison = rows.find(candidate => candidate.length >= 2 && Math.abs(first.x - candidate[0].x) <= 8)?.[1];
    const state = panel?.states[index] ?? techRowStatus(pixels, row, split && first.x < split ? split : pixels.width, comparison);
    const tiles = alignTechColumns(row, rows);
    const matches = tiles.map(tile => {
      drawTile(sample, tile, GRID_SAMPLE);
      return matchIcon(sample.getImageData(0, 0, GRID_SAMPLE, GRID_SAMPLE), references, tile.y < tile.size);
    });
    return { tiles, x: first.x, state, matches };
  });
  const matched = await Promise.all(results.map(async result => {
    const votes = { equipment: 0, vehicles: 0 };
    for (const row of results.filter(candidate => Math.abs(result.x - candidate.x) <= 8)) {
      for (const matches of row.matches) {
        const match = confidentMatch(matches);
        if (match) votes[match.branch]++;
      }
    }
    const branch = votes.equipment >= 3 && votes.equipment >= 4 * votes.vehicles ? 'equipment'
      : votes.vehicles >= 3 && votes.vehicles >= 4 * votes.equipment ? 'vehicles' : undefined;
    return {
      panel: split && result.x >= split ? 1 : 0,
      state: result.state,
      cells: await Promise.all(result.matches.map(async (matches, index) => {
        const suggestion = confidentMatch(matches, branch)?.name;
        if (result.state !== 'complete' || (suggestion && !WALL_TIERS.includes(suggestion))) {
          return { suggestion: suggestion ?? '' };
        }
        const tile = result.tiles[index];
        drawTile(detail, tile, DETAIL_SAMPLE);
        const verified = await verifyIcon(detail.getImageData(0, 0, DETAIL_SAMPLE, DETAIL_SAMPLE), matches, branch, referenceUrls, () => {
          drawTile(sample, tile, GRID_SAMPLE);
          return badgeCandidates(sample.getImageData(0, 0, GRID_SAMPLE, GRID_SAMPLE), references);
        });
        return { suggestion: verified ?? '' };
      })),
    };
  }));
  return resolveFacilityTiers(matched);
}

export function clipboardImageFiles(data: DataTransfer | null): File[] {
  if (!data) return [];
  const items = Array.from(data.items ?? []).filter(item => item.kind === 'file' && item.type.startsWith('image/'))
    .map(item => item.getAsFile()).filter((file): file is File => file !== null);
  return items.length ? items : Array.from(data.files ?? []).filter(file => file.type.startsWith('image/'));
}

export function confirmedScreenshotChanges(rows: readonly { status: TechChange['status'] | ''; names: readonly string[] }[], knownNames: ReadonlyMap<string, string>): TechChange[] {
  const changes = new Map<string, TechChange['status']>();
  for (const { status, names } of rows) {
    if (!status) continue;
    for (const input of names) {
      const name = knownNames.get(techKey(input));
      if (name && changes.get(name) !== 'unlocked') changes.set(name, status);
    }
  }
  return [...changes].map(([name, status]) => ({ name, status }));
}
