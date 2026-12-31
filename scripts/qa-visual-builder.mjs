// Edits a site the way a person does, by clicking and dragging on the page, in every design: each text on the home
// page opens its own field, typing in the panel and on the page, changing a photo, look settings, adding widgets by
// click and by dragging, columns, moving / copying / deleting sections, undo and redo, Arabic, phone size, the
// sections drawer, and at the end the saved site is what the canvas showed.
//   DATABASE_URL=… node scripts/qa-visual-builder.mjs [--url http://localhost:3000] [--design dev-skyline]
//     [--jobs 3] [--shots qa-shots/visual-builder]
import { mkdirSync, readdirSync, readFileSync, existsSync } from 'node:fs';
import mysql from 'mysql2/promise';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const shots = arg('shots', '');
const jobs = Number(arg('jobs', '3'));
if (shots) mkdirSync(shots, { recursive: true });

const templates = new URL('../packages/templates/', import.meta.url);
const once = !args.includes('--design');
const designs = readdirSync(templates)
  .filter((id) => !id.startsWith('_') && existsSync(new URL(`${id}/manifest.json`, templates)))
  .map((id) => JSON.parse(readFileSync(new URL(`${id}/manifest.json`, templates), 'utf8')))
  .filter((m) => !args.includes('--design') || arg('design').split(',').includes(m.id));
if (!designs.length && !arg('design', '').includes('once')) throw new Error('no such design');

const problems = [];
let passed = 0;

const db = await mysql.createConnection(process.env.DATABASE_URL);
await db.query("DELETE FROM rate_limits WHERE k LIKE 'signup:%'");
await db.end();

const browser = await chromium.launch();
const account = await browser.newContext({ locale: 'en-US' });
{
  const page = await account.newPage();
  await page.goto(`${base}/sign-up`);
  await page.getByLabel('Your name').fill('Visual QA');
  await page.getByLabel('Email').fill(`visual-${Date.now()}@example.com`);
  await page.getByLabel('Password').fill('correct horse battery');
  await page.getByRole('button', { name: 'Create account', exact: true }).click();
  await page.waitForURL('**/onboarding');
  await page.close();
}
const storageState = await account.storageState();
await account.close();

/* Runs in the page of the design: marks are comments, so they are found by walking. */
const inFrame = `(() => {
  window.__qa = {
    marks() {
      const out = [];
      for (const section of document.querySelectorAll('main [data-dsb-section]')) {
        const uid = section.getAttribute('data-dsb-section');
        const walker = document.createTreeWalker(section, 128);
        while (walker.nextNode()) {
          const mark = walker.currentNode;
          if (!mark.data.startsWith('dsb:')) continue;
          const text = mark.nextSibling;
          if (text?.nodeType !== 3 || !text.data.trim()) continue;
          out.push({ uid, path: mark.data.slice(4), mark, text });
        }
      }
      return out;
    },
    rect(entry) {
      const range = document.createRange();
      range.selectNodeContents(entry.text);
      return [...range.getClientRects()].find((r) => r.width > 4 && r.height > 4) ?? null;
    },
    /** Scrolls a mark to the middle; its point, or null when it cannot be seen (closed panel, other slide). */
    point(index) {
      const entry = this.marks()[index];
      if (!entry?.text.isConnected) return null;
      entry.text.parentElement.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      const r = this.rect(entry);
      if (!r) return null;
      if (!entry.text.parentElement.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) return null;
      const y = r.top + r.height / 2;
      const bar = document.querySelector('[data-dsb-overlay]')?.shadowRoot.querySelector('[data-o=bar]').getBoundingClientRect();
      const free = (x) => !bar || x < bar.left || x > bar.right || y < bar.top || y > bar.bottom;
      const x = [Math.min(r.width / 2, 40), 6, r.width - 6].map((dx) => r.left + dx).find(free);
      if (x === undefined) return null;
      if (x < 1 || y < 1 || x > innerWidth - 1 || y > innerHeight - 1) return null;
      for (let el = entry.text.parentElement; el; el = el.parentElement) {
        const s = getComputedStyle(el);
        if (s.overflowX !== 'visible' || s.overflowY !== 'visible') {
          const b = el.getBoundingClientRect();
          if (x < b.left || x > b.right || y < b.top || y > b.bottom) return null;
        }
      }
      // Something else is drawn over it there.
      const top = document.elementFromPoint(x, y);
      if (!top || !(top.closest('[data-dsb-section]') === entry.text.parentElement.closest('[data-dsb-section]')))
        return null;
      return { x, y };
    },
  };
})()`;

async function run(manifest) {
  const id = manifest.id;
  const lines = [];
  const check = (ok, message) => {
    if (ok) passed += 1;
    else {
      problems.push(`${id}: ${message}`);
      lines.push(`  ✗ ${message}`);
    }
  };
  const context = await browser.newContext({ storageState, locale: 'en-US', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on('console', (m) => m.type() === 'error' && check(false, `console error: ${m.text()}`));
  page.on('pageerror', (e) => check(false, `page error: ${e.message}`));
  page.on('response', (r) => r.status() >= 400 && check(false, `HTTP ${r.status()} ${r.url()}`));
  page.setDefaultTimeout(10_000);
  const shot = async (name) => shots && (await page.screenshot({ path: `${shots}/${id}-${name}.png` }));

  try {
    /* ---------- a site in this design ---------- */
    await page.goto(`${base}/onboarding?template=${id}`);
    await page.getByLabel('Name in English').fill(`Noura ${id.replace(/[^a-z]+/g, ' ')}`);
    await page.getByLabel('Name in Arabic').fill('نورة هومز');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Mobile number').fill('0551234567');
    await page.getByRole('button', { name: 'Create my website' }).click();
    await page.waitForURL('**/sites/*/edit');
    const siteId = page.url().split('/sites/')[1].split('/')[0];

    const frame = () => page.frames().find((f) => f.url().includes('/~edit/'));
    /** Everything is saved and the page shows it. */
    const settle = async () => {
      await page.evaluate(() => (window.__qaStill = 0));
      await page.waitForFunction(() => {
        const at = (s, a) => document.querySelector(s)?.getAttribute(a);
        const canvas = document.querySelector('[data-preview-frame]');
        const box = canvas?.getBoundingClientRect();
        const scroll = [canvas?.contentWindow?.scrollY, box?.left, box?.width].join();
        // Not scrolling and not changing size, for a few frames.
        window.__qaStill = scroll === window.__qaScroll ? (window.__qaStill ?? 0) + 1 : 0;
        const still = window.__qaStill > 4;
        window.__qaScroll = scroll;
        return (
          still &&
          at('[data-save-state]', 'data-save-state') === 'saved' &&
          at('[data-builder]', 'data-version') === at('[data-preview]', 'data-version')
        );
      });
    };
    const version = () => page.locator('[data-builder]').getAttribute('data-version').then(Number);
    const edit = async (action) => {
      const before = await version();
      await action();
      await page.waitForFunction(
        (v) => Number(document.querySelector('[data-builder]')?.getAttribute('data-version')) > v,
        before,
      );
      await settle();
    };
    const selected = () => page.locator('[data-builder]').getAttribute('data-selected');
    /** A point of the design's page, on the screen (the page may be shown smaller). */
    const onScreen = async ({ x, y }) => {
      const box = await page.locator('[data-preview-frame]').boundingBox();
      const width = await frame().evaluate(() => innerWidth);
      const scale = box.width / width;
      return [box.x + x * scale, box.y + y * scale];
    };
    const order = () =>
      frame().evaluate(() =>
        [...document.querySelectorAll('main > *, main [data-dsb-section]')]
          .filter((el) => el.matches('[data-dsb-section]'))
          .map((el) => el.getAttribute('data-dsb-section')),
      );
    const centreOf = (selector) =>
      frame().evaluate((s) => {
        const el = document.querySelector(s);
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = el.getBoundingClientRect();
        return { x: r.left + r.width / 2, y: Math.max(r.top, 0) + Math.min(r.height, innerHeight) / 2 };
      }, selector);
    /** A button of the bar over the section under the pointer. */
    const bar = async (uid, action) => {
      await frame().evaluate((u) => {
        const el = document.querySelector(`[data-dsb-section="${u}"]`);
        el.scrollIntoView({ block: 'start', behavior: 'instant' });
      }, uid);
      await page.mouse.move(2, 2);
      const at = await frame().evaluate((u) => {
        const r = document.querySelector(`[data-dsb-section="${u}"]`).getBoundingClientRect();
        const y = Math.max(r.top, 0) + Math.min(r.height * 0.7, innerHeight * 0.6);
        return { x: Math.max(r.left + 6, 6), y };
      }, uid);
      await page.mouse.move(...(await onScreen(at)), { steps: 3 });
      const button = frame().locator(`[data-dsb-overlay] [data-act="${action}"]`);
      await frame().waitForFunction(
        (u) => document.querySelector('[data-dsb-overlay]').shadowRoot.querySelector('[data-o=bar]').dataset.uid === u,
        uid,
      );
      await button.click();
    };

    await settle();
    await frame().evaluate(inFrame);
    // The page must never load again while it is edited (no flicker).
    await frame().evaluate(() => (window.__qaSame = true));
    check(await page.locator('[data-first-hint]').isVisible(), 'the first visit explains how to edit');
    await page.locator('[data-first-hint] button').click();
    await shot('1-open');

    /* ---------- every text on the page opens its own field ---------- */
    const marks = await frame().evaluate(() => window.__qa.marks().map(({ uid, path }) => ({ uid, path })));
    let clicked = 0;
    const wrong = [];
    for (let i = 0; i < marks.length; i += 1) {
      const want = `${marks[i].uid}/${marks[i].path.replace(/~.*$/, '')}`;
      const pick = async () => {
        const point = await frame().evaluate((n) => window.__qa.point(n), i);
        if (!point) return null;
        await page.mouse.click(...(await onScreen(point)));
        return page
          .waitForFunction((w) => document.querySelector('[data-builder]').getAttribute('data-selected') === w, want, {
            timeout: 1000,
          })
          .then(
            () => true,
            () => false,
          );
      };
      let ok = await pick();
      // The click before may have started a cross-fade (another slide, another country): once it is over, again.
      if (ok === false) {
        await page.waitForTimeout(700);
        ok = await pick();
      }
      if (ok === null) continue;
      clicked += 1;
      if (!ok) wrong.push(`${want} → ${await selected()}`);
      else if (!(await page.locator('[data-element-editor] [data-field]').count())) wrong.push(`${want}: no field`);
    }
    check(clicked >= 5, `texts can be clicked (${clicked} of ${marks.length})`);
    check(wrong.length === 0, `a clicked text opens its field: ${wrong.slice(0, 5).join('; ')}`);

    /* ---------- typing in the panel ---------- */
    const sections = await order();
    const plain = await frame().evaluate(() => {
      const all = window.__qa.marks();
      const at = all.findIndex(
        (m, i) =>
          /^[a-zA-Z]+$/.test(m.path) &&
          !m.text.parentElement.closest('button, a') &&
          m.text.data.length > 4 &&
          window.__qa.point(i),
      );
      return at === -1 ? null : { at, uid: all[at].uid, path: all[at].path };
    });
    check(plain !== null, 'the page has a heading to edit');
    if (plain) {
      const textNow = () =>
        frame().evaluate(
          ({ uid, path }) => window.__qa.marks().find((m) => m.uid === uid && m.path === path)?.text.data,
          plain,
        );
      await page.mouse.click(...(await onScreen(await frame().evaluate((n) => window.__qa.point(n), plain.at))));
      const input = page.locator('[data-element-editor] [data-lang=en]').first();
      await edit(() => input.fill('Typed in the panel'));
      check((await textNow()) === 'Typed in the panel', 'typing in the panel changes the page');

      /* ---------- typing on the page ---------- */
      await page.mouse.dblclick(...(await onScreen(await frame().evaluate((n) => window.__qa.point(n), plain.at))));
      await frame().locator('[data-dsb-inline]').waitFor();
      await page.keyboard.press('ControlOrMeta+a');
      await page.keyboard.type('Typed on the page', { delay: 15 });
      check(
        (await frame().locator('[data-dsb-inline]').textContent()) === 'Typed on the page',
        'typing on the page is not disturbed by the redrawing',
      );
      await shot('2-typing');
      await edit(async () => {
        await page.keyboard.type('!');
        await page.keyboard.press('ControlOrMeta+Enter');
      });
      check((await textNow()) === 'Typed on the page!', `text typed on the page stays (${await textNow()})`);
      check((await input.inputValue()) === 'Typed on the page!', 'the panel shows what was typed on the page');

      await page.mouse.dblclick(...(await onScreen(await frame().evaluate((n) => window.__qa.point(n), plain.at))));
      await frame().locator('[data-dsb-inline]').waitFor();
      await page.keyboard.type('Never mind');
      await page.keyboard.press('Escape');
      await page.waitForTimeout(300);
      await settle();
      check((await textNow()) === 'Typed on the page!', 'Esc leaves the text as it was');

      /* ---------- look ---------- */
      await page.locator('[data-inspector-tab=style]').click();
      await edit(() => page.locator('[data-style=size]').fill('33'));
      const size = () =>
        frame().evaluate(({ uid, path }) => {
          const el = document.querySelector(`[data-dsb-s~="${uid}/${path}"]`);
          return el && getComputedStyle(el).fontSize;
        }, plain);
      check((await size()) === '33px', `the chosen size shows (${await size()})`);
      await edit(() => page.locator('[data-color=color] button').first().click());
      await shot('3-style');
      await page.keyboard.press('Escape');

      /* ---------- undo and redo ---------- */
      await edit(() => page.locator('[data-undo]').click());
      await edit(() => page.keyboard.press('ControlOrMeta+z'));
      check((await size()) !== '33px', 'undo takes the size back');
      await edit(() => page.keyboard.press('ControlOrMeta+Shift+z'));
      check((await size()) === '33px', 'redo brings it again');
    }

    /* ---------- a photo ---------- */
    const picture = await frame().evaluate(() => {
      for (const el of document.querySelectorAll('main [data-dsb-attr*="src="]')) {
        const key = /(?:^|\s)src=(\S+)/.exec(el.getAttribute('data-dsb-attr'))[1];
        const uid = el.closest('[data-dsb-section]').getAttribute('data-dsb-section');
        el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const r = el.getBoundingClientRect();
        if (r.width < 60 || r.height < 60 || r.left < 0 || r.right > innerWidth) continue;
        const section = el.closest('[data-dsb-section]').getBoundingClientRect();
        if (r.width * r.height > section.width * section.height * 0.7) continue;
        const point = { x: r.left + r.width / 2, y: (Math.max(r.top, 0) + Math.min(r.bottom, innerHeight)) / 2 };
        const top = document.elementsFromPoint(point.x, point.y);
        if (!top.includes(el)) continue;
        return { uid, key, point, src: el.getAttribute('src') };
      }
      return null;
    });
    if (picture) {
      await page.mouse.move(...(await onScreen(picture.point)), { steps: 3 });
      const change = frame().locator('[data-dsb-overlay] [data-o=photo].on');
      const offered = await change.waitFor({ timeout: 2000 }).then(
        () => true,
        () => false,
      );
      if (offered) {
        await change.click();
        const dialog = page.locator('dialog[open]');
        await dialog.waitFor();
        const items = dialog.locator('[data-media]');
        await items.first().waitFor();
        const count = await items.count();
        let pick = 0;
        for (let i = 0; i < count; i += 1)
          if (!picture.src.endsWith((await items.nth(i).getAttribute('data-media')).split('/').pop())) {
            pick = i;
            break;
          }
        await edit(() => items.nth(pick).click());
        const now = await frame().evaluate(
          ({ uid, key }) =>
            [...document.querySelectorAll(`[data-dsb-section="${uid}"] [data-dsb-attr]`)]
              .find((el) => el.getAttribute('data-dsb-attr').split(' ').includes(`src=${key}`))
              ?.getAttribute('src'),
          picture,
        );
        check(now && now !== picture.src, `the photo changes on the page (${picture.src} → ${now})`);
      } else lines.push(`  · photo ${picture.uid}/${picture.key} lies under a text`);
    } else lines.push('  · no plain photo on the home page');

    /* ---------- the section's bar ---------- */
    const [first, next] = sections;
    await edit(() => bar(first, 'down'));
    check((await order()).slice(0, 2).join() === [next, first].join(), '"move down" swaps two sections');
    await edit(() => bar(first, 'up'));
    check((await order()).join() === sections.join(), '"move up" puts it back');
    await edit(() => bar(next, 'delete'));
    check(!(await order()).includes(next), '"delete" takes the section away');
    await edit(() => page.locator('[data-toast] button').click());
    check((await order()).join() === sections.join(), 'the message after deleting offers undo');

    /* ---------- widgets by click ---------- */
    await bar(first, 'add-below');
    await page.locator('[data-widget-search]').fill('numbers');
    check((await page.locator('[data-widget]').count()) < 8, 'the search narrows the widgets');
    await page.locator('[data-widget-search]').fill('');
    await edit(() => page.locator('[data-widget=heading]').click());
    let now = await order();
    const block = now[1];
    check(block?.startsWith('dsb-columns') || now.length === sections.length + 1, 'a heading is added below');
    check((await selected()).startsWith(`${block}/items.0`), `it opens for editing (${await selected()})`);

    /* ---------- widgets by dragging ---------- */
    const drag = async (from, to) => {
      const box = await from.boundingBox();
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
      await page.mouse.down();
      await page.mouse.move(box.x + box.width / 2 + 12, box.y + box.height / 2 + 4, { steps: 4 });
      const [x, y] = await onScreen(to);
      await page.mouse.move(x, y, { steps: 8 });
      await page.mouse.move(x + 2, y + 2);
      const line = await frame().evaluate(() =>
        document.querySelector('[data-dsb-overlay]').shadowRoot.querySelector('[data-o=line]').classList.contains('on'),
      );
      await page.mouse.up();
      return line;
    };
    await page.locator('[data-back]').click();
    if (await page.locator('[data-inspector]').count()) await page.locator('[data-back]').click();
    await settle();
    let line;
    const intoBlock = await centreOf(`[data-dsb-section="${block}"] [data-dsb-col="1"]`);
    await edit(async () => {
      line = await drag(page.locator('[data-widget=button]'), { ...intoBlock, y: intoBlock.y + 8 });
    });
    check(line, 'a line shows where the widget will land');
    check(
      (await frame().locator(`[data-dsb-section="${block}"] [data-dsb-item]`).count()) === 2,
      'a button dropped on the heading joins its block',
    );
    check(!(await page.locator('[data-toast]').count()), 'the message about deleting is gone after other changes');
    await page.locator('[data-back]').click();
    if (await page.locator('[data-inspector]').count()) await page.locator('[data-back]').click();
    await settle();
    const before = await order();
    const last = before[before.length - 1];
    const lastTop = await frame().evaluate((u) => {
      const el = document.querySelector(`[data-dsb-section="${u}"]`);
      el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const r = el.getBoundingClientRect();
      return { x: innerWidth / 2, y: Math.min(Math.max(r.top + 12, 80), innerHeight - 90) };
    }, last);
    const widget = page.locator('[data-widget]:not([data-widget^="own:"])').filter({ hasText: /Questions|Text and/ });
    const chosen = (await widget.count()) ? widget.first() : page.locator('[data-widget^=columns]').first();
    await chosen.scrollIntoViewIfNeeded();
    await edit(() => drag(chosen, lastTop));
    now = await order();
    check(now.length === before.length + 1 && now[now.length - 1] === last, 'a dragged section lands before the last');
    check(
      await frame().evaluate(() => getComputedStyle(document.body).margin === '0px'),
      'the design keeps its styles when new kinds of sections arrive',
    );
    await shot('4-widgets');

    /* dragging a section by its name */
    const moved = now[1];
    await edit(() => bar(moved, 'duplicate'));
    now = await order();
    check(now.length === before.length + 2, '"duplicate" copies a section');
    const copy = now[2];
    await frame().evaluate((u) => {
      document.querySelector(`[data-dsb-section="${u}"]`).scrollIntoView({ block: 'center', behavior: 'instant' });
    }, copy);
    await page.waitForTimeout(100);
    const copyAt = await centreOf(`[data-dsb-section="${copy}"]`);
    await page.mouse.move(...(await onScreen(copyAt)), { steps: 3 });
    await page.waitForTimeout(100);
    const above = await frame().evaluate((u) => {
      const r = document.querySelector(`[data-dsb-section="${u}"]`).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + 10 };
    }, now[1]);
    if (above.y > 75) {
      await edit(() => drag(frame().locator('[data-dsb-overlay] [data-o=grip]'), above));
      const after = await order();
      check(after.indexOf(copy) === now.indexOf(copy) - 1, 'a section dragged by its name moves');
    } else lines.push('  · no room to drag the copy');

    /* ---------- the sections drawer ---------- */
    await page.locator('[data-navigator-toggle]').click();
    await page.locator('[data-section]').first().waitFor();
    const listed = await page.locator('[data-section]').evaluateAll((els) => els.map((el) => el.dataset.section));
    check(listed.join() === (await order()).join(), 'the sections drawer lists the page in order');
    await edit(() => page.locator(`[data-toggle-section="${copy}"]`).click());
    check(!(await order()).includes(copy), 'a hidden section leaves the page');
    await edit(() => page.locator(`[data-delete-section="${copy}"]`).click());
    await page.locator(`[data-edit-section="${listed[listed.length - 1]}"]`).click();
    check((await selected()) === listed[listed.length - 1], 'the drawer selects a section');
    await page.locator('[data-navigator-toggle]').click();

    /* ---------- phone and tablet ---------- */
    for (const [device, width] of [
      ['tablet', 820],
      ['phone', 390],
    ]) {
      await page.locator(`[data-device=${device}]`).click();
      await page.waitForTimeout(350);
      check(
        await frame()
          .waitForFunction((w) => innerWidth === w, width, { timeout: 3000 })
          .then(
            () => true,
            () => false,
          ),
        `${device} shows the page ${width} px wide`,
      );
    }
    await settle();
    await frame().evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await shot('5-phone');
    if (plain) {
      const at = await frame().evaluate((p) => {
        const i = window.__qa.marks().findIndex((m) => m.uid === p.uid && m.path === p.path);
        return window.__qa.point(i);
      }, plain);
      if (at) {
        await page.mouse.click(...(await onScreen(at)));
        check((await selected()) === `${plain.uid}/${plain.path}`, 'clicking works at phone size');
        await page.locator('[data-inspector-tab=advanced]').click();
        await edit(() => page.locator('[data-hide=mobile]').click());
        const faded = () =>
          frame().evaluate(
            ({ uid, path }) => getComputedStyle(document.querySelector(`[data-dsb-s~="${uid}/${path}"]`)).opacity,
            plain,
          );
        check(Number(await faded()) < 0.5, 'hidden on phones: faded at phone size');
        await edit(() => page.locator('[data-hide=mobile]').click());
      }
    }
    await page.locator('[data-device=desktop]').click();
    await page.waitForTimeout(350);
    check(await frame().evaluate(() => window.__qaSame === true), 'the page was never reloaded while editing');

    /* ---------- Arabic ---------- */
    await page.locator('[data-preview-lang=ar]').click();
    await page.waitForFunction(() =>
      document.querySelector('[data-preview]')?.getAttribute('data-at')?.startsWith('ar/'),
    );
    await settle();
    await frame().evaluate(inFrame);
    check((await frame().evaluate(() => document.documentElement.dir)) === 'rtl', 'Arabic reads right to left');
    if (plain) {
      const at = await frame().evaluate((p) => {
        const i = window.__qa.marks().findIndex((m) => m.uid === p.uid && m.path === p.path);
        return window.__qa.point(i);
      }, plain);
      check(at !== null, 'the same text is there in Arabic');
      if (at) {
        await page.mouse.dblclick(...(await onScreen(at)));
        await frame().locator('[data-dsb-inline]').waitFor();
        await page.keyboard.press('ControlOrMeta+a');
        await page.keyboard.type('كتبت على الصفحة');
        await edit(() => page.keyboard.press('ControlOrMeta+Enter')).catch(() => settle());
        await page.locator('[data-inspector-tab=content]').click();
        const [ar, en] = await Promise.all(
          ['ar', 'en'].map((l) => page.locator(`[data-element-editor] [data-lang=${l}]`).first().inputValue()),
        );
        check(ar === 'كتبت على الصفحة' && en === 'Typed on the page!', `each language keeps its text (${ar} / ${en})`);
      }
      const fits = await frame().evaluate(() => {
        const r = document
          .querySelector('[data-dsb-overlay]')
          .shadowRoot.querySelector('[data-o=bar]')
          .getBoundingClientRect();
        return r.width === 0 || (r.left >= 0 && r.right <= innerWidth);
      });
      check(fits, 'the bar stays on the screen in Arabic');
    }
    await shot('6-arabic');

    /* ---------- what is saved is what was shown ---------- */
    const words = () =>
      frame().evaluate(() =>
        window.__qa
          .marks()
          .map((m) => `${m.uid}/${m.path}=${m.text.data}`)
          .filter((v, i, all) => all.indexOf(v) === i)
          .join('\n'),
      );
    await settle();
    const live = await words();
    await page.reload();
    await page.locator('[data-preview-lang=ar]').click();
    await page.waitForFunction(() =>
      document.querySelector('[data-preview]')?.getAttribute('data-at')?.startsWith('ar/'),
    );
    await settle();
    await frame().evaluate(inFrame);
    check((await words()) === live, 'after a reload the page is as it was');
    const html = await (await page.request.get(`${base}/preview/${siteId}/en/`)).text();
    check(!plain || html.includes('Typed on the page!'), 'the live preview shows the edits');
    check(!/data-dsb-(section|attr)=|<!--\/?dsb/.test(html), 'the live preview has no editing marks');
  } catch (error) {
    check(
      false,
      `stopped: ${error.message.split('\n').slice(0, 3).join(' ')} ${/qa-visual[^)]*/.exec(error.stack)?.[0]}`,
    );
    await shot('error');
  }
  await context.close();
  console.log(`${lines.some((l) => l.includes('✗')) ? '✗' : '✓'} ${id}${lines.length ? `\n${lines.join('\n')}` : ''}`);
}

/** Once, not per design: changing the design, the photo search, unsaved work, the panel on a phone, Arabic. */
async function runOnce() {
  const name = 'builder';
  const lines = [];
  const check = (ok, message) => {
    if (ok) passed += 1;
    else {
      problems.push(`${name}: ${message}`);
      lines.push(`  ✗ ${message}`);
    }
  };
  const context = await browser.newContext({ storageState, locale: 'en-US', viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.setDefaultTimeout(10_000);
  page.on('pageerror', (e) => check(false, `page error: ${e.message}`));
  const shot = async (title) => shots && (await page.screenshot({ path: `${shots}/${name}-${title}.png` }));
  const saved = () => page.locator('[data-save-state=saved]').waitFor();
  const shown = () =>
    page.waitForFunction(
      () =>
        document.querySelector('[data-save-state]')?.getAttribute('data-save-state') === 'saved' &&
        document.querySelector('[data-builder]')?.getAttribute('data-version') ===
          document.querySelector('[data-preview]')?.getAttribute('data-version'),
    );
  try {
    await page.goto(`${base}/onboarding?template=agent-noir`);
    await page.getByLabel('Name in English').fill('Layla Once');
    await page.getByLabel('Name in Arabic').fill('ليلى');
    await page.getByRole('button', { name: 'Next', exact: true }).click();
    await page.getByLabel('Mobile number').fill('0551234567');
    await page.getByRole('button', { name: 'Create my website' }).click();
    await page.waitForURL('**/sites/*/edit');
    const siteId = page.url().split('/sites/')[1].split('/')[0];
    await shown();
    await page.locator('[data-first-hint] button').click();
    const frame = () => page.frameLocator('[data-preview-frame]');

    /* unsaved work comes back after the browser was closed */
    await frame().locator('h1').first().click();
    const input = page.locator('[data-element-editor] [data-lang=en]').first();
    await page.route('**/api/sites/*/config', (route) => route.abort());
    await input.fill('Written while offline');
    await page.locator('[data-save-state=error]').waitFor();
    check(true, 'a failed save says so');
    page.once('dialog', (d) => d.accept());
    await page.reload();
    await page.unroute('**/api/sites/*/config');
    await page.locator('[data-backup]').waitFor();
    check(!(await page.locator('[data-first-hint]').count()), 'the hint shows on the first visit only');
    await page.locator('[data-backup] .btn').click();
    await saved();
    await shown();
    check(
      (await frame().locator('main').textContent()).includes('Written while offline'),
      'work from before is found and brought back',
    );

    /* another design and back */
    await page.locator('[data-design-switcher]').click();
    const dialog = page.locator('[data-design-dialog]');
    await dialog.locator('[data-design]').first().waitFor();
    check((await dialog.locator('[data-design]').count()) === 11, 'an agent chooses among the 11 agent designs');
    await dialog.locator('[data-design=agent-metro]').click();
    await shot('1-designs');
    await Promise.all([page.waitForEvent('load'), dialog.locator('[data-apply-design]').click()]);
    await shown();
    check(
      (await page.locator('[data-design-switcher]').textContent()).includes('Metro'),
      'the site has the new design',
    );
    check((await frame().locator('header').first().innerHTML()).includes('Layla Once'), 'the brand moves along');
    await shot('2-new-design');
    await page.locator('[data-design-switcher]').click();
    await dialog.locator('[data-design=agent-noir]').click();
    await Promise.all([page.waitForEvent('load'), dialog.locator('[data-apply-design]').click()]);
    await shown();
    check(
      (await frame().locator('main').textContent()).includes('Written while offline'),
      'returning to the first design brings its pages back',
    );

    /* photo search: hidden without a key, never a key in the page */
    const html = await (await page.request.get(`${base}/sites/${siteId}/edit`)).text();
    check(!/UNSPLASH|client_id/i.test(html), 'nothing about a photo key reaches the browser');

    /* saved on request; publish */
    await page.locator('[data-panel-toggle]').click();
    check((await page.locator('[data-panel]').getAttribute('aria-hidden')) === 'true', 'the panel folds away');
    await page.locator('[data-panel-toggle]').click();
    await page.locator('[data-publish]').click();
    await page.waitForURL(`**/sites/${siteId}/publish`);
    check(true, 'Publish leads to publishing');

    /* the short address */
    await page.goto(`${base}/builder`);
    check(/\/sites\/[^/]+\/edit$/.test(page.url()), `/builder opens the last site (${page.url()})`);

    /* the builder itself in Arabic, and on a phone */
    await context.addCookies([{ name: 'dsb_lang', value: 'ar', url: base }]);
    await page.goto(`${base}/sites/${siteId}/edit`);
    await shown();
    await frame().locator('h1').first().click();
    check((await page.evaluate(() => document.documentElement.dir)) === 'rtl', 'the builder reads right to left');
    check((await page.locator('[data-inspector-tab=style]').textContent()).trim() === 'المظهر', 'and speaks Arabic');
    await page.locator('[data-inspector-tab=style]').click();
    await page.locator('[data-style-group=space] summary').click();
    await shot('3-arabic');
    await page.setViewportSize({ width: 390, height: 844 });
    await page.waitForTimeout(500);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(over <= 1, `the builder fits a phone (${over} px too wide)`);
    await shot('4-phone');
  } catch (error) {
    check(
      false,
      `stopped: ${error.message.split('\n').slice(0, 3).join(' ')} ${/qa-visual[^)]*/.exec(error.stack)?.[0]}`,
    );
    await shot('error');
  }
  await context.close();
  console.log(`${lines.length ? '✗' : '✓'} ${name}${lines.length ? `\n${lines.join('\n')}` : ''}`);
}

const queue = [
  ...designs.map((design) => () => run(design)),
  ...(once || arg('design').includes('once') ? [runOnce] : []),
];
await Promise.all(
  Array.from({ length: jobs }, async () => {
    for (let next = queue.shift(); next; next = queue.shift()) await next();
  }),
);
await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s), ${passed} checks passed`);
  process.exit(1);
}
console.log(`\nVisual builder QA passed: ${designs.length} designs, ${passed} checks`);
