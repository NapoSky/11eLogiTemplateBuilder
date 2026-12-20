import { webcrypto } from 'node:crypto';
import { buildTechIconIndex, scanTechImage, screenshotFingerprint, type TechIconReference } from '../services/techScreenshot';
import { bitmap, installTechImageFixtures, paint } from './helpers/techImageFixture';

const gray = (shade: number) => [shade, shade, shade, 255] as const;
const size = 52;
const positions = [9, 77, 135, 193];

function mortar(image: ImageData, x = 0, y = 0, colored = true) {
  paint(image, x + 17, y + 11, 12, 31, gray(240));
  paint(image, x + 11, y + 33, 32, 8, gray(225));
  if (colored) paint(image, x + 24, y + 19, 17, 15, [230, 151, 34, 255]);
}

function vehicle(image: ImageData, x = 0, y = 0) {
  paint(image, x + 10, y + 25, 32, 14, gray(230));
  paint(image, x + 19, y + 13, 14, 14, gray(205));
}

const lockBody = [
  '############', '############', '############', '#####..#####', '#####..#####', '#####..#####',
  '############', '############', '############',
];
const glyphs = {
  open: ['.....####...', '....######..', '....#...###.', '.........###', '..........##', '..........##', '.........###', ...lockBody],
  locked: ['....####....', '...######...', '..##....##..', '.##......##.', '.##......##.', '.##......##.', '.##......##.', ...lockBody],
  progress: ['..######....', '.#######....', '########....', '########....', '########....', '#########...', '##########..',
    '##########..', '##########..', '##########..', '##########..', '##########..', '###########.', '########..##', '########..##', '########....'],
};

function drawRows(image: ImageData, x = 0, y = 0, colored = true, icons = true, width = 600): void {
  for (const [index, status] of (['open', 'progress', 'locked'] as const).entries()) {
    const top = y + 8 + index * 69;
    for (const col of positions) paint(image, x + col, top, size, size, gray(col === positions[0] && index === 0 ? 151 : 87));
    paint(image, x + 65, top, 2, size, gray(120));
    mortar(image, x + positions[0], top, colored);
    mortar(image, x + positions[1], top, colored);
    mortar(image, x + positions[2], top, colored);
    if (icons) {
      const glyph = glyphs[status];
      const symbolWidth = status === 'progress' ? 23 : 18;
      const symbolHeight = status === 'progress' ? 22 : 24;
      for (let dy = 0; dy < symbolHeight; dy++) {
        for (let dx = 0; dx < symbolWidth; dx++) {
          if (glyph[Math.floor(dy * 16 / symbolHeight)][Math.floor(dx * 12 / symbolWidth)] === '#') {
            paint(image, x + width - 38 + dx, top + 14 + dy, 1, 1, gray(180));
          }
        }
      }
    }
  }
}

const references: TechIconReference[] = [
  { name: 'Cremari Mortar', branch: 'equipment', url: '/mortar.png' },
  { name: 'Dunne Transport', branch: 'vehicles', url: '/vehicle.png' },
  { name: 'Unknown local asset', branch: 'equipment', url: '/missing.png' },
];
const originalFetch = global.fetch;
const originalSubtle = Object.getOwnPropertyDescriptor(crypto, 'subtle');

beforeEach(() => {
  const mortarIcon = bitmap(size, size);
  mortar(mortarIcon);
  const vehicleIcon = bitmap(size, size);
  vehicle(vehicleIcon);
  const crop = bitmap(600, 216, gray(28));
  drawRows(crop);
  const vanilla = bitmap(600, 216, gray(28));
  drawRows(vanilla, 0, 0, false);
  const full = bitmap(1280, 540, [102, 84, 55, 255]);
  paint(full, 520, 67, 600, 25, gray(149));
  paint(full, 520, 92, 600, 400, gray(28));
  drawRows(full, 520, 93);
  paint(full, 100, 92, 290, 330, gray(42));
  paint(full, 123, 108, 52, 52, gray(105));
  vehicle(full, 123, 108);
  const wide = bitmap(1664, 16, gray(28));
  paint(wide, 776, 0, 112, 16, gray(220));
  installTechImageFixtures(new Map([
    ['/mortar.png', mortarIcon], ['/vehicle.png', vehicleIcon], ['/crop.png', crop], ['/full.png', full],
    ['/blank.png', bitmap(600, 216, gray(28))], ['/restored.png', crop], ['/wide.png', wide],
    ['/vanilla.png', vanilla], ['/ambiguous.png', mortarIcon],
  ]));
  Object.defineProperty(crypto, 'subtle', { configurable: true, value: webcrypto.subtle });
});

afterEach(() => {
  global.fetch = originalFetch;
  if (originalSubtle) Object.defineProperty(crypto, 'subtle', originalSubtle);
  else Reflect.deleteProperty(crypto, 'subtle');
  jest.restoreAllMocks();
});

test('fingerprints decoded pixels across re-encodings and bounds large canvases', async () => {
  const crop = await screenshotFingerprint('/crop.png');
  expect(crop).toMatch(/^600x216:(?:\d+,){31}\d+$/);
  await expect(screenshotFingerprint('/restored.png')).resolves.toBe(crop);
  await expect(screenshotFingerprint('/blank.png')).resolves.not.toBe(crop);
  await expect(screenshotFingerprint('/wide.png')).resolves.toMatch(/^1600x15:/);
  await expect(screenshotFingerprint('/missing.png')).rejects.toThrow('Could not read this image');
});

test('decodes supported local artwork, ignores missing references and scans complete, active and locked rows', async () => {
  const index = await buildTechIconIndex(references);
  expect(index.map(icon => icon.name)).toEqual(['Cremari Mortar', 'Dunne Transport']);
  expect(index[0].colors).toBeDefined();
  expect(index[1].colors).toBeUndefined();
  const results = await scanTechImage('/crop.png', index);
  expect(results.map(result => result.state)).toEqual(['complete', 'in-progress', 'locked']);
  for (const result of results) {
    expect(result.cells.map(cell => cell.suggestion)).toEqual(['Cremari Mortar', 'Cremari Mortar', 'Cremari Mortar', '']);
  }
  await expect(scanTechImage('/blank.png', index)).resolves.toEqual([]);
});

test('isolates the Research window from a full screenshot and ignores inventory artwork', async () => {
  const index = await buildTechIconIndex(references);
  const rows = await scanTechImage('/full.png', index);
  expect(rows.map(result => result.state)).toEqual(['complete', 'in-progress', 'locked']);
  expect(rows[0].cells[0].suggestion).toBe('Cremari Mortar');
  expect(rows.flatMap(result => result.cells.map(cell => cell.suggestion))).not.toContain('Dunne Transport');
});

test('uses valid vanilla vectors if local artwork is missing and ignores malformed or foreign references', async () => {
  const vanilla = bitmap(size, size);
  mortar(vanilla, 0, 0, false);
  const vector = Uint8Array.from({ length: 32 * 32 }, (_, index) => {
    const x = Math.floor((index % 32 + .5) * size / 32);
    const y = Math.floor((Math.floor(index / 32) + .5) * size / 32);
    return vanilla.data[(y * size + x) * 4];
  });
  const encoded = Buffer.from(vector).toString('base64');
  global.fetch = jest.fn().mockResolvedValueOnce({
    ok: true, json: async () => ({
      sampleSize: 32,
      icons: [false, ['Foreign asset', encoded], ['Cremari Mortar', 'AQI='], ['Cremari Mortar', encoded]],
    }),
  });
  const requested = [{ ...references[0], url: '/missing.png' }];
  const index = await buildTechIconIndex(requested, '/vanilla-references.json');
  expect(index.map(icon => icon.name)).toEqual(['Cremari Mortar']);
  const rows = await scanTechImage('/vanilla.png', index);
  expect(rows[0].cells[1].suggestion).toBe('Cremari Mortar');

  jest.mocked(fetch).mockResolvedValueOnce({ ok: false } as Response)
    .mockResolvedValueOnce({ ok: true, json: async () => ({ sampleSize: 16, icons: [] }) } as Response)
    .mockRejectedValueOnce(new Error('Offline'));
  for (let attempt = 0; attempt < 3; attempt++) {
    await expect(buildTechIconIndex(requested, '/vanilla-references.json')).resolves.toEqual([]);
  }
});

test('runs detailed matching for two visually identical assets without unlocking either', async () => {
  const index = await buildTechIconIndex([
    references[0], { ...references[0], name: 'Ambiguous second mortar', url: '/ambiguous.png' },
  ]);
  const rows = await scanTechImage('/crop.png', index);
  expect(rows[0].state).toBe('complete');
  expect(rows[0].cells.every(cell => cell.suggestion === '')).toBe(true);
});
