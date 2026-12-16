import { createWorker, OEM, PSM, type Worker } from 'tesseract.js';
import workerPath from 'tesseract.js/dist/worker.min.js?url';
import corePath from 'tesseract.js-core/tesseract-core-lstm.wasm.js?url';
import languagePath from '@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz?url';
import { parseTechNotification, type TechNotification } from './techNotification';

function prepareNotification(image: HTMLImageElement): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  const scale = Math.min(3, 1800 / Math.max(image.naturalWidth, image.naturalHeight));
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) throw new Error('Image analysis is unavailable in this browser.');
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  for (let i = 0; i < pixels.data.length; i += 4) {
    // Both orange and white text have a strong red channel against the dark notification background.
    const level = pixels.data[i + 3] >= 128 ? 255 - Math.max(0, Math.min(255, (pixels.data[i] - 75) * 2)) : 255;
    pixels.data[i] = pixels.data[i + 1] = pixels.data[i + 2] = level;
    pixels.data[i + 3] = 255;
  }
  context.putImageData(pixels, 0, 0);
  return canvas;
}

function loadWorker(): Promise<Worker> {
  return new Promise((resolve, reject) => {
    void createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: new URL(workerPath, location.href).href,
      corePath: new URL(corePath, location.href).href,
      langPath: new URL('.', new URL(languagePath, location.href)).href,
      workerBlobURL: false,
      cacheMethod: 'none',
      errorHandler: () => reject(new Error('The unlock notification reader could not start.')),
    }).then(resolve, reject);
  });
}

export class TechNotificationReader {
  private worker?: Promise<Worker>;
  private closed = false;

  async read(url: string, catalogue: readonly string[]): Promise<TechNotification | undefined> {
    const image = new Image();
    image.src = url;
    await image.decode();
    if (this.closed) return undefined;
    this.worker ??= loadWorker().catch(error => {
      this.worker = undefined;
      throw error;
    });
    const worker = await this.worker;
    if (this.closed) return undefined;
    await worker.setParameters({ tessedit_pageseg_mode: PSM.SINGLE_BLOCK });
    const { data } = await worker.recognize(image);
    const notification = parseTechNotification(data.text, catalogue);
    if (notification?.names.length && !notification.unmatched) return notification;
    if (this.closed) return undefined;
    const adjusted = await worker.recognize(prepareNotification(image));
    const alternative = parseTechNotification(adjusted.data.text, catalogue);
    if (!notification || (alternative?.faction === notification.faction && alternative.names.length > notification.names.length)) {
      return alternative ?? notification;
    }
    return notification;
  }

  close(): void {
    this.closed = true;
    void this.worker?.then(worker => worker.terminate()).catch(() => undefined);
  }
}
