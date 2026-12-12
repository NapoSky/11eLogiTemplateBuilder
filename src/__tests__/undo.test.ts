import { clearUndoHistory, mergeUndo, setUndoScope, undoable, undoAction, undoState } from '../services/undo';
import { store } from '../store';
import { readFileSync } from 'node:fs';
import type { MpfDataEntry } from '../types';
import { TodoListView } from '../components/TodoListView';
beforeEach(() => { clearUndoHistory(); setUndoScope('template'); document.body.innerHTML = ''; });
test('grouped edits undo together, disappear when reverted and never merge across an Undo/Redo boundary', () => {
  let title = 'Before';
  const binding = { read: () => title, write: (value: string) => { title = value; } };
  const group = {};
  const rename = (value: string) => undoable('template', 'Rename', binding, () => { title = value; }, { group, toast: false });
  rename('B'); rename('Before'); expect(undoState().undo).toBeNull();
  rename('First'); rename('First name');
  expect(document.querySelector('#workspace-undo-toast')).toBeNull();
  expect(undoAction()).toBe(true); expect(title).toBe('Before');
  expect(undoAction('template', true)).toBe(true); expect(title).toBe('First name');
  rename('Second');
  expect(undoAction()).toBe(true); expect(title).toBe('First name');
  rename('New branch'); expect(undoState().redo).toBeNull();
  expect(undoAction()).toBe(true); expect(title).toBe('First name');
  expect(undoAction()).toBe(true); expect(title).toBe('Before');
});

test('undo restores the removed identity and position while keeping later unrelated edits; redo stays reversible', () => {
  let state = { title: 'Before', rows: [{ id: 'a', qty: 12, row: 1, col: 2, subtype: 'crate' }, { id: 'b', qty: 4, row: 2, col: 3, subtype: '' }] };
  const first = state.rows[0];
  const binding = { read: () => state, write: (value: typeof state) => { state = value; } };
  undoable('template', 'Remove icon', binding, () => { state.rows.splice(0, 1); });
  state.title = 'New title'; state.rows[0].qty = 8; state.rows.push({ id: 'c', qty: 9, row: 3, col: 4, subtype: '' });
  expect(undoAction()).toBe(true);
  expect(state).toEqual({ title: 'New title', rows: [first, { id: 'b', qty: 8, row: 2, col: 3, subtype: '' }, { id: 'c', qty: 9, row: 3, col: 4, subtype: '' }] });
  expect(undoAction('template', true)).toBe(true);
  expect(state.rows.map(row => row.id)).toEqual(['b', 'c']);
  expect(undoAction()).toBe(true); state.rows[0].qty = 99;
  expect(undoAction('template', true)).toBe(false);
  expect(state.rows[0].qty).toBe(99);
});
test('scope, nested transactions and replacement history do not affect another draft', () => {
  let value = { n: 1 }; const binding = { read: () => value, write: (state: typeof value) => { value = state; } };
  undoable('template', 'Clear template', binding, () => undoable('template', 'Remove section', binding, () => { value.n = 0; }));
  setUndoScope('stockpile'); expect(undoAction('template')).toBe(false); expect(value.n).toBe(0);
  setUndoScope('template'); expect(undoAction()).toBe(true); expect(value.n).toBe(1); expect(undoState().undo).toBeNull();
  undoable('template', 'New edit', binding, () => { value.n = 2; }); expect(undoState().redo).toBeNull();
  expect(document.querySelectorAll('#workspace-undo-toast')).toHaveLength(1);
});
test('reordering an imported list restores its order without discarding newly added rows', () => {
  expect(mergeUndo([{ id: 'b' }, { id: 'a' }], [{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'a' }, { id: 'c' }])).toEqual([{ id: 'a' }, { id: 'b' }, { id: 'c' }]);
  expect(() => mergeUndo({ title: 'after' }, { title: 'before' }, { title: 'newer' })).toThrow();
});
test('a failed restore keeps the history and rolls back its in-memory change', () => {
  let value = { n: 1 }, fail = false;
  const binding = { read: () => value, write: (state: typeof value) => { value = state; if (fail) throw new Error('Storage unavailable'); } };
  undoable('template', 'Clear', binding, () => { value.n = 0; }); fail = true;
  expect(undoAction()).toBe(false); expect(value.n).toBe(0); expect(undoState().undo).toBe('Clear');
  fail = false; expect(undoAction()).toBe(true); expect(value.n).toBe(1);
});
test('history waits until its workspace has finished reloading before reading its state', () => {
  let value = { n: 1 }, ready = true;
  undoable('template', 'Remove', { read: () => value, write: state => { value = state; }, canRestore: () => ready }, () => { value.n = 0; });
  ready = false; expect(undoState().undo).toBeNull(); expect(undoAction()).toBe(false); expect(value.n).toBe(0);
  ready = true; expect(undoState().undo).toBe('Remove'); expect(undoAction()).toBe(true); expect(value.n).toBe(1);
});
test('real Template removal restores quantity, subtype and exact slot; occupied slots are protected', () => {
  store.sections = [{ id: 's', title: 'Section', color: '#ffffff', x: 0, y: 0, width: 400, height: 300, icons: [{ id: 'i', iconId: 'item', filename: 'item.png', path: '/item.png', quantity: 42, subtype: '/crate.png', gridRow: 1, gridCol: 2 }] }];
  store.removeIconFromSection('s', 'i');
  store.updateSection('s', { title: 'Renamed' });
  expect(undoAction()).toBe(true); expect(store.sections[0].title).toBe('Renamed');
  expect(store.sections[0].icons[0]).toMatchObject({ id: 'i', quantity: 42, subtype: '/crate.png', gridRow: 1, gridCol: 2 });
  expect(undoAction('template', true)).toBe(true);
  store.sections[0].icons.push({ id: 'new', iconId: 'other', filename: 'other.png', path: '/other.png', quantity: 1, gridRow: 1, gridCol: 2 });
  expect(undoAction()).toBe(false); expect(store.sections[0].icons.map(icon => icon.id)).toEqual(['new']);
});
test('calculator undo preserves another Factory profile and refuses to overfill a category after quantity edits', () => {
  store.setMpfData(JSON.parse(readFileSync('public/mpfData.json', 'utf8')) as MpfDataEntry[]);
  store.setItemData(JSON.parse(readFileSync('public/itemData.json', 'utf8')));
  store.setProductionWorkspace('run'); store.setTodoListProductionSource('factory', 'run'); store.setProductionRunProfile(1); store.clearProductionRun();
  const candidates = store.factoryTodoData.filter(item => item.category === 'small_arms').slice(0, 2);
  expect(candidates).toHaveLength(2);
  store.addTodoListItemFromIcon(candidates[0].iconFilename, 'run');
  const first = store.productionRun.items[0]; store.setTodoListCratesPerOrder(first.id, 1, 'run');
  store.addTodoListItemFromIcon(candidates[1].iconFilename, 'run');
  const second = store.productionRun.items.find(item => item.id !== first.id)!; store.setTodoListCratesPerOrder(second.id, 1, 'run');
  clearUndoHistory(); setUndoScope('run:factory:1'); store.removeTodoListItem(first.id, 'run');
  store.setTodoListCratesPerOrder(second.id, 4, 'run');
  expect(undoAction()).toBe(false); expect(store.productionRun.items).toHaveLength(1);
  store.setTodoListCratesPerOrder(second.id, 2, 'run');
  store.setProductionRunProfile(2); store.clearProductionRun(); store.addTodoListItemFromIcon(candidates[0].iconFilename, 'run');
  const other = JSON.stringify(store.productionRun);
  setUndoScope('run:factory:2'); expect(undoAction('run:factory:1')).toBe(false);
  store.setProductionRunProfile(1); setUndoScope('run:factory:1');
  expect(undoAction()).toBe(true); expect(store.productionRun.items.map(item => item.id)).toContain(first.id);
  expect(JSON.stringify((JSON.parse(localStorage.getItem('productionRun')!).runs.factory)[1])).toBe(other);
  expect(store.productionRun.items.find(item => item.id === second.id)!.cratesPerOrder).toBe(2);
});

test('MPF toast Undo restores Small Arms even when an imported list already contains repeated ammunition', () => {
  store.setMpfData(JSON.parse(readFileSync('public/mpfData.json', 'utf8')));
  store.setProductionWorkspace('todolist');
  store.clearTodoList();
  const rifle = store.mpfData.find(item => item.itemCategory === 'small_arms')!;
  const shell = store.mpfData.find(item => item.itemName === '120mm')!;
  store.addTodoListItemFromIcon(rifle.iconFilename);
  store.addTodoListItemFromIcon(shell.iconFilename);
  store.todolist.items.push({ ...store.todolist.items[1], id: 'second-shell-order', orderCount: 334 });
  store.setTodoListTitle('Imported public list');
  const original = JSON.parse(JSON.stringify(store.todolist));
  clearUndoHistory(); setUndoScope('todolist');
  const host = document.createElement('div'); document.body.append(host);
  const view = new TodoListView(); view.mount(host);
  try {
    host.querySelector<HTMLButtonElement>(`[data-item-id="${original.items[0].id}"] [data-action="delete"]`)!.click();
    expect(host.querySelector(`[data-item-id="${original.items[0].id}"]`)).toBeNull();
    document.querySelector<HTMLButtonElement>('#workspace-undo-toast button')!.click();
    expect(store.todolist).toEqual(original);
    expect(JSON.parse(localStorage.getItem('todolist')!)).toEqual(original);
    expect(host.querySelector(`[data-item-id="${original.items[0].id}"]`)).not.toBeNull();
    expect(host.querySelector('#tl-preview')!.textContent).toContain(rifle.itemName);
    expect(undoAction('todolist', true)).toBe(true);
    expect(host.querySelector(`[data-item-id="${original.items[0].id}"]`)).toBeNull();
    expect(undoAction()).toBe(true);
    expect(store.todolist).toEqual(original);
  } finally { view.unmount(); }
});

test('a restore that silently ignores the requested value cannot consume history or report success', () => {
  let state = { quantity: 3 };
  const write = jest.fn();
  undoable('template', 'Remove', { read: () => state, write }, () => { state = { quantity: 0 }; });
  expect(undoAction()).toBe(false);
  expect(state.quantity).toBe(0);
  expect(undoState()).toEqual({ undo: 'Remove', redo: null });
  expect(document.querySelector('[role="alert"]')!.textContent).toContain('could not be applied');
});

test('a writer cannot hide an incomplete restoration by mutating its input', () => {
  let state = { quantity: 3 };
  undoable('template', 'Remove', { read: () => state, write: value => { value.quantity = 0; state = value; } }, () => { state = { quantity: 0 }; });
  expect(undoAction()).toBe(false); expect(state.quantity).toBe(0); expect(undoState().undo).toBe('Remove');
});

test('a planning window blocks workspace Undo, keeps its history and permits retry after closing', () => {
  let state = { quantity: 3 };
  undoable('template', 'Remove', { read: () => state, write: value => { state = value; } }, () => { state = { quantity: 0 }; });
  const plan = document.createElement('div'); plan.setAttribute('data-pause-workspace-history', ''); document.body.append(plan);
  expect(undoAction()).toBe(false); expect(state.quantity).toBe(0); expect(undoState().undo).toBe('Remove');
  plan.remove(); expect(undoAction()).toBe(true); expect(state.quantity).toBe(3);
  expect(document.querySelector('#workspace-undo-feedback')).toBeNull();
});

test('external storage updates invalidate only the affected workspace history', () => {
  let template = { quantity: 3 }, todo = { quantity: 4 };
  undoable('template', 'Remove template', { read: () => template, write: value => { template = value; } }, () => { template.quantity = 0; });
  undoable('todolist', 'Remove todo', { read: () => todo, write: value => { todo = value; } }, () => { todo.quantity = 0; });
  window.dispatchEvent(new StorageEvent('storage', { key: 'todolist' }));
  expect(undoState('todolist').undo).toBeNull(); expect(undoState('template').undo).toBe('Remove template');
  expect(undoAction()).toBe(true); expect(template.quantity).toBe(3); expect(todo.quantity).toBe(0);
  window.dispatchEvent(new StorageEvent('storage', { key: null }));
  expect(undoState().redo).toBeNull(); expect(document.querySelector('#workspace-undo-toast')).toBeNull();
});

test('a real MPF re-addition conflicts without removing the new order or consuming Undo', () => {
  store.setMpfData(JSON.parse(readFileSync('public/mpfData.json', 'utf8')));
  store.clearTodoList();
  const asset = store.mpfData[0];
  store.addTodoListItemFromIcon(asset.iconFilename);
  const originalId = store.todolist.items[0].id;
  clearUndoHistory(); setUndoScope('todolist');
  store.removeTodoListItem(originalId);
  store.addTodoListItemFromIcon(asset.iconFilename);
  // Later non-history changes can also come from importers or integrations.
  const newer = JSON.parse(JSON.stringify(store.todolist));
  expect(undoAction()).toBe(true); // Undo the addition first.
  store.todolist = newer;
  store.setTodoListOrderCount(newer.items[0].id, 3);
  const saved = localStorage.getItem('todolist');
  expect(undoAction()).toBe(false);
  expect(localStorage.getItem('todolist')).toBe(saved);
  expect(store.todolist.items.map(item => item.id)).toEqual([newer.items[0].id]);
  expect(document.querySelector('[role="alert"]')!.textContent).toContain('Cannot undo');
  expect(undoState().undo).toBe('Remove production order');
});

test('removing and restoring one of two imported orders for the same asset preserves both recorded quantities', () => {
  store.setMpfData(JSON.parse(readFileSync('public/mpfData.json', 'utf8')));
  store.clearTodoList(); store.addTodoListItemFromIcon(store.mpfData[0].iconFilename);
  store.todolist.items.push({ ...store.todolist.items[0], id: 'legacy-repeat', orderCount: 334 });
  store.setTodoListOrderCount(store.todolist.items[0].id, 23);
  const before = JSON.parse(JSON.stringify(store.todolist));
  clearUndoHistory(); setUndoScope('todolist');
  store.removeTodoListItem('legacy-repeat');
  expect(undoAction()).toBe(true);
  expect(store.todolist).toEqual(before);
  expect(undoAction('todolist', true)).toBe(true);
  expect(store.todolist.items).toHaveLength(1);
  expect(store.todolist.items[0].orderCount).toBe(23);
});

describe('real Template action scenarios', () => {
  const icon = { id: 'asset', filename: 'asset.png', path: '/asset.png', displayName: 'Asset', category: 'Small Arms' as const };
  const snapshot = () => JSON.parse(JSON.stringify({ sections: store.sections, background: store.background, iconScale: store.iconScale, quantityMode: store.quantityMode }));
  const actions: Record<string, () => void> = {
    'add section': () => store.addSection({ id: 'new-section', title: 'New', color: '#ffffff', x: 10, y: 10, width: 400, height: 300, icons: [] }),
    'delete section': () => store.deleteSection('left'),
    'place icon': () => store.addIconToSection('left', icon, 1, 0),
    'replace occupied icon': () => store.addIconToSection('left', icon, 0, 0),
    'remove icon': () => store.removeIconFromSection('left', 'a'),
    'move icon': () => store.moveIconToGridPosition('left', 'a', 1, 1),
    'swap occupied icons': () => store.moveIconToGridPosition('left', 'a', 0, 1),
    'move between sections': () => store.moveIconBetweenSections('left', 'right', 'a', 1, 1),
    'replace between sections': () => store.moveIconBetweenSections('left', 'right', 'a', 0, 0),
    'change background': () => store.setBackground({ kind: 'color', color: '#abcdef' }),
    'clear': () => store.clearTemplate(),
    'load replacement': () => { expect(store.importJSON(JSON.stringify({ sections: [], iconScale: 'large', background: { kind: 'color', color: '#abcdef' }, quantityMode: 'legacy' }))).toBe(true); },
  };
  beforeEach(() => {
    store.iconScale = 'medium'; store.background = { kind: 'color', color: '#101721' }; store.quantityMode = 'crate-equivalents-v1';
    const placed = (id: string, col: number) => ({ id, iconId: 'asset', filename: 'asset.png', path: '/asset.png', quantity: id === 'a' ? -1 : 42, subtype: '/crate.png', gridRow: 0, gridCol: col });
    store.sections = [
      { id: 'left', title: 'Left', color: '#ffffff', x: 0, y: 0, width: 400, height: 300, icons: [placed('a', 0), placed('b', 1)] },
      { id: 'right', title: 'Right', color: '#eeeeee', x: 450, y: 0, width: 400, height: 300, icons: [placed('c', 0)] },
    ];
    clearUndoHistory(); setUndoScope('template');
  });
  test.each(Object.entries(actions))('%s: Undo → Redo → Undo restores all fields and persisted sections', (_name, action) => {
    const before = snapshot(); action(); const after = snapshot();
    expect(after).not.toEqual(before);
    expect(undoAction()).toBe(true); expect(snapshot()).toEqual(before);
    expect(JSON.parse(localStorage.getItem('template')!).sections).toEqual(before.sections);
    expect(undoAction('template', true)).toBe(true); expect(snapshot()).toEqual(after);
    expect(undoAction()).toBe(true); expect(snapshot()).toEqual(before);
  });
});

describe('real Production action scenarios', () => {
  beforeEach(() => {
    store.setMpfData(JSON.parse(readFileSync('public/mpfData.json', 'utf8')));
    store.setItemData(JSON.parse(readFileSync('public/itemData.json', 'utf8')));
    store.setProductionWorkspace('todolist'); store.clearTodoList();
    for (const category of ['small_arms', 'heavy_ammunition']) store.addTodoListItemFromIcon(store.mpfData.find(item => item.itemCategory === category)!.iconFilename);
    const block = store.addTextBlock({ kind: 'top' }); store.updateTextBlock(block, { content: 'Keep **this** briefing' });
    store.setTodoListTitle('Public supply'); store.setTodoListAutoDate(false);
    clearUndoHistory(); setUndoScope('todolist');
  });
  const actions: Record<string, () => void> = {
    'remove asset': () => store.removeTodoListItem(store.todolist.items[0].id),
    'remove text': () => store.removeTextBlock(store.todolist.textBlocks[0].id),
    'clear list': () => store.clearTodoList(),
    'replace imported list': () => store.replaceTodoList({ title: 'Imported', autoDate: true, items: [store.todolist.items[1]], textBlocks: [] }),
    'increment existing asset': () => { store.addTodoListItemFromIcon(store.todolist.items[0].iconFilename); },
    'add new asset': () => { store.addTodoListItemFromIcon(store.mpfData.find(item => item.itemCategory === 'uniforms')!.iconFilename); },
  };
  test.each(Object.entries(actions))('%s: Undo/Redo restores the full document and saved copy', (_name, action) => {
    const before = JSON.parse(JSON.stringify(store.todolist)); action(); const after = JSON.parse(JSON.stringify(store.todolist));
    expect(after).not.toEqual(before);
    expect(undoAction()).toBe(true); expect(store.todolist).toEqual(before);
    expect(JSON.parse(localStorage.getItem('todolist')!)).toEqual(before);
    expect(undoAction('todolist', true)).toBe(true); expect(store.todolist).toEqual(after);
    expect(undoAction()).toBe(true); expect(store.todolist).toEqual(before);
  });
  test.each(['factory', 'mpf'] as const)('%s profiles keep independent histories across profile and building switches', source => {
    store.setProductionWorkspace('run'); store.setTodoListProductionSource(source, 'run');
    for (const profile of [1, 2] as const) {
      store.setProductionRunProfile(profile); store.clearProductionRun();
      const candidates = source === 'factory' ? store.factoryTodoData : store.mpfData.map(item => ({ ...item, category: item.itemCategory }));
      for (const category of ['small_arms', 'heavy_ammunition']) store.addTodoListItemFromIcon(candidates.find(item => item.category === category)!.iconFilename, 'run');
    }
    clearUndoHistory();
    const other = JSON.stringify(store.productionRun);
    store.setProductionRunProfile(1); setUndoScope(`run:${source}:1`);
    const before = JSON.parse(JSON.stringify(store.productionRun)); store.removeTodoListItem(before.items[0].id, 'run');
    store.setProductionRunProfile(2); setUndoScope(`run:${source}:2`);
    expect(undoAction()).toBe(false); expect(JSON.stringify(store.productionRun)).toBe(other);
    store.setProductionRunProfile(1); setUndoScope(`run:${source}:1`);
    expect(undoAction()).toBe(true); expect(store.productionRun).toEqual(before);
    expect(JSON.stringify(JSON.parse(localStorage.getItem('productionRun')!).runs[source][1])).toBe(other);
    expect(undoAction(`run:${source}:1`, true)).toBe(true); expect(store.productionRun.items).toHaveLength(1);
  });
  test('successive deletions keep later title, quantity and text edits and restore original row order', () => {
    const before = JSON.parse(JSON.stringify(store.todolist));
    store.removeTodoListItem(before.items[0].id); store.removeTextBlock(before.textBlocks[0].id);
    store.setTodoListTitle('Updated title'); store.setTodoListOrderCount(before.items[1].id, 23);
    const newBlock = store.addTextBlock({ kind: 'footer' }); store.updateTextBlock(newBlock, { content: 'New instructions' });
    expect(undoAction()).toBe(true); expect(undoAction()).toBe(true);
    expect(store.todolist.title).toBe('Updated title');
    expect(store.todolist.items.map(item => item.id)).toEqual(before.items.map((item: any) => item.id));
    expect(store.todolist.items[1].orderCount).toBe(23);
    expect(store.todolist.textBlocks).toEqual([before.textBlocks[0], { id: newBlock, content: 'New instructions', anchor: { kind: 'footer' } }]);
  });
});
