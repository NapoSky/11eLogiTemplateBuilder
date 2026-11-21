import html2canvas from 'html2canvas-pro';
import { captureTemplate } from '../services/templateCapture';

jest.mock('html2canvas-pro', () => ({ __esModule: true, default: jest.fn() }));

const render = jest.mocked(html2canvas);

describe('template capture stylesheet loading', () => {
  let source: HTMLElement;
  let loadedStyles: HTMLStyleElement;

  beforeEach(() => {
    loadedStyles = document.createElement('style');
    loadedStyles.textContent = '.section { position: absolute; } .section-title { color: white; }';
    document.head.appendChild(loadedStyles);
    // Model an already loaded production <link> without network access in jsdom.
    Object.defineProperty(loadedStyles.sheet, 'href', { value: 'http://localhost/assets/app.css' });

    source = document.createElement('div');
    source.id = 'template-canvas';
    source.style.width = '1920px';
    source.style.height = '1080px';
    source.style.transform = 'scale(0.75)';
    source.innerHTML = '<div class="section" style="left: 1100px; top: 800px"><span class="section-title">Medical</span><div class="section-controls">Edit</div></div>';
    document.body.appendChild(source);
    render.mockResolvedValue(document.createElement('canvas'));
  });

  afterEach(() => {
    source.remove();
    loadedStyles.remove();
    render.mockReset();
    jest.restoreAllMocks();
  });

  test.each([1, 0.5])('restores CSS even when the capture stylesheet failed to load (scale %s)', async scale => {
    render.mockImplementation(async (clone, options) => {
      expect((clone as HTMLElement).style.transform).toBe('none');
      expect((clone as HTMLElement).querySelector<HTMLElement>('.section-controls')!.style.display).toBe('none');
      expect(options).toMatchObject({ scale, width: 1920, height: 1080 });

      const captureDocument = document.implementation.createHTMLDocument();
      captureDocument.head.innerHTML = '<link rel="stylesheet" href="http://localhost/assets/app.css" media="screen"><style>.later { color: red; }</style>';
      const failedLink = captureDocument.querySelector('link') as HTMLLinkElement;
      expect(failedLink.sheet).toBeNull();
      await options!.onclone!(captureDocument, clone as HTMLElement);

      expect(captureDocument.querySelector('link')).toBeNull();
      const restored = captureDocument.head.firstElementChild as HTMLStyleElement;
      expect(restored.tagName).toBe('STYLE');
      expect(restored.media).toBe('screen');
      expect(restored.textContent).toContain('.section {position: absolute;}');
      expect(restored.textContent).toContain('color: white');
      expect(captureDocument.head.lastElementChild!.textContent).toContain('.later');
      return document.createElement('canvas');
    });

    await captureTemplate(source, scale);

    expect(document.querySelectorAll('#template-canvas')).toHaveLength(1);
    expect(source.style.transform).toBe('scale(0.75)');
    expect(source.querySelector<HTMLElement>('.section-controls')!.style.display).toBe('');
    expect(source.querySelector<HTMLElement>('.section')!.style.left).toBe('1100px');
    expect(loadedStyles.sheet!.cssRules).toHaveLength(2);
  });

  test('leaves unreadable cross-origin stylesheets intact', async () => {
    // jsdom's style resolver reads cssRules too; real browsers can compute
    // styles from a cross-origin sheet without exposing its rules to script.
    jest.spyOn(window, 'getComputedStyle').mockReturnValue({ filter: 'none' } as CSSStyleDeclaration);
    Object.defineProperty(loadedStyles.sheet, 'cssRules', {
      get() { throw new DOMException('Cross-origin stylesheet', 'SecurityError'); },
    });
    render.mockImplementation(async (clone, options) => {
      const captureDocument = document.implementation.createHTMLDocument();
      captureDocument.head.innerHTML = '<link rel="stylesheet" href="http://localhost/assets/app.css">';
      await options!.onclone!(captureDocument, clone as HTMLElement);
      expect(captureDocument.querySelector('link')).not.toBeNull();
      return document.createElement('canvas');
    });

    await expect(captureTemplate(source, 1)).resolves.toBeInstanceOf(HTMLCanvasElement);
  });

  test('removes the temporary clone when rendering fails', async () => {
    render.mockRejectedValue(new Error('Capture failed'));

    await expect(captureTemplate(source, 1)).rejects.toThrow('Capture failed');
    expect(document.querySelectorAll('#template-canvas')).toHaveLength(1);
    expect(source.isConnected).toBe(true);
  });
});
