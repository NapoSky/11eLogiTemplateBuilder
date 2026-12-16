import { store } from '../store';
import { LOCAL_DATA_EVENT, readLocalData, type LocalDataRow } from '../services/localData';
import { CLEAR_CONFIRMATIONS, isClearConfirmationSkipped, setClearConfirmationSkipped } from '../services/clearConfirmations';
import { TECH_STORAGE_KEY } from '../services/techTracking';
const html = (value: string) => value.replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]!));
const fullDate = (value: string) => new Date(value).toLocaleString('en-GB', { year: 'numeric', month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const workspaces = [
  { name: 'Template', icon: '🎨', keys: ['template'] },
  { name: 'Production', icon: '📋', keys: ['todolist', 'productionRun'] },
  { name: 'Stockpiles', icon: '📦', keys: ['stockpile_csv_entries', 'stockpile_tpl_file'] },
  { name: 'Facilities', icon: '🏭', keys: ['facilitiesMission.v1', 'facilitiesProfile.v1'] },
  { name: 'Tech', icon: '🔧', keys: [TECH_STORAGE_KEY] },
];
const problem = (row: LocalDataRow) => ['Needs review', 'Save failed', 'Unavailable'].includes(row.state);
const labels: Record<string, string> = {
  template: '', todolist: 'MPF Todolist', productionRun: 'Logi Calculator', stockpile_csv_entries: '',
  stockpile_tpl_file: 'Comparison template', 'facilitiesMission.v1': 'Task force', 'facilitiesProfile.v1': 'Facility profile',
  [TECH_STORAGE_KEY]: 'Research progress',
};
let sharedPanel: LocalDataPanel | null = null;
export function openLocalDataPanel(): void {
  if (!sharedPanel) { sharedPanel = new LocalDataPanel(); sharedPanel.mount(); }
  window.dispatchEvent(new Event('local-data:open'));
}
export class LocalDataPanel {
  private dialog: HTMLDialogElement | null = null;
  private trigger: HTMLElement | null = null;
  mount(): void {
    window.addEventListener('local-data:open', () => this.open());
    window.addEventListener(LOCAL_DATA_EVENT, () => this.refresh());
    window.addEventListener('storage', () => this.refresh());
    store.subscribe(() => this.refreshTech());
  }
  private refreshTech(): void {
    if (!this.dialog) return;
    const enabled = store.tech.enabled;
    this.dialog.querySelector<HTMLInputElement>('#local-data-tech-tracking')!.checked = enabled;
    this.dialog.querySelector('[data-tech-tracking-status]')!.textContent = enabled ? 'On' : 'Off';
  }
  private refresh(): void {
    if (!this.dialog) return;
    this.refreshTech();
    this.dialog.querySelectorAll<HTMLInputElement>('[data-clear-confirmation]').forEach(input => {
      const action = CLEAR_CONFIRMATIONS.find(action => action.id === input.dataset.clearConfirmation);
      if (action) input.checked = !isClearConfirmationSkipped(action.id);
    });
    const body = this.dialog.querySelector<HTMLElement>('[data-local-rows]')!;
    const scroll = body.scrollTop;
    const rows = readLocalData();
    if (rows.every(row => row.state === 'Unavailable')) {
      body.innerHTML = '<div class="local-work-empty" role="alert"><h3>Browser storage is unavailable</h3><p>Your saved work could not be checked. Keep this tab open and export your current work.</p></div>';
      this.dialog.querySelector('[data-local-notes]')!.textContent = '';
      return;
    }
    const visible: LocalDataRow[] = [];
    const renderEntry = (row: LocalDataRow): string => {
      visible.push(row);
      const bad = problem(row);
      const label = labels[row.key] ?? row.name;
      const filename = row.key === 'stockpile_tpl_file' ? rows.find(candidate => candidate.key === 'stockpile_tpl_filename' && candidate.state === 'Saved')?.detail : null;
      const detail = filename || row.detail;
      return `<div class="local-work-entry${bad ? ' local-work-problem' : ''}" data-local-document="${html(row.key)}"><div>${label ? `<h4>${html(label)}</h4>` : ''}<p>${html(detail)}</p>${bad ? `<span class="local-data-warning">! ${row.state}</span>` : ''}</div>${row.savedAt ? `<time datetime="${html(row.savedAt)}" title="Last known save">${html(fullDate(row.savedAt))}</time>` : ''}</div>`;
    };
    const grouped = new Set<string>();
    const sections = workspaces.map(workspace => {
      const contents = rows.filter(row => workspace.keys.includes(row.key) && row.state !== 'Not saved');
      const issues = rows.filter(row => row.group === workspace.name && !workspace.keys.includes(row.key) && problem(row));
      const entries = [...contents, ...issues];
      if (!entries.length) return '';
      entries.forEach(row => grouped.add(row.key));
      const bad = entries.some(problem);
      return `<section class="local-workspace" aria-label="${workspace.name}"><header><h3><span aria-hidden="true">${workspace.icon}</span>${workspace.name}</h3><span class="${bad ? 'local-data-warning' : 'local-work-saved'}">${bad ? '! Needs attention' : '✓ Saved'}</span></header>${entries.map(renderEntry).join('')}</section>`;
    }).join('');
    const otherIssues = rows.filter(row => !grouped.has(row.key) && problem(row));
    const warnings = otherIssues.length ? `<section class="local-workspace" aria-label="Saved settings"><header><h3>Saved settings</h3><span class="local-data-warning">! Needs attention</span></header>${otherIssues.map(renderEntry).join('')}</section>` : '';
    body.innerHTML = sections + warnings || '<div class="local-work-empty"><h3>No saved work yet</h3><p>Your documents will appear here as you use the workspaces.</p></div>';
    body.scrollTop = scroll;
    const settings = rows.some(row => !Object.hasOwn(labels, row.key) && row.group !== 'Recovery copies' && ['Saved', 'Empty'].includes(row.state)) && !rows.some(row => !Object.hasOwn(labels, row.key) && row.group !== 'Recovery copies' && problem(row));
    const notes = [settings ? 'Your settings are also saved.' : '', visible.some(row => !row.savedAt && !problem(row)) ? 'Some older copies have no recorded save date.' : ''].filter(Boolean);
    this.dialog.querySelector('[data-local-notes]')!.textContent = notes.join(' ');
  }
  private open(): void {
    if (this.dialog) { this.refresh(); return; }
    this.trigger = document.activeElement as HTMLElement | null;
    const dialog = document.createElement('dialog');
    this.dialog = dialog;
    dialog.className = 'local-data-dialog';
    dialog.setAttribute('aria-labelledby', 'local-data-title');
    dialog.innerHTML = `<header class="ui-confirm-header"><h2 id="local-data-title">Settings &amp; data</h2><button type="button" data-local-close aria-label="Close settings and data">×</button></header>
      <p class="local-data-explanation">Stored in this browser on this device.</p>
      <div class="local-data-content">
        <div class="local-data-tech-setting">
          <label class="local-data-tech-status" for="local-data-tech-tracking">Tech tracking
            <span class="local-data-tech-control">
              <strong data-tech-tracking-status aria-hidden="true"></strong>
              <input id="local-data-tech-tracking" type="checkbox" role="switch" aria-label="Tech tracking" aria-describedby="local-data-tech-help">
            </span>
          </label>
          <p id="local-data-tech-help">Filters Production, Stockpiles and Facilities using your tracked unlocks.</p>
          <p data-tech-tracking-error role="alert" hidden>Could not save Tech tracking. Please try again.</p>
        </div>
        <section class="clear-confirmation-settings" aria-labelledby="clear-confirmations-title">
          <h3 id="clear-confirmations-title">Clear confirmations</h3>
          <p>Ask before clearing the selected actions. Uncheck an action to clear it immediately. Undo remains available until you reload.</p>
          <div class="clear-confirmation-options">${CLEAR_CONFIRMATIONS.map(action => `<label><input type="checkbox" data-clear-confirmation="${action.id}"><span>${action.label}<small>${action.detail}</small></span></label>`).join('')}</div>
          <p data-confirmation-error role="alert" hidden>Could not save this setting. Please try again.</p>
        </section>
        <h3 class="local-saved-title">Saved work</h3>
        <div data-local-rows class="local-data-rows" tabindex="0" aria-label="Your saved workspaces"></div>
      </div>
      <footer class="local-data-footer"><span data-local-notes></span><button type="button" data-local-close>Done</button></footer>`;
    dialog.addEventListener('change', event => {
      const input = event.target as HTMLInputElement;
      if (input.id === 'local-data-tech-tracking') {
        const saved = store.setTechTracking(input.checked);
        dialog.querySelector<HTMLElement>('[data-tech-tracking-error]')!.hidden = saved;
        this.refreshTech();
        return;
      }
      const action = CLEAR_CONFIRMATIONS.find(action => action.id === input.dataset.clearConfirmation);
      if (!action) return;
      const saved = setClearConfirmationSkipped(action.id, !input.checked);
      dialog.querySelector<HTMLElement>('[data-confirmation-error]')!.hidden = saved;
      this.refresh();
    });
    const close = () => { if (!this.dialog) return; this.dialog = null; dialog.remove(); if (this.trigger?.isConnected) this.trigger.focus({ preventScroll: true }); };
    dialog.addEventListener('cancel', event => { event.preventDefault(); close(); });
    dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
    dialog.addEventListener('click', event => { const target = event.target as HTMLElement; if (target === dialog || target.closest('[data-local-close]')) close(); });
    document.body.append(dialog); this.refresh();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    dialog.querySelector<HTMLButtonElement>('[data-local-close]')!.focus();
  }
}
