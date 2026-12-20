import { readFileSync } from 'node:fs';
import { StockpileView } from '../components/StockpileView';
import { store } from '../store';
import type { Icon, MpfDataEntry, Section, TodoListItem } from '../types';
import type { ItemDataEntry } from '../services/gameData';
import { factoryTodoEntries } from '../services/productionPlanner';
import { renderTodoList } from '../services/todoListExporter';
import { formatProductionMaterials, productionNeedTotals, renderFactoryProductionNeeds, renderMpfProductionNeeds } from '../services/stockpileProduction';
import { dismissCautionNotice } from '../services/actionGate';

const catalogue: ItemDataEntry[] = JSON.parse(readFileSync('public/itemData.json', 'utf8'));
const mpf: MpfDataEntry[] = JSON.parse(readFileSync('public/mpfData.json', 'utf8'));
const categories = JSON.parse(readFileSync('public/categoryMapping.json', 'utf8'));
const icons: Icon[] = catalogue.map(item => ({
  id: item.iconFilename, filename: item.iconFilename, path: `/assets/icons/${item.iconFilename}`,
  displayName: item.itemName,
  category: Object.keys(categories).find(category => categories[category]?.items?.includes(item.iconFilename)) ?? 'Utility',
}));
const factories = factoryTodoEntries(catalogue, icons, mpf);
const need = (name: string, toProduce: number) => ({
  itemName: name, entry: factories.find(entry => entry.itemName === name)!, toProduce,
});

describe('Stockpile production Discord quantities', () => {
  test.each([[40, 10, 600], [41, 11, 660], [1, 1, 60]])('Barbed Wire: %i missing crates becomes %i full orders', (crates, orders, total) => {
    const factory = [need('Barbed Wire', crates)];
    const raw = renderFactoryProductionNeeds(factory, 'FACTORY TEST', new Date(2026, 11, 12));
    const lines = raw.split('\n').filter(line => line.includes('・Barbed Wire'));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toContain('Barbed Wire – 60 Bmats');
    if (orders > 1) expect(lines[0]).toContain(`(x${orders})`);
    expect(raw).not.toContain('crates/order');
    expect(raw).not.toContain('[Factory');
    expect(raw).not.toContain('__**Factory**__');
    expect(productionNeedTotals([], factory)).toEqual({ bmat: total, rmat: 0, emat: 0, hemat: 0 });
  });

  test('rounds an eleven-crate Radio need up to three orders, without an extra remainder line', () => {
    const factory = [need('Radio', 11)];
    const raw = renderFactoryProductionNeeds(factory, 'FACTORY RADIOS');
    expect(raw.split('\n').filter(line => line.includes('・Radio'))).toHaveLength(1);
    expect(raw).toContain('Radio – 300 Bmats (x3)');
    expect(formatProductionMaterials(productionNeedTotals([], factory))).toBe('900 Bmats');
    expect(renderFactoryProductionNeeds([], 'EMPTY')).toBe('*(nothing to order)*');
  });

  test('preserves the existing MPF export byte for byte without extra production headings', () => {
    const entry = mpf.find(item => item.itemName === 'Argenti r.II Rifle')!;
    const now = new Date(2026, 11, 12);
    const item: TodoListItem = { ...entry, category: entry.itemCategory, id: 'existing', orderCount: 2 };
    expect(renderMpfProductionNeeds([{ entry, itemName: entry.itemName, orderCount: 2 }], 'MPF TEST', now))
      .toBe(renderTodoList({ title: 'MPF TEST', autoDate: true, faction: 'all', items: [item], textBlocks: [] }, now));
    expect(renderMpfProductionNeeds([], 'EMPTY')).toBe('*(nothing to order)*');
  });
});

describe('Stockpile production tabs', () => {
  let host: HTMLElement;
  let view: StockpileView;
  const flush = () => new Promise(resolve => setTimeout(resolve, 10));
  const raw = () => document.querySelector<HTMLTextAreaElement>('#discord-textarea')!.value;
  const tab = (source: 'mpf' | 'factory') => document.querySelector<HTMLButtonElement>(`#shortage-tab-${source}`)!;
  const toggle = (id: string, checked: boolean) => {
    const input = document.querySelector<HTMLInputElement>(`#${id}`)!;
    input.checked = checked; input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  beforeEach(async () => {
    store.setItemData(catalogue); store.setMpfData(mpf); store.setIcons(icons);
    dismissCautionNotice();
    const names = ['Radio', 'Barbed Wire', 'Sandbag', 'Metal Beam', 'Tripod', 'Soldier Supplies', 'Argenti r.II Rifle'];
    const makeTemplate = (itemNames: string[]): { sections: Section[]; quantityMode: string } => ({
      quantityMode: 'crate-equivalents-v1',
      sections: [{ id: 'production', title: 'Equipment', color: '#ffffff', x: 0, y: 0, width: 400, height: 400,
        icons: itemNames.map(name => {
          const item = catalogue.find(item => item.itemName === name)!;
          return { id: name, iconId: item.iconFilename, filename: item.iconFilename, path: `/assets/icons/${item.iconFilename}`,
            quantity: name === 'Radio' ? 20 : name === 'Barbed Wire' ? 40 : name === 'Argenti r.II Rifle' ? 10 : 1,
            gridRow: 0, gridCol: 0 };
        }),
      }],
    });
    const template = makeTemplate(names);
    const colonialTemplate = makeTemplate([...names, 'Gas Mask']);
    const mapping = Object.fromEntries(catalogue.map(item => [item.iconFilename, item.itemName]));
    global.fetch = jest.fn().mockImplementation(async (url: string) => ({
      ok: true, json: async () => url.includes('iconMapping') ? mapping
        : url.includes('referenceTemplateColonial.json') ? colonialTemplate : template,
    }));
    localStorage.setItem('stockpile_csv_entries', JSON.stringify([
      { id: 'main', depotName: 'Main Depot', role: 'intermediate', label: 'Main', header: { location: 'Main', date: 'now' }, items: { 'Radio (Crate)': 6 } },
      { id: 'back', depotName: 'Back Depot', role: 'backline', label: 'Back', header: { location: 'Back', date: 'now' }, items: { 'Radio (Crate)': 3 } },
    ]));
    host = document.createElement('div'); document.body.append(host);
    view = new StockpileView(); view.mount(host); await flush();
    host.querySelector<HTMLButtonElement>('#btn-generate-todolist')!.click();
  });

  afterEach(() => {
    view.unmount(); host.remove(); document.body.innerHTML = '';
    store.restoreTech(null);
    store.setItemData([]); store.setIcons([]); store.setMpfData([]);
    store.setProductionWorkspace('todolist'); store.setViewMode('template');
  });

  test('applies Tech tracking to comparison and generation while keeping the Backline section', async () => {
    document.querySelector<HTMLElement>('#close-shortage-modal')!.click();
    window.dispatchEvent(new Event('stockpile:set-tpl-official-colonial'));
    await flush();
    host.querySelector<HTMLButtonElement>('#btn-generate-todolist')!.click();
    store.setTechFaction('colonial');
    store.setTechTracking(true);
    expect(raw()).toContain('Argenti r.II Rifle');
    tab('factory').click();
    expect(raw()).toContain('Barbed Wire');
    expect(raw()).toContain('Radio');
    expect(raw()).toContain('Tripod');
    expect(raw()).not.toContain('Gas Mask');
    expect(document.querySelector('#shortage-titlebar .tech-tracking-status')?.textContent).toContain('Tech Tracking activated');
    expect(document.querySelector('.generate-work-side')!.textContent).not.toContain('Waiting for tech');
    expect(document.querySelector('.generate-work-side')!.textContent).toContain('Other needs');
    expect(document.querySelector('.generate-work-side')!.textContent).toContain('Available in Backline');
    expect(host.querySelector('.stockpile-results')?.textContent).toContain('Tripod');
    expect(host.querySelector('.stockpile-results')?.textContent).not.toContain('Gas Mask');
    store.recordTechObservations('colonial', [{ name: 'Gas Mask', status: 'unlocked' }]);
    expect(raw()).toContain('Gas Mask');
    expect(host.querySelector('.stockpile-results')?.textContent).toContain('Gas Mask');
  });

  test('shows header subtabs and keeps Discord categories, titles and copies independent', async () => {
    expect(host.querySelector('[data-stock-view="global"]')?.textContent).toBe('Production needs');
    expect(tab('mpf').getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('[role="tablist"]')?.textContent).toContain('Factory');
    expect(document.body.textContent).not.toContain('Generate separate todolists');
    expect(document.querySelector('[type="checkbox"][value="factory"]')).toBeNull();
    expect(raw()).toContain('__**MPF TODOLIST Main Depot');
    expect(raw()).toContain('Argenti r.II Rifle');
    expect(raw()).not.toContain('Barbed Wire');
    expect(raw()).not.toContain('__**MPF**__');
    const title = document.querySelector<HTMLInputElement>('#todolist-export-title')!;
    title.value = 'MPF Custom'; title.dispatchEvent(new Event('input'));
    const mpfRaw = raw();
    const writeText = jest.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    document.querySelector<HTMLButtonElement>('#copy-discord-text')!.click(); await flush();
    expect(writeText).toHaveBeenLastCalledWith(mpfRaw);

    tab('factory').click();
    expect(document.querySelectorAll('[data-production-preview]')).toHaveLength(1);
    expect(document.querySelector('[role="tabpanel"]')?.getAttribute('aria-labelledby')).toBe('shortage-tab-factory');
    expect(raw()).toContain('__**FACTORY TODOLIST Main Depot');
    expect(raw()).not.toContain('Argenti r.II Rifle');
    expect(raw()).toContain('Barbed Wire – 60 Bmats (x10)');
    expect(raw()).not.toContain('[Factory');
    for (const name of ['Sandbag', 'Metal Beam', 'Tripod', 'Soldier Supplies']) expect(raw()).toContain(name);
    expect(raw()).toContain('Radio – 300 Bmats (x3)');
    const factoryTitle = document.querySelector<HTMLInputElement>('#todolist-export-title')!;
    factoryTitle.value = 'FACTORY Custom'; factoryTitle.dispatchEvent(new Event('input'));
    const factoryRaw = raw();
    document.querySelector<HTMLButtonElement>('#copy-discord-text')!.click(); await flush();
    expect(writeText).toHaveBeenLastCalledWith(factoryRaw);
    expect(document.querySelector('#shortage-preview')?.getAttribute('data-raw')).toBe(factoryRaw);
    tab('mpf').click(); expect(raw()).toBe(mpfRaw);
    tab('factory').click(); expect(raw()).toBe(factoryRaw);
  });

  test('deducts Backline before Factory rounding and does not count it twice', () => {
    tab('factory').click();
    expect(raw()).toContain('Radio – 300 Bmats (x3)'); // 20 - 6 - 3 = 11 crates => 3 orders.
    expect(document.querySelector('[data-production-totals="factory"]')?.textContent).toContain('2,380 Bmats');
    expect(document.querySelector('[data-production-totals="factory"]')?.textContent).toContain('≈ 24 Bmat crate(s)');
    toggle('deduct-backline-toggle', false);
    expect(raw()).toContain('Radio – 300 Bmats (x4)'); // 20 - 6 = 14 crates => 4 orders.
    toggle('deduct-backline-toggle', true);
    toggle('todolist-role-backline', true);
    expect(document.querySelector('#deduct-backline-toggle')).toBeNull();
    expect(raw()).toContain('Radio – 300 Bmats (x3)');
    expect(tab('factory').getAttribute('aria-selected')).toBe('true');
    expect(document.querySelector('#shortage-modal')?.textContent).not.toContain('Available in Backline');
  });

  test('supports keyboard tab selection without losing independent title state', () => {
    tab('mpf').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(tab('factory').getAttribute('aria-selected')).toBe('true');
    expect(document.activeElement).toBe(tab('factory'));
    tab('factory').dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    expect(tab('mpf').getAttribute('aria-selected')).toBe('true');
    tab('mpf').dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(tab('factory').getAttribute('aria-selected')).toBe('true');
  });

  test('Edit MPF replaces title and orders after confirmation while preserving all text blocks and anchors', async () => {
    store.setProductionWorkspace('run');
    const textBlocks = [
      { id: 'intro', anchor: { kind: 'top' as const }, content: 'Existing introduction' },
      { id: 'category-note', anchor: { kind: 'category' as const, category: 'small_arms' as const }, content: 'Existing small arms instructions' },
      { id: 'empty-category-note', anchor: { kind: 'category' as const, category: 'heavy_ammunition' as const }, content: 'Keep even when no ammunition is needed' },
      { id: 'footer-note', anchor: { kind: 'footer' as const }, content: 'Existing footer' },
    ];
    const oldEntry = mpf.find(entry => entry.itemName === '120mm')!;
    store.replaceTodoList({ title: 'Existing MPF', autoDate: false,
      items: [{ ...oldEntry, id: 'old-order', category: oldEntry.itemCategory, orderCount: 7 }], textBlocks });
    const previous = JSON.stringify(store.todolist);
    const calculator = JSON.stringify(store.productionRun);
    const preview = raw();
    const edit = document.querySelector<HTMLButtonElement>('#edit-mpf-todolist')!;
    expect(edit.nextElementSibling?.id).toBe('copy-discord-text');
    edit.click();
    expect(document.querySelector('#confirm-dialog-message')?.textContent).toContain('replace the title and production orders');
    expect(document.querySelector('#confirm-dialog-message')?.textContent).toContain('Existing text blocks and their positions will be kept');
    expect(JSON.stringify(store.todolist)).toBe(previous);
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click(); await flush();
    expect(JSON.stringify(store.todolist)).toBe(previous);
    expect(document.querySelector('#shortage-modal')).not.toBeNull();

    edit.click();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click(); await flush();
    expect(document.querySelector('#shortage-modal')).toBeNull();
    expect(store.viewMode).toBe('todolist');
    expect(store.productionWorkspace).toBe('todolist');
    expect(renderTodoList({ ...store.todolist, textBlocks: [] })).toBe(preview);
    expect(store.todolist.textBlocks).toEqual(textBlocks);
    expect(store.todolist.items.some(item => item.id === 'old-order')).toBe(false);
    for (const block of textBlocks) expect(renderTodoList(store.todolist)).toContain(block.content);
    expect(JSON.stringify(store.productionRun)).toBe(calculator);
    const saved = JSON.parse(localStorage.getItem('todolist')!);
    expect(saved.title).toBe('MPF TODOLIST Main Depot');
    expect(saved.textBlocks).toEqual(textBlocks);
  });

  test('Edit MPF never overwrites a newer list and is absent from the Factory tab', async () => {
    document.querySelector<HTMLButtonElement>('#edit-mpf-todolist')!.click();
    store.replaceTodoList({ title: 'Newer MPF', autoDate: false, items: [], textBlocks: [] });
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click(); await flush();
    expect(store.todolist.title).toBe('Newer MPF');
    expect(document.querySelector('#shortage-modal')).not.toBeNull();
    tab('factory').click();
    expect(document.querySelector('#edit-mpf-todolist')).toBeNull();
  });
});
