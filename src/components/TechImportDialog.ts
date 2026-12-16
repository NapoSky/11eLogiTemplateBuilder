import { techScreenshotGuide } from './TechHelp';
import { attachModalMovement } from '../services/modalMovement';
import type { TechNotificationReader } from '../services/techNotificationOcr';
import { buildTechIconIndex, clipboardImageFiles, confirmedScreenshotChanges, scanTechImage, screenshotFingerprint, type TechIconReference, type TechScreenshotRow } from '../services/techScreenshot';
import { techFactionLabel, techKey, type TechChange, type TechFaction } from '../services/techTracking';
import { openWorkDialog, workWindowIcon } from '../services/workWindow';

interface Capture { url: string; name: string; hash: string; rows?: TechScreenshotRow[]; notification?: boolean; error?: string; }
interface Options {
  faction: TechFaction;
  names: string[];
  references: TechIconReference[];
  vanillaUrl: string;
  alreadyRecorded: (change: TechChange) => boolean;
  apply: (changes: TechChange[]) => boolean;
}

const allowedImage = /^(image\/(png|jpeg|webp))$/i;
const maxFileSize = 12 * 1024 * 1024;
const maxCaptures = 12;

function element<K extends keyof HTMLElementTagNameMap>(tag: K, text = ''): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.textContent = text;
  return node;
}

export class TechImportDialog {
  private host = document.createElement('div');
  private captures: Capture[] = [];
  private closed = false;
  private pending = 0;
  private analyzing = false;
  private closeDialog: (() => void) | null = null;
  private index?: ReturnType<typeof buildTechIconIndex>;
  private notificationReader?: Promise<TechNotificationReader>;
  private knownNames: Map<string, string>;

  constructor(private options: Options) {
    this.knownNames = new Map(options.names.map(name => [techKey(name), name]));
    this.host.className = 'work-dialog-host';
    this.host.innerHTML = `
      <dialog class="work-dialog tech-import-dialog" aria-labelledby="tech-import-title" data-pause-workspace-history>
        <header class="work-titlebar modal-titlebar" data-modal-move tabindex="0">
          ${workWindowIcon('clipboard')}<div><h2 id="tech-import-title">Load Tech screenshots</h2><p id="tech-import-context"></p></div>
          <button type="button" class="tech-import-close" aria-label="Close import">×</button>
        </header>
        <div class="csv-import-body">
          <section class="work-scope csv-import-source space-y-3" aria-label="Add screenshots">
            <button type="button" class="tech-import-files work-primary">Add files…</button>
            <input id="tech-file-input" type="file" accept="image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp" multiple hidden>
            <label for="tech-import-paste" class="block">Paste a screenshot here with Ctrl+V (⌘V on Mac)</label>
            <textarea id="tech-import-paste" class="tech-input" rows="2" placeholder="Paste an image or drop image files" aria-describedby="tech-import-help"></textarea>
            <p id="tech-import-help" class="text-sm text-gray-400">On Windows, focus the paste area and use Win+V to choose an image from clipboard history.</p>
            ${techScreenshotGuide()}
            <p id="tech-import-message" class="text-sm" role="status"></p>
          </section>
          <div class="csv-import-basket">
            <h3 id="tech-import-basket-title" class="work-section-heading">Import basket</h3>
            <div id="tech-import-list" class="work-list" tabindex="0" role="region" aria-labelledby="tech-import-basket-title"></div>
          </div>
        </div>
        <footer class="work-footer">
          <p id="tech-import-summary" class="flex-1 text-sm" role="status"></p>
          <button id="tech-apply" type="button" class="work-primary">Apply detected unlocks</button>
        </footer>
      </dialog>`;
    this.get('#tech-import-context').textContent = techFactionLabel(options.faction);
    const dialog = this.get<HTMLDialogElement>('dialog');
    const input = this.get<HTMLInputElement>('#tech-file-input');
    const paste = this.get<HTMLTextAreaElement>('#tech-import-paste');
    this.get('.tech-import-close').addEventListener('click', () => this.close());
    this.get('.tech-import-files').addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      const files = Array.from(input.files ?? []);
      input.value = '';
      paste.focus({ preventScroll: true });
      void this.addFiles(files);
    });
    dialog.addEventListener('paste', event => {
      event.preventDefault();
      const files = clipboardImageFiles(event.clipboardData);
      if (files.length) void this.addFiles(files);
      else this.message('The clipboard did not provide an image. Choose a screenshot in Win+V or use Add files.');
    });
    dialog.addEventListener('dragover', event => event.preventDefault());
    dialog.addEventListener('drop', event => {
      event.preventDefault();
      void this.addFiles(Array.from(event.dataTransfer?.files ?? []));
    });
    this.get('#tech-apply').addEventListener('click', () => this.apply());

    document.body.append(this.host);
    const movement = attachModalMovement(dialog);
    this.closeDialog = openWorkDialog(dialog, () => {
      this.closed = true;
      movement.destroy();
      void this.notificationReader?.then(reader => reader.close()).catch(() => undefined);
      this.captures.forEach(capture => URL.revokeObjectURL(capture.url));
      this.host.remove();
    });
    this.renderBasket();
    movement.refresh();
    paste.focus({ preventScroll: true });
  }

  close(): void { this.closeDialog?.(); }

  private get<T extends HTMLElement = HTMLElement>(selector: string): T {
    return this.host.querySelector<T>(selector)!;
  }

  private message(text: string): void { this.get('#tech-import-message').textContent = text; }

  private async addFiles(files: File[]): Promise<void> {
    if (!files.length || this.closed) return;
    this.pending++;
    this.updateActions();
    const counts = { added: 0, rejected: 0, duplicate: 0 };
    try {
      for (const file of files) {
        const supported = allowedImage.test(file.type) || (!file.type && /\.(png|jpe?g|webp)$/i.test(file.name));
        if (!supported || file.size === 0 || file.size > maxFileSize || this.captures.length >= maxCaptures) {
          counts.rejected++;
          continue;
        }
        const url = URL.createObjectURL(file);
        let kept = false;
        try {
          const hash = await screenshotFingerprint(url);
          if (this.closed) return;
          if (this.captures.some(capture => capture.hash === hash)) { counts.duplicate++; continue; }
          if (this.captures.length >= maxCaptures) { counts.rejected++; continue; }
          this.captures.push({ url, name: file.name || 'Pasted screenshot', hash });
          kept = true;
          counts.added++;
        } catch { counts.rejected++; }
        finally { if (!kept) URL.revokeObjectURL(url); }
      }
      if (!this.closed) {
        const messages = [`${counts.added} added`];
        if (counts.duplicate) messages.push(`${counts.duplicate} already in the basket`);
        if (counts.rejected) messages.push(`${counts.rejected} unavailable (PNG, JPEG or WebP, up to 12 MB each, 12 per basket)`);
        this.message(messages.join(' · '));
      }
    } finally {
      this.pending--;
      if (!this.closed) { this.renderBasket(); void this.analyze(); }
    }
  }

  private renderBasket(): void {
    const list = this.get('#tech-import-list');
    const existing = new Map(Array.from(list.querySelectorAll<HTMLElement>('[data-tech-capture]'))
      .map(node => [node.dataset.techCapture, node]));
    for (const capture of this.captures) {
      const previous = existing.get(capture.hash);
      if (previous) { existing.delete(capture.hash); continue; }
      list.append(this.renderCapture(capture));
    }
    existing.forEach(node => node.remove());
    this.updateActions();
  }

  private renderCapture(capture: Capture): HTMLElement {
    const node = element('section');
    node.className = 'tech-capture';
    node.dataset.techCapture = capture.hash;
    const header = element('header');
    const img = element('img');
    img.src = capture.url;
    img.alt = 'Research screenshot';
    const title = element('h4', capture.name);
    const remove = element('button', 'Remove');
    remove.type = 'button';
    remove.setAttribute('aria-label', `Remove ${capture.name}`);
    remove.addEventListener('click', () => {
      const neighbor = node.nextElementSibling ?? node.previousElementSibling;
      URL.revokeObjectURL(capture.url);
      this.captures = this.captures.filter(item => item !== capture);
      this.renderBasket();
      (neighbor?.querySelector<HTMLButtonElement>('button') ?? this.get('#tech-import-list')).focus({ preventScroll: true });
    });
    header.append(img, title, remove);
    const result = element('div');
    result.dataset.techScanResult = '';
    node.append(header, result);
    this.renderScanResult(result, capture);
    return node;
  }

  private renderScanResult(result: HTMLElement, capture: Capture): void {
    if (capture.error) {
      result.replaceChildren(element('p', capture.error));
      return;
    }
    if (!capture.rows) return;
    if (!capture.rows.length) {
      result.replaceChildren(element('p', 'No research rows or unlock notification found. Include the Research rows and their status icons or capture the full unlock notification.'));
      return;
    }
    const completeRows = capture.rows.filter(row => row.state === 'complete');
    const candidates = this.changesFor(completeRows);
    const inProgress = capture.rows.filter(row => row.state === 'in-progress').length;
    const locked = capture.rows.filter(row => row.state === 'locked').length;
    const unverified = capture.rows.length - completeRows.length - inProgress - locked;
    const unrecognized = completeRows.flatMap(row => row.cells).filter(cell => !cell.suggestion).length;
    const kind = capture.notification ? 'Unlock notification' : `${completeRows.length} completed ${completeRows.length === 1 ? 'row' : 'rows'}`;
    const summary = element('p', `${kind} · ${candidates.filter(change => !this.options.alreadyRecorded(change)).length} new unlocks`);
    const unmatchedLabel = capture.notification ? (unrecognized === 1 ? 'notification entry' : 'notification entries')
      : (unrecognized === 1 ? 'research icon' : 'research icons');
    const detail = element('p', [
      inProgress ? `${inProgress} in progress` : '', locked ? `${locked} locked` : '', unverified ? `${unverified} unverified` : '',
      unrecognized ? `${unrecognized} ${unmatchedLabel} could not be matched` : '',
    ].filter(Boolean).join(' · '));
    detail.className = 'tech-note';
    const names = element('details');
    names.append(element('summary', 'Detected unlocks'), element('p', candidates.map(change => change.name).join(' · ') || 'No reliable matches.'));
    result.replaceChildren(summary, detail, names);
  }

  private async analyze(): Promise<void> {
    if (this.analyzing || this.pending || !this.captures.some(capture => !capture.rows && !capture.error)) return;
    this.analyzing = true;
    this.updateActions();
    this.message('Analyzing screenshots…');
    try {
      this.index ??= buildTechIconIndex(this.options.references, this.options.vanillaUrl).catch(() => []);
      const references = await this.index;
      for (const capture of this.captures) {
        if (this.closed) return;
        if (capture.rows || capture.error) continue;
        try {
          capture.rows = await scanTechImage(capture.url, references);
          if (!capture.rows.length && !this.closed) {
            this.message('Reading unlock notification…');
            this.notificationReader ??= import('../services/techNotificationOcr').then(({ TechNotificationReader }) => new TechNotificationReader());
            const reader = await this.notificationReader;
            if (this.closed) return;
            const notification = await reader.read(capture.url, this.options.names);
            if (notification && notification.faction !== this.options.faction) {
              capture.rows = undefined;
              capture.error = `This notification is for the ${techFactionLabel(notification.faction)} faction. Select that faction in Tech to import it.`;
            } else if (notification) {
              capture.notification = true;
              capture.rows = [{ state: 'complete', cells: [
                ...notification.names.map(suggestion => ({ suggestion })),
                ...Array.from({ length: notification.unmatched }, () => ({ suggestion: '' })),
              ] }];
            }
          }
        }
        catch (error) { capture.error = error instanceof Error ? error.message : 'This screenshot could not be analyzed.'; }
        const panel = Array.from(this.host.querySelectorAll<HTMLElement>('[data-tech-capture]'))
          .find(node => node.dataset.techCapture === capture.hash);
        const result = panel?.querySelector<HTMLElement>('[data-tech-scan-result]');
        if (result) this.renderScanResult(result, capture);
      }
      if (!this.closed) this.message('Only recognized items from completed rows and unlock notifications are included.');
    } finally {
      this.analyzing = false;
      if (!this.closed) { this.updateActions(); void this.analyze(); }
    }
  }

  private changesFor(rows: readonly TechScreenshotRow[]): TechChange[] {
    return confirmedScreenshotChanges(rows.filter(row => row.state === 'complete').map(row => ({
      status: 'unlocked',
      names: row.cells.map(cell => cell.suggestion),
    })), this.knownNames);
  }

  private reviewedChanges(): TechChange[] {
    return this.changesFor(this.captures.flatMap(capture => capture.rows ?? []))
      .filter(change => !this.options.alreadyRecorded(change));
  }

  private updateActions(): void {
    const changes = this.reviewedChanges();
    const apply = this.get<HTMLButtonElement>('#tech-apply');
    apply.disabled = !!this.pending || this.analyzing || changes.length === 0;
    apply.textContent = changes.length ? `Apply ${changes.length} unlocks` : 'Apply detected unlocks';
    this.get('#tech-import-summary').textContent = `${this.captures.length} screenshots · ${changes.length} new unlocks`;
  }

  private apply(): void {
    const changes = this.reviewedChanges();
    if (!changes.length) return;
    if (!this.options.apply(changes)) {
      this.message('No new unlocks, or the selected research has changed.');
      return;
    }
    this.close();
  }
}
