// Reusable centered confirmation dialog (replaces native window.confirm()).
// Returns a Promise<boolean> resolved with the user's choice (Escape/backdrop = cancel).
import { isClearConfirmationSkipped, setClearConfirmationSkipped, type ClearConfirmation } from './clearConfirmations';

export interface ConfirmDialogOptions {
  title?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'default' | 'danger';
  clearAction?: ClearConfirmation;
}

export function confirmDialog(message: string, options: ConfirmDialogOptions = {}): Promise<boolean> {
  if (options.clearAction && isClearConfirmationSkipped(options.clearAction)) return Promise.resolve(true);
  const { title = 'Confirm action', confirmLabel = 'Continue', cancelLabel = 'Cancel', variant = 'default' } = options;
  const confirmBtnClass = variant === 'danger' ? 'bg-red-600 hover:bg-red-700' : 'bg-blue-600 hover:bg-blue-700';

  return new Promise(resolve => {
    const trigger = document.activeElement as HTMLElement | null;
    const dialog = document.createElement('dialog');
    dialog.className = 'ui-confirm-dialog';
    dialog.setAttribute('role', 'alertdialog');
    dialog.setAttribute('aria-modal', 'true');
    dialog.setAttribute('aria-labelledby', 'confirm-dialog-title');
    dialog.setAttribute('aria-describedby', 'confirm-dialog-message');
    dialog.innerHTML = `
      <header class="ui-confirm-header"><h2 id="confirm-dialog-title">${escapeHtml(title)}</h2><button type="button" id="confirm-dialog-close" aria-label="Close confirmation">×</button></header>
      <p id="confirm-dialog-message" class="ui-confirm-message">${escapeHtml(message)}</p>
      ${options.clearAction ? '<label class="ui-confirm-preference"><input type="checkbox" id="confirm-dialog-skip"><span>Don’t ask again for this action<small>Change this later in Settings &amp; data.</small></span></label>' : ''}
      <div class="ui-confirm-actions">
        <button type="button" id="confirm-dialog-cancel">${escapeHtml(cancelLabel)}</button>
        <button type="button" id="confirm-dialog-ok" class="${confirmBtnClass} text-white">${escapeHtml(confirmLabel)}</button>
      </div>
    `;

    let finished = false;
    const finish = (result: boolean): void => {
      if (finished) return;
      finished = true;
      if (result && options.clearAction && dialog.querySelector<HTMLInputElement>('#confirm-dialog-skip')?.checked) {
        setClearConfirmationSkipped(options.clearAction, true);
      }
      window.removeEventListener('keydown', onKeydown, true);
      if (dialog.open && typeof dialog.close === 'function') dialog.close();
      dialog.remove();
      if (trigger?.isConnected) trigger.focus({ preventScroll: true });
      resolve(result);
    };
    const onKeydown = (e: KeyboardEvent): void => {
      if (!dialog.isConnected) { finish(false); return; }
      if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); finish(false); }
      else if (e.key === 'Tab') {
        const buttons = Array.from(dialog.querySelectorAll<HTMLElement>('button, input'));
        const first = buttons[0], last = buttons[buttons.length - 1];
        if (e.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
      }
    };
    window.addEventListener('keydown', onKeydown, true);
    dialog.addEventListener('click', e => {
      if (e.target === dialog) finish(false);
    });
    dialog.addEventListener('cancel', e => { e.preventDefault(); finish(false); });
    dialog.addEventListener('close', () => finish(false));
    dialog.querySelector('#confirm-dialog-close')?.addEventListener('click', () => finish(false));
    dialog.querySelector('#confirm-dialog-cancel')?.addEventListener('click', () => finish(false));
    dialog.querySelector('#confirm-dialog-ok')?.addEventListener('click', () => finish(true));

    document.body.appendChild(dialog);
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
    (dialog.querySelector('#confirm-dialog-cancel') as HTMLButtonElement).focus();
  });
}

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}
