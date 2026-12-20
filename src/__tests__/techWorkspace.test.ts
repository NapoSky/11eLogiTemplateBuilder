import { readFileSync } from 'node:fs';
import { TechImportDialog } from '../components/TechImportDialog';
import { TechView } from '../components/TechView';
import { techScreenshotGuide, techTrackingStatus } from '../components/TechHelp';
import { buildTechIconIndex, scanTechImage, screenshotFingerprint, type TechScreenshotRow } from '../services/techScreenshot';
import { TECH_STORAGE_KEY, techKey } from '../services/techTracking';
import { clearUndoHistory } from '../services/undo';
import type { ItemDataEntry } from '../services/gameData';
import { store } from '../store';

jest.mock('../services/techScreenshot', () => ({
  ...jest.requireActual('../services/techScreenshot'),
  buildTechIconIndex: jest.fn(),
  scanTechImage: jest.fn(),
  screenshotFingerprint: jest.fn(),
}));

const mockReadNotification = jest.fn();
const mockCloseReader = jest.fn();
jest.mock('../services/techNotificationOcr', () => ({
  TechNotificationReader: class {
    read = mockReadNotification;
    close = mockCloseReader;
  },
}));

const metadata: ItemDataEntry[] = JSON.parse(readFileSync('public/itemData.json', 'utf8'));
const get = <T extends HTMLElement = HTMLElement>(selector: string) => {
  const node = document.querySelector<T>(selector);
  if (!node) throw new Error(`Missing element: ${selector}`);
  return node;
};
const click = (selector: string) => get<HTMLButtonElement>(selector).click();
const input = (selector: string, value: string) => {
  const field = get<HTMLInputElement | HTMLSelectElement>(selector);
  field.value = value;
  field.dispatchEvent(new Event(field instanceof HTMLSelectElement ? 'change' : 'input', { bubbles: true }));
};
const settle = () => new Promise(resolve => setTimeout(resolve, 0));
const file = (name: string, type = 'image/png') => new File(['pixels'], name, { type });
const row = (state: TechScreenshotRow['state'], ...names: string[]): TechScreenshotRow =>
  ({ state, cells: names.map(suggestion => ({ suggestion })) });
const sendFiles = (...files: File[]) => {
  const picker = get<HTMLInputElement>('#tech-file-input');
  Object.defineProperty(picker, 'files', { configurable: true, value: files });
  picker.dispatchEvent(new Event('change'));
};
const sendDrop = (...files: File[]) => {
  const event = new Event('drop', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'dataTransfer', { value: { files } });
  get('.tech-import-dialog').dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
};
const sendPaste = (...files: File[]) => {
  const event = new Event('paste', { bubbles: true, cancelable: true });
  Object.defineProperty(event, 'clipboardData', { value: { files } });
  get('#tech-import-paste').dispatchEvent(event);
  expect(event.defaultPrevented).toBe(true);
};

let view: TechView | undefined;
let importer: TechImportDialog | undefined;
const revoke = jest.fn();
const createUrl = jest.fn((capture: File) => `blob:${capture.name}`);
const apply = jest.fn();
const recorded = jest.fn();

const oldCreateUrl = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const oldRevoke = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

beforeEach(() => {
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createUrl });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revoke });
  jest.mocked(buildTechIconIndex).mockReset().mockResolvedValue([]);
  jest.mocked(scanTechImage).mockReset().mockResolvedValue([]);
  jest.mocked(screenshotFingerprint).mockReset().mockImplementation(async url => url);
  mockReadNotification.mockReset();
  recorded.mockReset().mockReturnValue(false);
  apply.mockReset().mockReturnValue(true);
  store.restoreTech(null);
  clearUndoHistory();
});

afterEach(() => {
  view?.unmount();
  importer?.close();
  view = undefined;
  importer = undefined;
  store.restoreTech(null);
  store.setItemData([]);
  clearUndoHistory();
  document.body.replaceChildren();
  if (oldCreateUrl) Object.defineProperty(URL, 'createObjectURL', oldCreateUrl);
  else Reflect.deleteProperty(URL, 'createObjectURL');
  if (oldRevoke) Object.defineProperty(URL, 'revokeObjectURL', oldRevoke);
  else Reflect.deleteProperty(URL, 'revokeObjectURL');
  jest.useRealTimers();
});

function openTech() {
  const names = ['No.2 Loughcaster', 'Cremari Mortar', '120mm', 'Huber Lariat 120mm', 'Cutler Launcher 4', 'Bonesaw MK.3',
    "O'Brien V.190 Knave", "O'Brien V.101 Freeman", 'Fuscina pi.I', '120-68 "Koronides" Field Gun'];
  store.setItemData(metadata.filter(item => names.includes(item.itemName)));
  const host = document.createElement('main');
  document.body.append(host);
  view = new TechView();
  view.mount(host);
}

function openImport() {
  importer = new TechImportDialog({
    faction: 'warden',
    names: ['Cremari Mortar', 'Cutler Launcher 4', 'Bonesaw MK.3', 'Gas Mask'],
    references: [{ name: 'Cremari Mortar', branch: 'equipment', url: '/mortar.png' }],
    vanillaUrl: '/references.json',
    alreadyRecorded: recorded,
    apply,
  });
}

describe('Tech workspace', () => {
  it('shows the warning for ten seconds through edits and cleans it up on leaving Tech', () => {
    jest.useFakeTimers();
    openTech();
    const notice = get('#tech-experimental-notice');
    expect(notice.classList.contains('top-4')).toBe(true);
    expect(notice.classList.contains('left-1/2')).toBe(true);
    expect(notice.textContent).toMatch(/experimental.*Day 1.*locked/);
    jest.advanceTimersByTime(5000);
    input('#tech-faction', 'colonial');
    expect(get('#tech-experimental-notice')).toBe(notice);
    jest.advanceTimersByTime(4999);
    expect(notice.isConnected).toBe(true);
    jest.advanceTimersByTime(1);
    expect(notice.isConnected).toBe(false);
    view?.unmount();
    openTech();
    expect(get('#tech-experimental-notice').isConnected).toBe(true);
    view?.unmount();
    expect(document.querySelector('#tech-experimental-notice')).toBeNull();
  });

  it('uses the catalogue icons, hides starting gear, and advances each faction’s research', () => {
    openTech();
    expect(get('.tech-spikes').textContent).toContain('Cremari Mortar');
    expect(get('.tech-spikes').textContent).toContain("O'Brien V.190 Knave");
    expect(get<HTMLImageElement>('.tech-spikes li img').src).toContain('MortarItemIcon.png');
    expect(get('.tech-list').textContent).not.toContain('No.2 Loughcaster');
    expect([...document.querySelectorAll('.tech-list .tech-item-name')].map(item => item.textContent)).not.toContain('120mm');

    input('#tech-filter', 'locked');
    input('#tech-search', 'Cremari');
    const unlock = get<HTMLButtonElement>('[data-tech-record]');
    unlock.focus();
    unlock.click();
    expect(store.tech.research.warden.observed[techKey('Cremari Mortar')]).toBe('unlocked');
    expect(get('.tech-spikes').textContent).toContain('Huber Lariat 120mm');
    expect(get('.tech-list').textContent).toContain('No research matches');
    expect(document.activeElement).toBe(get('#tech-filter'));

    input('#tech-filter', 'unlocked');
    expect(get<HTMLButtonElement>('[data-tech-record]').textContent).toBe('Lock');
    click('[data-tech-record]');
    expect(store.tech.research.warden.observed[techKey('Cremari Mortar')]).toBe('locked');
    input('#tech-search', '');
    input('#tech-filter', 'all');

    click('#tech-branch-vehicles');
    click('[aria-label="Unlock O\'Brien V.190 Knave"]');
    expect(get('.tech-spikes').textContent).toContain("O'Brien V.101 Freeman");
    click('#tech-branch-equipment');
    input('#tech-faction', 'colonial');
    expect(get('.tech-spikes').textContent).toContain('Koronides');
    expect(get('.tech-list').textContent).toContain('Fuscina');
    click('#tech-simulate');
    expect(get('.tech-context').textContent).toContain('Simulation: all tech unlocked');
    expect(get('.tech-list').querySelector('[data-tech-record]')).toBeNull();
    click('#tech-simulate');
    input('#tech-faction', 'warden');
    expect(get('.tech-spikes').textContent).toContain("O'Brien V.101 Freeman");
  });

  it('keeps the tracking checkbox in sync and reports a missed save', () => {
    openTech();
    const setItem = localStorage.setItem as jest.Mock;
    const write = setItem.getMockImplementation()!;
    setItem.mockImplementation((key, value) => {
      if (key === TECH_STORAGE_KEY) throw new Error('Quota');
      write(key, value);
    });
    try {
      click('#tech-enable');
      expect(get<HTMLInputElement>('#tech-enable').checked).toBe(false);
      expect(get('[role="alert"]').textContent).toContain('Could not save Tech tracking');
    } finally { setItem.mockImplementation(write); }
    click('#tech-enable');
    expect(store.tech.enabled).toBe(true);
    store.setTechTracking(false);
    expect(get<HTMLInputElement>('#tech-enable').checked).toBe(false);
  });

  it('opens the actual import basket, applies an unlock and closes a stale basket after Clear', async () => {
    openTech();
    jest.mocked(scanTechImage).mockResolvedValue([row('complete', 'Cremari Mortar', 'No.2 Loughcaster')]);
    click('#tech-load');
    await settle();
    expect(get('.tech-import-dialog').textContent).toContain('Warden');
    sendFiles(file('research.png'));
    await settle();
    expect(get('#tech-import-summary').textContent).toBe('1 screenshots · 1 new unlocks');
    click('#tech-apply');
    expect(document.querySelector('.tech-import-dialog')).toBeNull();
    expect(store.tech.research.warden.observed).toEqual({ 'cremari mortar': 'unlocked' });
    expect(get('.tech-spikes').textContent).toContain('Huber Lariat 120mm');

    click('#tech-load');
    await settle();
    expect(get('.tech-import-dialog')).toBeTruthy();
    store.clearTech();
    expect(document.querySelector('.tech-import-dialog')).toBeNull();
    expect(store.tech.research.warden.observed).toEqual({});
  });

  it('uses a visible help description for mouse and keyboard and supports both help layouts', () => {
    openTech();
    const label = get('#tech-spike-experimental');
    const tooltip = get('#tech-spike-tooltip');
    label.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
    expect(label.getAttribute('aria-describedby')).toBe(tooltip.id);
    expect(tooltip.textContent).toContain('fixed list of tech spikes');
    label.dispatchEvent(new MouseEvent('mouseout', { bubbles: true }));
    expect(tooltip.classList.contains('hidden')).toBe(true);
    label.focus();
    expect(tooltip.classList.contains('hidden')).toBe(false);
    label.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Escape' }));
    expect(tooltip.classList.contains('hidden')).toBe(true);

    const guide = document.createElement('div');
    guide.innerHTML = techScreenshotGuide() + techScreenshotGuide({ language: 'fr', collapsible: false })
      + techTrackingStatus(true) + techTrackingStatus(false);
    expect(guide.querySelector('summary')?.textContent).toBe('Tips for a clear screenshot');
    expect(guide.querySelector('h4')?.textContent).toBe('Conseils pour une capture lisible');
    expect(guide.querySelector('img')?.getAttribute('alt')).toContain('status icons');
    expect(guide.querySelector('.tech-tracking-status[hidden]')).toBeTruthy();
  });
});

describe('Tech screenshot import basket', () => {
  it('accepts several files, rejects duplicates, and applies only new matches from completed rows', async () => {
    openImport();
    recorded.mockImplementation(change => change.name === 'Cutler Launcher 4');
    jest.mocked(screenshotFingerprint).mockImplementation(async url =>
      url.includes('reencoded') ? 'blob:accepted.png' : url);
    jest.mocked(scanTechImage).mockResolvedValue([
      row('complete', 'Cremari Mortar', 'Cutler Launcher 4', ''), row('in-progress', 'Bonesaw MK.3'),
      row('locked', 'Gas Mask'), row('unverified', 'Bonesaw MK.3'),
    ]);
    const inputClick = jest.spyOn(get('#tech-file-input'), 'click');
    click('.tech-import-files');
    expect(inputClick).toHaveBeenCalled();
    sendFiles(file('accepted.png'), file('reencoded.webp'), file('second.jpg', ''), file('text.txt', 'text/plain'));
    await settle();

    expect(get('#tech-import-summary').textContent).toBe('2 screenshots · 1 new unlocks');
    expect(get('#tech-import-list').textContent).toContain('1 in progress · 1 locked · 1 unverified · 1 research icon could not be matched');
    expect(get('#tech-import-list').textContent).toContain('Cremari Mortar · Cutler Launcher 4');
    expect(revoke).toHaveBeenCalledWith('blob:reencoded.webp');

    click('[aria-label="Remove accepted.png"]');
    expect(document.activeElement?.getAttribute('aria-label')).toBe('Remove second.jpg');
    expect(get('#tech-import-summary').textContent).toBe('1 screenshots · 1 new unlocks');
    apply.mockReturnValueOnce(false);
    click('#tech-apply');
    expect(get('#tech-import-message').textContent).toContain('selected research has changed');
    click('#tech-apply');
    expect(apply).toHaveBeenLastCalledWith([{ name: 'Cremari Mortar', status: 'unlocked' }]);
    expect(revoke).toHaveBeenCalledWith('blob:second.jpg');
  });

  it('reads notification text when no grid rows are found and blocks the other faction', async () => {
    openImport();
    jest.mocked(buildTechIconIndex).mockRejectedValue(new Error('Reference load failed'));
    mockReadNotification
      .mockResolvedValueOnce({ faction: 'warden', names: ['Bonesaw MK.3'], unmatched: 2 })
      .mockResolvedValueOnce({ faction: 'colonial', names: ['Gas Mask'], unmatched: 0 })
      .mockResolvedValueOnce(undefined);
    sendPaste();
    expect(get('#tech-import-message').textContent).toContain('clipboard did not provide an image');
    sendPaste(file('notification.png'), file('enemy.png'), file('blank.png'));
    await settle();

    const list = get('#tech-import-list');
    expect(list.textContent).toContain('Unlock notification · 1 new unlocks');
    expect(list.textContent).toContain('2 notification entries could not be matched');
    expect(list.textContent).toContain('This notification is for the Colonial faction');
    expect(list.textContent).toContain('No research rows or unlock notification found');
    expect(scanTechImage).toHaveBeenCalledWith('blob:notification.png', []);
    click('#tech-apply');
    await settle();
    expect(apply).toHaveBeenCalledWith([{ name: 'Bonesaw MK.3', status: 'unlocked' }]);
    expect(mockCloseReader).toHaveBeenCalledTimes(1);
  });

  it('reports unreadable captures, limits the basket, and revokes files dropped during a closed import', async () => {
    openImport();
    jest.mocked(screenshotFingerprint).mockRejectedValueOnce(new Error('Image broken'));
    jest.mocked(scanTechImage).mockRejectedValueOnce('unexpected error').mockRejectedValueOnce(new Error('Could not read this image.'));
    jest.mocked(scanTechImage).mockResolvedValue([row('complete', 'Cremari Mortar')]);
    sendDrop(file('bad.png'), ...Array.from({ length: 13 }, (_, index) => file(`sample-${index}.png`)));
    await settle();
    expect(get('#tech-import-list').querySelectorAll('[data-tech-capture]')).toHaveLength(12);
    expect(get('#tech-import-list').textContent).toContain('This screenshot could not be analyzed');
    expect(get('#tech-import-list').textContent).toContain('Could not read this image');
    expect(revoke).toHaveBeenCalledWith('blob:bad.png');
    click('.tech-import-close');

    openImport();
    let finish!: (hash: string) => void;
    jest.mocked(screenshotFingerprint).mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
    sendDrop(file('pending.png'));
    click('.tech-import-close');
    finish('pending screenshot');
    await settle();
    expect(revoke).toHaveBeenCalledWith('blob:pending.png');
    expect(document.querySelector('.tech-import-dialog')).toBeNull();
  });
});
