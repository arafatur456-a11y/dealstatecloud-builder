import { all } from '../core';

/**
 * Drawers and dialogs on a native <dialog id="…">: buttons <button data-dialog-open="id"> open it as a modal
 * (focus moves in, Escape closes, the page behind is inert), [data-dialog-close] inside closes it, and so does a
 * click on the backdrop. The opener gets aria-expanded, and focus returns to it on close.
 */
export function initDialogs(root: ParentNode = document, win: Window = window): void {
  for (const opener of all<HTMLButtonElement>('[data-dialog-open]', root)) {
    if (opener.dataset.dialogReady) continue;
    opener.dataset.dialogReady = '1';
    const dialog = win.document.getElementById(opener.dataset.dialogOpen ?? '') as HTMLDialogElement | null;
    if (!dialog || typeof dialog.showModal !== 'function') continue;
    opener.setAttribute('aria-haspopup', 'dialog');
    opener.setAttribute('aria-expanded', 'false');
    opener.addEventListener('click', () => {
      if (dialog.open) return;
      dialog.showModal();
      opener.setAttribute('aria-expanded', 'true');
      dialog.addEventListener(
        'close',
        () => {
          opener.setAttribute('aria-expanded', 'false');
          opener.focus();
        },
        { once: true },
      );
    });
    if (dialog.dataset.dialogReady) continue;
    dialog.dataset.dialogReady = '1';
    for (const close of all('[data-dialog-close]', dialog)) close.addEventListener('click', () => dialog.close());
    dialog.addEventListener('click', (event) => {
      if (event.target === dialog) dialog.close();
    });
  }
}
