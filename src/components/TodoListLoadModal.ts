import { store } from '../store';
import { parseTodoList } from '../services/todoListParser';
import { confirmDialog } from '../services/confirmDialog';
import { attachModalMovement } from '../services/modalMovement';
import { openWorkDialog, workWindowIcon } from '../services/workWindow';

const OPEN_EVENT = 'open-tl-load-modal';

export class TodoListLoadModal {
  private container: HTMLElement | null = null;
  private isOpen = false;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private closeDialog: (() => void) | null = null;

  mount(container: HTMLElement): void {
    this.container = container;

    window.addEventListener(OPEN_EVENT, () => this.open());
  }

  private open(): void {
    if (!this.container?.isConnected) return;
    if (store.productionWorkspace === 'run') return;
    if (this.isOpen) { this.container.querySelector<HTMLTextAreaElement>('#tl-load-input')?.focus(); return; }
    this.isOpen = true;
    this.render('');
    this.attachEvents();
    const dialog = this.container.querySelector<HTMLDialogElement>('dialog')!;
    const movement = attachModalMovement(dialog);
    this.closeDialog = openWorkDialog(dialog, () => { movement.destroy(); this.cleanup(); });
    movement.refresh();
    this.keydownHandler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    };
    window.addEventListener('keydown', this.keydownHandler);
    this.container.querySelector<HTMLTextAreaElement>('#tl-load-input')?.focus();
  }

  private close(): void {
    this.closeDialog?.();
  }

  private cleanup(): void {
    if (!this.container) return;
    this.closeDialog = null;
    this.isOpen = false;
    this.container.innerHTML = '';
    if (this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }
  }

  private render(warningsHtml: string): void {
    if (!this.container) return;

    this.container.innerHTML = `
      <div id="tl-load-backdrop" class="work-dialog-host">
        <dialog id="tl-load-content" class="work-dialog todolist-load-dialog" aria-labelledby="tl-load-title" aria-modal="true">
          <header class="work-titlebar modal-titlebar" data-modal-move tabindex="0">
            ${workWindowIcon('clipboard')}<div><h2 id="tl-load-title">Import todolist</h2><p>Load a Discord todolist into MPF Todolist</p></div>
            <button type="button" id="tl-load-close" aria-label="Close todolist import">×</button>
          </header>
          <div class="work-scope import-dialog-help">Paste a todolist export (<code>.txt</code>) or text copied from a Discord embed. Category headings and letter markers identify tasks; other text is kept as notes. Crossed-out embed tasks are imported as active orders. Costs are recalculated from the production catalogue. Factory and partial MPF orders keep their quantities. The current faction filter is preserved.</div>
          <div class="work-list todolist-load-body">
            <label for="tl-load-input">Discord todolist</label>
            <textarea id="tl-load-input" class="import-textarea" placeholder="__**TODOLIST 02/03**__&#10;&#10;__Small arms__&#10;🇦・Argenti r.II Rifle – 100 Bmats (x2)"></textarea>
            <div id="tl-load-warnings" role="alert" class="import-dialog-error">${warningsHtml}</div>
          </div>
          <footer class="work-footer import-dialog-footer">
            <button type="button" id="tl-load-cancel">Cancel</button>
            <button type="button" id="tl-load-submit" class="work-primary">Import</button>
          </footer>
        </dialog>
      </div>`;

  }

  private attachEvents(): void {
    if (!this.container) return;

    this.container.querySelector('#tl-load-close')?.addEventListener('click', () => this.close());
    this.container.querySelector('#tl-load-cancel')?.addEventListener('click', () => this.close());

    this.container.querySelector('#tl-load-backdrop')?.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).id === 'tl-load-backdrop') this.close();
    });

    this.container.querySelector('#tl-load-submit')?.addEventListener('click', () => this.handleSubmit());
    this.container.querySelector('#tl-load-input')?.addEventListener('input', () => {
      this.container?.querySelector('#tl-load-warnings')?.replaceChildren();
    });
  }

  private async handleSubmit(): Promise<void> {
    if (!this.container) return;
    const ta = this.container.querySelector('#tl-load-input') as HTMLTextAreaElement | null;
    const raw = ta?.value ?? '';
    if (!raw.trim()) {
      this.showWarnings(['The field is empty.']);
      return;
    }

    const hasExisting = store.todolist.items.length > 0 || store.todolist.textBlocks.length > 0;
    if (hasExisting) {
      const previous = store.todolist;
      if (!await confirmDialog('Replace the current todolist?', { title: 'Import todolist', confirmLabel: 'Replace todolist', variant: 'danger' }) || !this.isOpen || store.todolist !== previous) return;
    }

    const { result, warnings } = parseTodoList(raw, store.mpfData, store.factoryTodoData);

    if (result.items.length === 0 && result.textBlocks.length === 0) {
      this.showWarnings(['No item or text block recognized. Check the format.', ...warnings]);
      return;
    }

    store.replaceTodoList(result);

    if (warnings.length > 0) {
      this.showWarnings([
        `Import completed with ${warnings.length} warning(s):`,
        ...warnings,
      ]);
      // Leave modal open so the user sees warnings; they can close manually.
    } else {
      this.close();
    }
  }

  private showWarnings(lines: string[]): void {
    if (!this.container) return;
    const box = this.container.querySelector('#tl-load-warnings');
    if (!box) return;
    box.innerHTML = lines.map(l => `<div>${escapeHtml(l)}</div>`).join('');
  }
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
