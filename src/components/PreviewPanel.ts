import { store } from '../store';
import { captureTemplate } from '../services/templateCapture';
import { attachModalMovement } from '../services/modalMovement';

/** A modeless preview: opening it never changes the editor's available space. */
export class PreviewPanel {
  private container: HTMLElement | null = null;
  private isOpen = false;
  private expanded = false;
  private collapsed = false;
  private restorePosition: { left: number; top: number } | null = null;
  private unsubscribe: (() => void) | null = null;
  private movement: ReturnType<typeof attachModalMovement> | null = null;
  private debounceTimer: number | null = null;
  private revision = 0;
  private rendering = false;
  private pendingRender = false;
  private onToggle = () => { if (store.viewMode === 'template') this.open(); };

  mount(container: HTMLElement): void {
    this.container = container;
    container.style.height = '0';
    this.render();
    window.addEventListener('toggle-template-preview', this.onToggle);

    let sections = store.sections;
    let background = store.background;
    let iconScale = store.iconScale;
    this.unsubscribe = store.subscribe(() => {
      if (store.viewMode !== 'template' && this.isOpen) this.close(false);
      if (this.isOpen && (store.sections !== sections || store.background !== background || store.iconScale !== iconScale)) this.updatePreview();
      sections = store.sections;
      background = store.background;
      iconScale = store.iconScale;
    });
  }

  private render(): void {
    if (!this.container) return;
    this.container.innerHTML = `
      <div id="preview-panel" hidden role="dialog" aria-modal="false" aria-labelledby="preview-title" tabindex="-1">
        <header class="preview-header" data-modal-move tabindex="0" aria-describedby="preview-move-help">
          <h2 id="preview-title"><span id="preview-title-text">PNG preview</span><button id="preview-restore" type="button" hidden aria-label="Restore PNG preview">PNG preview</button></h2>
          <div class="preview-actions">
            <button id="preview-collapse" type="button" aria-label="Collapse PNG preview" title="Collapse preview" aria-expanded="true" aria-controls="preview-content">
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path id="preview-collapse-icon" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" d="M5 12h14"/></svg>
            </button>
            <button id="preview-expand" type="button" aria-label="Enlarge PNG preview" title="Enlarge preview" aria-pressed="false">
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" d="M8 3H3v5m13-5h5v5M3 16v5h5m13-5v5h-5"/></svg>
            </button>
            <span id="preview-move-help" class="sr-only">Drag the title bar or use arrow keys to move. Hold Shift for larger steps. Press Home to center.</span>
            <button id="preview-toggle" type="button" aria-label="Close PNG preview" title="Close preview (Esc)">
              <svg width="18" height="18" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true"><path stroke-width="2" stroke-linecap="round" d="M6 6l12 12M6 18L18 6"/></svg>
            </button>
          </div>
        </header>
        <div id="preview-content">
          <div class="preview-image"><canvas id="preview-canvas" hidden role="img" aria-label="Rendered PNG export"></canvas></div>
          <p id="preview-status" role="status">Preparing preview…</p>
        </div>
      </div>`;
    this.container.querySelector('#preview-toggle')?.addEventListener('click', () => this.close());
    this.container.querySelector('#preview-collapse')?.addEventListener('click', () => this.toggleCollapsed());
    this.container.querySelector('#preview-restore')?.addEventListener('click', () => this.toggleCollapsed());
    const header = this.container.querySelector<HTMLElement>('.preview-header');
    header?.addEventListener('pointerdown', event => {
      if (!this.collapsed || event.button !== 0) return;
      // The docked bar is a restore control, never a drag source for assets behind it.
      event.preventDefault();
      ((event.target as Element).closest<HTMLButtonElement>('button') ?? this.container?.querySelector<HTMLButtonElement>('#preview-restore'))?.focus({ preventScroll: true });
    });
    header?.addEventListener('click', event => {
      if (this.collapsed && !(event.target as Element).closest('button')) this.toggleCollapsed();
    });
    this.container.querySelector('#preview-expand')?.addEventListener('click', () => {
      this.expanded = !this.expanded;
      this.syncSize();
      this.movement?.refresh();
    });
    this.container.querySelector('#preview-panel')?.addEventListener('keydown', event => {
      if ((event as KeyboardEvent).key !== 'Escape') return;
      event.preventDefault();
      event.stopPropagation();
      this.close();
    });
  }

  /** The toolbar always opens the preview at its initial size and position. */
  private open(): void {
    const panel = this.container?.querySelector<HTMLElement>('#preview-panel');
    if (!panel) return;
    this.isOpen = true;
    this.expanded = false;
    this.collapsed = false;
    this.restorePosition = null;
    this.movement?.destroy();
    this.syncSize();
    panel.style.transform = '';
    panel.hidden = false;
    this.movement = attachModalMovement(panel);
    this.movement.refresh();
    document.getElementById('btn-preview-png')?.setAttribute('aria-expanded', 'true');
    panel.focus({ preventScroll: true });
    this.updatePreview();
  }

  private toggleCollapsed(): void {
    const panel = this.container?.querySelector<HTMLElement>('#preview-panel');
    if (!panel) return;
    if (!this.collapsed) {
      const { left, top } = panel.getBoundingClientRect();
      this.restorePosition = { left, top };
      this.movement?.destroy();
      this.movement = null;
      panel.style.transform = '';
      this.collapsed = true;
      this.revision++;
      this.pendingRender = false;
      if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    } else {
      this.collapsed = false;
    }
    this.syncSize();
    if (this.collapsed) this.container?.querySelector<HTMLButtonElement>('#preview-restore')?.focus({ preventScroll: true });
    else {
      this.movement = attachModalMovement(panel);
      if (this.restorePosition) this.movement.placeAt(this.restorePosition.left, this.restorePosition.top);
      else this.movement.refresh();
      this.container?.querySelector<HTMLButtonElement>('#preview-collapse')?.focus({ preventScroll: true });
      this.updatePreview();
    }
  }

  private close(restoreFocus = true): void {
    this.isOpen = false;
    this.revision++;
    this.pendingRender = false;
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
    this.movement?.destroy();
    this.movement = null;
    const panel = this.container?.querySelector<HTMLElement>('#preview-panel');
    if (panel) panel.hidden = true;
    const canvas = this.container?.querySelector<HTMLCanvasElement>('#preview-canvas');
    if (canvas) canvas.hidden = true;
    const trigger = document.getElementById('btn-preview-png');
    trigger?.setAttribute('aria-expanded', 'false');
    if (restoreFocus && store.viewMode === 'template') trigger?.focus({ preventScroll: true });
  }

  private syncSize(): void {
    this.container?.querySelector('#preview-panel')?.classList.toggle('preview-expanded', this.expanded);
    this.container?.querySelector('#preview-panel')?.classList.toggle('preview-collapsed', this.collapsed);
    const header = this.container?.querySelector<HTMLElement>('.preview-header');
    if (header) {
      header.toggleAttribute('data-modal-move', !this.collapsed);
      header.tabIndex = this.collapsed ? -1 : 0;
      if (this.collapsed) {
        header.removeAttribute('aria-disabled');
        header.removeAttribute('aria-describedby');
        header.title = 'Restore PNG preview';
      } else header.setAttribute('aria-describedby', 'preview-move-help');
    }
    const content = this.container?.querySelector<HTMLElement>('#preview-content');
    if (content) content.hidden = this.collapsed;
    const title = this.container?.querySelector<HTMLElement>('#preview-title-text');
    if (title) title.hidden = this.collapsed;
    const restore = this.container?.querySelector<HTMLButtonElement>('#preview-restore');
    if (restore) restore.hidden = !this.collapsed;
    const collapse = this.container?.querySelector('#preview-collapse');
    collapse?.setAttribute('aria-expanded', String(!this.collapsed));
    collapse?.setAttribute('aria-label', this.collapsed ? 'Restore PNG preview' : 'Collapse PNG preview');
    collapse?.setAttribute('title', this.collapsed ? 'Restore preview' : 'Collapse preview');
    this.container?.querySelector('#preview-collapse-icon')?.setAttribute('d', this.collapsed ? 'M6 9l6 6 6-6' : 'M5 12h14');
    const button = this.container?.querySelector('#preview-expand');
    if (button instanceof HTMLElement) button.hidden = this.collapsed;
    button?.setAttribute('aria-pressed', String(this.expanded));
    button?.setAttribute('aria-label', this.expanded ? 'Reduce PNG preview' : 'Enlarge PNG preview');
    button?.setAttribute('title', this.expanded ? 'Reduce preview' : 'Enlarge preview');
  }

  private updatePreview(): void {
    if (!this.isOpen || this.collapsed) return;
    this.revision++;
    this.pendingRender = true;
    const status = this.container?.querySelector('#preview-status');
    if (status) status.textContent = 'Updating preview…';
    if (this.debounceTimer !== null) clearTimeout(this.debounceTimer);
    this.debounceTimer = window.setTimeout(() => {
      this.debounceTimer = null;
      void this.renderPreview();
    }, 300);
  }

  private async renderPreview(): Promise<void> {
    if (!this.isOpen || this.collapsed || this.rendering || !this.pendingRender) return;
    const source = document.getElementById('template-canvas');
    const canvas = this.container?.querySelector<HTMLCanvasElement>('#preview-canvas');
    if (!source || !canvas) return;
    const revision = this.revision;
    this.rendering = true;
    this.pendingRender = false;
    try {
      // Match the actual export's pixel density, even when displayed at a smaller size.
      const result = await captureTemplate(source, 1);
      if (!this.isOpen || this.collapsed || revision !== this.revision) return;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        canvas.width = result.width;
        canvas.height = result.height;
        ctx.drawImage(result, 0, 0);
        canvas.hidden = false;
        const status = this.container?.querySelector('#preview-status');
        if (status) status.textContent = 'Live preview · PNG export: 1920 × 1080';
      }
    } catch (error) {
      if (this.isOpen && !this.collapsed && revision === this.revision) {
        const status = this.container?.querySelector('#preview-status');
        if (status) status.textContent = 'Preview unavailable. Close and reopen to retry.';
        console.error('Preview render failed:', error);
      }
    } finally {
      this.rendering = false;
      // Serialize renders and discard stale images when edits occur during capture.
      if (this.isOpen && !this.collapsed && this.pendingRender && this.debounceTimer === null) void this.renderPreview();
    }
  }

  destroy(): void {
    this.unsubscribe?.();
    window.removeEventListener('toggle-template-preview', this.onToggle);
    this.close(false);
  }
}
