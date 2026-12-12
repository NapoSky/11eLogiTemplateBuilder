import { store } from '../store';
import { PreviewPanel } from '../components/PreviewPanel';
import { captureTemplate } from '../services/templateCapture';

jest.mock('../services/templateCapture', () => ({ captureTemplate: jest.fn() }));
const capture = jest.mocked(captureTemplate);
let preview: PreviewPanel;
let draw: jest.Mock;
const settle = async () => { for (let i = 0; i < 8; i++) await Promise.resolve(); };
const open = () => window.dispatchEvent(new Event('toggle-template-preview'));

beforeEach(() => {
  jest.useFakeTimers();
  store.setViewMode('template');
  store.sections = [];
  document.body.innerHTML = `<div id="app"><button id="btn-preview-png">PNG preview</button><main id="main-view"><div id="template-canvas"></div></main><div id="preview-panel-container"></div></div>`;
  draw = jest.fn();
  jest.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: draw } as unknown as CanvasRenderingContext2D);
  capture.mockReset();
  const result = document.createElement('canvas'); result.width = 1920; result.height = 1080;
  capture.mockResolvedValue(result);
  preview = new PreviewPanel();
  preview.mount(document.getElementById('preview-panel-container')!);
});
afterEach(() => {
  preview.destroy();
  jest.restoreAllMocks();
  jest.useRealTimers();
  document.body.innerHTML = '';
});

test('opening keeps the editor layout intact and Escape returns focus to the trigger', () => {
  const main = document.getElementById('main-view')!;
  const originalStyle = main.getAttribute('style');
  open();
  const panel = document.getElementById('preview-panel')!;
  expect(panel.hidden).toBe(false);
  expect(panel.getAttribute('aria-modal')).toBe('false');
  expect(main.getAttribute('style')).toBe(originalStyle);
  expect(document.getElementById('app')!.classList.contains('template-preview-open')).toBe(false);
  expect(document.activeElement).toBe(panel);
  panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  expect(panel.hidden).toBe(true);
  expect(document.activeElement).toBe(document.getElementById('btn-preview-png'));
});

test('renders at export resolution and keeps updating after edits without redrawing for catalogue searches', async () => {
  open(); jest.advanceTimersByTime(300); await settle();
  expect(capture).toHaveBeenLastCalledWith(document.getElementById('template-canvas'), 1);
  expect(draw).toHaveBeenCalledTimes(1);
  const canvas = document.getElementById('preview-canvas') as HTMLCanvasElement;
  expect([canvas.width, canvas.height]).toEqual([1920, 1080]);
  store.setSearch('ammo'); jest.advanceTimersByTime(300); await settle();
  expect(capture).toHaveBeenCalledTimes(1);
  store.setBackground({ kind: 'color', color: '#123456' }); jest.advanceTimersByTime(300); await settle();
  expect(capture).toHaveBeenCalledTimes(2);
  expect(draw).toHaveBeenCalledTimes(2);
});

test('serializes renders and never replaces an edited preview with an older capture', async () => {
  let finishFirst!: (result: HTMLCanvasElement) => void;
  capture.mockImplementationOnce(() => new Promise(resolve => { finishFirst = resolve; }));
  open(); jest.advanceTimersByTime(300);
  store.setBackground({ kind: 'color', color: '#abcdef' }); jest.advanceTimersByTime(300);
  expect(capture).toHaveBeenCalledTimes(1);
  finishFirst(document.createElement('canvas')); await settle();
  expect(capture).toHaveBeenCalledTimes(2);
  expect(draw).toHaveBeenCalledTimes(1);
});

test('closing while a capture is pending cannot reveal or overwrite the closed preview', async () => {
  let finish!: (result: HTMLCanvasElement) => void;
  capture.mockImplementationOnce(() => new Promise(resolve => { finish = resolve; }));
  open(); jest.advanceTimersByTime(300);
  document.getElementById('preview-toggle')!.click();
  finish(document.createElement('canvas')); await settle();
  expect(draw).not.toHaveBeenCalled();
  expect(document.getElementById('preview-panel')!.hidden).toBe(true);
});

test('minimizing docks a restore bar, pauses rendering, and restores the latest edited image', async () => {
  open(); jest.advanceTimersByTime(300); await settle();
  document.getElementById('preview-expand')!.click();
  document.getElementById('preview-collapse')!.click();
  const panel = document.getElementById('preview-panel')!;
  expect(panel.hidden).toBe(false);
  expect(panel.classList.contains('preview-collapsed')).toBe(true);
  expect(document.getElementById('preview-content')!.hidden).toBe(true);
  expect(document.getElementById('preview-expand')!.hidden).toBe(true);
  expect(document.getElementById('preview-restore')!.hidden).toBe(false);
  expect(panel.querySelector('.preview-header')!.hasAttribute('data-modal-move')).toBe(false);
  store.setBackground({ kind: 'color', color: '#654321' });
  jest.advanceTimersByTime(300); await settle();
  expect(capture).toHaveBeenCalledTimes(1);
  document.getElementById('preview-restore')!.click();
  expect(panel.classList.contains('preview-expanded')).toBe(true);
  expect(panel.classList.contains('preview-collapsed')).toBe(false);
  expect(document.getElementById('preview-content')!.hidden).toBe(false);
  jest.advanceTimersByTime(300); await settle();
  expect(capture).toHaveBeenCalledTimes(2);
  expect(draw).toHaveBeenCalledTimes(2);
});

test('the toolbar resets a moved, enlarged or collapsed preview instead of closing it', () => {
  open();
  document.getElementById('preview-expand')!.click();
  const panel = document.getElementById('preview-panel')!;
  panel.style.transform = 'translate(70px, 40px)';
  document.getElementById('preview-collapse')!.click();
  open();
  expect(panel.hidden).toBe(false);
  expect(panel.classList.contains('preview-expanded')).toBe(false);
  expect(panel.classList.contains('preview-collapsed')).toBe(false);
  expect(panel.style.transform).toBe('translate(0px, 0px)');
  expect(document.getElementById('preview-content')!.hidden).toBe(false);
  expect(document.getElementById('preview-restore')!.hidden).toBe(true);
  open();
  expect(panel.hidden).toBe(false);
});

test('clicking the docked title bar restores the preview without resetting its enlarged state', () => {
  open();
  document.getElementById('preview-expand')!.click();
  document.getElementById('preview-collapse')!.click();
  document.querySelector<HTMLElement>('.preview-header')!.click();
  const panel = document.getElementById('preview-panel')!;
  expect(panel.classList.contains('preview-collapsed')).toBe(false);
  expect(panel.classList.contains('preview-expanded')).toBe(true);
  expect(panel.querySelector('.preview-header')!.hasAttribute('data-modal-move')).toBe(true);
});
