import { readFileSync } from 'node:fs';
import { store } from '../store';
import { TodoListView } from '../components/TodoListView';
import { clearUndoHistory, setUndoScope, undoAction, undoState } from '../services/undo';
import type { Icon, MpfDataEntry, ProductionRunProfile, TodoList } from '../types';
import type { ItemDataEntry } from '../services/gameData';

const fixture = JSON.parse(readFileSync('src/__tests__/fixtures/production-planner.snapshot.json', 'utf8')) as {
  itemData: ItemDataEntry[]; mpfData: MpfDataEntry[]; icons: Array<{ filename: string; category: string }>;
};
const copy = <T>(value: T): T => JSON.parse(JSON.stringify(value));
const saved = () => JSON.parse(localStorage.getItem('productionRun')!);
const withoutIds = (document: TodoList) => ({ ...document,
  items: document.items.map(({ id: _id, ...item }) => item),
  textBlocks: document.textBlocks.map(({ id: _id, ...block }) => block),
});
let view: TodoListView | undefined;
beforeEach(() => {
  store.load(); store.setItemData(fixture.itemData); store.setMpfData(fixture.mpfData);
  store.setIcons(fixture.icons.map(icon => ({ ...icon, id: icon.filename, displayName: icon.filename, path: `/assets/icons/${icon.filename}` })) as Icon[]);
  store.setViewMode('todolist'); store.setProductionWorkspace('run'); store.setTodoListProductionSource('factory', 'run');
  clearUndoHistory();
});
afterEach(() => { view?.unmount(); view = undefined; document.body.innerHTML = ''; clearUndoHistory(); });
function fill(profile: ProductionRunProfile) {
  store.setProductionRunProfile(profile);
  for (const name of ['Havoc Charge', 'Soldier Supplies']) {
    const asset = store.factoryTodoData.find(item => item.itemName === name)!;
    expect(store.addTodoListItemFromIcon(asset.iconFilename, 'run')).toBe('added');
    store.setTodoListCratesPerOrder(store.productionRun.items.at(-1)!.id, 2, 'run');
  }
  store.productionRun.textBlocks = [{ id: 'source-briefing', content: '**Bring supplies**', anchor: { kind: 'footer' } }];
  store.setTodoListTitle('Complete supply loop', 'run'); store.setTodoListFaction('warden', 'run');
  return store.productionRun;
}
function mount() { const host = document.createElement('div'); document.body.append(host); view = new TodoListView(); view.mount(host); return host; }

test.each([1, 2] as const)('Factory %i copies its entire draft into the other Factory with independent identities and nested values', source => {
  const sourceDocument = fill(source), original = copy(sourceDocument);
  const target: ProductionRunProfile = source === 1 ? 2 : 1;
  store.setProductionRunProfile(target);
  expect(store.factoryCopySource).toBe(source);
  expect(store.copyOtherFactoryProfile()).toBe(true);
  expect(store.productionRunProfile).toBe(target);
  expect(withoutIds(store.productionRun)).toEqual(withoutIds(original));
  expect(saved().runs.factory[source - 1]).toEqual(original);
  expect(saved().runs.factory[target - 1]).toEqual(store.productionRun);
  expect(store.productionRun.items.every(item => original.items.every(other => other.id !== item.id))).toBe(true);
  expect(store.productionRun.textBlocks[0].id).not.toBe(original.textBlocks[0].id);
  expect(store.productionRun.items[0].cost).not.toBe(sourceDocument.items[0].cost);
  expect(store.productionRun.items[0].faction).not.toBe(sourceDocument.items[0].faction);
  expect(store.productionRun.textBlocks[0].anchor).not.toBe(sourceDocument.textBlocks[0].anchor);
  store.productionRun.items[0].cost.bmat = 9999;
  store.productionRun.textBlocks[0].content = 'Destination only';
  expect(sourceDocument).toEqual(original);
});

test('the empty-state link performs the copy, focuses the new quantity field and supports Undo/Redo without reverting source edits', () => {
  const source = copy(fill(1)); store.setProductionRunProfile(2);
  store.setTodoListTitle('Empty destination', 'run'); store.setTodoListFaction('colonial', 'run');
  const empty = copy(store.productionRun); clearUndoHistory(); setUndoScope('run:factory:2');
  const host = mount(), button = host.querySelector<HTMLButtonElement>('[data-action="copy-other-factory"]')!;
  expect(button.textContent).toBe('copy everything from Factory 1');
  button.click(); const copied = copy(store.productionRun);
  expect(host.querySelector('[data-action="copy-other-factory"]')).toBeNull();
  expect(host.querySelectorAll('.production-item')).toHaveLength(source.items.length);
  expect(document.activeElement).toBe(host.querySelector('[data-action="set-crates"]'));
  expect(undoState().undo).toBe('Copy Factory 1 to Factory 2');
  store.setProductionRunProfile(1); store.setTodoListCratesPerOrder(source.items[0].id, 3, 'run');
  const changedSource = copy(store.productionRun); store.setProductionRunProfile(2);
  expect(undoAction()).toBe(true); expect(store.productionRun).toEqual(empty);
  expect(host.querySelector('[data-action="copy-other-factory"]')).not.toBeNull();
  expect(saved().runs.factory[0]).toEqual(changedSource);
  expect(undoAction('run:factory:2', true)).toBe(true); expect(store.productionRun).toEqual(copied);
  expect(saved().runs.factory[0]).toEqual(changedSource);
  store.load(); expect(store.productionRunProfile).toBe(2); expect(store.productionRun).toEqual(copied);
});

test('the link is absent for two empty factories, a populated destination, MPF and MPF Todolist', () => {
  const host = mount(); expect(host.querySelector('[data-action="copy-other-factory"]')).toBeNull();
  fill(1); expect(host.querySelector('[data-action="copy-other-factory"]')).toBeNull();
  store.setProductionRunProfile(2); expect(host.querySelector('[data-action="copy-other-factory"]')).not.toBeNull();
  store.setTodoListProductionSource('mpf', 'run'); expect(host.querySelector('[data-action="copy-other-factory"]')).toBeNull();
  expect(store.copyOtherFactoryProfile()).toBe(false);
  store.setTodoListProductionSource('factory', 'run'); store.setProductionWorkspace('todolist');
  expect(host.querySelector('[data-action="copy-other-factory"]')).toBeNull(); expect(store.copyOtherFactoryProfile()).toBe(false);
});

test('a stale copy request never overwrites a destination filled in the meantime, including text-only drafts', () => {
  fill(1); store.setProductionRunProfile(2);
  store.productionRun.textBlocks = [{ id: 'existing', content: 'Keep this', anchor: { kind: 'top' } }];
  store.setTodoListTitle('Existing draft', 'run'); const before = localStorage.getItem('productionRun');
  clearUndoHistory(); setUndoScope('run:factory:2');
  expect(store.factoryCopySource).toBeNull(); expect(store.copyOtherFactoryProfile()).toBe(false);
  expect(localStorage.getItem('productionRun')).toBe(before); expect(undoState().undo).toBeNull();
  store.productionRun.textBlocks = []; store.addTodoListItemFromIcon(store.factoryTodoData[0].iconFilename, 'run');
  const populated = copy(store.productionRun); expect(store.copyOtherFactoryProfile()).toBe(false); expect(store.productionRun).toEqual(populated);
});

test('copy leaves both MPF profiles, MPF Todolist and shared loading settings unchanged', () => {
  store.setProductionWorkspace('todolist'); store.addTodoListItemFromIcon(fixture.mpfData[0].iconFilename);
  const todo = localStorage.getItem('todolist'); store.setProductionWorkspace('run'); store.setTodoListProductionSource('mpf', 'run');
  store.addTodoListItemFromIcon(fixture.mpfData[0].iconFilename, 'run'); store.setProductionRunTransport('container');
  const otherProfiles = copy(saved().runs.mpf);
  store.setTodoListProductionSource('factory', 'run'); fill(1); store.setFactoryCombinedLoading(true); store.setProductionRunProfile(2);
  expect(store.copyOtherFactoryProfile()).toBe(true);
  expect(saved().runs.mpf).toEqual(otherProfiles); expect(localStorage.getItem('todolist')).toBe(todo);
  expect(store.factoryCombinedLoading).toBe(true); expect(saved().mpfTransports[0]).toBe('container');
  expect(store.productionLoadingItems).toHaveLength(4);
});
