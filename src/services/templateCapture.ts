import { bustBackgroundImageCache, inlineCrossOriginBackgrounds, neutralizeTaintingFilters } from './html2canvasBgFix';

/** Reuse loaded CSS instead of depending on a second stylesheet request in the capture iframe. */
function snapshotStylesheets(document: Document): (clone: Document) => void {
  const stylesheets = new Map<string, string>();
  for (const sheet of document.styleSheets) {
    if (!sheet.href || sheet.disabled) continue;
    try {
      stylesheets.set(sheet.href, Array.from(sheet.cssRules, rule => rule.cssText).join('\n'));
    } catch {
      // Cross-origin sheets (e.g. Google Fonts) may not expose their rules.
      // Leave their links intact; the application's own CSS is same-origin.
    }
  }

  return clone => {
    clone.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]').forEach(link => {
      const css = stylesheets.get(link.href);
      if (css === undefined || link.disabled) return;
      const style = clone.createElement('style');
      style.textContent = css;
      style.media = link.media;
      if (link.nonce) style.nonce = link.nonce;
      link.replaceWith(style);
    });
  };
}

/** Shared 1920x1080 rendering for PNG downloads and the live preview. */
export async function captureTemplate(source: HTMLElement, scale: number): Promise<HTMLCanvasElement> {
  const restoreStylesheets = snapshotStylesheets(source.ownerDocument);
  const clone = source.cloneNode(true) as HTMLElement;
  clone.style.position = 'absolute';
  clone.style.left = '-9999px';
  // Remove the editor's fit-to-screen transform; capture in logical pixels.
  clone.style.transform = 'none';
  clone.style.transformOrigin = '';
  source.ownerDocument.body.appendChild(clone);

  try {
    clone.querySelectorAll<HTMLElement>('.section-controls').forEach(el => {
      el.style.display = 'none';
    });

    await inlineCrossOriginBackgrounds(clone);
    neutralizeTaintingFilters(clone);
    bustBackgroundImageCache(clone);

    const { default: html2canvas } = await import('html2canvas-pro');
    // The default 100-entry LRU image cache can evict icons in large templates.
    const maxCacheSize = Math.max(
      clone.querySelectorAll('img').length +
        clone.querySelectorAll('[style*="background-image"]').length + 50,
      256
    );
    return await html2canvas(clone, {
      backgroundColor: null,
      useCORS: true,
      scale,
      width: 1920,
      height: 1080,
      windowWidth: 1920,
      windowHeight: 1080,
      maxCacheSize,
      logging: false,
      onclone: restoreStylesheets,
    });
  } finally {
    clone.remove();
  }
}
