export function workWindowIcon(kind: 'clipboard' | 'truck' | 'settings' | 'stock' | 'help' | 'warning'): string {
  const paths = {
    clipboard: '<path d="M8 5H5v16h14V5h-3M8 3h8v4H8zM8 11h8M8 15h8"/>',
    truck: '<path d="M2 5h12v12H2zM14 9h5l3 4v4h-8"/><circle cx="6" cy="19" r="2"/><circle cx="18" cy="19" r="2"/>',
    settings: '<path d="m9 3-1 3-3 1-2 4 2 3v4l4 2 3-1 3 1 4-2v-4l2-3-2-4-3-1-1-3z"/><circle cx="12" cy="12" r="3"/>',
    stock: '<path d="m3 7 9-4 9 4v11l-9 4-9-4zM3 7l9 5 9-5M12 12v10M7 5l10 5"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9 9a3 3 0 0 1 6 0c0 2-3 2-3 4m0 3v1"/>',
    warning: '<path d="m12 3 10 18H2zM12 9v5m0 3v1"/>',
  };
  return `<svg class="work-window-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6">${paths[kind]}</svg>`;
}

/** Native dialogs also need an explicit Tab loop, including after content updates. */
export function trapDialogFocus(dialog: HTMLDialogElement): () => void {
  const keydown = (event: KeyboardEvent) => {
    if (event.key !== 'Tab') return;
    const controls = [...dialog.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), textarea:not(:disabled), select:not(:disabled), a[href], summary, [tabindex="0"]')]
      .filter(node => !node.closest('[hidden], .hidden, details:not([open]) > :not(summary)')
        && getComputedStyle(node).display !== 'none' && getComputedStyle(node).visibility !== 'hidden');
    const first = controls[0], last = controls.at(-1);
    if (!first) { event.preventDefault(); dialog.focus(); }
    else if (event.shiftKey && (document.activeElement === first || !dialog.contains(document.activeElement))) { event.preventDefault(); last?.focus(); }
    else if (!event.shiftKey && (document.activeElement === last || !dialog.contains(document.activeElement))) { event.preventDefault(); first.focus(); }
  };
  dialog.addEventListener('keydown', keydown);
  return () => dialog.removeEventListener('keydown', keydown);
}

/** Keep the same field and caret when a window rebuilds its controls. */
export function rememberWindowFocus(panel: HTMLElement): () => void {
  const active = document.activeElement as HTMLInputElement | HTMLTextAreaElement | null;
  const id = active && panel.contains(active) ? active.id : '';
  const selection = active && (active.tagName === 'TEXTAREA' || (active.tagName === 'INPUT' && ['text', 'search'].includes(active.type)))
    ? { start: active.selectionStart, end: active.selectionEnd } : null;
  return () => {
    const target = id ? [...panel.querySelectorAll<HTMLElement>('[id]')].find(element => element.id === id) : null;
    (target ?? panel.querySelector<HTMLElement>('[data-modal-move]'))?.focus({ preventScroll: true });
    if (selection && target instanceof HTMLInputElement && ['text', 'search'].includes(target.type)) target.setSelectionRange(selection.start, selection.end);
    else if (selection && target instanceof HTMLTextAreaElement) target.setSelectionRange(selection.start, selection.end);
  };
}

export function openWorkDialog(dialog: HTMLDialogElement, cleanup: () => void): () => void {
  const trigger = document.activeElement as HTMLElement | null;
  const triggerId = trigger?.id;
  const untrap = trapDialogFocus(dialog);
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true; untrap();
    if (dialog.open && typeof dialog.close === 'function') dialog.close();
    else dialog.removeAttribute('open');
    cleanup();
    const target = trigger?.isConnected ? trigger : triggerId ? document.getElementById(triggerId) : null;
    target?.focus({ preventScroll: true });
  };
  dialog.addEventListener('cancel', event => { event.preventDefault(); event.stopPropagation(); close(); });
  dialog.addEventListener('keydown', event => { if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); } });
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const bounds = dialog.getBoundingClientRect();
    if (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom) close();
  });
  if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  dialog.querySelector<HTMLElement>('[data-modal-move]')?.focus({ preventScroll: true });
  return close;
}
