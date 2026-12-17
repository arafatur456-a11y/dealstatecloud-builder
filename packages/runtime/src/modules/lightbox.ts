import { all, t, type PageContext } from '../core';

/**
 * Lightbox for galleries and floor plans: links <a data-lightbox="group" href="large.jpg" data-caption="…">.
 * One native <dialog> is created on first use (focus trap and Escape come from the browser).
 * Arrow keys follow reading direction (in Arabic, ← is "next"). Clicking the image toggles a 2× zoom
 * centred on the click point.
 */
export function initLightbox(ctx: PageContext, doc: Document = document): void {
  const links = all<HTMLAnchorElement>('a[data-lightbox]', doc);
  if (!links.length) return;
  let dialog: HTMLDialogElement | null = null;
  let group: HTMLAnchorElement[] = [];
  let index = 0;

  const build = () => {
    const el = doc.createElement('dialog');
    el.className = 'lightbox';
    el.setAttribute('aria-label', t(ctx, 'lightbox.label'));
    el.innerHTML = `
      <figure class="lightbox__figure"><img class="lightbox__img" alt=""><figcaption class="lightbox__caption"></figcaption></figure>
      <button type="button" class="lightbox__btn lightbox__close" data-lb="close"></button>
      <button type="button" class="lightbox__btn lightbox__prev" data-lb="prev"></button>
      <button type="button" class="lightbox__btn lightbox__next" data-lb="next"></button>
      <p class="lightbox__count" aria-live="polite"></p>`;
    const labels: Record<string, string> = { close: 'lightbox.close', prev: 'lightbox.prev', next: 'lightbox.next' };
    for (const button of all<HTMLButtonElement>('[data-lb]', el)) {
      button.setAttribute('aria-label', t(ctx, labels[button.dataset.lb!]!));
      button.addEventListener('click', () => {
        if (button.dataset.lb === 'close') el.close();
        else show(index + (button.dataset.lb === 'next' ? 1 : -1));
      });
    }
    const img = el.querySelector<HTMLImageElement>('img')!;
    img.addEventListener('click', (event) => {
      const rect = img.getBoundingClientRect();
      img.style.transformOrigin = `${((event.clientX - rect.left) / rect.width) * 100}% ${((event.clientY - rect.top) / rect.height) * 100}%`;
      img.classList.toggle('is-zoomed');
    });
    el.addEventListener('click', (event) => {
      if (event.target === el) el.close();
    });
    el.addEventListener('keydown', (event) => {
      const forward = ctx.dir === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      const back = ctx.dir === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
      if (event.key === forward) show(index + 1);
      if (event.key === back) show(index - 1);
    });
    doc.body.append(el);
    return el;
  };

  const show = (next: number) => {
    if (!dialog || !group.length) return;
    index = (next + group.length) % group.length;
    const link = group[index]!;
    const img = dialog.querySelector<HTMLImageElement>('img')!;
    img.classList.remove('is-zoomed');
    img.src = link.href;
    img.alt = link.querySelector('img')?.alt ?? link.dataset.caption ?? '';
    dialog.querySelector('figcaption')!.textContent = link.dataset.caption ?? '';
    dialog.querySelector('.lightbox__count')!.textContent = group.length > 1 ? `${index + 1} / ${group.length}` : '';
    for (const nav of all<HTMLButtonElement>('.lightbox__prev, .lightbox__next', dialog)) nav.hidden = group.length < 2;
  };

  for (const link of links) {
    link.addEventListener('click', (event) => {
      event.preventDefault();
      dialog ??= build();
      group = links.filter((l) => l.dataset.lightbox === link.dataset.lightbox);
      if (!dialog.open) dialog.showModal();
      show(group.indexOf(link));
    });
  }
}
