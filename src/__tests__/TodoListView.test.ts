/**
 * Tests du composant TodoListView
 * Vérifie : mount/render, réactivité au store, unmount,
 * affichage des items et blocs texte, interactions UI.
 */

import { TodoListView } from '../components/TodoListView';
import { store } from '../store';
import { MpfDataEntry } from '../types';
import { FORGE_EMOJIS } from '../services/discordEmojis';

const mpfFixture: MpfDataEntry[] = [
  {
    iconFilename: 'UI/ItemIcons/RifleCItemIcon.png',
    itemName: 'Argenti r.II Rifle',
    itemCategory: 'small_arms',
    faction: ['neutral', 'colonial'],
    cost: { bmat: 100 },
    numberProduced: 20,
    maxCrates: 9,
  },
  {
    iconFilename: 'UI/ItemIcons/MortarItemIcon.png',
    itemName: 'Cremari Mortar',
    itemCategory: 'heavy_arms',
    faction: ['neutral', 'colonial', 'warden'],
    cost: { bmat: 100, rmat: 25 },
    numberProduced: 5,
    maxCrates: 9,
  },
];

function resetStore() {
  store.setMpfData([]);
  store.clearTodoList();
  store.setTodoListFaction('all');
  store.setTodoListTitle('TODOLIST');
  store.setTodoListAutoDate(true);
}

let currentView: TodoListView | null = null;

beforeEach(() => {
  resetStore();
  localStorage.clear();
});

afterEach(() => {
  currentView?.unmount();
  currentView = null;
  store.restoreTech(null);
  document.body.innerHTML = '';
  jest.restoreAllMocks();
});

function mountView(): { container: HTMLElement; view: TodoListView } {
  const container = document.createElement('div');
  document.body.appendChild(container);
  const view = new TodoListView();
  view.mount(container);
  currentView = view;
  return { container, view };
}

// ============================================================
// Rendu initial
// ============================================================

describe('TodoListView – rendu initial', () => {
  test('mount rend la zone de drop', () => {
    const { container } = mountView();
    expect(container.querySelector('#todolist-dropzone')).toBeTruthy();
  });

  test('le champ titre est présent avec la valeur du store', () => {
    store.setTodoListTitle('Ma Liste');
    const { container } = mountView();
    const titleInput = container.querySelector('#tl-title') as HTMLInputElement;
    expect(titleInput).toBeTruthy();
    expect(titleInput.value).toBe('Ma Liste');
  });

  test('le message placeholder est affiché quand la liste est vide', () => {
    const { container } = mountView();
    expect(container.textContent).toMatch(/No items|Drag an icon/i);
  });

  test('le panneau de prévisualisation Discord est présent', () => {
    const { container } = mountView();
    expect(container.querySelector('#tl-preview')).toBeTruthy();
  });

  test('les boutons Copy et Download sont présents', () => {
    const { container } = mountView();
    expect(container.querySelector('#tl-copy')).toBeTruthy();
    expect(container.querySelector('#tl-download')).toBeTruthy();
  });
});

// ============================================================
// Réactivité au store
// ============================================================

describe('TodoListView – réactivité', () => {
  test('un changement de titre dans le store re-render la vue', () => {
    const { container } = mountView();
    store.setTodoListTitle('NOUVELLE LISTE');
    const titleInput = container.querySelector('#tl-title') as HTMLInputElement;
    expect(titleInput.value).toBe('NOUVELLE LISTE');
  });

  test('un item ajouté au store est visible dans la liste', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();

    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');

    const items = container.querySelectorAll('li[data-item-id]');
    expect(items.length).toBeGreaterThan(0);
    const itemText = Array.from(items).map(li => li.textContent).join(' ');
    expect(itemText).toContain('Argenti r.II Rifle');
  });

  test('un item supprimé disparaît de la vue', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();

    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');
    const id = store.todolist.items[0].id;
    store.removeTodoListItem(id);

    const items = container.querySelectorAll('li[data-item-id]');
    expect(items.length).toBe(0);
  });

  test('le grand total est mis à jour après ajout d\'un item', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();

    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');

    expect(container.querySelector('#tl-preview')?.textContent).toContain('550 Bmats');
    expect(container.querySelector('#tl-loading-summary')).toBeNull();
  });

  test('le récap sous l’aperçu cumule les commandes et les caisses de matériaux', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();
    const summary = () => container.querySelector('#tl-material-summary');
    expect(summary()).toBeNull();

    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');
    store.addTodoListItemFromIcon('UI/ItemIcons/MortarItemIcon.png');
    const [rifle, mortar] = store.todolist.items;
    store.replaceTodoList({ ...store.todolist, items: [rifle, { ...mortar, cratesPerOrder: 3 }] });

    const count = container.querySelector<HTMLInputElement>(`[data-item-id="${rifle.id}"] [data-action="set-count"]`)!;
    count.value = '2';
    count.dispatchEvent(new Event('change'));

    const preview = container.querySelector<HTMLElement>('#tl-preview')!;
    expect(preview.nextElementSibling).toBe(summary());
    expect(summary()?.textContent).toContain('2 assets · 3 orders');
    expect(summary()?.textContent).toContain('1,340 Bmats / 59 Rmats');
    expect(summary()?.textContent).toContain('14 Bmat crates / 3 Rmat crates');
    expect(preview.dataset.raw).not.toContain('Bmat crates');

    store.removeTodoListItem(rifle.id);
    expect(summary()?.textContent).toContain('1 asset · 1 order');
    expect(summary()?.textContent).toContain('3 Bmat crates / 3 Rmat crates');
    store.removeTodoListItem(mortar.id);
    expect(summary()).toBeNull();
  });

  test('keeps saved locked orders in the editor and omits them from the Discord text and material summary', () => {
    store.setMpfData(mpfFixture);
    store.setTechFaction('colonial');
    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');
    store.addTodoListItemFromIcon('UI/ItemIcons/MortarItemIcon.png');
    store.addTextBlock({ kind: 'top' });
    const { container } = mountView();
    const raw = () => container.querySelector<HTMLElement>('#tl-preview')?.dataset.raw;
    expect(raw()).toContain('Cremari Mortar');

    store.setTechTracking(true);
    const mortar = store.todolist.items.find(item => item.itemName === 'Cremari Mortar')!;
    expect(container.querySelector(`[data-item-id="${mortar.id}"]`)?.textContent).toContain('Tech: Locked');
    expect(raw()).not.toContain('Cremari Mortar');
    expect(raw()).toContain('Argenti r.II Rifle');
    expect(container.querySelector('#tl-material-summary')?.textContent).toContain('1 asset · 1 order');

    const block = container.querySelector<HTMLTextAreaElement>('textarea[data-action="set-content"]')!;
    block.value = 'Delivery notes';
    block.dispatchEvent(new Event('input'));
    expect(raw()).toContain('Delivery notes');
    expect(raw()).not.toContain('Cremari Mortar');

    store.setTechTracking(false);
    expect(raw()).toContain('Cremari Mortar');
    expect(store.todolist.items).toHaveLength(2);
  });
});

// ============================================================
// Groupement par catégorie
// ============================================================

describe('TodoListView – groupement par catégorie', () => {
  test('les items sont groupés par leur catégorie MPF', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();

    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');   // small_arms
    store.addTodoListItemFromIcon('UI/ItemIcons/MortarItemIcon.png'); // heavy_arms

    const sections = container.querySelectorAll('section.bg-gray-800');
    expect(sections.length).toBeGreaterThanOrEqual(2);

    const headers = Array.from(sections).map(s => s.querySelector('header')?.textContent ?? '');
    const hasSmall = headers.some(h => /small arms/i.test(h));
    const hasHeavy = headers.some(h => /heavy arms/i.test(h));
    expect(hasSmall).toBe(true);
    expect(hasHeavy).toBe(true);
  });
});

// ============================================================
// Interactions UI
// ============================================================

describe('TodoListView – interactions UI', () => {
  test('changement du titre via l\'input met à jour le store (blur)', () => {
    const { container } = mountView();
    const titleInput = container.querySelector('#tl-title') as HTMLInputElement;
    titleInput.value = 'Nouvelle Valeur';
    titleInput.dispatchEvent(new Event('blur'));
    expect(store.todolist.title).toBe('Nouvelle Valeur');
  });

  test('changement du titre via l\'input met à jour le store (change)', () => {
    const { container } = mountView();
    const titleInput = container.querySelector('#tl-title') as HTMLInputElement;
    titleInput.value = 'Via Change';
    titleInput.dispatchEvent(new Event('change'));
    expect(store.todolist.title).toBe('Via Change');
  });

  test('changement d\'autoDate met à jour le store', () => {
    store.setTodoListAutoDate(true);
    const { container } = mountView();
    const autoDate = container.querySelector('#tl-autodate') as HTMLInputElement;
    autoDate.checked = false;
    autoDate.dispatchEvent(new Event('change'));
    expect(store.todolist.autoDate).toBe(false);
  });

  test('bouton delete d\'un item appelle store.removeTodoListItem', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();
    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');

    const deleteBtn = container.querySelector('[data-action="delete"]') as HTMLButtonElement;
    expect(deleteBtn).toBeTruthy();
    deleteBtn.click();

    expect(store.todolist.items.length).toBe(0);
  });

  test('compteur d\'ordre met à jour le store', () => {
    store.setMpfData(mpfFixture);
    const { container } = mountView();
    store.addTodoListItemFromIcon('UI/ItemIcons/RifleCItemIcon.png');

    const countInput = container.querySelector('[data-action="set-count"]') as HTMLInputElement;
    expect(countInput).toBeTruthy();
    countInput.value = '5';
    countInput.dispatchEvent(new Event('change'));
    expect(store.todolist.items[0].orderCount).toBe(5);
  });
});

// ============================================================
// Blocs texte
// ============================================================

describe('TodoListView – blocs texte', () => {
  test.each(FORGE_EMOJIS)('inserts Forge $name at the selection and persists its shortcode for export', emoji => {
    const { container } = mountView();
    const id = store.addTextBlock({ kind: 'top' });
    store.updateTextBlock(id, { content: 'Before replace after' });
    const textarea = container.querySelector<HTMLTextAreaElement>('textarea[data-block-id]')!;
    textarea.focus();
    textarea.setSelectionRange(7, 14);
    container.querySelector<HTMLButtonElement>('[data-action="toggle-emoji"]')!.click();
    expect(container.querySelector('[data-action="toggle-emoji"]')!.getAttribute('aria-expanded')).toBe('true');
    container.querySelector<HTMLButtonElement>(`[data-insert=":${emoji.name}:"]`)!.click();
    const expected = `Before :${emoji.name}: after`;
    expect(store.todolist.textBlocks[0].content).toBe(expected);
    expect(container.querySelector<HTMLElement>('#tl-preview')!.dataset.raw).toContain(expected);
    expect(container.querySelector('#tl-preview img')!.getAttribute('src')).toBe(`/${emoji.asset}`);
    const updated = container.querySelector<HTMLTextAreaElement>('textarea[data-block-id]')!;
    expect(updated.selectionStart).toBe(7 + emoji.name.length + 2);
    expect(document.activeElement).toBe(updated);
    expect(container.querySelector('[data-emoji-dropdown]')!.classList.contains('hidden')).toBe(true);
    expect(container.querySelectorAll('[data-insert]')).toHaveLength(10);
    container.querySelector<HTMLButtonElement>('[data-action="toggle-emoji"]')!.click();
    container.querySelector<HTMLButtonElement>('[data-action="toggle-emoji"]')!.click();
    expect(container.querySelector('[data-emoji-dropdown]')!.classList.contains('hidden')).toBe(true);
    container.querySelector<HTMLButtonElement>('[data-action="toggle-emoji"]')!.click();
    updated.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(container.querySelector('[data-emoji-dropdown]')!.classList.contains('hidden')).toBe(true);
  });

  test('un bloc texte ajouté via le store est visible', () => {
    const { container } = mountView();
    store.addTextBlock({ kind: 'top' });

    const blocks = container.querySelectorAll('[data-block-id]');
    expect(blocks.length).toBeGreaterThan(0);
  });

  test('la textarea du bloc texte est modifiable et commit sur change', () => {
    const { container } = mountView();
    store.addTextBlock({ kind: 'top' });
    const blockId = store.todolist.textBlocks[0].id;

    const ta = container.querySelector('textarea[data-action="set-content"]') as HTMLTextAreaElement;
    expect(ta).toBeTruthy();
    ta.value = 'Mon texte libre';
    ta.dispatchEvent(new Event('change'));
    expect(store.todolist.textBlocks.find(b => b.id === blockId)?.content).toBe('Mon texte libre');
  });

  test('le bouton delete d\'un bloc texte supprime le bloc', () => {
    const { container } = mountView();
    store.addTextBlock({ kind: 'top' });
    expect(store.todolist.textBlocks.length).toBe(1);

    const deleteBtn = container.querySelector('[data-action="delete-block"]') as HTMLButtonElement;
    expect(deleteBtn).toBeTruthy();
    deleteBtn.click();
    expect(store.todolist.textBlocks.length).toBe(0);
  });
});

// ============================================================
// unmount
// ============================================================

describe('TodoListView – unmount', () => {
  test('unmount vide le container', () => {
    const { container, view } = mountView();
    expect(container.innerHTML).not.toBe('');
    view.unmount();
    expect(container.innerHTML).toBe('');
  });

  test('unmount se désabonne du store (pas de re-render après)', () => {
    const { container, view } = mountView();
    view.unmount();
    const prevHtml = container.innerHTML;
    store.setTodoListTitle('Post Unmount');
    expect(container.innerHTML).toBe(prevHtml);
  });
});

// ============================================================
// Warning de faction
// ============================================================

describe('TodoListView – avertissement de faction', () => {
  test('un item de la faction opposée affiche un badge ⚠️', () => {
    // Item purement colonial (sans 'neutral') pour déclencher le warning en mode warden
    const pureColonialMpf: MpfDataEntry[] = [{
      iconFilename: 'UI/ItemIcons/ColonialOnlyItem.png',
      itemName: 'Colonial Only Item',
      itemCategory: 'small_arms',
      faction: ['colonial'], // pas de 'neutral'
      cost: { bmat: 50 },
      numberProduced: 10,
      maxCrates: 9,
    }];
    store.setMpfData(pureColonialMpf);
    store.setTodoListFaction('all'); // ajouter avec 'all' pour bypasser le filtre

    const { container } = mountView();

    store.addTodoListItemFromIcon('UI/ItemIcons/ColonialOnlyItem.png'); // ajouté
    store.setTodoListFaction('warden'); // passer en warden → warning

    const warning = container.querySelector('[title*="faction"]');
    expect(warning).toBeTruthy();
  });
});

test('remembers the editor scroll independently for each Production workspace after edits', () => {
  store.setProductionWorkspace('todolist');
  const { container } = mountView();
  const editor = () => container.querySelector<HTMLElement>('#todolist-dropzone')!;
  editor().scrollTop = 275;
  store.setTodoListTitle('Edited while scrolling');
  expect(editor().scrollTop).toBe(275);
  store.setProductionWorkspace('run');
  expect(editor().scrollTop).toBe(0);
  editor().scrollTop = 120;
  store.setProductionWorkspace('todolist');
  expect(editor().scrollTop).toBe(275);
  store.setProductionWorkspace('run');
  expect(editor().scrollTop).toBe(120);
  store.setProductionWorkspace('todolist');
});

test('copies the raw Discord text without changing the displayed markup', async () => {
  const { container, view } = mountView();
  const preview = container.querySelector<HTMLElement>('#tl-preview')!;
  const raw = preview.dataset.raw;
  const html = preview.innerHTML;
  const writeText = jest.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
  container.querySelector<HTMLButtonElement>('#tl-copy')!.click();
  await Promise.resolve();
  expect(writeText).toHaveBeenCalledWith(raw);
  expect(preview.dataset.raw).toBe(raw);
  expect(preview.innerHTML).toBe(html);
  view.unmount();
  expect(container.innerHTML).toBe('');
});
