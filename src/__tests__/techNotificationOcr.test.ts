import { createWorker, OEM, PSM } from 'tesseract.js';
import { TechNotificationReader } from '../services/techNotificationOcr';
import { bitmap, installTechImageFixtures, paint } from './helpers/techImageFixture';

jest.mock('tesseract.js', () => ({ createWorker: jest.fn(), OEM: { LSTM_ONLY: 1 }, PSM: { SINGLE_BLOCK: '6' } }));
jest.mock('tesseract.js/dist/worker.min.js?url', () => '/assets/ocr/worker.js', { virtual: true });
jest.mock('tesseract.js-core/tesseract-core-lstm.wasm.js?url', () => '/assets/ocr/core.js', { virtual: true });
jest.mock('@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url', () => '/assets/ocr/eng.traineddata.gz', { virtual: true });

const catalogue = ['Cremari Mortar', 'Cutler Launcher 4', 'Gunner\'s Breastplate'];
const text = (value: string) => ({ data: { text: value } });
const announce = (faction: 'Wardens' | 'Colonials', ...names: string[]) =>
  text([faction + ' have unlocked technology:', ...names.map(name => '- ' + name)].join('\n'));
const worker = { setParameters: jest.fn(), recognize: jest.fn(), terminate: jest.fn() };
const initialize = jest.mocked(createWorker);

beforeEach(() => {
  const panel = bitmap(3, 1, [30, 30, 30, 255]);
  paint(panel, 1, 0, 1, 1, [210, 135, 32, 255]);
  paint(panel, 2, 0, 1, 1, [200, 200, 200, 0]);
  installTechImageFixtures(new Map([['blob:notification', panel]]));
  worker.recognize.mockReset();
  initialize.mockReset().mockResolvedValue(worker as unknown as Awaited<ReturnType<typeof createWorker>>);
});

afterEach(() => jest.restoreAllMocks());

test('reuses one local English OCR worker and skips preprocessing for an exact match', async () => {
  const reader = new TechNotificationReader();
  worker.recognize.mockResolvedValue(announce('Wardens', 'Cutler Launcher 4 (RPG)'));
  const expected = { faction: 'warden', names: ['Cutler Launcher 4'], unmatched: 0 };
  await expect(reader.read('blob:notification', catalogue)).resolves.toEqual(expected);
  await expect(reader.read('blob:notification', catalogue)).resolves.toEqual(expected);
  expect(initialize).toHaveBeenCalledTimes(1);
  expect(initialize).toHaveBeenCalledWith('eng', OEM.LSTM_ONLY, expect.objectContaining({
    workerPath: new URL('/assets/ocr/worker.js', location.href).href,
    corePath: new URL('/assets/ocr/core.js', location.href).href,
    langPath: new URL('/assets/ocr/', location.href).href,
    workerBlobURL: false, cacheMethod: 'none',
  }));
  expect(worker.setParameters).toHaveBeenCalledWith({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
  expect(worker.recognize).toHaveBeenCalledTimes(2);
  expect(worker.recognize.mock.calls.every(([source]) => source instanceof HTMLImageElement)).toBe(true);
  reader.close();
  await Promise.resolve();
  expect(worker.terminate).toHaveBeenCalledTimes(1);
});

test('tries a high-contrast version for incomplete text and accepts the better match for the same faction', async () => {
  const reader = new TechNotificationReader();
  worker.recognize
    .mockResolvedValueOnce(announce('Wardens', 'Cremari Mortar', '???'))
    .mockResolvedValueOnce(announce('Wardens', 'Cremari Mortar', "Gunner's Breastplate"));
  await expect(reader.read('blob:notification', catalogue)).resolves.toEqual({
    faction: 'warden', names: ['Cremari Mortar', "Gunner's Breastplate"], unmatched: 0,
  });
  const canvas = worker.recognize.mock.calls[1][0] as HTMLCanvasElement;
  expect(canvas).toBeInstanceOf(HTMLCanvasElement);
  expect([canvas.width, canvas.height]).toEqual([9, 3]);
  const context = (HTMLCanvasElement.prototype.getContext as jest.Mock).mock.results[0].value as CanvasRenderingContext2D;
  expect(Array.from(context.getImageData(0, 0, 9, 1).data).filter((_, index) => index % 4 === 0)).toEqual([
    255, 255, 255, 0, 0, 0, 255, 255, 255,
  ]);

  worker.recognize
    .mockResolvedValueOnce(announce('Wardens', 'Cremari Mortar', '???'))
    .mockResolvedValueOnce(announce('Colonials', 'Cremari Mortar', 'Cutler Launcher 4'));
  await expect(reader.read('blob:notification', catalogue)).resolves.toEqual({
    faction: 'warden', names: ['Cremari Mortar'], unmatched: 1,
  });
  worker.recognize.mockResolvedValue(text('Unrelated screenshot'));
  await expect(reader.read('blob:notification', catalogue)).resolves.toBeUndefined();
  reader.close();
});

test('reports worker initialization failures, retries, and skips work when closed before a read starts', async () => {
  const reader = new TechNotificationReader();
  initialize.mockImplementationOnce(async (_lang, _oem, options) => {
    options?.errorHandler?.(new Error('Worker failed'));
    return worker as unknown as Awaited<ReturnType<typeof createWorker>>;
  });
  await expect(reader.read('blob:notification', catalogue)).rejects.toThrow('could not start');
  worker.recognize.mockResolvedValue(announce('Wardens', 'Cremari Mortar'));
  await expect(reader.read('blob:notification', catalogue)).resolves.toMatchObject({ names: ['Cremari Mortar'] });
  expect(initialize).toHaveBeenCalledTimes(2);
  reader.close();
  await expect(reader.read('blob:notification', catalogue)).resolves.toBeUndefined();
  await expect(reader.read('blob:missing', catalogue)).rejects.toThrow('Unreadable image fixture');
  expect(worker.recognize).toHaveBeenCalledTimes(1);
});

test('terminates a worker that finishes loading after the basket closes', async () => {
  const reader = new TechNotificationReader();
  let resolve!: (value: Awaited<ReturnType<typeof createWorker>>) => void;
  initialize.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
  const pending = reader.read('blob:notification', catalogue);
  await Promise.resolve();
  reader.close();
  resolve(worker as unknown as Awaited<ReturnType<typeof createWorker>>);
  await expect(pending).resolves.toBeUndefined();
  expect(worker.terminate).toHaveBeenCalledTimes(1);
  expect(worker.recognize).not.toHaveBeenCalled();
});
