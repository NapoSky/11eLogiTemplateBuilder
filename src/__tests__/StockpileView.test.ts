/**
 * Tests de la vue Stockpile
 *
 * Couvre :
 * - parseCSV          : parsing du format CSV Foxhole
 * - buildComparison   : comparaison template ↔ stockpile
 * - iconPathToMappingKey : extraction de la clé depuis un chemin d'icône
 * - isCrateSubtype    : détection du sous-type Crate
 * - StockpileView     : cycle de vie, événements window, localStorage
 */

import { parseCSV, buildComparison, iconPathToMappingKey, isCrateSubtype, StockpileView } from '../components/StockpileView';
import { store } from '../store';
import { Section } from '../types';
import { localStorageMock } from './setup';
import { dismissCautionNotice } from '../services/actionGate';
import { TextDecoder, TextEncoder } from 'util';

test('a clear requested before storage finishes loading preserves the saved snapshots and late loading cannot overwrite the next view', async () => {
  const previousFetch = global.fetch;
  let resolve!: (value: unknown) => void;
  global.fetch = jest.fn(() => new Promise(done => { resolve = done; })) as unknown as typeof fetch;
  const saved = '[{"id":"keep","depotName":"Main","role":"intermediate","items":{},"label":"Stock"}]';
  localStorage.setItem('stockpile_csv_entries', saved);
  const host = document.createElement('div'); document.body.append(host);
  const pending = new StockpileView(); pending.mount(host);
  window.dispatchEvent(new Event('stockpile:clear-csv'));
  expect(localStorage.getItem('stockpile_csv_entries')).toBe(saved);
  pending.unmount(); host.textContent = 'Next workspace';
  resolve({ ok: true, json: async () => ({}) });
  await new Promise(done => setTimeout(done, 10));
  expect(host.textContent).toBe('Next workspace');
  host.remove(); global.fetch = previousFetch;
});

// ─── Polyfills jsdom ──────────────────────────────────────────────────────────

// TextDecoder / TextEncoder ne sont pas injectés par défaut dans jsdom
Object.assign(global, { TextDecoder, TextEncoder });

// Blob.prototype.arrayBuffer absent dans les anciennes versions de jsdom
if (typeof Blob.prototype.arrayBuffer === 'undefined') {
  Object.defineProperty(Blob.prototype, 'arrayBuffer', {
    value(this: Blob): Promise<ArrayBuffer> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload  = () => resolve(reader.result as ArrayBuffer);
        reader.onerror = () => reject(reader.error);
        reader.readAsArrayBuffer(this);
      });
    },
    writable: true,
    configurable: true,
  });
}

// Blob.prototype.text absent dans certaines versions de jsdom
if (typeof Blob.prototype.text === 'undefined') {
  Object.defineProperty(Blob.prototype, 'text', {
    value(this: Blob): Promise<string> {
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload  = () => resolve(reader.result as string);
        reader.onerror = () => reject(reader.error);
        reader.readAsText(this);
      });
    },
    writable: true,
    configurable: true,
  });
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

/** Vide la file de microtâches + un tick de macrotâche */
const flushPromises = () => new Promise(r => setTimeout(r, 10));

/** Open the selected depot's real settings window. */
const openDepot = (container: HTMLElement, depotName: string): HTMLElement => {
  [...container.querySelectorAll<HTMLButtonElement>('[data-manage-depot]')]
    .find(button => button.dataset.manageDepot === depotName)?.click();
  return document.querySelector<HTMLElement>('#stockpile-source-modal')!;
};

const setDepotRole = (container: HTMLElement, depotName: string, role: string): void => {
  const modal = openDepot(container, depotName);
  const select = modal.querySelector<HTMLSelectElement>('.depot-role-select')!;
  select.value = role;
  select.dispatchEvent(new Event('change', { bubbles: true }));
  document.querySelector<HTMLButtonElement>('[data-source-close]')?.click();
};

/** Sélectionne un hauler dans la modale Transport ouverte (défaut : 'container', abstrait tout véhicule). */
const selectHaulerMode = (mode: string): void => {
  const select = document.querySelector<HTMLSelectElement>('#transport-mode')!;
  select.value = mode;
  select.dispatchEvent(new Event('change', { bubbles: true }));
};

// ─── Fixtures ────────────────────────────────────────────────────────────────

const iconMapping: Record<string, string> = {
  'UI/ItemIcons/RifleCItemIcon.png': 'Argenti r.II Rifle',
  'UI/ItemIcons/MortarItemIcon.png': 'Cremari Mortar',
  'UI/ItemIcons/GrenadeItemIcon.png': 'A3 Harpa Fragmentation Grenade',
};

const makeSection = (overrides: Partial<Section> = {}): Section => ({
  id: 'sec-1',
  title: 'Infanterie',
  color: '#3b82f6',
  x: 0, y: 0, width: 300, height: 200,
  icons: [],
  ...overrides,
});

// ─── parseCSV ────────────────────────────────────────────────────────────────

describe('parseCSV', () => {
  test('parse une ligne de métadonnées et des items', () => {
    const csv = `Foudre Base,2024.01.15-12.30.00\nArgenti r.II Rifle,50\nCremari Mortar,10\n`;
    const { header, items } = parseCSV(csv);

    expect(header).toEqual({ location: 'Foudre Base', date: '2024.01.15-12.30.00' });
    expect(items.get('Argenti r.II Rifle')).toBe(50);
    expect(items.get('Cremari Mortar')).toBe(10);
  });

  test('ignore les lignes vides', () => {
    const csv = `Base Alpha,2024.01.01-00.00.00\n\nRifle A,5\n\nRifle B,3\n`;
    const { items } = parseCSV(csv);
    expect(items.size).toBe(2);
  });

  test('retourne header null si première ligne est un item', () => {
    const csv = `Argenti r.II Rifle,50\n`;
    const { header, items } = parseCSV(csv);
    expect(header).toBeNull();
    expect(items.get('Argenti r.II Rifle')).toBe(50);
  });

  test('normalise les guillemets typographiques', () => {
    const csv = `Base,2024.01.01-00.00.00\nO\u2019Brien\u2019s Rifle,5\n`;
    const { items } = parseCSV(csv);
    expect(items.get("O'Brien's Rifle")).toBe(5);
  });

  test('utilise le dernier séparateur virgule (noms avec virgules)', () => {
    const csv = `Base,2024.01.01-00.00.00\n"Rifle, Type A",12\n`;
    const { items } = parseCSV(csv);
    expect(items.get('"Rifle, Type A"')).toBe(12);
  });

  test('ignore les lignes avec quantité non entière', () => {
    const csv = `Base,2024.01.01-00.00.00\nRifle,abc\n`;
    const { items } = parseCSV(csv);
    expect(items.size).toBe(0);
  });

  test('accepte une quantité de zéro', () => {
    const csv = `Base,2024.01.01-00.00.00\nCremari Mortar,0\n`;
    const { items } = parseCSV(csv);
    expect(items.get('Cremari Mortar')).toBe(0);
  });

  test('fonctionne avec des fins de ligne Windows (CRLF)', () => {
    const csv = `Base,2024.01.01-00.00.00\r\nArgenti r.II Rifle,7\r\n`;
    const { items } = parseCSV(csv);
    expect(items.get('Argenti r.II Rifle')).toBe(7);
  });

  // ── Support des exports CSV en français ──────────────────────────────────

  test('traduit (Caisse) en (Crate)', () => {
    const csv = `Morgen's Crossing,2024.01.15-12.30.00\nNo.2 Loughcaster (Caisse),100\n`;
    const { items } = parseCSV(csv);
    expect(items.get('No.2 Loughcaster (Crate)')).toBe(100);
    expect(items.has('No.2 Loughcaster (Caisse)')).toBe(false);
  });

  test('traduit les noms français en noms anglais', () => {
    const csv = `Base FR,2024.01.15-12.30.00\nFusil Auto Sampo 77 (Caisse),92\n7 92 mm (Caisse),100\nObus de Mortier à Fragmentation (Caisse),6\nChevrotines (Caisse),38\n`;
    const { items } = parseCSV(csv);
    expect(items.get('Sampo Auto-Rifle 77 (Crate)')).toBe(92);
    expect(items.get('7.92mm (Crate)')).toBe(100);
    expect(items.get('Shrapnel Mortar Shell (Crate)')).toBe(6);
    expect(items.get('Buckshot (Crate)')).toBe(38);
  });

  test('les noms identiques FR/EN ne sont pas altérés', () => {
    const csv = `Base,2024.01.01-00.00.00\nBonesaw MK.3 (Caisse),3\nKRN886-127 Gast Machine Gun (Caisse),5\n`;
    const { items } = parseCSV(csv);
    expect(items.get('Bonesaw MK.3 (Crate)')).toBe(3);
    expect(items.get('KRN886-127 Gast Machine Gun (Crate)')).toBe(5);
  });

  test('traduit les véhicules en français', () => {
    const csv = `Base,2024.01.01-00.00.00\nSemi-chenillé Niska Mk. I (Caisse),9\nGrue Mobile BMS de Classe 2 (Caisse),1\n`;
    const { items } = parseCSV(csv);
    expect(items.get('Niska Mk. I Gun Motor Carriage (Crate)')).toBe(9);
    expect(items.get('BMS - Class 2 Mobile Auto-Crane (Crate)')).toBe(1);
  });

  test('traduit le conteneur de ressources en anglais', () => {
    const csv = `Base,2024.01.01-00.00.00\nResource Container,2\nContainer de ressources,3\n`;
    const { items } = parseCSV(csv);

    expect(items.get('Resource Container')).toBe(5);
    expect(items.has('Container de ressources')).toBe(false);
  });

  test('traduit les uniformes en français', () => {
    const csv = `Base,2024.01.01-00.00.00\nManteau de Spécialiste (Caisse),0\nParka Caoivienne (Caisse),60\n`;
    const { items } = parseCSV(csv);
    expect(items.get("Specialist's Overcoat (Crate)")).toBe(0);
    expect(items.get('Caoivish Parka (Crate)')).toBe(60);
  });
});

// ─── isCrateSubtype ───────────────────────────────────────────────────────────

describe('isCrateSubtype', () => {
  test('retourne true pour un path contenant SubtypeCrateIcon.png', () => {
    expect(isCrateSubtype('subtypes/SubtypeCrateIcon.png')).toBe(true);
  });

  test('retourne false pour undefined', () => {
    expect(isCrateSubtype(undefined)).toBe(false);
  });

  test('retourne false pour un sous-type quelconque', () => {
    expect(isCrateSubtype('subtypes/SubtypeAmmoIcon.png')).toBe(false);
  });

  test('retourne false pour une chaîne vide', () => {
    expect(isCrateSubtype('')).toBe(false);
  });
});

// ─── iconPathToMappingKey ────────────────────────────────────────────────────

describe('iconPathToMappingKey', () => {
  test('extrait la clé depuis un chemin /assets/icons/...', () => {
    const result = iconPathToMappingKey('/assets/icons/UI/ItemIcons/RifleCItemIcon.png');
    expect(result).toBe('Textures/UI/ItemIcons/RifleCItemIcon.png');
  });

  test('fonctionne si le chemin contient assets/icons/ sans slash initial', () => {
    const result = iconPathToMappingKey('some/prefix/assets/icons/UI/ItemIcons/Foo.png');
    expect(result).toBe('Textures/UI/ItemIcons/Foo.png');
  });

  test('retourne le chemin tel quel si pas de assets/icons/', () => {
    const result = iconPathToMappingKey('unknown/path/Foo.png');
    expect(result).toBe('unknown/path/Foo.png');
  });
});

// ─── buildComparison ─────────────────────────────────────────────────────────

describe('buildComparison', () => {
  const makeIcon = (path: string, quantity: number, subtype?: string) => ({
    id: path,
    path: `/assets/icons/${path}`,
    quantity,
    gridRow: 0,
    gridCol: 0,
    subtype,
  });

  test('retourne des rows vides si aucune section', () => {
    const { rows, surplus } = buildComparison([], new Map(), iconMapping, null);
    expect(rows).toHaveLength(0);
    expect(surplus).toHaveLength(0);
  });

  test('status ok si stockpile >= target', () => {
    const section = makeSection({ icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', 20)] });
    const csv = new Map([['Argenti r.II Rifle', 25]]);
    const { rows } = buildComparison([section], csv, iconMapping, null);

    expect(rows[0].status).toBe('ok');
    expect(rows[0].stockpileQty).toBe(25);
  });

  test('status partial si 0 < stockpile < target', () => {
    const section = makeSection({ icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', 20)] });
    const csv = new Map([['Argenti r.II Rifle', 10]]);
    const { rows } = buildComparison([section], csv, iconMapping, null);

    expect(rows[0].status).toBe('partial');
  });

  test('status missing si stockpile = 0', () => {
    const section = makeSection({ icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', 20)] });
    const { rows } = buildComparison([section], new Map(), iconMapping, null);

    expect(rows[0].status).toBe('missing');
    expect(rows[0].stockpileQty).toBe(0);
  });

  test('status ok si quantité cible infinie (targetQty = -1)', () => {
    const section = makeSection({ icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', -1)] });
    const { rows } = buildComparison([section], new Map(), iconMapping, null);

    expect(rows[0].status).toBe('ok');
  });

  test('status unknown si icône absente du mapping', () => {
    const section = makeSection({ icons: [makeIcon('UI/ItemIcons/UnknownItem.png', 5)] });
    const { rows } = buildComparison([section], new Map(), iconMapping, null);

    expect(rows[0].status).toBe('unknown');
    expect(rows[0].itemName).toBeNull();
  });

  test('cherche le suffixe (Crate) pour les icônes crate', () => {
    const section = makeSection({
      icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', 5, 'subtypes/SubtypeCrateIcon.png')],
    });
    const csv = new Map([['Argenti r.II Rifle (Crate)', 5]]);
    const { rows } = buildComparison([section], csv, iconMapping, null);

    expect(rows[0].isCrateTarget).toBe(true);
    expect(rows[0].status).toBe('ok');
  });

  test('calcule le surplus (items CSV non présents dans le template)', () => {
    const section = makeSection({ icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', 10)] });
    const csv = new Map([
      ['Argenti r.II Rifle', 10],
      ['Cremari Mortar', 3],
    ]);
    const { surplus } = buildComparison([section], csv, iconMapping, null);

    expect(surplus).toHaveLength(1);
    expect(surplus[0].itemName).toBe('Cremari Mortar');
    expect(surplus[0]).toEqual({ itemName: 'Cremari Mortar', crates: 0, units: 3 });
  });

  test('les items surplus avec qty = 0 ne sont pas inclus', () => {
    const csv = new Map([['Cremari Mortar', 0]]);
    const { surplus } = buildComparison([], csv, iconMapping, null);
    expect(surplus).toHaveLength(0);
  });

  test('le surplus est trié par quantité décroissante', () => {
    const csv = new Map([['Cremari Mortar', 3], ['A3 Harpa Fragmentation Grenade', 12]]);
    const { surplus } = buildComparison([], csv, iconMapping, null);
    expect(surplus[0].units).toBeGreaterThan(surplus[1].units);
  });

  test.each(['legacy', 'crate-equivalents-v1'] as const)(
    'regroupe les caisses et unités hors template sans mélanger leurs quantités en mode %s', quantityMode => {
      const csv = new Map([
        ['Cremari Mortar', 12],
        ['Cremari Mortar (Crate)', 3],
        ['A3 Harpa Fragmentation Grenade (Crate)', 4],
        ['A3 Harpa Fragmentation Grenade', 0],
        ['Empty Item (Crate)', 0],
      ]);
      expect(buildComparison([], csv, iconMapping, null, { quantityMode, itemData: [] }).surplus).toEqual([
        { itemName: 'Cremari Mortar', crates: 3, units: 12 },
        { itemName: 'A3 Harpa Fragmentation Grenade', crates: 4, units: 0 },
      ]);
    },
  );

  test.each([undefined, 'subtypes/SubtypeCrateIcon.png'])(
    'exclut les deux formes du surplus si le template contient l’objet avec le sous-type %s', subtype => {
      const section = makeSection({ icons: [makeIcon('UI/ItemIcons/RifleCItemIcon.png', 10, subtype)] });
      const csv = new Map([['Argenti r.II Rifle', 12], ['Argenti r.II Rifle (Crate)', 3]]);
      expect(buildComparison([section], csv, iconMapping, null).surplus).toEqual([]);
    },
  );

  test('transmet le header dans le résultat', () => {
    const header = { location: 'Base Alpha', date: '2024.01.01-00.00.00' };
    const { header: resultHeader } = buildComparison([], new Map(), iconMapping, header);
    expect(resultHeader).toEqual(header);
  });
});

// ─── StockpileView — cycle de vie ────────────────────────────────────────────

describe('StockpileView – cycle de vie', () => {
  let container: HTMLElement;
  let view: StockpileView;

  beforeEach(() => {
    container = document.createElement('div');
    document.body.appendChild(container);
    view = new StockpileView();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sections: [] }),
    } as unknown as Response);
  });

  afterEach(() => {
    view.unmount();
    document.body.innerHTML = '';
    jest.restoreAllMocks();
  });

  test('mount affiche un indicateur de chargement puis rend le contenu', async () => {
    view.mount(container);
    expect(container.textContent).toMatch(/Loading/i);
    await flushPromises();
    expect(container.innerHTML).not.toBe('');
  });

  test('les listeners window sont enregistrés au mount et retirés au unmount', () => {
    const addSpy    = jest.spyOn(window, 'addEventListener');
    const removeSpy = jest.spyOn(window, 'removeEventListener');

    view.mount(container);
    const addedEvents = addSpy.mock.calls.map(c => c[0]);
    expect(addedEvents).toContain('stockpile:load-csv');
    expect(addedEvents).toContain('stockpile:clear-csv');
    expect(addedEvents).toContain('stockpile:set-tpl-current');
    expect(addedEvents).toContain('stockpile:set-tpl-official');
    expect(addedEvents).toContain('stockpile:load-tpl');

    view.unmount();
    const removedEvents = removeSpy.mock.calls.map(c => c[0]);
    expect(removedEvents).toContain('stockpile:load-csv');
    expect(removedEvents).toContain('stockpile:clear-csv');
    expect(removedEvents).toContain('stockpile:set-tpl-current');
  });
});

// ─── StockpileView — événements window ───────────────────────────────────────

describe('StockpileView – événements window', () => {
  let container: HTMLElement;
  let view: StockpileView;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    view = new StockpileView();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sections: [] }),
    } as unknown as Response);

    view.mount(container);
    await flushPromises();
  });

  afterEach(() => {
    view.unmount();
    document.body.innerHTML = '';
    jest.restoreAllMocks();
  });

  test('stockpile:clear-csv efface les données CSV et retire les clés localStorage', async () => {
    const csv = `Base,2024.01.01-00.00.00\nArgenti r.II Rifle,10\n`;
    const file = new File([csv], 'test.csv', { type: 'text/csv' });
    window.dispatchEvent(new CustomEvent('stockpile:load-csv', { detail: { file } }));
    await flushPromises();

    window.dispatchEvent(new CustomEvent('stockpile:clear-csv'));
    await flushPromises();

    expect(localStorageMock.removeItem).toHaveBeenCalledWith('stockpile_csv_entries');
  });

  test('stockpile:set-tpl-current met à jour le store', async () => {
    store.setStockpileTplSource('official');
    window.dispatchEvent(new CustomEvent('stockpile:set-tpl-current'));
    await flushPromises();
    expect(store.stockpileTplSource).toBe('current');
  });

  test('stockpile:set-tpl-official déclenche un fetch et met à jour le store', async () => {
    // Le beforeEach monte déjà en mode official — on bascule d'abord en current
    window.dispatchEvent(new CustomEvent('stockpile:set-tpl-current'));
    await flushPromises();
    expect(store.stockpileTplSource).toBe('current');

    const fetchCallsBefore = (global.fetch as jest.Mock).mock.calls.length;
    window.dispatchEvent(new CustomEvent('stockpile:set-tpl-official'));
    await flushPromises();

    expect((global.fetch as jest.Mock).mock.calls.length).toBeGreaterThan(fetchCallsBefore);
    expect(store.stockpileTplSource).toBe('official');
  });

  test('stockpile:set-tpl-official-colonial déclenche un fetch et met à jour le store', async () => {
    window.dispatchEvent(new CustomEvent('stockpile:set-tpl-current'));
    await flushPromises();
    expect(store.stockpileTplSource).toBe('current');

    const fetchCallsBefore = (global.fetch as jest.Mock).mock.calls.length;
    window.dispatchEvent(new CustomEvent('stockpile:set-tpl-official-colonial'));
    await flushPromises();

    expect((global.fetch as jest.Mock).mock.calls.length).toBeGreaterThan(fetchCallsBefore);
    expect((global.fetch as jest.Mock).mock.calls.at(-1)?.[0]).toEqual(expect.stringContaining('referenceTemplateColonial.json'));
    expect(store.stockpileTplSource).toBe('official-colonial');
  });

  test('stockpile:load-tpl avec JSON valide met à jour le store en mode file', async () => {
    const tpl = JSON.stringify({ sections: [] });
    const file = new File([tpl], 'myTemplate.json', { type: 'application/json' });
    window.dispatchEvent(new CustomEvent('stockpile:load-tpl', { detail: { file } }));
    await flushPromises();

    expect(store.stockpileTplSource).toBe('file');
    expect(store.stockpileTplFileName).toBe('myTemplate.json');
  });

  test('stockpile:load-tpl avec JSON invalide affiche une alerte', async () => {
    const alertSpy = jest.spyOn(window, 'alert').mockImplementation(() => {});
    const file = new File(['not-json'], 'bad.json', { type: 'application/json' });
    window.dispatchEvent(new CustomEvent('stockpile:load-tpl', { detail: { file } }));
    await flushPromises();

    expect(alertSpy).toHaveBeenCalledWith('Invalid template JSON');
  });
});

// ─── StockpileView — persistance localStorage ────────────────────────────────

describe('StockpileView – import cumulatif', () => {
  let container: HTMLElement;
  let view: StockpileView;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    global.fetch = jest.fn().mockImplementation(async (url: string) => ({
      ok: true,
      json: async () => url.includes('iconMapping') ? iconMapping : { sections: [] },
    }));
    view = new StockpileView();
    view.mount(container);
    await flushPromises();
  });

  afterEach(() => {
    view.unmount();
    document.body.innerHTML = '';
    jest.restoreAllMocks();
  });

  const pasteIntoModal = (stock: string) => {
    const event = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: () => `Callahan - Lochan - Seaport - ${stock},2026.11.17-11.00.00\nArgenti r.II Rifle,10\n` },
    });
    document.querySelector('#csv-modal-text')!.dispatchEvent(event);
  };

  test('valide plusieurs collages en une seule sauvegarde, sans modales de rôle successives', () => {
    window.dispatchEvent(new CustomEvent('stockpile:open-load-modal'));
    window.dispatchEvent(new CustomEvent('stockpile:open-load-modal'));
    expect(document.querySelectorAll('#csv-load-modal')).toHaveLength(1);
    pasteIntoModal('LOC-2');
    pasteIntoModal('LOC-3');
    expect(localStorageMock.getItem('stockpile_csv_entries')).toBeNull();
    document.querySelector<HTMLButtonElement>('[data-role-group] [data-depot-role="backline"]')!.click();
    (document.querySelector('#csv-modal-import') as HTMLButtonElement).click();
    const saved = JSON.parse(localStorageMock.getItem('stockpile_csv_entries')!);
    expect(saved).toHaveLength(2);
    expect(saved.map((entry: { role: string }) => entry.role)).toEqual(['backline', 'backline']);
    expect(localStorageMock.setItem.mock.calls.filter(([key]) => key === 'stockpile_csv_entries')).toHaveLength(1);
    expect(document.querySelector('#assign-role-modal')).toBeNull();
    expect(document.querySelector('#csv-load-modal')).toBeNull();
    expect(container.querySelector('[data-manage-depot="Lochan"]')).not.toBeNull();
    window.dispatchEvent(new CustomEvent('stockpile:open-load-modal'));
    pasteIntoModal('LOC-2');
    expect(document.querySelector<HTMLInputElement>('[data-candidate]')!.disabled).toBe(true);
  });

  test('fermer ou quitter la vue abandonne le panier sans sauvegarder', () => {
    window.dispatchEvent(new CustomEvent('stockpile:open-load-modal'));
    pasteIntoModal('LOC-2');
    (document.querySelector('#csv-modal-close') as HTMLButtonElement).click();
    window.dispatchEvent(new CustomEvent('stockpile:open-load-modal'));
    expect(document.querySelectorAll('[data-candidate]')).toHaveLength(0);
    pasteIntoModal('LOC-3');
    view.unmount();
    expect(document.querySelector('#csv-load-modal')).toBeNull();
    expect(localStorageMock.getItem('stockpile_csv_entries')).toBeNull();
  });
});

describe('StockpileView – persistance localStorage', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  test('la vue d’ensemble montre les stockpiles et dates de tous les dépôts sans ouvrir les réglages', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const entries = [
      ['Ashtown', '11e-ASH-A'], ['Ashtown', '11e-ASH-AMMO'], ['Saltbrook', 'Public'],
    ].map(([depotName, name], index) => {
      const location = `Region - ${depotName} - Storage Depot - ${name} - X: 0,1 Y : 0,2`;
      return { id: `source-${index}`, depotName, role: 'backline', label: location,
        header: { location, date: '2026.12.12-12.00.00' }, items: { 'Argenti r.II Rifle (Crate)': 10 } };
    });
    localStorageMock.setItem('stockpile_csv_entries', JSON.stringify(entries));
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ sections: [] }) } as unknown as Response);
    const view = new StockpileView();
    try {
      view.mount(container);
      await flushPromises();
      const summary = container.querySelector<HTMLElement>('[data-source-role="backline"]')!;
      expect(document.querySelector('#stockpile-source-modal')).toBeNull();
      expect([...summary.querySelectorAll('.source-depot-name')].map(el => el.textContent)).toEqual(['Ashtown', 'Saltbrook']);
      expect([...summary.querySelectorAll('.source-stockpile')].map(el => el.textContent)).toEqual(['11e-ASH-A', '11e-ASH-AMMO', 'Public']);
      expect(summary.querySelectorAll('.source-date')).toHaveLength(2);
      expect(summary.textContent).toContain('12 Dec 2026');
      expect(summary.textContent).not.toContain('crates');
      expect(summary.textContent).not.toContain('X:');
      expect(summary.querySelector('.source-stockpile')!.getAttribute('title')).toBe('Region - Storage Depot - 11e-ASH-A');
      expect([...summary.querySelectorAll('.source-stockpile')].every(el => !/[XY]\s*:/.test(el.textContent + ' ' + el.getAttribute('title')))).toBe(true);
      expect(JSON.parse(localStorageMock.getItem('stockpile_csv_entries')!)[0].header.location).toBe(entries[0].header.location);
    } finally {
      view.unmount();
    }
  });

  test('charge un CSV et persiste les données dans localStorage', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const view = new StockpileView();

    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ sections: [] }),
    } as unknown as Response);

    view.mount(container);
    await flushPromises();

    const csv = `Bunker Noma,2024.03.10-08.45.00\nArgenti r.II Rifle,15\n`;
    const file = new File([csv], 'stockpile.csv', { type: 'text/csv' });
    window.dispatchEvent(new CustomEvent('stockpile:load-csv', { detail: { file } }));
    await flushPromises();

    expect(localStorageMock.setItem).toHaveBeenCalledWith(
      'stockpile_csv_entries',
      expect.stringContaining('Argenti r.II Rifle')
    );
    expect(localStorageMock.setItem).toHaveBeenCalledWith(
      'stockpile_csv_entries',
      expect.stringContaining('Bunker Noma')
    );

    view.unmount();
  });

  test('remplace automatiquement un relevé ayant le même header.location', async () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const view = new StockpileView();
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ 'UI/VehicleIcons/TruckVehicleIcon.png': 'Dunne Transport' }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sections: [makeSection({
            icons: [{
              id: 'dunne',
              iconId: 'dunne',
              filename: 'TruckVehicleIcon.png',
              path: '/assets/icons/UI/VehicleIcons/TruckVehicleIcon.png',
              quantity: 1,
              gridRow: 0,
              gridCol: 0,
            }],
          })],
        }),
      } as unknown as Response);
    view.mount(container);
    await flushPromises();

    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Lamplight - Seaport - 11e,old\n7.92mm,10' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Lamplight - Seaport - 11e,new\n7.92mm,25' },
    }));

    const savedCalls = localStorageMock.setItem.mock.calls.filter(call => call[0] === 'stockpile_csv_entries');
    const saved = JSON.parse(savedCalls.at(-1)?.[1] as string);
    expect(saved).toHaveLength(1);
    expect(saved[0].header.date).toBe('new');
    expect(saved[0].items['7.92mm']).toBe(25);
    view.unmount();
  });
});

describe('StockpileView – dépôts et transport', () => {
  let container: HTMLElement;
  let view: StockpileView;

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    view = new StockpileView();
    dismissCautionNotice(); // "Generate Todolist" affiche une notice pédagogique — pas testée ici
    store.setMpfData([
      {
        iconFilename: 'UI/VehicleIcons/TruckVehicleIcon.png',
        itemName: 'Dunne Transport',
        itemCategory: 'vehicles',
        faction: ['neutral'],
        cost: { bmat: 100 },
        numberProduced: 1,
        maxCrates: 5,
      },
      {
        iconFilename: 'UI/StructureIcons/ResourceContainerIcon.png',
        itemName: 'Resource Container',
        itemCategory: 'shipables',
        faction: ['neutral'],
        cost: { bmat: 100 },
        numberProduced: 1,
        maxCrates: 1,
      },
    ]);
    global.fetch = jest.fn()
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          'UI/VehicleIcons/TruckVehicleIcon.png': 'Dunne Transport',
          'UI/ItemIcons/AmmoLightIcon.png': '7.92mm',
        }),
      } as unknown as Response)
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({
          sections: [
            makeSection({
              icons: [{
                id: 'dunne',
                iconId: 'dunne',
                filename: 'TruckVehicleIcon.png',
                path: '/assets/icons/UI/VehicleIcons/TruckVehicleIcon.png',
                quantity: 1,
                gridRow: 0,
                gridCol: 0,
              }],
            }),
            makeSection({
              id: 'sec-2',
              title: 'Munitions',
              color: '#ef4444',
              icons: [{
                id: 'ammo',
                iconId: 'ammo',
                filename: 'AmmoLightIcon.png',
                path: '/assets/icons/UI/ItemIcons/AmmoLightIcon.png',
                quantity: 100,
                gridRow: 0,
                gridCol: 0,
              }],
            }),
          ],
        }),
      } as unknown as Response);
    view.mount(container);
    await flushPromises();
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,180\nDunne Transport,2\nDunne Transport (Crate),1\nUnlisted Cargo,4' },
    }));
    // Le rôle par défaut est désormais suggéré à partir du contenu du CSV (Kirknell est
    // par défaut "intermediate" au vu de son contenu) : on démote d'abord Kirknell en
    // backline (aucune confirmation requise), puis on promeut Mercy en intermediate
    // (plus aucun autre dépôt intermediate à ce moment, donc pas de confirmation non plus).
    setDepotRole(container, 'Kirknell', 'backline');
    setDepotRole(container, 'Mercy', 'intermediate');
  });

  afterEach(() => {
    view.unmount();
    document.body.innerHTML = '';
  });

  test('affiche une valeur compacte par dépôt avec les caisses et unités détaillées au survol', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    expect(container.textContent).toContain('Transport planning');
    expect(container.textContent).toContain('Unlisted Cargo');
    const stock = [...container.querySelectorAll<HTMLTableCellElement>('td[data-quantity-tooltip]')]
      .find(cell => cell.dataset.quantityTooltip === '1 crates + 2 unpacked units');
    expect(stock?.textContent?.trim()).toBe('3');
  });

  test('affiche une seule ligne hors template par objet et compte les objets distincts', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nUnlisted Cargo,2\nUnlisted Cargo (Crate),3\nOther Cargo (Crate),1' },
    }));
    (container.querySelector('#btn-hide-ok') as HTMLButtonElement).click();

    const section = container.querySelector('[data-section-key="__surplus__"]')!;
    expect(section.textContent).toContain('2 items with qty > 0');
    const rows = [...section.nextElementSibling!.querySelectorAll('tbody tr')];
    expect(rows).toHaveLength(2);
    expect(rows[0].querySelector('td')?.textContent).toBe('Unlisted Cargo');
    // 4 bare units in Kirknell + 2 bare units and 3 crates in Mercy.
    expect(rows[0].textContent).toContain('3 crates + 6 units');
    expect(rows[1].textContent).toContain('1 crate');
  });

  test('affiche les colonnes Target et Gap dans la vue Transport planning', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();

    const headerCells = [...container.querySelectorAll('thead th')].map(th => th.textContent?.trim());
    expect(headerCells).toContain('Target');
    expect(headerCells).toContain('Gap(total missing)');
    expect(headerCells).toContain('TotalB+M');

    const dunneRow = [...container.querySelectorAll('tbody tr')]
      .find(tr => tr.textContent?.includes('Dunne Transport'))!;
    const cells = [...dunneRow.querySelectorAll('td')].map(td => td.textContent?.trim());
    // Dunne Transport: target 1, calculated total (Kirknell backline) = 3 -> gap +2
    expect(cells).toContain('1');
    expect(cells).toContain('+2');
  });

  test('conserve les icônes et les sections repliables dans la vue par dépôt', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();

    const section = container.querySelector<HTMLButtonElement>('[data-section-key="Infanterie"]');
    const icon = container.querySelector<HTMLImageElement>('img[src*="TruckVehicleIcon.png"]');
    expect(section).toBeTruthy();
    expect(icon).toBeTruthy();

    section!.click();
    expect(section!.nextElementSibling?.classList.contains('hidden')).toBe(true);
  });

  test('conserve l’ordre des catégories du template malgré le tri par gap', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();

    const sections = [...container.querySelectorAll<HTMLElement>('.section-toggle')]
      .map(section => section.getAttribute('data-section-key'));
    expect(sections.slice(0, 2)).toEqual(['Infanterie', 'Munitions']);
  });

  test('réintègre les filtres globaux et les applique au dépôt intermédiaire', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();

    expect(container.querySelectorAll('.filter-btn')).toHaveLength(4);
    expect(container.querySelector('#btn-sort-gap')).toBeTruthy();
    expect(container.querySelector('#btn-hide-ok')).toBeTruthy();
    expect(container.querySelector('#search-items')).toBeTruthy();

    (container.querySelector('[data-filter="missing"]') as HTMLButtonElement).click();
    expect(container.textContent).toContain('Dunne Transport');
    expect(container.textContent).not.toContain('Unlisted Cargo');
  });

  test('affiche la readiness calculée sur le dépôt intermédiaire', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();

    const readiness = container.querySelector('[data-intermediate-readiness]');
    expect(readiness?.textContent).toContain('Main readiness');
    expect(readiness?.textContent).toContain('⚠ 1');
    expect(readiness?.textContent).toContain('✗ 1');
  });

  test('affiche la répartition Back/Main/Front et le cumul Back+Main dans la vue Production needs', () => {
    // Les deux items sont déjà à l'objectif (Backline + Main) : on désactive "Hide OK" pour les voir.
    (container.querySelector('#btn-hide-ok') as HTMLButtonElement).click();

    const dunneRow = [...container.querySelectorAll('tbody tr')]
      .find(tr => tr.textContent?.includes('Dunne Transport'))!;
    const dunneCells = [...dunneRow.querySelectorAll('td')].map(td => td.textContent?.trim());
    // Backline (Kirknell) = 1 crate + 2 assemblés = 3, Main (Mercy) = 0, Front = 0, Stockpile B+M = 3, Target 1, Gap = +2
    expect(dunneCells[1]).toBe('3');
    expect(dunneCells[2]).toBe('0');
    expect(dunneCells[3]).toBe('0');
    expect(dunneCells[4]).toBe('3');
    expect(dunneCells[5]).toBe('1');
    expect(dunneCells[6]).toBe('+2');
    expect(dunneRow.textContent).toContain('OK');

    const ammoRow = [...container.querySelectorAll('tbody tr')]
      .find(tr => tr.textContent?.includes('7.92mm'))!;
    const ammoCells = [...ammoRow.querySelectorAll('td')].map(td => td.textContent?.trim());
    // Backline (Kirknell) = 180, Main (Mercy) = 10, Front = 0, Stockpile B+M = 190, Target 100, Gap = +90
    expect(ammoCells[1]).toBe('180');
    expect(ammoCells[2]).toBe('10');
    expect(ammoCells[3]).toBe('0');
    expect(ammoCells[4]).toBe('190');
    expect(ammoCells[5]).toBe('100');
    expect(ammoCells[6]).toBe('+90');
  });

  test('recalcule la Todolist selon les rôles sélectionnés et mémorise le choix', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Cinderwick - Seaport - 11e,now\nDunne Transport,1' },
    }));
    setDepotRole(container, 'Cinderwick', 'front');

    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
    // Disable the Backline-deduction feature for this test: it is covered by a
    // dedicated test below and would otherwise zero out the gap via Kirknell's
    // Backline stock, making role-selection assertions harder to read.
    const deductToggle = document.querySelector<HTMLInputElement>('#deduct-backline-toggle');
    if (deductToggle?.checked) {
      deductToggle.checked = false;
      deductToggle.dispatchEvent(new Event('change', { bubbles: true }));
    }
    let backline = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="backline"]')!;
    let intermediate = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="intermediate"]')!;
    let front = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="front"]')!;
    expect(backline.checked).toBe(false);
    expect(intermediate.checked).toBe(true);
    expect(front.checked).toBe(false);
    expect(document.querySelector('#todolist-role-summary')?.textContent).toContain('Main');
    expect((document.querySelector('#discord-textarea') as HTMLTextAreaElement).value).toContain('Dunne Transport');

    backline.checked = true;
    backline.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.querySelector('#discord-textarea') as HTMLTextAreaElement).value).toBe('*(nothing to order)*');

    backline = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="backline"]')!;
    backline.checked = false;
    backline.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.querySelector('#discord-textarea') as HTMLTextAreaElement).value).toContain('Dunne Transport');

    front = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="front"]')!;
    front.checked = true;
    front.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.querySelector('#discord-textarea') as HTMLTextAreaElement).value).toBe('*(nothing to order)*');
    expect(JSON.parse(localStorageMock.getItem('stockpile_calculation_roles')!)).toEqual(['intermediate', 'front']);

    (document.querySelector('#close-shortage-modal') as HTMLButtonElement).click();
    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
    backline = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="backline"]')!;
    intermediate = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="intermediate"]')!;
    front = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="front"]')!;
    expect([backline.checked, intermediate.checked, front.checked]).toEqual([false, true, true]);
  });

  test('le titre exporté suit le dépôt comptabilisé et conserve le titre saisi lors des recalculs', async () => {
    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
    const title = () => document.querySelector<HTMLInputElement>('#todolist-export-title')!;
    expect(title().value).toBe('MPF TODOLIST Mercy');
    const deduct = document.querySelector<HTMLInputElement>('#deduct-backline-toggle')!;
    deduct.checked = false; deduct.dispatchEvent(new Event('change', { bubbles: true }));
    title().value = 'Basin — MPF orders'; title().dispatchEvent(new Event('input', { bubbles: true }));
    const toggle = document.querySelector<HTMLInputElement>('.todolist-role-toggle[value="front"]')!;
    toggle.checked = true; toggle.dispatchEvent(new Event('change', { bubbles: true }));
    expect(title().value).toBe('Basin — MPF orders');
    const raw = document.querySelector<HTMLTextAreaElement>('#discord-textarea')!.value;
    expect(raw).toContain('__**Basin — MPF orders');
    expect(document.querySelector('#shortage-preview u')?.textContent).toContain('Basin — MPF orders');
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    document.querySelector<HTMLButtonElement>('#copy-discord-text')!.click(); await flushPromises();
    expect(writeText).toHaveBeenCalledWith(raw);
  });

  test('déduit le stock Backline disponible de la production MPF requise', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Cinderwick - Seaport - 11e,now\nDunne Transport,1' },
    }));
    setDepotRole(container, 'Cinderwick', 'front');

    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();

    // Par défaut, la déduction Backline est activée : Kirknell (Backline) a 3
    // Dunne Transport en stock, ce qui couvre entièrement le manque (1) sur
    // l'Intermediate → rien à produire, mais l'item apparaît en "disponible en Backline".
    const deductToggle = document.querySelector<HTMLInputElement>('#deduct-backline-toggle');
    expect(deductToggle?.checked).toBe(true);
    expect((document.querySelector('#discord-textarea') as HTMLTextAreaElement).value).toBe('*(nothing to order)*');
    expect(document.querySelector('#shortage-modal, [data-stock-view], body')?.textContent).toContain('Available in Backline');
    expect(document.body.textContent).toContain('Dunne Transport');

    // Désactiver la déduction : la production MPF redevient nécessaire.
    deductToggle!.checked = false;
    deductToggle!.dispatchEvent(new Event('change', { bubbles: true }));
    expect((document.querySelector('#discord-textarea') as HTMLTextAreaElement).value).toContain('Dunne Transport');
    expect(localStorageMock.getItem('stockpile_deduct_backline')).toBe('0');
  });

  test('conserve la position de la Todolist pendant les recalculs et recentre à la réouverture', () => {
    const geometry = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [x, y] = this.style.transform.match(/-?[\d.]+/g)?.map(Number) ?? [0, 0];
      return new DOMRect((window.innerWidth - 896) / 2 + x, (window.innerHeight - 500) / 2 + y, 896, 500);
    });
    try {
      (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
      const panel = document.querySelector<HTMLElement>('#shortage-modal [role="dialog"]')!;
      const handle = panel.querySelector<HTMLButtonElement>('[data-modal-move]')!;
      expect(handle.getAttribute('aria-disabled')).toBe('false');
      handle.focus();
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect(panel.style.transform).toBe('translate(10px, 0px)');
      const deduct = panel.querySelector<HTMLInputElement>('#deduct-backline-toggle')!;
      deduct.checked = !deduct.checked;
      deduct.dispatchEvent(new Event('change', { bubbles: true }));
      expect(document.querySelector('#shortage-modal [role="dialog"]')).toBe(panel);
      expect(panel.style.transform).toBe('translate(10px, 0px)');
      const backline = panel.querySelector<HTMLInputElement>('.todolist-role-toggle[value="backline"]')!;
      backline.checked = true;
      backline.dispatchEvent(new Event('change', { bubbles: true }));
      expect(panel.style.transform).toBe('translate(10px, 0px)');
      panel.querySelector<HTMLButtonElement>('#close-shortage-modal')!.click();
      expect(document.querySelector('#shortage-modal')).toBeNull();
      (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
      expect(document.querySelector<HTMLElement>('#shortage-modal [role="dialog"]')!.style.transform).toBe('translate(0px, 0px)');
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(document.querySelector('#shortage-modal')).toBeNull();
    } finally {
      geometry.mockRestore();
    }
  });

  test('nettoie les événements de déplacement à la fermeture par le fond et au démontage', () => {
    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
    (document.querySelector('#shortage-modal') as HTMLElement).click();
    expect(document.querySelector('#shortage-modal')).toBeNull();
    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
    const remove = jest.spyOn(window, 'removeEventListener');
    view.unmount();
    expect(document.querySelector('#shortage-modal')).toBeNull();
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(document.querySelector('dialog.work-dialog[open]')).toBeNull();
    remove.mockRestore();
  });

  test('affiche le total de ressources et de caisses nécessaires à la production', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Cinderwick - Seaport - 11e,now\nDunne Transport,1' },
    }));
    setDepotRole(container, 'Cinderwick', 'front');

    (container.querySelector('#btn-generate-todolist') as HTMLButtonElement).click();
    const deductToggle = document.querySelector<HTMLInputElement>('#deduct-backline-toggle');
    if (deductToggle?.checked) {
      deductToggle.checked = false;
      deductToggle.dispatchEvent(new Event('change', { bubbles: true }));
    }

    // Dunne Transport : 100 Bmats/crate x 5 crates dégressifs (90+80+70+60+50) = 350 Bmats pour 1 ordre.
    expect(document.querySelector('#shortage-modal')?.textContent).toContain('total = 350 Bmats');
    expect(document.querySelector('#shortage-modal')?.textContent).toContain('≈ 4 Bmat crate(s)');
  });

  test('ouvre le préparateur avec une backline et un intermédiaire', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    expect(document.querySelector('#transport-modal')).toBeTruthy();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe('');
    expect((document.querySelector('#transport-add-line') as HTMLButtonElement).disabled).toBe(true);
    expect(document.querySelector('#transport-modal')?.textContent).toContain('Cargo for this route');
  });

  test('garde la position du préparateur pendant les changements de chargement, de véhicule et de trajet', () => {
    jest.replaceProperty(window, 'innerWidth', 1440);
    jest.replaceProperty(window, 'innerHeight', 900);
    const geometry = jest.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(function (this: HTMLElement) {
      const [x, y] = this.style.transform.match(/-?[\d.]+/g)?.map(Number) ?? [0, 0];
      return new DOMRect(144 + x, 36 + y, 1152, 828);
    });
    try {
      (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
      (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
      const panel = document.querySelector<HTMLElement>('#transport-modal [role="dialog"]')!;
      const handle = panel.querySelector<HTMLButtonElement>('[data-modal-move]')!;
      expect(handle.getAttribute('aria-disabled')).toBe('false');
      handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      const expectPosition = (): void => {
        expect(document.querySelector('#transport-modal [role="dialog"]')).toBe(panel);
        expect(panel.style.transform).toBe('translate(10px, 0px)');
      };
      const quantity = panel.querySelector<HTMLInputElement>('.transport-qty')!;
      quantity.value = '1';
      quantity.dispatchEvent(new Event('input'));
      expectPosition();
      panel.querySelector<HTMLButtonElement>('#transport-add-line')!.click();
      expectPosition();
      expect(panel.querySelector<HTMLTextAreaElement>('#transport-preview')!.value).not.toBe('');
      selectHaulerMode('freighter');
      expectPosition();
      const notes = panel.querySelector<HTMLTextAreaElement>('#transport-global-notes')!;
      notes.value = 'Keep this transport note';
      notes.dispatchEvent(new Event('change', { bubbles: true }));
      expectPosition();
      expect(panel.querySelector<HTMLTextAreaElement>('#transport-preview')!.value).toContain('Keep this transport note');
      const source = panel.querySelector<HTMLSelectElement>('#transport-source')!;
      source.value = 'Mercy';
      source.dispatchEvent(new Event('change', { bubbles: true }));
      expectPosition();
      panel.querySelector<HTMLButtonElement>('#transport-close')!.click();
      expect(document.querySelector('#transport-slot-tooltip')).toBeNull();
      (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
      expect(document.querySelector<HTMLElement>('#transport-modal [role="dialog"]')!.style.transform).toBe('translate(0px, 0px)');
      document.activeElement?.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      expect(document.querySelector('#transport-modal')).toBeNull();
      expect(document.querySelector('#transport-slot-tooltip')).toBeNull();
    } finally {
      geometry.mockRestore();
      jest.restoreAllMocks();
    }
  });

  test('nettoie le déplacement et les tooltips du transport à la fermeture par le fond et au démontage', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    (document.querySelector('#transport-modal') as HTMLElement).click();
    expect(document.querySelector('#transport-modal')).toBeNull();
    expect(document.querySelector('#transport-slot-tooltip')).toBeNull();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    const remove = jest.spyOn(window, 'removeEventListener');
    view.unmount();
    expect(document.querySelector('#transport-modal')).toBeNull();
    expect(document.querySelector('#transport-slot-tooltip')).toBeNull();
    expect(remove).toHaveBeenCalledWith('resize', expect.any(Function));
    expect(document.querySelector('dialog.work-dialog[open]')).toBeNull();
    remove.mockRestore();
  });

  test('propose "Container/Shippable" par défaut, sans limite de capacité liée à un véhicule', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nBasic Materials,400' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    const haulerSelect = document.querySelector<HTMLSelectElement>('#transport-mode')!;
    expect(haulerSelect.value).toBe('container');
    expect(haulerSelect.textContent).toContain('Container/Shippable');

    const row = [...document.querySelectorAll('#transport-modal tbody tr')].find(candidate => candidate.textContent?.includes('Basic Materials'))!;
    const maxButton = row.querySelector<HTMLButtonElement>('.transport-qty-max')!;
    const input = row.querySelector<HTMLInputElement>('.transport-qty')!;
    maxButton.click();

    // Container/Shippable charge tout le stock disponible sans notion de véhicule.
    expect(input.value).toBe('400');
    expect(document.querySelector('#transport-load-meter')?.textContent).toContain('7 containers');
    expect((document.querySelector('#transport-add-line') as HTMLButtonElement).disabled).toBe(false);

    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(preview).toMatch(/^A-Container of 60 Basic Materials \(x6\)/m);
    expect(preview).toMatch(/^B-Container of 40 Basic Materials \(x1\)/m);
    expect(document.querySelector('#transport-summary')?.textContent).toContain('7 actions');
  });

  test('garde le même conteneur mixte dans les slots et la liste avant et après ajout du brouillon', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nBandages,20\nBlood Plasma,20\n12.7mm,20' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    const load = (name: string) => {
      const row = [...document.querySelectorAll('#transport-cargo-rows tr')].find(row => row.querySelector('td')?.textContent?.trim() === name)!;
      const input = row.querySelector<HTMLInputElement>('.transport-qty')!;
      input.value = '20';
      input.dispatchEvent(new Event('input'));
    };
    load('Bandages');
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();
    load('Blood Plasma');
    load('12.7mm');
    const preview = () => (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    const before = preview();
    expect(before.match(/^[A-Z]-/gm)).toHaveLength(1);
    for (const name of ['Bandages', 'Blood Plasma', '12.7mm']) expect(before).toContain(`20 ${name}`);
    expect(before).toContain('(x1)');
    expect(document.querySelector('#transport-load-meter')?.textContent).toContain('1/1 used · 1 container');
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(1);
    const tooltip = document.querySelector<HTMLElement>('#transport-load-meter [data-tooltip]')!.dataset.tooltip;
    for (const name of ['Bandages', 'Blood Plasma', '12.7mm']) expect(tooltip).toContain(`20 ${name}`);
    expect(document.querySelector('#transport-summary')?.textContent).toContain('60 units planned across 1 action');
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();
    expect(preview()).toBe(before);
  });

  test('affiche le nombre de wagons et les quantités par train, avec un dernier chargement distinct', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nBasic Materials,400' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('train');
    const cars = document.querySelector<HTMLInputElement>('#transport-train-cars')!;
    cars.value = '3';
    cars.dispatchEvent(new Event('change', { bubbles: true }));
    const row = [...document.querySelectorAll('#transport-cargo-rows tr')].find(row => row.textContent?.includes('Basic Materials'))!;
    const quantity = row.querySelector<HTMLInputElement>('.transport-qty')!;
    quantity.value = '400';
    quantity.dispatchEvent(new Event('input'));
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(preview).toMatch(/^A-One train \(3 flatbed cars\) with 180 Basic Materials \(x2\)$/m);
    expect(preview).toMatch(/^B-One train \(3 flatbed cars\) with 40 Basic Materials$/m);
    expect(document.querySelector('#transport-summary')?.textContent).toContain('400 units planned across 3 actions');
    expect(document.querySelector('#transport-load-meter')?.textContent).toContain('7/9 used');
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe(preview);
  });

  test('fusionne les conteneurs français et anglais dans Prepare transport', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nResource Container,2\nContainer de ressources,3' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    const rows = [...document.querySelectorAll('#transport-modal tbody tr')]
      .filter(row => row.textContent?.includes('Resource Container'));
    expect(rows).toHaveLength(1);
    expect(rows[0].textContent).toContain('5');
    expect(document.querySelector('#transport-modal')?.textContent).not.toContain('Container de ressources');
  });

  test('filtre les lignes de cargo avec le champ de recherche sans perdre les quantités déjà saisies', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    const rowNames = () => [...document.querySelectorAll('#transport-cargo-rows tr')].map(row => row.textContent ?? '');
    expect(rowNames().some(text => text.includes('Dunne Transport'))).toBe(true);
    expect(rowNames().some(text => text.includes('Unlisted Cargo'))).toBe(true);

    // "Dunne Transport" a deux lignes (caisse et assemblé) : on cible la caisse.
    const dunneCrateRow = [...document.querySelectorAll('#transport-cargo-rows tr')]
      .find(row => row.textContent?.includes('Dunne Transport') && row.textContent?.includes('Crated shippable'))!;
    const dunneInput = dunneCrateRow.querySelector<HTMLInputElement>('.transport-qty')!;
    dunneInput.value = '1';
    dunneInput.dispatchEvent(new Event('input'));

    const searchInput = document.querySelector<HTMLInputElement>('#transport-item-search')!;
    searchInput.focus();
    searchInput.value = 'Dunne';
    searchInput.dispatchEvent(new Event('input'));

    // Les deux lignes "Dunne Transport" (caisse + assemblé) restent visibles, "Unlisted Cargo" disparaît.
    expect(rowNames()).toHaveLength(2);
    expect(rowNames().every(text => text.includes('Dunne Transport'))).toBe(true);
    expect(document.querySelector('#transport-summary')?.textContent).toContain('1 units planned');

    // Le champ conserve son focus et sa valeur, la quantité déjà saisie n'est pas perdue.
    expect(document.activeElement).toBe(searchInput);
    const preservedInput = [...document.querySelectorAll('#transport-cargo-rows tr')]
      .find(row => row.textContent?.includes('Crated shippable'))!
      .querySelector<HTMLInputElement>('.transport-qty')!;
    expect(preservedInput.value).toBe('1');

    searchInput.value = 'nothing-matches-this';
    searchInput.dispatchEvent(new Event('input'));
    expect(document.querySelector('#transport-cargo-rows')?.textContent).toContain('No item matches "nothing-matches-this"');
  });

  test('filtre les lignes de cargo par catégorie pour privilégier un type de chargement', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    const rowNames = () => [...document.querySelectorAll('#transport-cargo-rows tr')].map(row => row.textContent ?? '');
    const categorySelect = document.querySelector<HTMLSelectElement>('#transport-category-filter')!;

    categorySelect.value = 'assembled';
    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowNames()).toHaveLength(1);
    expect(rowNames()[0]).toContain('Dunne Transport');
    expect(rowNames()[0]).toContain('Assembled shippable');

    categorySelect.value = 'container-crate';
    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowNames().some(text => text.includes('7.92mm'))).toBe(true);
    expect(rowNames().some(text => text.includes('Unlisted Cargo'))).toBe(true);
    expect(rowNames().every(text => !text.includes('Assembled shippable') && !text.includes('Crated shippable'))).toBe(true);

    categorySelect.value = 'all';
    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowNames().some(text => text.includes('Dunne Transport'))).toBe(true);
    expect(rowNames().some(text => text.includes('7.92mm'))).toBe(true);
  });

  test('propose une section de catégories Foxhole (Small Arms, Vehicles...) en plus du type de stockage', () => {
    store.setIcons([
      { id: 'ammo', filename: 'AmmoLightIcon.png', displayName: '7.92mm', category: 'Small Arms', path: '/x' },
      { id: 'dunne', filename: 'TruckVehicleIcon.png', displayName: 'Dunne Transport', category: 'Vehicles', path: '/y' },
    ]);
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    const rowNames = () => [...document.querySelectorAll('#transport-cargo-rows tr')].map(row => row.textContent ?? '');
    const categorySelect = document.querySelector<HTMLSelectElement>('#transport-category-filter')!;
    const optionValues = [...categorySelect.querySelectorAll('option')].map(option => option.value);
    expect(optionValues).toContain('Small Arms');
    expect(optionValues).toContain('Vehicles');
    // Les catégories de jeu sans stock correspondant ne sont pas proposées (évite les choix qui ne mènent nulle part).
    expect(optionValues).not.toContain('Naval');

    categorySelect.value = 'Small Arms';
    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowNames().every(text => text.includes('7.92mm'))).toBe(true);
    expect(rowNames().some(text => text.includes('Dunne Transport'))).toBe(false);

    categorySelect.value = 'Vehicles';
    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowNames().every(text => text.includes('Dunne Transport'))).toBe(true);
    expect(rowNames().some(text => text.includes('7.92mm'))).toBe(false);

    categorySelect.value = 'all';
    categorySelect.dispatchEvent(new Event('change', { bubbles: true }));
    expect(rowNames().some(text => text.includes('Dunne Transport'))).toBe(true);
    expect(rowNames().some(text => text.includes('7.92mm'))).toBe(true);
  });

  test('applique et persiste les exclusions de transport personnalisées', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nBasic Materials,500\nHeavy Explosive Powder,10\nRefined Materials,20\nRare Metal,5\nRare Alloys,3\n7.92mm,60' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();

    const bmatToggle = document.querySelector<HTMLInputElement>('.transport-exclusion-toggle[value="Basic Materials"]')!;
    expect(bmatToggle.checked).toBe(false);
    expect(document.querySelector<HTMLInputElement>('.transport-exclusion-toggle[value="Explosive Powder"]')!.checked).toBe(false);
    expect(document.querySelector<HTMLInputElement>('.transport-exclusion-toggle[value="Diesel"]')!.checked).toBe(false);
    expect(document.querySelector<HTMLInputElement>('.transport-exclusion-toggle[value="Heavy Explosive Powder"]')!.checked).toBe(true);
    expect([...document.querySelectorAll('#transport-modal tbody tr')].some(row => row.textContent?.includes('Basic Materials'))).toBe(true);
    expect([...document.querySelectorAll('#transport-modal tbody tr')].some(row => row.textContent?.includes('Heavy Explosive Powder'))).toBe(false);

    bmatToggle.checked = true;
    bmatToggle.dispatchEvent(new Event('change', { bubbles: true }));

    expect([...document.querySelectorAll('#transport-modal tbody tr')].some(row => row.textContent?.includes('Basic Materials'))).toBe(false);
    expect(JSON.parse(localStorageMock.getItem('stockpile_transport_exclusions')!)).toContain('Basic Materials');

    (document.querySelector('#transport-close') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    expect(document.querySelector<HTMLInputElement>('.transport-exclusion-toggle[value="Basic Materials"]')!.checked).toBe(true);
  });

  test.each([
    { mode: 'flatbed', trips: 7, capacity: 7 },
    { mode: 'freighter', trips: 2, capacity: 10 },
    { mode: 'train', trips: 3, capacity: 9 },
  ])('Max charge tout le stock et répartit les quantités sur plusieurs $mode', ({ mode, trips, capacity }) => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nBasic Materials,400' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode(mode);
    if (mode === 'train') {
      const cars = document.querySelector<HTMLInputElement>('#transport-train-cars')!;
      cars.value = '3'; cars.dispatchEvent(new Event('change', { bubbles: true }));
    }

    const row = [...document.querySelectorAll('#transport-modal tbody tr')].find(candidate => candidate.textContent?.includes('Basic Materials'))!;
    const maxButton = row.querySelector<HTMLButtonElement>('.transport-qty-max')!;
    const input = row.querySelector<HTMLInputElement>('.transport-qty')!;

    maxButton.click();

    expect(input.value).toBe('400');
    expect(document.querySelector('#transport-load-meter')?.textContent).toContain(`7/${capacity} used`);
    expect(document.querySelector('#transport-load-meter')?.textContent).toContain(`Scaled up to ${trips} vehicles`);
    expect(document.querySelector('#transport-summary')?.textContent).toContain(`400 units planned across ${trips} actions`);
    expect((document.querySelector('#transport-add-line') as HTMLButtonElement).disabled).toBe(false);
    const preview = document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value;
    expect(preview).toContain(mode === 'flatbed' ? '60 Basic Materials (x6)' : mode === 'freighter' ? '300 Basic Materials' : '180 Basic Materials (x2)');
    expect(preview).toContain(mode === 'freighter' ? '100 Basic Materials' : '40 Basic Materials');
    document.querySelector<HTMLButtonElement>('#transport-add-line')!.click();
    expect(document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value).toBe(preview);
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(7);
  });

  test.each(['flatbed', 'freighter'])('Max ajoute toute la cargaison mixte en %s même quand les autres items remplissent déjà un véhicule', mode => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\nBasic Materials,400\n7.92mm,400\nResource Container,2' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode(mode);
    for (const name of ['Resource Container', 'Basic Materials', '7.92mm']) {
      const row = [...document.querySelectorAll('#transport-cargo-rows tr')].find(row => row.querySelector('td')?.textContent === name)!;
      row.querySelector<HTMLButtonElement>('.transport-qty-max')!.click();
      expect(row.querySelector<HTMLInputElement>('.transport-qty')!.value).toBe(name === 'Resource Container' ? '2' : '400');
    }
    const trips = mode === 'flatbed' ? 16 : 4;
    const capacity = mode === 'flatbed' ? 16 : 20;
    expect(document.querySelector('#transport-load-meter')!.textContent).toContain(`16/${capacity} used`);
    expect(document.querySelector('#transport-summary')!.textContent).toContain(`802 units planned across ${trips} actions`);
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(16);
    for (const slot of document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')) {
      const color = slot.textContent?.includes('Shippable') ? 'bg-cyan-950/50'
        : slot.textContent?.includes('60/60') ? 'bg-green-950/40' : 'bg-amber-950/40';
      expect(slot.classList.contains(color)).toBe(true);
    }
    const preview = document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value;
    expect(preview).toContain('Resource Container');
    expect(preview).toContain('Basic Materials');
    expect(preview).toContain('7.92mm');
    document.querySelector<HTMLButtonElement>('#transport-add-line')!.click();
    expect(document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value).toBe(preview);
  });

  test.each([false, true])('conserve le plan et ses notes à la réouverture ; stock modifié = %s', changedStock => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    const open = () => container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    const preview = () => document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value;
    open(); selectHaulerMode('freighter');
    document.querySelector<HTMLButtonElement>('#transport-auto-fill-all')!.click();
    for (const [id, value] of [['transport-global-notes', 'Global unloading instruction'], ['transport-route-notes', 'Keep the route note']]) {
      const field = document.getElementById(id) as HTMLTextAreaElement;
      field.value = value; field.dispatchEvent(new Event('input', { bubbles: true }));
    }
    const before = preview();
    expect(before).toContain('Global unloading instruction');
    expect(before).toContain('Keep the route note');
    document.querySelector<HTMLButtonElement>('#transport-close')!.click();
    if (changedStock) window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,1' },
    }));
    open();
    expect(document.querySelector<HTMLTextAreaElement>('#transport-global-notes')!.value).toBe('Global unloading instruction');
    expect(document.querySelector<HTMLTextAreaElement>('#transport-route-notes')!.value).toBe('Keep the route note');
    if (changedStock) {
      expect(preview()).toBe('');
      expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(0);
      expect(document.querySelector('.work-alert')?.textContent).toContain('changed');
    } else {
      expect(preview()).toBe(before);
      expect(document.querySelector('.work-alert')).toBeNull();
      document.querySelector<HTMLButtonElement>('#transport-undo-auto-fill')!.click();
      expect(preview()).toBe('');
    }
  });

  test('planifie automatiquement tout le cargo sur plusieurs lignes', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();

    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(2);
    expect(preview).toMatch(/^A-One freighter/m);
    expect(preview).toMatch(/^B-One freighter/m);
    const slots = [...document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')];
    expect(slots).toHaveLength(7);
    expect(slots.filter(slot => slot.textContent?.includes('Shippable'))).toHaveLength(3);
    expect(slots.filter(slot => slot.textContent?.includes('60/60'))).toHaveLength(3);
    expect(slots.filter(slot => slot.textContent?.includes('4/60'))).toHaveLength(1);
    expect(document.querySelector('#transport-current-capacity')?.textContent).toContain('7/10 slots');
  });

  test('Clear annule sans perte, puis vide toutes les routes, les quantités et notes avec Undo après réouverture', async () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    const open = () => container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    const click = (id: string) => document.querySelector<HTMLButtonElement>(id)!.click();
    const preview = () => document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value;
    const note = (id: string, value: string) => {
      const field = document.querySelector<HTMLTextAreaElement>(id)!;
      field.value = value; field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const load = (quantity: number) => {
      const field = document.querySelector<HTMLInputElement>('.transport-qty[data-cargo-key="container-crate:7.92mm"]')!;
      field.value = String(quantity); field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    open();
    expect(document.querySelector<HTMLButtonElement>('#transport-clear')!.disabled).toBe(true);
    note('#transport-global-notes', 'Global unloading note');
    expect(document.querySelector<HTMLButtonElement>('#transport-clear')!.disabled).toBe(false);
    note('#transport-route-notes', 'First route note');
    load(20); click('#transport-add-line');
    const source = document.querySelector<HTMLSelectElement>('#transport-source')!;
    source.value = 'Mercy'; source.dispatchEvent(new Event('change', { bubbles: true }));
    note('#transport-route-notes', 'Return route note');
    load(5); click('#transport-add-line'); load(2);
    const before = preview();
    const stocks = localStorage.getItem('stockpile_csv_entries');
    const exclusions = localStorage.getItem('stockpile_transport_exclusions');
    expect(before).toContain('__Kirknell -> Mercy__'); expect(before).toContain('__Mercy -> Kirknell__');
    click('#transport-clear'); click('#confirm-dialog-cancel'); await flushPromises();
    expect(preview()).toBe(before);
    click('#transport-clear'); click('#confirm-dialog-ok'); await flushPromises();
    expect(preview()).toBe('');
    expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(0);
    expect([...document.querySelectorAll<HTMLInputElement>('.transport-qty')].every(input => input.value === '0')).toBe(true);
    expect(document.querySelector<HTMLTextAreaElement>('#transport-global-notes')!.value).toBe('');
    expect(document.querySelector<HTMLTextAreaElement>('#transport-route-notes')!.value).toBe('');
    expect(document.querySelector('#transport-summary')!.textContent).toContain('0 units planned across 0 actions');
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(0);
    expect(document.querySelector<HTMLButtonElement>('#transport-copy')!.disabled).toBe(true);
    expect(document.querySelector('#transport-undo-auto-fill')).toBeNull();
    expect(localStorage.getItem('stockpile_csv_entries')).toBe(stocks);
    expect(localStorage.getItem('stockpile_transport_exclusions')).toBe(exclusions);
    expect(document.querySelector<HTMLSelectElement>('#transport-source')!.value).toBe('Mercy');
    click('#transport-close'); open();
    expect(preview()).toBe('');
    expect(document.querySelector<HTMLButtonElement>('#transport-undo-clear')!.hidden).toBe(false);
    click('#transport-undo-clear');
    expect(preview()).toBe(before);
    expect(document.querySelector<HTMLInputElement>('.transport-qty[data-cargo-key="container-crate:7.92mm"]')!.value).toBe('2');
    expect(document.querySelector<HTMLTextAreaElement>('#transport-route-notes')!.value).toBe('Return route note');
  });

  test.each(['quantity', 'hauler', 'notes', 'automatic plan', 'exclusions'])('Clear peut ignorer la confirmation et son Undo expire après modification : %s', async mutation => {
    localStorage.setItem('11e.clearConfirmations.v1', '["transport-plan"]');
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    document.querySelector<HTMLButtonElement>('#transport-auto-fill-all')!.click();
    document.querySelector<HTMLButtonElement>('#transport-clear')!.click(); await flushPromises();
    expect(document.querySelector('.ui-confirm-dialog')).toBeNull();
    expect(document.querySelector<HTMLButtonElement>('#transport-undo-clear')!.hidden).toBe(false);
    if (mutation === 'quantity') {
      const field = document.querySelector<HTMLInputElement>('.transport-qty')!;
      field.value = '1'; field.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (mutation === 'hauler') selectHaulerMode('freighter');
    else if (mutation === 'notes') {
      const field = document.querySelector<HTMLTextAreaElement>('#transport-global-notes')!;
      field.value = 'New note'; field.dispatchEvent(new Event('input', { bubbles: true }));
    } else if (mutation === 'automatic plan') document.querySelector<HTMLButtonElement>('#transport-auto-fill-all')!.click();
    else document.querySelector<HTMLInputElement>('.transport-exclusion-toggle[value="Diesel"]')!.click();
    expect(document.querySelector<HTMLButtonElement>('#transport-undo-clear')!.hidden).toBe(true);
    document.querySelector<HTMLButtonElement>('#transport-close')!.click();
    container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    expect(document.querySelector<HTMLButtonElement>('#transport-undo-clear')!.hidden).toBe(true);
  });

  test('confirmer un Clear après la fermeture ne modifie pas le nouveau préparateur', async () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    const open = () => container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    open(); document.querySelector<HTMLButtonElement>('#transport-auto-fill-all')!.click();
    const before = document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value;
    document.querySelector<HTMLButtonElement>('#transport-clear')!.click();
    document.querySelector<HTMLButtonElement>('#transport-close')!.click(); open();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click(); await flushPromises();
    expect(document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value).toBe(before);
    expect(document.querySelector<HTMLButtonElement>('#transport-undo-clear')!.hidden).toBe(true);
  });

  test('les deux actions automatiques restent accessibles hors de la liste des chargements', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    const actions = () => document.querySelector<HTMLElement>('.transport-plan-actions')!;
    const list = () => document.querySelector<HTMLElement>('.transport-planned-list')!;
    for (const id of ['transport-auto-fill-all', 'transport-auto-fill-gap']) {
      const button = actions().querySelector<HTMLButtonElement>(`#${id}`)!;
      expect(button.disabled).toBe(false);
      expect(button.closest('details, .transport-planned-list')).toBeNull();
    }
    document.querySelector<HTMLButtonElement>('#transport-auto-fill-all')!.click();
    expect(list().querySelectorAll('.transport-remove-line').length).toBeGreaterThan(0);
    expect(actions().querySelectorAll('button')).toHaveLength(2);
    document.querySelector<HTMLButtonElement>('#transport-undo-auto-fill')!.click();
    expect(list().textContent).toContain('No loads planned yet.');
    expect(actions().querySelectorAll('button')).toHaveLength(2);
  });

  test.each(['', '<img src=x data-codeql-probe onerror="window.transportProbe=true">'])('rejette un mode de transport DOM invalide sans le réinjecter en HTML : %s', invalidMode => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    container.querySelector<HTMLButtonElement>('#btn-prepare-transport')!.click();
    selectHaulerMode('freighter');
    document.querySelector<HTMLButtonElement>('#transport-auto-fill-gap')!.click();
    const preview = document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value;
    const select = document.querySelector<HTMLSelectElement>('#transport-mode')!;
    const option = document.createElement('option'); option.value = invalidMode; option.textContent = 'Invalid mode'; select.append(option);
    select.value = invalidMode; select.dispatchEvent(new Event('change', { bubbles: true }));
    expect(select.value).toBe('freighter');
    const quantity = document.querySelector<HTMLInputElement>('.transport-qty')!;
    quantity.value = '0'; quantity.dispatchEvent(new Event('input'));
    expect(document.querySelector('[data-codeql-probe]')).toBeNull();
    expect(document.querySelector<HTMLTextAreaElement>('#transport-preview')!.value).toBe(preview);
    expect(document.querySelector('#transport-load-meter')!.textContent).toContain('Transport slots');
    document.querySelector<HTMLButtonElement>('#transport-auto-fill-gap')!.click();
    expect(document.querySelector('[data-codeql-probe]')).toBeNull();
    expect(document.querySelector<HTMLSelectElement>('#transport-mode')!.value).toBe('freighter');
  });

  test.each(['flatbed', 'train'])('replanifie les manquants en %s après un premier plan en freighter', mode => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nDunne Transport,1' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    expect(document.querySelector('#transport-summary')?.textContent).toContain('90 units planned');

    selectHaulerMode(mode);
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(document.querySelector('#transport-summary')?.textContent).toContain('90 units planned');
    expect(preview).toContain(`One ${mode}`);
    expect(preview).not.toContain('One freighter');
    expect(document.querySelectorAll('.transport-remove-line').length).toBeGreaterThan(0);
    (document.querySelector('#transport-undo-auto-fill') as HTMLButtonElement).click();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toContain('One freighter');
    expect(document.querySelector('#transport-summary')?.textContent).toContain('90 units planned');
  });

  test.each(['container', 'flatbed', 'freighter', 'train'].flatMap(mode =>
    ['all', 'gap'].map(plan => ({ mode, plan }))))('remplit les slots après changement vers $mode et plan $plan', ({ mode, plan }) => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nDunne Transport,1' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,180' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode(mode === 'freighter' ? 'train' : 'freighter');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    selectHaulerMode(mode);
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(0);

    (document.querySelector(`#transport-auto-fill-${plan}`) as HTMLButtonElement).click();
    const slots = [...document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')];
    const quantity = plan === 'all' ? 180 : 90;
    expect(slots).toHaveLength(Math.ceil(quantity / 60));
    expect(slots[0].textContent).toContain('60/60');
    expect(slots[0].classList.contains('bg-green-950/40')).toBe(true);
    expect(slots[0].dataset.tooltip).toContain('60 7.92mm');
    if (plan === 'gap') {
      expect(slots[1].textContent).toContain('30/60');
      expect(slots[1].classList.contains('bg-amber-950/40')).toBe(true);
      expect(slots[1].dataset.tooltip).toContain('30 7.92mm');
    }
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(document.querySelector('#transport-summary')?.textContent).toContain(`${quantity} units planned`);
    const current = document.querySelector('#transport-current-capacity')!.textContent;
    expect(current).not.toContain('Current load: 0');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(2);
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).not.toBe('');
    expect(preview).toContain('7.92mm');
  });

  test.each(['flatbed', 'freighter', 'train'])('garde les slots de deux chargements partiels séparés en %s et les actualise à la suppression', mode => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,180' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode(mode);
    for (let load = 0; load < 2; load++) {
      const input = document.querySelector<HTMLInputElement>('.transport-qty')!;
      input.value = '20';
      input.dispatchEvent(new Event('input'));
      (document.querySelector('#transport-add-line') as HTMLButtonElement).click();
    }
    let slots = [...document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')];
    expect(slots).toHaveLength(2);
    for (const slot of slots) {
      expect(slot.textContent).toContain('20/60');
      expect(slot.classList.contains('bg-amber-950/40')).toBe(true);
      expect(slot.dataset.tooltip).toBe('20 7.92mm');
    }
    expect(document.querySelectorAll('[data-transport-meter-load]')).toHaveLength(2);
    (document.querySelector('.transport-remove-line') as HTMLButtonElement).click();
    slots = [...document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')];
    expect(slots).toHaveLength(1);
    expect(slots[0].dataset.tooltip).toBe('20 7.92mm');
    (document.querySelector('.transport-remove-line') as HTMLButtonElement).click();
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(0);
  });

  test('annuler un plan restaure aussi les slots, puis un changement de mode les remet à zéro', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nDunne Transport,1' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,180' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('flatbed');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    const before = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(3);
    (document.querySelector('#transport-undo-auto-fill') as HTMLButtonElement).click();
    const slots = [...document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')];
    expect(slots).toHaveLength(2);
    expect(slots[1].dataset.tooltip).toBe('30 7.92mm');
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe(before);
    selectHaulerMode('train');
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(0);
    selectHaulerMode('flatbed');
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(0);
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    expect(document.querySelectorAll('#transport-load-meter [data-tooltip]')).toHaveLength(2);
  });

  test.each(['container', 'flatbed', 'freighter', 'train'])('relancer les manquants en %s conserve le même chargement', mode => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nDunne Transport,1' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode(mode);
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(document.querySelector('#transport-summary')?.textContent).toContain('90 units planned');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe(preview);
    expect(document.querySelector('#transport-summary')?.textContent).toContain('90 units planned');
  });

  test.each(['container', 'flatbed', 'freighter', 'train'])('relancer tout le transport en %s libère les réservations du trajet remplacé', mode => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,180' },
    }));
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode(mode);
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(document.querySelector('#transport-summary')?.textContent).toContain('180 units planned');
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe(preview);
    expect(document.querySelector('#transport-summary')?.textContent).toContain('180 units planned');
  });

  test('préserve les réservations de la source vers une autre destination lors du recalcul des manquants', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Kirknell - Storage Depot - 11e,now\n7.92mm,180' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nDunne Transport,1' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Cinderwick - Storage Depot - 11e,now\n7.92mm,0' },
    }));
    setDepotRole(container, 'Cinderwick', 'front');
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');
    const destination = document.querySelector<HTMLSelectElement>('#transport-destination')!;
    destination.value = 'Cinderwick';
    destination.dispatchEvent(new Event('change', { bubbles: true }));
    const input = document.querySelector<HTMLInputElement>('.transport-qty')!;
    input.value = '120';
    input.dispatchEvent(new Event('input'));
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();
    const main = document.querySelector<HTMLSelectElement>('#transport-destination')!;
    main.value = 'Mercy';
    main.dispatchEvent(new Event('change', { bubbles: true }));
    selectHaulerMode('train');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(preview).toContain('__Kirknell -> Cinderwick__\nA-One freighter with 120 7.92mm');
    expect(preview).toContain('__Kirknell -> Mercy__\nB-One train (14 flatbed cars) with 60 7.92mm');
    expect(document.querySelector('#transport-summary')?.textContent).toContain('180 units planned');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe(preview);
  });

  test('déduit les livraisons des autres sources vers la même destination sans les supprimer', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Mercy - Seaport - 11e,now\n7.92mm,10\nDunne Transport,1' },
    }));
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - SecondSource - Storage Depot - 11e,now\n7.92mm,20' },
    }));
    setDepotRole(container, 'SecondSource', 'backline');
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    const other = document.querySelector<HTMLSelectElement>('#transport-source')!;
    other.value = 'SecondSource';
    other.dispatchEvent(new Event('change', { bubbles: true }));
    selectHaulerMode('freighter');
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();
    const source = document.querySelector<HTMLSelectElement>('#transport-source')!;
    source.value = 'Kirknell';
    source.dispatchEvent(new Event('change', { bubbles: true }));
    selectHaulerMode('train');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(preview).toContain('__SecondSource -> Mercy__\nA-One freighter with 20 7.92mm');
    expect(preview).toContain('__Kirknell -> Mercy__\nB-One train (14 flatbed cars) with 70 7.92mm');
    expect(document.querySelector('#transport-summary')?.textContent).toContain('90 units planned');
    (document.querySelector('#transport-auto-fill-gap') as HTMLButtonElement).click();
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toBe(preview);
  });

  test('propose d\'annuler le plan automatique en un clic, uniquement après avoir planifié automatiquement', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');

    expect(document.querySelector('#transport-undo-auto-fill')).toBeNull();

    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();
    expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(2);
    expect(document.querySelector('#transport-undo-auto-fill')).toBeTruthy();

    (document.querySelector('#transport-undo-auto-fill') as HTMLButtonElement).click();
    expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(0);
    expect(document.querySelector('#transport-undo-auto-fill')).toBeNull();
  });

  test('masque le bouton Undo dès qu\'une ligne est modifiée manuellement après le plan automatique', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();
    expect(document.querySelector('#transport-undo-auto-fill')).toBeTruthy();

    (document.querySelector('.transport-remove-line') as HTMLButtonElement).click();
    expect(document.querySelector('#transport-undo-auto-fill')).toBeNull();
  });

  test('permet d’ajouter plusieurs lignes manuellement', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');

    let quantity = document.querySelector<HTMLInputElement>('.transport-qty')!;
    quantity.value = '60';
    quantity.dispatchEvent(new Event('input'));
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();

    quantity = document.querySelector<HTMLInputElement>('.transport-qty')!;
    quantity.value = '60';
    quantity.dispatchEvent(new Event('input'));
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();

    expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(2);
    expect((document.querySelector('#transport-preview') as HTMLTextAreaElement).value).toMatch(/^B-One freighter/m);
  });

  test('affiche en temps réel le remplissage et prévient pour un conteneur incomplet', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');

    const quantity = document.querySelector<HTMLInputElement>('.transport-qty')!;
    quantity.value = '61';
    quantity.dispatchEvent(new Event('input'));

    expect(document.querySelector('#transport-load-meter')?.textContent).toContain('2/5 used');
    expect(document.querySelector('[data-container-warning]')?.textContent).toContain('Incomplete container: 1/60 crates.');
    expect((document.querySelector('#transport-add-line') as HTMLButtonElement).disabled).toBe(false);
    expect(document.querySelector('#transport-load-meter')?.previousElementSibling?.classList.contains('transport-cargo-scroll')).toBe(true);
  });

  test('affiche le contenu de chaque slot au survol via un tooltip custom (pas le title natif)', () => {
    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');

    const ammoRow = [...document.querySelectorAll('#transport-cargo-rows tr')].find(row => row.textContent?.includes('7.92mm'))!;
    const ammoInput = ammoRow.querySelector<HTMLInputElement>('.transport-qty')!;
    ammoInput.value = '61';
    ammoInput.dispatchEvent(new Event('input'));

    const dunneCrateRow = [...document.querySelectorAll('#transport-cargo-rows tr')]
      .find(row => row.textContent?.includes('Dunne Transport') && row.textContent?.includes('Crated shippable'))!;
    const dunneInput = dunneCrateRow.querySelector<HTMLInputElement>('.transport-qty')!;
    dunneInput.value = '1';
    dunneInput.dispatchEvent(new Event('input'));

    // Aucun tooltip natif : les slots portent un data-attribute, pas un `title`.
    const slotSpans = [...document.querySelectorAll<HTMLElement>('#transport-load-meter [data-tooltip]')];
    expect(document.querySelectorAll('#transport-load-meter [title]')).toHaveLength(0);
    const tooltip = document.querySelector<HTMLElement>('#transport-slot-tooltip')!;
    expect(tooltip.classList.contains('hidden')).toBe(true);

    const shippableSlot = slotSpans.find(span => span.textContent?.includes('Shippable'))!;
    shippableSlot.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(tooltip.classList.contains('hidden')).toBe(false);
    expect(tooltip.textContent).toContain('Dunne Transport');

    shippableSlot.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(tooltip.classList.contains('hidden')).toBe(true);

    const fullContainerSlot = slotSpans.find(span => span.textContent?.includes('60/60'))!;
    fullContainerSlot.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(tooltip.textContent).toContain('60 7.92mm');

    const partialContainerSlot = slotSpans.find(span => span.textContent?.includes('1/60'))!;
    partialContainerSlot.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(tooltip.textContent).toContain('1 7.92mm');

    (document.querySelector('#transport-close') as HTMLButtonElement).click();
    expect(document.querySelector('#transport-slot-tooltip')).toBeNull();
  });

  test('cumule une route backline vers intermédiaire et une route intermédiaire vers front', () => {
    window.dispatchEvent(new CustomEvent('stockpile:paste-csv', {
      detail: { text: 'Basin - Cinderwick - Seaport - 11e,now\n7.92mm,2' },
    }));
    setDepotRole(container, 'Cinderwick', 'front');

    (container.querySelector('[data-stock-view="depots"]') as HTMLButtonElement).click();
    (container.querySelector('#btn-prepare-transport') as HTMLButtonElement).click();
    selectHaulerMode('freighter');
    (document.querySelector('#transport-auto-fill-all') as HTMLButtonElement).click();

    const source = document.querySelector('#transport-source') as HTMLSelectElement;
    source.value = 'Mercy';
    source.dispatchEvent(new Event('change', { bubbles: true }));
    const destination = document.querySelector('#transport-destination') as HTMLSelectElement;
    destination.value = 'Cinderwick';
    destination.dispatchEvent(new Event('change', { bubbles: true }));

    const quantity = document.querySelector<HTMLInputElement>('.transport-qty')!;
    quantity.value = '10';
    quantity.dispatchEvent(new Event('input'));
    (document.querySelector('#transport-add-line') as HTMLButtonElement).click();

    const preview = (document.querySelector('#transport-preview') as HTMLTextAreaElement).value;
    expect(preview).toContain('__Kirknell -> Mercy__');
    expect(preview).toContain('__Mercy -> Cinderwick__');
    expect(document.querySelectorAll('.transport-remove-line')).toHaveLength(3);
  });

  test('demande confirmation avant de rétrograder l’ancien dépôt intermédiaire', async () => {
    const modal = openDepot(container, 'Kirknell');
    const select = modal.querySelector<HTMLSelectElement>('.depot-role-select')!;
    select.value = 'intermediate';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    const confirmDialogEl = document.querySelector('#confirm-dialog-ok') as HTMLButtonElement;
    expect(confirmDialogEl).toBeTruthy();
    confirmDialogEl.click();
    await flushPromises();

    const saved = JSON.parse(localStorageMock.getItem('stockpile_csv_entries')!);
    expect([...new Set(saved.filter((entry: { role: string }) => entry.role === 'intermediate').map((entry: { depotName: string }) => entry.depotName))]).toEqual(['Kirknell']);
    expect(modal.querySelector<HTMLSelectElement>('.depot-role-select')!.value).toBe('intermediate');
  });

  test('annuler la confirmation ne modifie aucun rôle', async () => {
    const modal = openDepot(container, 'Kirknell');
    const select = modal.querySelector<HTMLSelectElement>('.depot-role-select')!;
    select.value = 'intermediate';
    select.dispatchEvent(new Event('change', { bubbles: true }));

    (document.querySelector('#confirm-dialog-cancel') as HTMLButtonElement).click();
    await flushPromises();

    expect(select.value).toBe('backline');
    expect(container.querySelector('[data-source-role="intermediate"] .source-depot-name')?.textContent).toBe('Mercy');
  });
});

describe('StockpileView – réglages des sources', () => {
  let container: HTMLElement;
  let view: StockpileView;
  const snapshots = () => [
    { id: 'quietus-new', depotName: 'Quietus', role: 'front', label: 'Region - Quietus - Seaport - 11e-QUI-2', header: { location: 'Region - Quietus - Seaport - 11e-QUI-2', date: '2026.06.03-23.07.00' }, items: { 'Argenti r.II Rifle (Crate)': 20 } },
    { id: 'quietus-old', depotName: 'Quietus', role: 'front', label: 'Region - Quietus - Storage Depot - 11e-QUI-1', header: { location: 'Region - Quietus - Storage Depot - 11e-QUI-1', date: '2026.05.30-15.09.00' }, items: { 'Argenti r.II Rifle (Crate)': 10 } },
    { id: 'public', depotName: 'Longstone', role: 'front', label: 'Region - Longstone - Storage Depot - Public', header: { location: 'Region - Longstone - Storage Depot - Public', date: 'unknown' }, items: { 'Argenti r.II Rifle (Crate)': 5 } },
    { id: 'main', depotName: 'Ashtown', role: 'intermediate', label: 'Region - Ashtown - Seaport - 11e-ASH-A', header: { location: 'Region - Ashtown - Seaport - 11e-ASH-A', date: '2026.09.20-01.31.00' }, items: { 'Argenti r.II Rifle (Crate)': 30 } },
  ];
  const saved = () => JSON.parse(localStorageMock.getItem('stockpile_csv_entries')!) as ReturnType<typeof snapshots>;
  const modal = () => document.querySelector<HTMLElement>('#stockpile-source-modal')!;
  const date = (depotName: string) => [...container.querySelectorAll<HTMLButtonElement>('[data-manage-depot]')]
    .find(button => button.dataset.manageDepot === depotName)!.closest('.source-depot')!.querySelector('.source-date')!.textContent;
  const removeOld = () => modal().querySelector<HTMLButtonElement>('[data-entry-id="quietus-old"]')!.click();

  beforeEach(async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    localStorageMock.setItem('stockpile_csv_entries', JSON.stringify(snapshots()));
    global.fetch = jest.fn().mockResolvedValue({ ok: true, json: async () => ({ sections: [] }) } as unknown as Response);
    view = new StockpileView();
    view.mount(container);
    await flushPromises();
  });

  afterEach(() => {
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')?.click();
    view.unmount();
    document.body.innerHTML = '';
    jest.restoreAllMocks();
  });

  test('affiche la date la plus ancienne, même si les snapshots sont chargés dans l’ordre inverse, et garde les dates inconnues explicites', () => {
    expect(date('Quietus')).toBe('30 May 2026, 15:09');
    expect(date('Longstone')).toBe('—');
    openDepot(container, 'Quietus');
    expect(modal().textContent).toContain('Oldest snapshot');
    expect(modal().textContent).toContain('30 May 2026, 15:09');
    expect(modal().textContent).not.toContain('03 Jun 2026');
    expect(saved()).toEqual(snapshots());
  });

  test('renommer un dépôt met à jour la fenêtre et la vue d’ensemble, conserve le scroll et rend le focus au nouveau bouton', () => {
    openDepot(container, 'Quietus');
    container.querySelector('.stockpile-results')!.scrollTop = 180;
    const input = modal().querySelector<HTMLInputElement>('.depot-group-name-input')!;
    input.focus();
    input.value = 'Quietus depot';
    input.dispatchEvent(new Event('change', { bubbles: true }));
    expect(modal().querySelector('#stockpile-source-title')!.textContent).toBe('Sources · Quietus depot');
    expect(document.activeElement).toBe(modal().querySelector('.depot-group-name-input'));
    expect(saved().filter(entry => entry.depotName === 'Quietus depot')).toHaveLength(2);
    expect(date('Quietus depot')).toBe('30 May 2026, 15:09');
    expect(container.querySelector('.stockpile-results')!.scrollTop).toBe(180);
    modal().querySelector<HTMLButtonElement>('[data-source-close]')!.click();
    expect(document.activeElement?.getAttribute('data-manage-depot')).toBe('Quietus depot');
  });

  test('annuler puis confirmer le retrait d’un snapshot et Undo mettent correctement à jour la date et les données', async () => {
    openDepot(container, 'Quietus');
    removeOld();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click();
    await flushPromises();
    expect(saved()).toEqual(snapshots());
    expect(date('Quietus')).toBe('30 May 2026, 15:09');
    removeOld();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click();
    await flushPromises();
    expect(saved().map(entry => entry.id)).not.toContain('quietus-old');
    expect(date('Quietus')).toBe('03 Jun 2026, 23:07');
    expect(modal().textContent).toContain('03 Jun 2026, 23:07');
    [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Undo')!.click();
    expect(saved()).toEqual(snapshots());
    expect(date('Quietus')).toBe('30 May 2026, 15:09');
  });

  test('retirer le dernier snapshot ferme ses réglages et Undo restaure le dépôt', async () => {
    openDepot(container, 'Longstone');
    modal().querySelector<HTMLButtonElement>('[data-entry-id="public"]')!.click();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click();
    await flushPromises();
    expect(modal()).toBeNull();
    expect(container.querySelector('[data-manage-depot="Longstone"]')).toBeNull();
    [...document.querySelectorAll<HTMLButtonElement>('button')].find(button => button.textContent === 'Undo')!.click();
    expect(container.querySelector('[data-manage-depot="Longstone"]')).not.toBeNull();
    expect(saved()).toEqual(snapshots());
  });

  test('le clavier reste dans la fenêtre et Échap annule seulement la confirmation au premier appui', async () => {
    openDepot(container, 'Quietus');
    const closes = modal().querySelectorAll<HTMLButtonElement>('[data-source-close]');
    closes[0].focus();
    closes[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true }));
    expect(document.activeElement).toBe(closes[1]);
    closes[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    expect(document.activeElement).toBe(closes[0]);
    removeOld();
    document.activeElement!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await flushPromises();
    expect(document.querySelector('#confirm-dialog-ok')).toBeNull();
    expect(modal()).not.toBeNull();
    expect(saved()).toEqual(snapshots());
    modal().querySelector<HTMLButtonElement>('[data-source-close]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(modal()).toBeNull();
    expect(document.activeElement?.getAttribute('data-manage-depot')).toBe('Quietus');
  });

  test('la notice reste accessible et quitter la vue nettoie la fenêtre et son écouteur clavier', () => {
    container.querySelector<HTMLButtonElement>('#btn-stockpile-about')!.click();
    expect(modal().textContent).toContain('informational purposes only');
    expect(modal().textContent).toContain('Front depots are excluded');
    expect(saved()).toEqual(snapshots());
    const removeListener = jest.spyOn(document, 'removeEventListener');
    view.unmount();
    expect(modal()).toBeNull();
    expect(removeListener).toHaveBeenCalledWith('keydown', expect.any(Function));
  });
});
