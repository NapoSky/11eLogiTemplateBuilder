import { store } from '../store';

const html = (value: string): string => value.replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]!));

/** Editing state only; it is deliberately absent from saved templates. */
export class TemplateProperties {
  private sectionId = '';
  private iconId = '';
  private inToolbar = false;
  private events: AbortController | null = null;
  private unsubscribe: (() => void) | null = null;

  mount(): void {
    this.destroy();
    this.events = new AbortController();
    // The existing options button is also keyboard accessible. In toolbar mode,
    // route that action to the same selection instead of opening a second editor.
    window.addEventListener('open-icon-context-menu', ((event: CustomEvent<{ sectionId: string; iconInstanceId: string }>) => {
      if (!this.inToolbar || store.viewMode !== 'template') return;
      event.stopImmediatePropagation();
      this.sectionId = event.detail.sectionId;
      this.iconId = event.detail.iconInstanceId;
      window.dispatchEvent(new Event('close-icon-context-menu'));
      this.refresh();
    }) as EventListener, { capture: true, signal: this.events.signal });
    document.addEventListener('click', event => {
      if (store.viewMode !== 'template') return;
      const target = event.target as HTMLElement;
      const icon = target.closest<HTMLElement>('#main-view .section-icon');
      if (icon) {
        this.sectionId = icon.dataset.sectionId ?? '';
        this.iconId = icon.dataset.iconInstanceId ?? '';
        this.refresh();
        if (this.inToolbar) window.dispatchEvent(new Event('close-icon-context-menu'));
        else if (!target.closest('.icon-options-btn')) {
          // Open after the document's outside-click handler has closed the old menu.
          const { left, bottom } = icon.getBoundingClientRect();
          window.setTimeout(() => {
            if (store.viewMode === 'template' && !this.inToolbar) window.dispatchEvent(new CustomEvent('open-icon-context-menu', {
              detail: { x: left, y: bottom + 4, sectionId: this.sectionId, iconInstanceId: this.iconId },
            }));
          }, 0);
        }
      } else if (target.closest('#main-view') && !target.closest('.section-controls')) {
        this.sectionId = this.iconId = '';
        this.refresh();
      }
    }, { signal: this.events.signal });
    document.addEventListener('keydown', event => {
      if (event.key === 'Escape') {
        this.sectionId = this.iconId = '';
        window.dispatchEvent(new Event('close-icon-context-menu'));
        this.refresh();
      }
    }, { signal: this.events.signal });
    this.unsubscribe = store.subscribe(() => this.refresh());
  }

  destroy(): void {
    this.events?.abort();
    this.unsubscribe?.();
  }

  refresh(): void {
    if (store.viewMode !== 'template') this.sectionId = this.iconId = '';
    const section = store.sections.find(section => section.id === this.sectionId);
    const icon = section?.icons.find(icon => icon.id === this.iconId);
    if (!icon) this.sectionId = this.iconId = '';
    queueMicrotask(() => document.querySelectorAll<HTMLElement>('#main-view .section-icon').forEach(element => {
      element.classList.toggle('template-icon-selected', this.inToolbar && element.dataset.iconInstanceId === this.iconId);
    }));
    const host = document.getElementById('template-properties');
    const toggle = document.getElementById('template-property-mode') as HTMLInputElement | null;
    if (!host || !toggle) return;
    toggle.checked = this.inToolbar;
    toggle.onchange = () => {
      this.inToolbar = toggle.checked;
      window.dispatchEvent(new Event('close-icon-context-menu'));
      this.refresh();
    };
    host.hidden = !this.inToolbar;
    if (!this.inToolbar) { host.innerHTML = ''; return; }
    if (!icon) { host.innerHTML = '<span class="property-hint">Select an icon to edit its properties</span>'; return; }
    const name = store.icons.find(entry => entry.filename === icon.filename)?.displayName ?? icon.filename;
    host.innerHTML = `
      <span class="property-name" title="${html(name)}">${html(name)}</span>
      <label class="property-quantity">Qty <input id="selected-icon-quantity" aria-label="Selected icon quantity" type="number" min="-1" max="999" value="${icon.quantity ?? 1}"></label>
      <select id="selected-icon-subtype" aria-label="Selected icon subtype"><option value="">No subtype</option>${store.subtypes.map(subtype => `<option value="${html(subtype.path)}" ${icon.subtype === subtype.path ? 'selected' : ''}>${html(subtype.displayName)}</option>`).join('')}</select>
      <button data-property-quantity="0" aria-pressed="${icon.quantity === 0}" title="Not required">? <span>Not required</span></button>
      <button data-property-quantity="-1" aria-pressed="${icon.quantity === -1}" title="On demand">★ <span>On demand</span></button>`;
    host.querySelector<HTMLInputElement>('#selected-icon-quantity')!.onchange = event => {
      const raw = (event.target as HTMLInputElement).value;
      const value = Number(raw);
      if (raw.trim() && Number.isInteger(value) && value >= -1 && value <= 999) store.setIconQuantity(this.sectionId, this.iconId, value);
      else this.refresh();
    };
    host.querySelector<HTMLSelectElement>('#selected-icon-subtype')!.onchange = event => {
      store.setIconSubtype(this.sectionId, this.iconId, (event.target as HTMLSelectElement).value || undefined);
    };
    host.querySelectorAll<HTMLButtonElement>('[data-property-quantity]').forEach(button => {
      button.onclick = () => store.setIconQuantity(this.sectionId, this.iconId, Number(button.dataset.propertyQuantity));
    });
  }
}
