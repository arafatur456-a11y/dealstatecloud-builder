import { all, prefersReducedMotion } from '../core';

/**
 * Carousel over a scroll-snap track:
 * <div data-carousel data-autoplay="6000">
 *   <div data-carousel-track> <article data-slide>…</article> … </div> (or listing cards [data-item] as slides)
 *   <button data-carousel-prev>, <button data-carousel-next>, <button data-carousel-toggle aria-pressed="false">,
 *   <div data-carousel-dots></div> (filled with one button per slide)
 * </div>
 * The track scrolls natively (touch, trackpad, keyboard), so it works with no JS too. Buttons move one slide in
 * the reading direction, so "next" goes left in Arabic. Autoplay runs only while the carousel is on screen and
 * the tab is visible; it pauses on hover, focus and touch, can be stopped with the toggle, and never runs with
 * reduced motion.
 */
export function initCarousels(root: ParentNode = document, win: Window = window): void {
  for (const carousel of all('[data-carousel]', root)) {
    if (carousel.dataset.carouselReady) continue;
    const track = carousel.querySelector<HTMLElement>('[data-carousel-track]');
    const marked = track ? all('[data-slide]', track) : [];
    const slides = marked.length || !track ? marked : all('[data-item]', track);
    if (!track || slides.length < 2) continue;
    carousel.dataset.carouselReady = '1';
    const reduced = prefersReducedMotion(win);
    const behavior: ScrollBehavior = reduced ? 'auto' : 'smooth';
    const rtl = () => win.getComputedStyle(track).direction === 'rtl';
    const dotsBox = carousel.querySelector<HTMLElement>('[data-carousel-dots]');
    const label = dotsBox?.dataset.label ?? 'Slide';
    const dots = slides.map((_, i) => {
      const dot = win.document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel-dot';
      dot.setAttribute('aria-label', `${label} ${i + 1}`);
      dot.addEventListener('click', () => go(i));
      dotsBox?.append(dot);
      return dot;
    });

    /** The slide whose starting edge is nearest the track's starting edge. */
    const current = () => {
      const edge = rtl() ? 'right' : 'left';
      const start = track.getBoundingClientRect()[edge];
      let best = 0;
      let bestDistance = Infinity;
      slides.forEach((slide, i) => {
        const distance = Math.abs(slide.getBoundingClientRect()[edge] - start);
        if (distance < bestDistance) [best, bestDistance] = [i, distance];
      });
      return best;
    };
    const go = (index: number) => {
      const target = slides[(index + slides.length) % slides.length]!;
      const offset = rtl()
        ? target.getBoundingClientRect().right - track.getBoundingClientRect().right
        : target.getBoundingClientRect().left - track.getBoundingClientRect().left;
      track.scrollBy({ left: offset, behavior });
    };
    const mark = () => {
      const index = current();
      dots.forEach((dot, i) => dot.setAttribute('aria-current', String(i === index)));
      slides.forEach((slide, i) => slide.classList.toggle('is-current', i === index));
    };
    let frame = 0;
    track.addEventListener(
      'scroll',
      () => {
        win.cancelAnimationFrame(frame);
        frame = win.requestAnimationFrame(mark);
      },
      { passive: true },
    );
    mark();
    carousel.querySelector('[data-carousel-prev]')?.addEventListener('click', () => go(current() - 1));
    carousel.querySelector('[data-carousel-next]')?.addEventListener('click', () => go(current() + 1));

    // Autoplay
    const delay = Number(carousel.dataset.autoplay ?? 0);
    const toggle = carousel.querySelector<HTMLButtonElement>('[data-carousel-toggle]');
    if (!delay || reduced) {
      if (toggle) toggle.hidden = true;
      continue;
    }
    let timer = 0;
    let visible = false;
    let held = false;
    let stopped = false;
    const schedule = () => {
      win.clearInterval(timer);
      timer = 0;
      const running = visible && !held && !stopped && win.document.visibilityState !== 'hidden';
      carousel.classList.toggle('is-playing', running);
      if (running) timer = win.setInterval(() => go(current() + 1), delay);
    };
    const hold = (value: boolean) => () => {
      held = value;
      schedule();
    };
    carousel.addEventListener('pointerenter', hold(true));
    carousel.addEventListener('pointerleave', hold(false));
    carousel.addEventListener('focusin', hold(true));
    carousel.addEventListener('focusout', (event) => {
      if (!carousel.contains(event.relatedTarget as Node | null)) hold(false)();
    });
    // A touch stops autoplay for good: the visitor is browsing by hand.
    track.addEventListener(
      'touchstart',
      () => {
        stopped = true;
        toggle?.setAttribute('aria-pressed', 'true');
        schedule();
      },
      { passive: true },
    );
    toggle?.addEventListener('click', () => {
      stopped = !stopped;
      toggle.setAttribute('aria-pressed', String(stopped));
      schedule();
    });
    win.document.addEventListener('visibilitychange', schedule);
    if ('IntersectionObserver' in win) {
      new IntersectionObserver(
        ([entry]) => {
          visible = Boolean(entry?.isIntersecting);
          schedule();
        },
        { threshold: 0.35 },
      ).observe(carousel);
    } else {
      visible = true;
      schedule();
    }
  }
}
