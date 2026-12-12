/**
 * Tests du service confirmDialog (src/services/confirmDialog.ts)
 */

import { confirmDialog } from '../services/confirmDialog';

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
});
