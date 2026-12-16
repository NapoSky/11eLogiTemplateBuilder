import { latestLocalWrite, readLocalData, removeLocalValue, writeLocalValue } from '../services/localData';
import { LocalDataPanel } from '../components/LocalDataPanel';
import { CLEAR_CONFIRMATIONS_KEY, isClearConfirmationSkipped } from '../services/clearConfirmations';
import { TECH_STORAGE_KEY } from '../services/techTracking';
import { store } from '../store';
const panel = new LocalDataPanel();
beforeAll(() => panel.mount());
afterEach(() => { document.querySelector<HTMLDialogElement>('.local-data-dialog')?.dispatchEvent(new Event('cancel', { cancelable: true })); document.body.innerHTML = ''; });
test('old data remains readable without an invented timestamp and reading never writes', () => {
  localStorage.setItem('template', JSON.stringify({ sections: [] }));
  const set = localStorage.setItem as jest.Mock; set.mockClear();
  const row = readLocalData().find(row => row.key === 'template')!;
  expect(row.state).toBe('Empty'); expect(row.savedAt).toBeNull(); expect(set).not.toHaveBeenCalled();
});
test('successful writes, failures and removal report their real state without changing the saved copy', () => {
  writeLocalValue('todolist', JSON.stringify({ items: [], textBlocks: [] }));
  const saved = readLocalData().find(row => row.key === 'todolist')!;
  expect(saved.state).toBe('Empty'); expect(saved.savedAt).not.toBeNull(); expect(latestLocalWrite()?.name).toBe('MPF Todolist');
  (localStorage.setItem as jest.Mock).mockImplementationOnce(() => { throw new Error('Quota'); });
  expect(() => writeLocalValue('todolist', '{new data}')).toThrow();
  expect(readLocalData().find(row => row.key === 'todolist')!.state).toBe('Save failed');
  expect(localStorage.getItem('todolist')).toBe('{"items":[],"textBlocks":[]}');
  writeLocalValue('todolist', JSON.stringify({ items: [], textBlocks: [] }));
  removeLocalValue('todolist'); expect(readLocalData().find(row => row.key === 'todolist')!.state).toBe('Not saved');
});
test('malformed data is distinguished from absent data; calculator profiles and allocated stock are summarized', () => {
  localStorage.setItem('template', '{broken');
  localStorage.setItem('facilitiesMission.v1', JSON.stringify({ version: 1, title: 'Mission', faction: 'all', objectives: [{ itemId: 'x', quantity: 2 }], available: { a: 10, b: 0 } }));
  localStorage.setItem('productionRun', JSON.stringify({ version: 3, runs: { factory: [{ items: [], textBlocks: [] }, { items: [{}], textBlocks: [] }], mpf: [{ items: [], textBlocks: [] }, { items: [], textBlocks: [] }] } }));
  const rows = readLocalData();
  expect(rows.find(row => row.key === 'template')!.state).toBe('Needs review');
  expect(rows.find(row => row.key === 'facilitiesMission.v1')!.detail).toContain('1 objective · 1 allocated material');
  expect(rows.find(row => row.key === 'productionRun')!.detail).toContain('Factory 2: 1 order');
});
test('the panel refreshes from storage, escapes user content and returns focus on close', () => {
  const button = document.createElement('button'); document.body.append(button); button.focus();
  window.dispatchEvent(new Event('local-data:open'));
  expect(document.querySelector<HTMLDialogElement>('.local-data-dialog')!.open).toBe(true);
  writeLocalValue('stockpile_tpl_filename', '<img src=x onerror=alert(1)>');
  writeLocalValue('stockpile_tpl_file', JSON.stringify({ sections: [] }));
  expect(document.querySelector('.local-data-dialog img')).toBeNull();
  expect(document.querySelector('.local-data-dialog')!.textContent).toContain('<img src=x onerror=alert(1)>');
  document.querySelector<HTMLDialogElement>('.local-data-dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
  expect(document.querySelector('.local-data-dialog')).toBeNull(); expect(document.activeElement).toBe(button);
  document.body.innerHTML = '';
});
test('the overview shows existing work and groups normal settings without storage diagnostics or absent documents', () => {
  localStorage.setItem('template', JSON.stringify({ sections: [{ icons: [] }] }));
  localStorage.setItem('iconScale', 'large');
  localStorage.setItem('stockpile_calculation_roles', '["intermediate"]');
  localStorage.setItem('productionRun_beforeSingleQueue', '{"items":[]}');
  window.dispatchEvent(new Event('local-data:open'));
  const dialog = document.querySelector('.local-data-dialog')!;
  expect(dialog.querySelectorAll('.local-workspace')).toHaveLength(1);
  expect(dialog.querySelectorAll('[data-local-document]')).toHaveLength(1);
  expect(dialog.querySelector('table')).toBeNull();
  expect(dialog.textContent).toContain('1 section');
  expect(dialog.textContent).toContain('Your settings are also saved.');
  for (const noise of ['Not saved', 'Recovery copies', 'Size', 'Date unknown', 'Backline deduction', 'Logi Calculator']) expect(dialog.querySelector('[data-local-rows]')!.textContent).not.toContain(noise);
});
test('a failed setting remains visible even though healthy settings are summarized', () => {
  writeLocalValue('iconScale', 'large');
  window.dispatchEvent(new Event('local-data:open'));
  (localStorage.setItem as jest.Mock).mockImplementationOnce(() => { throw new Error('Quota'); });
  expect(() => writeLocalValue('iconScale', 'medium')).toThrow();
  const dialog = document.querySelector('.local-data-dialog')!;
  expect(dialog.textContent).toContain('Icon size'); expect(dialog.textContent).toContain('Save failed');
  expect(dialog.textContent).not.toContain('Your settings are also saved.');
  writeLocalValue('iconScale', 'medium');
  expect(dialog.querySelector('.local-work-problem')).toBeNull();
});
test('blocked storage produces one actionable message rather than a list of failed storage entries', () => {
  const read = localStorage.getItem as jest.Mock, implementation = read.getMockImplementation();
  read.mockImplementation(() => { throw new Error('Blocked'); });
  try {
    window.dispatchEvent(new Event('local-data:open'));
    const dialog = document.querySelector('.local-data-dialog')!;
    expect(dialog.querySelectorAll('[role="alert"]:not([hidden])')).toHaveLength(1);
    expect(dialog.querySelectorAll('[data-local-document]')).toHaveLength(0);
    expect(dialog.textContent).toContain('Browser storage is unavailable');
  } finally { read.mockImplementation(implementation); }
});

test('settings default to asking and let each clear be skipped and restored across reopening', () => {
  window.dispatchEvent(new Event('local-data:open'));
  expect(document.querySelector('#local-data-title')!.textContent).toBe('Settings & data');
  const inputs = [...document.querySelectorAll<HTMLInputElement>('[data-clear-confirmation]')];
  expect(inputs).toHaveLength(10);
  expect(inputs.every(input => input.checked)).toBe(true);
  const mpf = document.querySelector<HTMLInputElement>('[data-clear-confirmation="mpf-todolist"]')!;
  mpf.click();
  expect(isClearConfirmationSkipped('mpf-todolist')).toBe(true);
  expect(isClearConfirmationSkipped('calculator')).toBe(false);
  document.querySelector<HTMLDialogElement>('.local-data-dialog')!.dispatchEvent(new Event('cancel', { cancelable: true }));
  window.dispatchEvent(new Event('local-data:open'));
  const reopened = document.querySelector<HTMLInputElement>('[data-clear-confirmation="mpf-todolist"]')!;
  expect(reopened.checked).toBe(false);
  reopened.click();
  expect(isClearConfirmationSkipped('mpf-todolist')).toBe(false);
});

test('settings and the shared Tech tracking preference stay in sync without saved research', () => {
  store.restoreTech(null);
  window.dispatchEvent(new Event('local-data:open'));
  const status = document.querySelector('[data-tech-tracking-status]')!;
  const toggle = document.querySelector<HTMLInputElement>('#local-data-tech-tracking')!;
  const error = document.querySelector<HTMLElement>('[data-tech-tracking-error]')!;
  const setItem = localStorage.setItem as jest.Mock;
  const write = setItem.getMockImplementation()!;
  try {
    expect(status.textContent).toBe('Off');
    expect(toggle.checked).toBe(false);
    setItem.mockImplementation((key, value) => {
      if (key === TECH_STORAGE_KEY) throw new Error('Quota');
      write(key, value);
    });
    toggle.click();
    expect(store.tech.enabled).toBe(false);
    expect(toggle.checked).toBe(false);
    expect(error.hidden).toBe(false);
    setItem.mockImplementation(write);
    toggle.click();
    expect(store.tech.enabled).toBe(true);
    expect(toggle.checked).toBe(true);
    expect(status.textContent).toBe('On');
    expect(error.hidden).toBe(true);
    store.setTechTracking(false);
    expect(status.textContent).toBe('Off');
    expect(toggle.checked).toBe(false);
  } finally {
    setItem.mockImplementation(write);
    store.restoreTech(null);
  }
});

test('settings track other-tab changes and report a failed save without displaying an unsaved preference', () => {
  window.dispatchEvent(new Event('local-data:open'));
  const mpf = document.querySelector<HTMLInputElement>('[data-clear-confirmation="mpf-todolist"]')!;
  localStorage.setItem(CLEAR_CONFIRMATIONS_KEY, '["mpf-todolist"]');
  window.dispatchEvent(new StorageEvent('storage', { key: CLEAR_CONFIRMATIONS_KEY }));
  expect(mpf.checked).toBe(false);
  (localStorage.setItem as jest.Mock).mockImplementationOnce(() => { throw new Error('Quota'); });
  mpf.click();
  expect(mpf.checked).toBe(false);
  expect(document.querySelector<HTMLElement>('[data-confirmation-error]')!.hidden).toBe(false);
  expect(document.querySelector('.local-data-dialog')!.textContent).toContain('Save failed');
  mpf.click();
  expect(mpf.checked).toBe(true);
  expect(document.querySelector<HTMLElement>('[data-confirmation-error]')!.hidden).toBe(true);
});
