import { existsSync, readFileSync } from 'node:fs';
import { facilityResearchRequirements } from '../services/facilityRequirements';
import { researchRank } from '../services/techResearchOrder';
import { parseTechNotification } from '../services/techNotification';
import { clearUndoHistory, setUndoScope, undoAction, undoState } from '../services/undo';
import { store } from '../store';
import researchStructures from '../data/techResearchStructures.json';
import {
  clipboardImageFiles, confidentDetailedMatch, confidentMatch, confirmedScreenshotChanges, findTechRows, resolveFacilityTiers,
  techRowFill, techRowStatus, wallFaceTier,
} from '../services/techScreenshot';
import {
  applyTechObservations, emptyTechResearch, emptyTechState, isTechState, migrateTechState, startingTechLabel, techStatus,
  TECH_STORAGE_KEY,
} from '../services/techTracking';

const timestamp = '2026-12-16T12:00:00Z';

describe('Research reference order', () => {
  it('uses the selected faction and branch and leaves items without evidence unplaced', () => {
    expect(researchRank('No.2B Hawthorne', 'warden', 'equipment')).toBeLessThan(researchRank('Huber Lariat 120mm', 'warden', 'equipment')!);
    expect(researchRank('120mm', 'colonial', 'equipment')).toBeUndefined();
    expect(researchRank('300mm', 'warden', 'equipment')).toBeUndefined();
    expect(researchRank('Tier 3 Facilities', 'colonial', 'equipment')).toBeGreaterThan(researchRank('Tier 2 Facilities', 'colonial', 'equipment')!);
    expect(researchRank('BMS Black Bolt', 'warden', 'vehicles')).toBeLessThan(researchRank('Flood Mk. I', 'warden', 'vehicles')!);
    expect(researchRank('Flood Mk. I', 'colonial', 'vehicles')).toBeUndefined();
    expect(researchRank('Huber Lariat 120mm', 'warden', 'vehicles')).toBeUndefined();
    expect(researchRank('Support Bunkers (Tier 3)', 'warden', 'equipment')).toBeUndefined();
  });
});

describe('Tech tracking', () => {
  it('clears both factions in one undoable change while keeping the Tech settings', () => {
    store.restoreTech(null);
    clearUndoHistory();
    setUndoScope('tech');
    try {
      store.setTechTracking(true);
      store.setTechItemStatus('warden', 'Cremari Mortar', 'unlocked');
      store.simulateTech('warden', true);
      store.setTechFaction('colonial');
      store.setTechItemStatus('colonial', 'Fuscina pi.I', 'unlocked');
      const before = store.tech.research;

      (localStorage.setItem as jest.Mock).mockImplementationOnce(() => { throw new Error('Quota'); });
      expect(store.clearTech()).toBe(false);
      expect(store.tech.research).toEqual(before);
      expect(undoState('tech').undo).toBe('Unlock research');

      expect(store.clearTech()).toBe(true);
      const cleared = {
        warden: { ...emptyTechResearch(), resetCount: 1 },
        colonial: { ...emptyTechResearch(), resetCount: 1 },
      };
      expect(store.tech).toMatchObject({ enabled: true, faction: 'colonial', research: cleared });
      expect(JSON.parse(localStorage.getItem(TECH_STORAGE_KEY)!)).toEqual(store.tech);
      expect(undoState('tech').undo).toBe('Clear tech research');

      store.setTechFaction('warden');
      expect(undoAction('tech')).toBe(true);
      expect(store.tech).toMatchObject({ enabled: true, faction: 'warden', research: before });
      expect(undoAction('tech', true)).toBe(true);
      expect(store.tech.research).toEqual(cleared);
    } finally {
      store.restoreTech(null);
      clearUndoHistory();
      setUndoScope('template');
    }
  });

  it('unions successive unlocks and keeps them when an older capture reports them locked', () => {
    const first = applyTechObservations(emptyTechResearch(), [
      { name: 'Collins Cannon 68mm', status: 'unlocked' },
      { name: "O'Brien V.200 Squire", status: 'unlocked' },
    ], timestamp);
    const second = applyTechObservations(first, [
      { name: 'Collins Cannon 68mm', status: 'locked' },
      { name: 'Ronan', status: 'unlocked' },
    ], timestamp);
    expect(second.observed).toEqual({ 'collins cannon 68mm': 'unlocked', "o'brien v.200 squire": 'unlocked', ronan: 'unlocked' });
    expect(applyTechObservations(second, [{ name: 'Ronan', status: 'unlocked' }], 'later')).toBe(second);
  });

  it('keeps factions independent and simulates without modifying observations', () => {
    const state = { ...emptyTechState(), enabled: true };
    const name = 'Cremari Mortar';
    const research = applyTechObservations(state.research.warden, [{ name, status: 'locked' }], timestamp);
    state.research.warden = research;
    expect(isTechState(JSON.parse(JSON.stringify(state)))).toBe(true);
    expect(techStatus(state, name)).toBe('locked');
    expect(techStatus(state, name, [], 'colonial')).toBe('different-faction');
    expect(techStatus({ ...state, faction: 'colonial' }, name)).toBe('locked');
    state.research.warden = { ...research, simulated: true };
    expect(techStatus(state, name)).toBe('unlocked');
    expect(state.research.warden.observed).toEqual(research.observed);
    state.research.warden = research;
    expect(techStatus(state, name)).toBe('locked');
  });

  it('compacts old saves into one entry per faction without accumulating unlocks from multiple wars', () => {
    const active = { shard: 'Able', war: 143, faction: 'warden' };
    const research = { ...emptyTechResearch(), updatedAt: timestamp };
    const migrated = migrateTechState({ version: 1, enabled: true, active, profiles: [
      { ...research, context: active, observed: { '120mm': 'unlocked' } },
      { ...research, context: { ...active, war: 144 }, observed: { '150mm': 'unlocked' } },
      { ...research, context: { ...active, faction: 'colonial' }, observed: { '120mm': 'unlocked' } },
      { ...emptyTechResearch(), context: { ...active, faction: 'colonial', war: 144 }, resetCount: 1 },
    ] });
    expect(migrated).toEqual({ version: 2, enabled: true, faction: 'warden', research: {
      warden: { ...research, observed: { '120mm': 'unlocked' } },
      colonial: { ...emptyTechResearch(), resetCount: 1 },
    } });
  });

  it('keeps starting gear and follows known facility dependencies', () => {
    const initial = { ...emptyTechState(), enabled: true };
    expect(techStatus(initial, 'No.2 Loughcaster', ['warden'])).toBe('unlocked');
    expect(techStatus(initial, 'Argenti r.II Rifle', ['colonial'])).toBe('different-faction');
    expect(techStatus(initial, 'Unreviewed item')).toBe('locked');
    expect(facilityResearchRequirements('Metalworks Factory', 'Engineering Station')).toEqual(['Tier 2 Facilities', 'Tier 3 Facilities']);
    expect(facilityResearchRequirements('Metalworks Factory', 'Unreviewed upgrade')).toBeUndefined();
    const name = 'Assembly Materials V';
    expect(techStatus(initial, name)).toBe('locked');
    initial.research.warden = applyTechObservations(initial.research.warden, [{ name: 'Tier 3 Facilities', status: 'unlocked' }], timestamp);
    expect(techStatus(initial, name)).toBe('unlocked');
    expect(techStatus({ ...initial, enabled: false }, name)).toBe('inactive');
  });

  it('unlocks reviewed ammunition by default without unlocking the gun, facility or researched ordnance', () => {
    const state = { ...emptyTechState(), enabled: true };
    state.research.warden = applyTechObservations(state.research.warden, [{ name: '120mm', status: 'locked' }], timestamp);
    for (const faction of ['warden', 'colonial'] as const) {
      const active = { ...state, faction };
      for (const name of ['9mm', '40mm', '68mm', '120mm', '150mm', '300mm', '75mm', 'ARC⧸RPG', 'Tremola Grenade GPb-1', 'Quillback Torpedo']) {
        expect(techStatus(active, name)).toBe('unlocked');
      }
      for (const name of ['Huber Lariat 120mm', 'Tier 2 Facilities', 'White Arrow', 'PT-815 Smoke Grenade', 'Green Ash Grenade']) {
        expect(techStatus(active, name)).toBe('locked');
      }
    }
    expect(techStatus(state, 'Cloud Tooth Rocket', ['warden'])).toBe('unlocked');
    expect(techStatus(state, '912 Shrike Rounds', ['colonial'])).toBe('different-faction');
    expect(techStatus({ ...state, faction: 'colonial' }, '912 Shrike Rounds', ['colonial'])).toBe('unlocked');
  });

  it('distinguishes starting production, spawn gear, and technologies that require research', () => {
    const initial = { ...emptyTechState(), enabled: true };
    expect(techStatus(initial, 'Radio')).toBe('unlocked');
    expect(techStatus(initial, 'Dunne Loadlugger 3c')).toBe('unlocked');
    expect(techStatus(initial, 'R-5 “Atlas” Hauler', ['colonial'])).toBe('different-faction');
    expect(startingTechLabel('Ferro 879', 'colonial')).toBe('Spawn equipment');
    expect(startingTechLabel('Ferro 879', 'warden')).toBeUndefined();
    expect(startingTechLabel('Blumfield LK205', 'warden')).toBe('Map spawn');
    expect(techStatus(initial, 'Binoculars')).toBe('locked');
    expect(techStatus(initial, 'Construction Equipment')).toBe('locked');
    expect(techStatus(initial, 'Small Shipping Container')).toBe('locked');

    initial.research.warden = applyTechObservations(initial.research.warden, [{ name: 'Construction Equipment', status: 'unlocked' }], timestamp);
    expect(techStatus(initial, 'Construction Equipment')).toBe('unlocked');
  });

  it('unlocks Day 1 logistics for both factions while leaving the gas mask behind research', () => {
    const state = { ...emptyTechState(), enabled: true };
    state.research.warden = applyTechObservations(state.research.warden, [
      { name: 'Gas Mask Filter', status: 'locked' }, { name: 'BMS Mineseeker', status: 'locked' },
    ], timestamp);

    for (const faction of ['warden', 'colonial'] as const) {
      const active = { ...state, faction };
      for (const name of [
        'BMS Mineseeker', 'BMS Linerunner', 'BMS Railtruck', 'BMS Tinderbox', 'BMS Stowheel',
        'BMS - Ironship', 'BMS - Aquatipper', 'Liquid Container', 'Water Bucket', 'Tripod', 'Gas Mask Filter',
      ]) {
        expect(startingTechLabel(name, faction)).toBe('Starting tech');
        expect(techStatus(active, name)).toBe('unlocked');
      }
      expect(startingTechLabel('Gas Mask', faction)).toBeUndefined();
      expect(techStatus(active, 'Gas Mask')).toBe('locked');
      expect(techStatus(active, 'Tier 2 Facilities')).toBe('locked');
      expect(techStatus(active, 'BMS Black Bolt')).toBe('locked');
    }

    const colonial = { ...state, faction: 'colonial' as const };
    expect(techStatus(state, 'Dunne Fuelrunner 2d', ['warden'])).toBe('unlocked');
    expect(techStatus(colonial, 'RR-3 “Stolon” Tanker', ['colonial'])).toBe('unlocked');
    expect(startingTechLabel('Dunne Fuelrunner 2d', 'colonial')).toBeUndefined();
    expect(startingTechLabel('RR-3 "Stolon" Tanker', 'warden')).toBeUndefined();
  });

  it('includes starting resources even with older locked observations', () => {
    const initial = { ...emptyTechState(), enabled: true };
    initial.research.warden = applyTechObservations(initial.research.warden, [
      { name: 'Copper', status: 'locked' }, { name: 'Copper Alloy', status: 'locked' },
      { name: 'Explosive Powder', status: 'locked' },
    ], timestamp);
    expect(startingTechLabel('Sulfur', 'warden')).toBe('Starting resource');
    expect(techStatus(initial, 'Explosive Powder')).toBe('unlocked');
    expect(techStatus(initial, 'Refined Materials')).toBe('unlocked');
    expect(techStatus(initial, 'Copper')).toBe('unlocked');
    expect(techStatus(initial, 'Copper Alloy')).toBe('unlocked');
    expect(techStatus(initial, 'Iron')).toBe('unlocked');
  });

  it('lets a manual lock reverse an unlock and a later capture unlock it again', () => {
    const state = { ...emptyTechState(), enabled: true };
    state.research.warden = applyTechObservations(state.research.warden, [{ name: 'Binoculars', status: 'unlocked' }], timestamp);
    expect(techStatus(state, 'Binoculars')).toBe('unlocked');
    state.research.warden = applyTechObservations(state.research.warden, [
      { name: 'Binoculars', status: 'locked' },
    ], timestamp, { allowRelock: true });
    expect(techStatus(state, 'Binoculars')).toBe('locked');
    state.research.warden = applyTechObservations(state.research.warden, [{ name: 'Binoculars', status: 'unlocked' }], timestamp);
    expect(techStatus(state, 'Binoculars')).toBe('unlocked');
  });
});

describe('Screenshot import', () => {
  it('reads named unlocks after the notification heading and preserves tier numbers', () => {
    const catalogue = ["Aviator's Raiment", 'Tier 2 Facilities', 'Tier 3 Facilities', 'Cutler Launcher 4'];
    const screenshot = [
      'Wardens have unlocked technology:',
      '- Aviator’s Raiment (Warden Pilot Uniform)',
      '- Facilities (Tier 2)',
      '- Cutler Launcher 4 (RPG)',
      '- Facilities (Tier 4)',
    ].join('\n');
    expect(parseTechNotification(screenshot, catalogue)).toEqual({
      faction: 'warden',
      names: ["Aviator's Raiment", 'Tier 2 Facilities', 'Cutler Launcher 4'],
      unmatched: 1,
    });
    expect(parseTechNotification(screenshot.replace('Wardens', 'Colonials'), catalogue)?.faction).toBe('colonial');
    expect(parseTechNotification(screenshot.replace('have unlocked', 'are researching'), catalogue)).toBeUndefined();
    expect(parseTechNotification(screenshot.split('\n').slice(1).join('\n'), catalogue)).toBeUndefined();
  });

  it('recovers a unique OCR typo while requiring an exact tier or model number', () => {
    const text = 'Wardens have unlocked technology:\n- Anti Tank Rifle Pilbox\n- Facilties (Tier 2)\n- Cutler Launcher 5';
    const catalogue = ['Anti-Tank Rifle Pillbox', 'Tier 2 Facilities', 'Cutler Launcher 4'];
    expect(parseTechNotification(text, catalogue)).toEqual({
      faction: 'warden',
      names: ['Anti-Tank Rifle Pillbox', 'Tier 2 Facilities'],
      unmatched: 1,
    });
  });

  it('ships local and vanilla references for the structures tracked outside the production catalogues', () => {
    const data = JSON.parse(readFileSync('public/tech-icon-references.json', 'utf8')) as { icons: [string, string][] };
    const vanilla = new Set(data.icons.map(([name]) => name));
    expect(researchStructures).toHaveProperty('Dry Dock');
    for (const [name, path] of Object.entries(researchStructures)) {
      expect(existsSync(`public/assets/icons/${path}`)).toBe(true);
      expect(vanilla.has(name)).toBe(true);
      expect(researchRank(name, 'warden', 'equipment')).toBeDefined();
    }
  });

  it('uses artwork and color together for a faint silhouette without accepting a close rival', () => {
    const weather = { name: 'Weather Station', branch: 'equipment', score: .639, color: .956, neutral: .468, appearance: .778 } as const;
    const airRaid = { ...weather, name: 'Air Raid Siren', score: .61, color: .91, neutral: .45, appearance: .64 } as const;
    expect(confidentMatch([weather, airRaid])?.name).toBe('Weather Station');
    expect(confidentMatch([weather, { ...weather, name: 'Weather Station Parts', appearance: .77 }])).toBeUndefined();
    expect(confidentMatch([{ ...weather, appearance: .63 }, airRaid])).toBeUndefined();
  });

  it('leaves near-tied vanilla ships for detailed matching when a weaker silhouette wins on appearance', () => {
    const hodari = { name: 'Hodari', branch: 'vehicles', score: .969, color: 0, neutral: .969, appearance: 0 } as const;
    const nakki = { ...hodari, name: 'Nakki', score: .957, neutral: .957 };
    const reefward = { ...hodari, name: 'Rinnspeir Reefward Patrol Boat', score: .897, neutral: .897, appearance: .903 };
    expect(confidentMatch([hodari, nakki, reefward], 'vehicles')).toBeUndefined();
    expect(confidentMatch([{ ...hodari, appearance: .899 }, nakki, reefward], 'vehicles')?.name).toBe('Hodari');
  });

  it('distinguishes the shared facility icon using two completed rows from the same tree', () => {
    const tile = { suggestion: 'Tier 2 Facilities' };
    const row = { panel: 0, state: 'complete', cells: [tile, { suggestion: 'Huber Lariat 120mm' }] } as const;
    const rows = resolveFacilityTiers([
      { ...row, cells: [...row.cells] },
      { ...row, state: 'locked', cells: [tile] },
      { ...row, panel: 1, cells: [tile] },
      { ...row, cells: [tile] },
    ]);
    expect(rows.map(result => result.cells[0].suggestion)).toEqual([
      'Tier 2 Facilities', 'Tier 2 Facilities', 'Tier 2 Facilities', 'Tier 3 Facilities',
    ]);
  });

  it('distinguishes close wall silhouettes only when the interior edges support the fitted icon', () => {
    const tier2 = { name: 'Wall (Tier 2)', score: .981, edges: .844 };
    const tier3 = { name: 'Wall (Tier 3)', score: .972, edges: .795 };
    expect(confidentDetailedMatch([tier3, tier2])).toBe(tier2.name);
    expect(confidentDetailedMatch([tier2, { ...tier3, edges: .855 }])).toBeUndefined();
    expect(confidentDetailedMatch([
      { ...tier2, score: .971, edges: .795 }, { ...tier3, score: .993, edges: .952 },
    ])).toBe(tier3.name);
    const compactWood = { ...tier2, score: .964, edges: .763 };
    const compactConcrete = { ...tier3, score: .955, edges: .707 };
    expect(confidentDetailedMatch([compactWood, compactConcrete])).toBe(tier2.name);
    expect(confidentDetailedMatch([compactWood, { ...compactConcrete, edges: .735 }])).toBeUndefined();
  });

  it('distinguishes the wall materials by their face-to-post contrast after the planks blur', () => {
    const fit = { x: 8, y: 8, size: 48 };
    const contrast = (face: number, post: number) => {
      const pixels = new Float32Array(64 ** 2 * 3).fill(face);
      for (let row = 0; row < 64; row++) pixels.fill(post, (row * 64 + 49) * 3, (row + 1) * 64 * 3);
      return pixels;
    };
    expect(wallFaceTier(contrast(.88, 1), fit)).toBe('Wall (Tier 2)');
    expect(wallFaceTier(contrast(.5, .5), fit)).toBe('Wall (Tier 3)');
    expect(wallFaceTier(contrast(.965, 1), fit)).toBeUndefined();
    expect(wallFaceTier(contrast(0, 1), fit)).toBeUndefined();
  });

  it('accepts a compressed icon when the appearance and edges agree and the nearest rival is distant', () => {
    const weather = { name: 'Weather Station', score: .869, edges: .796, appearance: .82 };
    const rival = { name: 'Air Raid Siren', score: .63, edges: .32, appearance: .6 };
    expect(confidentDetailedMatch([weather, rival])).toBe(weather.name);
    expect(confidentDetailedMatch([{ ...weather, edges: .73 }, rival])).toBeUndefined();
    expect(confidentDetailedMatch([{ ...weather, appearance: .75 }, rival])).toBeUndefined();
    expect(confidentDetailedMatch([weather, { ...rival, score: .83 }])).toBeUndefined();
  });

  it('uses the artwork of a fine outline only with separate support from its edges and fitted contrast', () => {
    const gate = { name: 'Gate (Tier 2)', score: .844, edges: .653, appearance: .899 };
    const rival = { name: 'Gate (Tier 3)', score: .667, edges: .289, appearance: .809 };
    expect(confidentDetailedMatch([gate, rival])).toBe(gate.name);
    expect(confidentDetailedMatch([{ ...gate, edges: .61 }, rival])).toBeUndefined();
    expect(confidentDetailedMatch([{ ...gate, appearance: .83 }, rival])).toBeUndefined();
    expect(confidentDetailedMatch([gate, { ...rival, score: .75 }])).toBeUndefined();
  });

  it('accepts a colored-pack match using both appearance and shape, even below the vanilla score threshold', () => {
    const collins = { name: 'Collins Cannon 68mm', branch: 'vehicles', score: 0.73, color: 0.97, neutral: 0.60 } as const;
    const falconer = { name: 'Balfour Falconer 250mm', branch: 'vehicles', score: 0.66, color: 0.90, neutral: 0.53 } as const;
    expect(confidentMatch([collins, falconer])?.name).toBe(collins.name);
    expect(confidentMatch([{ ...collins, color: 0.4 }, falconer])).toBeUndefined();
    expect(confidentMatch([collins, { ...falconer, score: 0.72 }])).toBeUndefined();
    expect(confidentMatch([{ ...collins, score: 0.94, color: 0, neutral: 0.94 }, { ...falconer, score: 0.9 }])?.name).toBe(collins.name);
  });

  it('applies only reviewed rows and known names, with unlocks taking precedence', () => {
    const known = new Map([['squire', 'Squire'], ['ronan', 'Ronan']]);
    expect(confirmedScreenshotChanges([
      { status: 'locked', names: ['Ronan', 'Squire'] },
      { status: '', names: ['Squire'] },
      { status: 'unlocked', names: ['unmapped', ' sQuire '] },
    ], known)).toEqual([{ name: 'Ronan', status: 'locked' }, { name: 'Squire', status: 'unlocked' }]);
  });

  it('recognizes full and partial fill in a grayscale tech grid of square cells', () => {
    const width = 278, height = 146;
    const data = new Uint8ClampedArray(width * height * 4);
    const rectangle = (x: number, y: number, w: number, h: number, level: number) => {
      for (let dy = y; dy < y + h; dy++) {
        for (let dx = x; dx < x + w; dx++) data.set([level, level, level, 255], (dy * width + dx) * 4);
      }
    };
    rectangle(0, 0, width, height, 28);
    for (const y of [8, 77]) {
      rectangle(8, y, 52, 52, y === 8 ? 163 : 120);
      rectangle(65, y, 2, 52, 110);
      for (const x of [76, 134, 192]) rectangle(x, y, 52, 52, 91);
      for (const x of [8, 76, 134, 192]) rectangle(x + 13, y + 15, 25, 30, 200);
    }
    rectangle(8, 105, 52, 24, 163);
    rectangle(21, 105, 25, 17, 200);
    const image = { width, height, data, colorSpace: 'srgb' } satisfies ImageData;
    const rows = findTechRows(image);
    expect(rows.map(row => row.map(tile => tile.x))).toEqual([[8, 76, 134, 192], [8, 76, 134, 192]]);
    expect(rows.map(row => techRowFill(image, row))).toEqual(['complete', 'in-progress']);
    expect(rows.map(row => techRowStatus(image, row))).toEqual(['complete', 'in-progress']);
  });

  it('recovers rows from the divider and uses the right-hand icons when the fill disagrees', () => {
    const width = 1080, height = 365, size = 91;
    const data = new Uint8ClampedArray(width * height * 4);
    const rectangle = (x: number, y: number, w: number, h: number, shade: number, noisy = false) => {
      for (let dy = y; dy < y + h; dy++) {
        for (let dx = x; dx < x + w; dx++) {
          const value = shade + (noisy ? (dx % 3 - 1) * 5 : 0);
          data.set([value, value, value, 255], (dy * width + dx) * 4);
        }
      }
    };
    const lockBody = [
      '############', '############', '############', '#####..#####', '#####..#####', '#####..#####',
      '############', '############', '############',
    ];
    const icons = [
      ['.....####...', '....######..', '....#...###.', '.........###', '..........##', '..........##', '.........###', ...lockBody],
      ['..######....', '.#######....', '########....', '########....', '########....', '#########...', '##########..',
        '##########..', '##########..', '##########..', '##########..', '##########..', '###########.', '########..##', '########..##', '########....'],
      ['....####....', '...######...', '..##....##..', '.##......##.', '.##......##.', '.##......##.', '.##......##.', ...lockBody],
    ];
    rectangle(0, 0, width, height, 12);
    for (const [index, icon] of icons.entries()) {
      const y = 13 + index * 123;
      rectangle(5, y - 10, 1069, 112, 42);
      rectangle(125, y, 2, size, 135);
      rectangle(23, y, size, size, index === 0 ? 87 : 151, true);
      for (const x of [138, 234, 330, 426]) rectangle(x, y, size, size, 87, true);
      const symbolWidth = index === 1 ? 36 : 28;
      const symbolHeight = index === 1 ? 34 : 37;
      for (let dy = 0; dy < symbolHeight; dy++) for (let dx = 0; dx < symbolWidth; dx++) {
        if (icon[Math.floor(dy * 16 / symbolHeight)][Math.floor(dx * 12 / symbolWidth)] === '#') {
          rectangle(1038 - Math.floor(symbolWidth / 2) + dx, y + 45 - Math.floor(symbolHeight / 2) + dy, 1, 1, index === 1 ? 220 : 146);
        }
      }
    }
    const image = { width, height, data, colorSpace: 'srgb' } satisfies ImageData;
    const rows = findTechRows(image);
    expect(rows.map(row => row.length)).toEqual([5, 5, 5]);
    expect(rows.map(row => techRowFill(image, row))).toEqual(['unverified', 'complete', 'complete']);
    expect(rows.map(row => techRowStatus(image, row))).toEqual(['complete', 'in-progress', 'locked']);
  });

  it('recognizes the right stem of a compact open padlock when the tile fill is unverified', () => {
    const width = 818, height = 68;
    const data = new Uint8ClampedArray(width * height * 4).fill(48);
    const symbol = [
      '.....###....', '...#######..', '....#...##..', '.........##.', '.........##.', '.........##.', '.........##.',
      '############', '############', '############', '#####..#####', '#####..#####', '#####.######',
      '############', '############', '############',
    ];
    for (const [y, line] of symbol.entries()) {
      for (let x = 0; x < line.length; x++) {
        if (line[x] !== '#') continue;
        for (const dy of [0, 1]) for (const dx of [0, 1]) {
          data.set([140, 140, 140, 255], ((18 + y * 2 + dy) * width + 763 + x * 2 + dx) * 4);
        }
      }
    }
    const image = { width, height, data, colorSpace: 'srgb' } satisfies ImageData;
    const tiles = [{ x: 13, y: 0, size: 68 }, { x: 675, y: 0, size: 68 }];
    expect(techRowFill(image, tiles)).toBe('unverified');
    expect(techRowStatus(image, tiles)).toBe('complete');
  });

  it('accepts image ClipboardEvent items and falls back to files without importing text', () => {
    const image = new File(['image'], 'pasted.png', { type: 'image/png' });
    const text = new File(['text'], 'pasted.txt', { type: 'text/plain' });
    expect(clipboardImageFiles({ items: [{ kind: 'file', type: image.type, getAsFile: () => image }], files: [image, text] } as unknown as DataTransfer)).toEqual([image]);
    expect(clipboardImageFiles({ files: [image, text] } as unknown as DataTransfer)).toEqual([image]);
    expect(clipboardImageFiles(null)).toEqual([]);
  });
});
