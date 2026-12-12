import { store } from '../store';
import { getBaseUrl } from '../config';
import { showToast } from '../services/toast';
import { confirmDialog } from '../services/confirmDialog';
import { attachModalMovement } from '../services/modalMovement';
import { openWorkDialog, workWindowIcon } from '../services/workWindow';

const OPEN_EVENT = 'open-template-load-modal';

export class TemplateLoadModal {
  private container: HTMLElement | null = null;
  private isOpen = false;
  private keydownHandler: ((e: KeyboardEvent) => void) | null = null;
  private closeDialog: (() => void) | null = null;
  private generation = 0;

  mount(container: HTMLElement): void {
    this.container = container;
    window.addEventListener(OPEN_EVENT, () => this.open());
  }

  private open(): void {
    if (!this.container?.isConnected) return;
    if (this.isOpen) { this.container.querySelector<HTMLElement>('[data-modal-move]')?.focus(); return; }
    this.isOpen = true;
    this.generation++;
    this.render();
    const dialog = this.container.querySelector<HTMLDialogElement>('dialog')!;
    const movement = attachModalMovement(dialog);
    this.closeDialog = openWorkDialog(dialog, () => { movement.destroy(); this.cleanup(); });
    movement.refresh();
    this.keydownHandler = (e: KeyboardEvent): void => {
      if (e.key === 'Escape' && this.isOpen) this.close();
    };
    window.addEventListener('keydown', this.keydownHandler);
  }

  private close(): void {
    this.closeDialog?.();
  }

  private cleanup(): void {
    if (!this.container) return;
    this.closeDialog = null;
    this.isOpen = false;
    this.generation++;
    this.container.innerHTML = '';
    if (this.keydownHandler) {
      window.removeEventListener('keydown', this.keydownHandler);
      this.keydownHandler = null;
    }
  }

  private loadFile(file: File): void {
    const generation = this.generation;
    const reader = new FileReader();
    reader.onload = () => {
      if (!this.isOpen || generation !== this.generation) return;
      const success = store.importJSON(reader.result as string);
      if (success) {
        this.close();
      } else {
        this.showError(`"${file.name}" is not a valid template file.`);
        showToast(`"${file.name}" is not a valid template file.`, { type: 'error' });
      }
    };
    reader.readAsText(file);
  }

  /** Asks for confirmation before replacing the current template, unless the canvas is already empty. */
  private confirmOverwrite(): Promise<boolean> {
    if (store.sections.length === 0) return Promise.resolve(true);
    return confirmDialog('Loading a template will replace your current sections. Continue?', { variant: 'danger' });
  }

  private showError(message: string): void {
    const error = this.container?.querySelector<HTMLElement>('#tpl-load-error');
    if (error) { error.hidden = false; error.textContent = message; }
  }

  private render(): void {
    if (!this.container) return;
    this.container.innerHTML = `
      <div id="tpl-load-modal-backdrop" class="work-dialog-host">
        <dialog id="tpl-load-content" class="work-dialog template-load-dialog" aria-labelledby="tpl-load-title" aria-modal="true">
          <header class="work-titlebar modal-titlebar" data-modal-move tabindex="0">
            ${workWindowIcon('clipboard')}<div><h2 id="tpl-load-title">Load template</h2><p>Choose an official reference or a saved template</p></div>
            <button type="button" id="tpl-load-close" aria-label="Close template import">×</button>
          </header>
          <div class="work-scope import-dialog-help">Loading a template replaces the current sections. Your other workspaces keep their data.</div>
          <div class="work-list">
            <div class="template-load-choices">
              <button type="button" id="tpl-load-reference" class="template-load-choice">
                <svg aria-hidden="true" class="template-source-icon text-blue-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6H8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/></svg>
                <strong>11e Brigade Reference Template</strong><span>Warden</span>
              </button>
              <button type="button" id="tpl-load-reference-colonial" class="template-load-choice">
                <svg aria-hidden="true" class="template-source-icon text-green-400" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M3 21v-4m0 0V5a2 2 0 012-2h6.5l1 1H21l-3 6 3 6H8.5l-1-1H5a2 2 0 00-2 2zm9-13.5V9"/></svg>
                <strong>11e Brigade Reference Template</strong><span>Colonial</span>
              </button>
              <section id="tpl-load-dropzone" class="template-load-choice template-load-custom" aria-labelledby="tpl-load-custom-title">
                <svg aria-hidden="true" class="template-source-icon" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12"/></svg>
                <strong id="tpl-load-custom-title">Custom file</strong><span>Drop a JSON template here or</span>
                <button type="button" id="tpl-load-browse" class="import-secondary">Browse file</button>
                <input type="file" accept=".json" id="tpl-load-file-input" class="hidden" />
              </section>
            </div>
            <p id="tpl-load-error" role="alert" class="import-dialog-error" hidden></p>
          </div>
          <footer class="work-footer import-dialog-footer"><button type="button" id="tpl-load-cancel">Cancel</button></footer>
        </dialog>
      </div>`;
    this.attachEvents();
  }

  private attachEvents(): void {
    if (!this.container) return;

    // Close button
    this.container.querySelector('#tpl-load-close')?.addEventListener('click', () => this.close());
    this.container.querySelector('#tpl-load-cancel')?.addEventListener('click', () => this.close());
    this.container.querySelector('#tpl-load-browse')?.addEventListener('click', () => this.container?.querySelector<HTMLInputElement>('#tpl-load-file-input')?.click());

    // Backdrop click
    this.container.querySelector('#tpl-load-modal-backdrop')?.addEventListener('click', (e) => {
      if (e.target === this.container!.querySelector('#tpl-load-modal-backdrop')) this.close();
    });

    // Reference template (Warden)
    this.container.querySelector('#tpl-load-reference')?.addEventListener('click', async () => {
      const generation = this.generation;
      if (!(await this.confirmOverwrite())) return;
      if (!this.isOpen || generation !== this.generation) return;
      try {
        const baseUrl = getBaseUrl();
        const res = await fetch(`${baseUrl}referenceTemplate.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!this.isOpen || generation !== this.generation) return;
        if (!store.importJSON(text)) throw new Error('invalid template content');
        this.close();
      } catch (e) {
        if (!this.isOpen || generation !== this.generation) return;
        console.error('TemplateLoadModal: failed to load reference template', e);
        this.showError('Failed to load the reference template.');
        showToast('Failed to load the reference template.', { type: 'error' });
      }
    });

    // Reference template (Colonial)
    this.container.querySelector('#tpl-load-reference-colonial')?.addEventListener('click', async () => {
      const generation = this.generation;
      if (!(await this.confirmOverwrite())) return;
      if (!this.isOpen || generation !== this.generation) return;
      try {
        const baseUrl = getBaseUrl();
        const res = await fetch(`${baseUrl}referenceTemplateColonial.json`);
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const text = await res.text();
        if (!this.isOpen || generation !== this.generation) return;
        if (!store.importJSON(text)) throw new Error('invalid template content');
        this.close();
      } catch (e) {
        if (!this.isOpen || generation !== this.generation) return;
        console.error('TemplateLoadModal: failed to load Colonial reference template', e);
        this.showError('Failed to load the Colonial reference template.');
        showToast('Failed to load the Colonial reference template.', { type: 'error' });
      }
    });

    // File input
    this.container.querySelector('#tpl-load-file-input')?.addEventListener('change', async (e) => {
      const file = (e.target as HTMLInputElement).files?.[0];
      if (!file) return;
      (e.target as HTMLInputElement).value = '';
      if (!(await this.confirmOverwrite())) return;
      this.loadFile(file);
    });

    // Drag & drop on dropzone
    const dropzone = this.container.querySelector('#tpl-load-dropzone') as HTMLElement | null;
    dropzone?.addEventListener('dragover', (e) => {
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
      dropzone.classList.add('border-blue-400', 'bg-gray-700');
    });
    dropzone?.addEventListener('dragleave', () => {
      dropzone.classList.remove('border-blue-400', 'bg-gray-700');
    });
    dropzone?.addEventListener('drop', async (e) => {
      e.preventDefault();
      dropzone.classList.remove('border-blue-400', 'bg-gray-700');
      const file = e.dataTransfer?.files[0];
      if (file && (await this.confirmOverwrite())) this.loadFile(file);
    });
  }
}
