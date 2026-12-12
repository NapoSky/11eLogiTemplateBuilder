/**
 * Tests du service confirmDialog (src/services/confirmDialog.ts)
 */

import { confirmDialog } from '../services/confirmDialog';
import { CLEAR_CONFIRMATIONS_KEY, isClearConfirmationSkipped, setClearConfirmationSkipped } from '../services/clearConfirmations';

describe('confirmDialog', () => {
  afterEach(() => {
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')?.click();
    document.body.innerHTML = '';
  });

  test('résout true au clic sur le bouton de confirmation', async () => {
    const promise = confirmDialog('Are you sure?');
    (document.querySelector('#confirm-dialog-ok') as HTMLButtonElement).click();
    await expect(promise).resolves.toBe(true);
    expect(document.body.innerHTML).toBe('');
  });

  test('résout false au clic sur Annuler', async () => {
    const promise = confirmDialog('Are you sure?');
    (document.querySelector('#confirm-dialog-cancel') as HTMLButtonElement).click();
    await expect(promise).resolves.toBe(false);
  });

  test('résout false au clic sur le backdrop', async () => {
    const promise = confirmDialog('Are you sure?');
    const backdrop = document.body.firstElementChild as HTMLElement;
    backdrop.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    await expect(promise).resolves.toBe(false);
  });

  test('résout false sur Escape', async () => {
    const promise = confirmDialog('Are you sure?');
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await expect(promise).resolves.toBe(false);
  });

  test('utilise les labels et le variant fournis', () => {
    confirmDialog('Delete everything?', { confirmLabel: 'Delete', cancelLabel: 'Keep', variant: 'danger' });
    const okBtn = document.querySelector('#confirm-dialog-ok') as HTMLButtonElement;
    const cancelBtn = document.querySelector('#confirm-dialog-cancel') as HTMLButtonElement;
    expect(okBtn.textContent).toBe('Delete');
    expect(cancelBtn.textContent).toBe('Keep');
    expect(okBtn.className).toContain('bg-red-600');
  });

  test('annuler est le choix initial et le focus revient au déclencheur', async () => {
    const trigger = document.createElement('button'); document.body.append(trigger); trigger.focus();
    const promise = confirmDialog('Clear the template?', { title: 'Clear template', variant: 'danger' });
    const dialog = document.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.open).toBe(true);
    expect(dialog.getAttribute('role')).toBe('alertdialog');
    expect(dialog.getAttribute('aria-describedby')).toBe('confirm-dialog-message');
    expect(document.activeElement?.id).toBe('confirm-dialog-cancel');
    document.querySelector<HTMLButtonElement>('#confirm-dialog-close')!.click();
    await expect(promise).resolves.toBe(false);
    expect(document.activeElement).toBe(trigger);
  });

  test('Tab reste dans la confirmation et cancel natif annule', async () => {
    const promise = confirmDialog('Remove this item?');
    const dialog = document.querySelector<HTMLDialogElement>('dialog')!;
    const first = dialog.querySelector<HTMLButtonElement>('#confirm-dialog-close')!;
    const last = dialog.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!;
    first.focus();
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', shiftKey: true, bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(last);
    last.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true }));
    expect(document.activeElement).toBe(first);
    dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
    await expect(promise).resolves.toBe(false);
  });

  test('les titres et messages restent du texte et une fermeture externe annule', async () => {
    const promise = confirmDialog('<img src=x onerror=alert(1)>', { title: '<script>danger</script>' });
    const dialog = document.querySelector<HTMLDialogElement>('dialog')!;
    expect(dialog.querySelector('img, script')).toBeNull();
    expect(dialog.textContent).toContain('<img src=x onerror=alert(1)>');
    dialog.dispatchEvent(new Event('close'));
    await expect(promise).resolves.toBe(false);
  });

  test('remembering a confirmed clear skips only that action and survives another invocation', async () => {
    const first = confirmDialog('Clear the list?', { clearAction: 'mpf-todolist' });
    const skip = document.querySelector<HTMLInputElement>('#confirm-dialog-skip')!;
    expect(skip.checked).toBe(false);
    skip.checked = true;
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click();
    await expect(first).resolves.toBe(true);
    expect(isClearConfirmationSkipped('mpf-todolist')).toBe(true);
    await expect(confirmDialog('Clear again?', { clearAction: 'mpf-todolist' })).resolves.toBe(true);
    expect(document.querySelector('dialog')).toBeNull();

    const other = confirmDialog('Clear calculator?', { clearAction: 'calculator' });
    expect(document.querySelector('dialog')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click();
    await expect(other).resolves.toBe(false);
    const replacement = confirmDialog('Replace your imported document?');
    expect(document.querySelector('#confirm-dialog-skip')).toBeNull();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click();
    await expect(replacement).resolves.toBe(false);
  });

  test.each(['cancel', 'escape', 'backdrop', 'close'])('canceling via %s never remembers the checkbox', async method => {
    const promise = confirmDialog('Clear?', { clearAction: 'mpf-todolist' });
    document.querySelector<HTMLInputElement>('#confirm-dialog-skip')!.checked = true;
    const dialog = document.querySelector('dialog')!;
    if (method === 'cancel') document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click();
    else if (method === 'escape') window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    else dialog.dispatchEvent(new Event(method === 'backdrop' ? 'click' : 'close'));
    await expect(promise).resolves.toBe(false);
    expect(localStorage.getItem(CLEAR_CONFIRMATIONS_KEY)).toBeNull();
  });

  test('reenabling a confirmation restores the prompt and keeps other action preferences', async () => {
    setClearConfirmationSkipped('mpf-todolist', true);
    setClearConfirmationSkipped('calculator', true);
    setClearConfirmationSkipped('mpf-todolist', false);
    expect(isClearConfirmationSkipped('calculator')).toBe(true);
    const promise = confirmDialog('Clear?', { clearAction: 'mpf-todolist' });
    expect(document.querySelector('#confirm-dialog-skip')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click();
    await expect(promise).resolves.toBe(false);
  });

  test.each(['{broken', 'true', 'null', '["unknown-action"]'])('invalid saved preferences keep the confirmation: %s', async raw => {
    localStorage.setItem(CLEAR_CONFIRMATIONS_KEY, raw);
    const promise = confirmDialog('Clear?', { clearAction: 'mpf-todolist' });
    expect(document.querySelector('dialog')).not.toBeNull();
    document.querySelector<HTMLButtonElement>('#confirm-dialog-cancel')!.click();
    await expect(promise).resolves.toBe(false);
  });

  test('a failed preference save permits the confirmed action but preserves future prompts', async () => {
    const promise = confirmDialog('Clear?', { clearAction: 'mpf-todolist' });
    document.querySelector<HTMLInputElement>('#confirm-dialog-skip')!.checked = true;
    (localStorage.setItem as jest.Mock).mockImplementationOnce(() => { throw new Error('Quota'); });
    document.querySelector<HTMLButtonElement>('#confirm-dialog-ok')!.click();
    await expect(promise).resolves.toBe(true);
    expect(isClearConfirmationSkipped('mpf-todolist')).toBe(false);
    // Clear the recorded save failure for subsequent tests.
    setClearConfirmationSkipped('mpf-todolist', false);
  });
});
