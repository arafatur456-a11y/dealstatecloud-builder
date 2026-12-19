/**
 * Leads sent from the theme's pages reach the ERP through the livix-saas plugin (ARCHITECTURE §7, W5). Needs the
 * test WordPress running (scripts/wordpress-test.sh) and a plugin folder: the real livix-saas locally, or the
 * contract stand-in (wordpress/dealstate-theme/tests/livix-standin) in CI.
 *
 *   npx tsx scripts/wp-lead-test.ts <plugin folder> [--shots dir] [design...]
 *
 * For each design (default dev-skyline and agent-noir): imports its demo, then in a browser fills and sends every
 * lead form of the site (found through the sitemap's list) in English, and one in Arabic with Arabic-Indic digits. Checks
 * that each lead is a contact (source "website") and, when the form names a stage, a deal in the plugin's tables,
 * and that after the plugin's push the mock ERP holds them. Then checks what must not get through: a filled
 * honeypot and a too-fast form (answered as sent, nothing stored), a phone number the server refuses (shown at the
 * field), another site's origin (403), too many requests from one visitor (429), and a site without the plugin
 * (503, the visitor sees an error). And the WhatsApp links: the Customizer number, with the property named.
 */
import { join } from 'node:path';
import { mkdirSync } from 'node:fs';
import { chromium, type Page } from 'playwright';
import { SITE, wp, withPlugin } from './wp-plugin';

const BASE = process.env.WP_URL ?? 'http://127.0.0.1:8090';
const args = process.argv.slice(2);
const shotsAt = args.indexOf('--shots');
const shots = shotsAt >= 0 ? args.splice(shotsAt, 2)[1] : '';
const [pluginArg, ...designArgs] = args;
if (!pluginArg) throw new Error('usage: wp-lead-test.ts <plugin folder> [--shots dir] [design...]');
const designs = designArgs.length ? designArgs : ['dev-skyline', 'agent-noir'];
const WHATSAPP = '+966512345678';

let failed = 0;
const check = (ok: boolean, label: string, detail = '') => {
  if (ok) console.log(`  ✓ ${label}`);
  else {
    failed++;
    console.error(`  ✗ ${label}${detail ? `: ${detail}` : ''}`);
  }
};

type Row = Record<string, string>;
const rows = async (table: string): Promise<Row[]> =>
  JSON.parse(
    await wp(
      'eval',
      `global $wpdb; echo wp_json_encode( $wpdb->get_results( "SELECT * FROM " . livix_saas_table( "${table}" ) . " ORDER BY id", ARRAY_A ) );`,
    ),
  );
/** The visitor and site limits start again (each check below sends several requests from 127.0.0.1). */
const resetLimits = () =>
  wp(
    'eval',
    'global $wpdb; $wpdb->query( "DELETE FROM $wpdb->options WHERE option_name LIKE \'%_transient_%dsb_lead_%\'" );',
  );
const post = (body: unknown, origin = BASE) =>
  fetch(`${BASE}/wp-json/dealstate/v1/lead`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });

/** Fills a form like a visitor; returns the values typed. */
async function fill(page: Page, key: string, arabic = false) {
  const form = page.locator(`form[data-dsb-form="${key}"]`).first();
  await form.scrollIntoViewIfNeeded();
  const typed: Record<string, string> = {};
  for (const input of await form.locator('input:not([type=hidden]):not([name=website]), select, textarea').all()) {
    const name = (await input.getAttribute('name')) ?? '';
    const type = (await input.getAttribute('type')) ?? (await input.evaluate((el) => el.tagName.toLowerCase()));
    if (!name || !(await input.isVisible())) continue;
    if (type === 'checkbox') {
      await input.check();
    } else if (type === 'select') {
      const values = await input
        .locator('option')
        .evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value).filter(Boolean));
      if (values.length) await input.selectOption((typed[name] = values[values.length - 1]!));
    } else {
      const value =
        type === 'tel'
          ? arabic
            ? '٠٥٠ ١٢٣ ٤٥٦٧'
            : '0551234567'
          : type === 'email'
            ? `lead.${key}@example.com`
            : type === 'date'
              ? '2027-03-15'
              : name === 'name'
                ? arabic
                  ? 'نورة السبيعي'
                  : `Visitor ${key}`
                : `Message for ${key}`;
      await input.fill((typed[name] = value));
    }
  }
  return { form, typed };
}

async function send(page: Page, key: string, arabic = false) {
  const { form, typed } = await fill(page, key, arabic);
  await page.waitForTimeout(1700); // a person takes longer than the bot threshold (1.5 s)
  const answer = page.waitForResponse((r) => r.url().includes('/dealstate/v1/lead'));
  await form.locator('[type=submit]').click();
  const response = await answer;
  await form.locator(':scope[data-state="success"], :scope[data-state="error"]').waitFor({ timeout: 10_000 });
  return { status: response.status(), state: await form.getAttribute('data-state'), typed, form };
}

await withPlugin(pluginArg, async (erp, flush) => {
  const browser = await chromium.launch();
  try {
    for (const design of designs) {
      console.log(`${design}`);
      await wp('theme', 'mod', 'set', 'dealstate_design', design);
      await wp('eval-file', 'wordpress/dealstate-theme/tests/content-roundtrip.php', design);
      await wp(
        'eval',
        `$b = (array) get_theme_mod( DealState\\Site\\Settings::MOD, array() ); $b["whatsapp"] = "${WHATSAPP}"; set_theme_mod( DealState\\Site\\Settings::MOD, $b );`,
      );
      await wp(
        'eval',
        'global $wpdb; $wpdb->query( "DELETE FROM " . livix_saas_table( "deals" ) ); $wpdb->query( "DELETE FROM " . livix_saas_table( "contacts" ) ); delete_option( LIVIX_ERP_PUSH_QUEUE ); delete_option( "dealstate_lead_spam" );',
      );
      await fetch(`${erp.url}/__mock/reset`, { method: 'POST' }).catch(() => undefined);
      const forms = JSON.parse(
        await wp('eval', 'echo wp_json_encode( DealState\\Site\\Settings::config()["forms"] );'),
      ) as Record<string, { erp: { category: string; opportunity_stage?: string } }>;
      // re-register the site after the reset
      await fetch(`${erp.url}/__mock/sites`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ id: SITE, secret: 'theme-test-secret-0123456789abcdef' }),
      });

      // Where each form is: the first English page of the site (its sitemap list) that shows it.
      const urls = (
        JSON.parse(await wp('eval', 'echo wp_json_encode( DealState\\Site\\Router::all_urls() );')) as string[]
      )
        .map((u) => new URL(new URL(u).pathname, BASE).href)
        .filter((u) => u.includes('/en/'));
      const where = new Map<string, string>();
      for (const url of urls) {
        const html = await (await fetch(url)).text();
        for (const m of html.matchAll(/data-dsb-form="([^"]+)" data-endpoint="([^"]+)"/g)) {
          if (!where.has(m[1]!)) where.set(m[1]!, url);
          if (m[2] !== '/wp-json/dealstate/v1/lead') check(false, `${url} posts to ${m[2]}`);
        }
      }
      const unused = Object.keys(forms).filter((k) => !where.has(k));
      check(
        where.size > 0,
        `forms on the pages: ${[...where.keys()].join(', ')}${unused.length ? ` (not on any page: ${unused.join(', ')})` : ''}`,
      );

      // Every form, as a visitor sends it, and one in Arabic.
      const page = await browser.newPage();
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      const sent: { key: string; name: string; phone: string; email: string }[] = [];
      for (const [key, url] of where) {
        await resetLimits();
        await page.goto(url);
        const result = await send(page, key);
        check(
          result.status === 200 && result.state === 'success',
          `${key} sent from ${new URL(url).pathname}`,
          `${result.status} ${result.state}`,
        );
        sent.push({ key, name: result.typed.name ?? '', phone: '+966551234567', email: result.typed.email ?? '' });
        if (shots) {
          mkdirSync(shots, { recursive: true });
          await result.form.screenshot({ path: join(shots, `${design}-${key}.png`) });
        }
      }
      const [arKey, arUrl] = [...where].find(([k]) => k === 'contact') ?? [...where][0]!;
      await resetLimits();
      await page.goto(arUrl.replace('/en/', '/ar/'));
      const ar = await send(page, arKey, true);
      check(ar.status === 200 && ar.state === 'success', `${arKey} sent in Arabic with Arabic-Indic digits`);
      sent.push({ key: arKey, name: 'نورة السبيعي', phone: '+966501234567', email: ar.typed.email ?? '' });

      // In the plugin's tables.
      const contacts = await rows('contacts');
      const deals = await rows('deals');
      check(contacts.length === sent.length, `${sent.length} contacts in the plugin`, `${contacts.length}`);
      sent.forEach((lead, i) => {
        const c = contacts[i];
        const want = forms[lead.key]!.erp;
        const ok =
          c &&
          c.source === 'website' &&
          c.name === lead.name &&
          c.phone === lead.phone &&
          c.email === lead.email &&
          JSON.parse(c.categories!)[0] === want.category &&
          c.tags!.split(',').includes(lead.key) &&
          c.internal_notes!.includes(lead.key === arKey && i === sent.length - 1 ? '/ar/' : '/en/');
        check(Boolean(ok), `contact ${i + 1} (${lead.key}) as sent`, JSON.stringify(c));
        const deal = deals.find((d) => Number(d.contact_id) === Number(c?.id));
        if (want.opportunity_stage)
          check(
            deal?.stage === want.opportunity_stage,
            `its deal at stage ${want.opportunity_stage}`,
            JSON.stringify(deal),
          );
        else check(!deal, 'no deal (the form has no stage)');
      });

      // Through the plugin's push to the ERP.
      await flush();
      const held = erp.state.contacts.get(SITE) ?? new Map();
      const heldDeals = erp.state.deals.get(SITE) ?? new Map();
      check(
        contacts.every((c) => {
          const r = held.get(Number(c.id)) as Record<string, unknown> | undefined;
          return r && r.source === 'website' && r.name === c.name && r.phone === c.phone && r.email === c.email;
        }) && held.size === contacts.length,
        `the ERP holds the ${contacts.length} contacts`,
        `${held.size}`,
      );
      check(
        deals.every((d) => {
          const r = heldDeals.get(Number(d.id)) as Record<string, unknown> | undefined;
          return r && r.stage === d.stage && Number(r.contact_id) === Number(d.contact_id);
        }) && heldDeals.size === deals.length,
        `the ERP holds the ${deals.length} deals`,
        `${heldDeals.size}`,
      );
      check(!erp.state.pushes.some((p) => p.status >= 300 && p.status !== 409), 'no push refused');

      // Bots: the honeypot filled, or a form sent too fast. Answered as sent; nothing stored.
      const before = contacts.length;
      const [key, url] = [...where][0]!;
      await resetLimits();
      await page.goto(url);
      await page
        .locator(`form[data-dsb-form="${key}"] input[name=website]`)
        .first()
        .evaluate((el) => ((el as HTMLInputElement).value = 'http://spam.example'));
      const bot = await send(page, key);
      check(bot.status === 200 && bot.state === 'success', 'a filled honeypot is answered like a person');
      const fast = await post({
        form: key,
        lang: 'en',
        page: '/en/',
        fields: { name: 'Fast Bot', phone: '0501234567' },
        hp: '',
        elapsed_ms: 300,
      });
      check(fast.status === 200, 'a too-fast form is answered like a person');
      check((await rows('contacts')).length === before, 'neither is stored');
      const spam = JSON.parse(await wp('option', 'get', 'dealstate_lead_spam', '--format=json')) as { count: number };
      check(spam.count === 2, 'both are counted as spam', JSON.stringify(spam));

      // A number the server refuses (the browser's pattern lets it through): shown at the field.
      await resetLimits();
      await page.goto(url);
      const { form } = await fill(page, key);
      await form.locator('input[type=tel]').first().fill('0400000000');
      await page.waitForTimeout(1700);
      await form.locator('[type=submit]').click();
      await form.locator('[data-error-for="phone"]:not(:empty)').first().waitFor({ timeout: 10_000 });
      check(true, 'a refused phone number is shown at the field');
      check((await rows('contacts')).length === before, 'and not stored');

      // Another site's page, and too many requests.
      await resetLimits();
      check((await post({ form: key }, 'https://other.example')).status === 403, 'another site may not post (403)');
      const statuses: number[] = [];
      for (let i = 0; i < 9; i++) statuses.push((await post('{}')).status);
      check(
        statuses.slice(0, 8).every((s) => s !== 429) && statuses[8] === 429,
        'the 9th request in ten minutes is refused (429)',
        statuses.join(','),
      );
      await resetLimits();

      // Without the plugin, leads are refused, not lost silently: the visitor sees an error.
      await wp('plugin', 'deactivate', 'livix-saas', '--quiet');
      await page.goto(url);
      const down = await send(page, key);
      check(
        down.status === 503 && down.state === 'error',
        'without the plugin the visitor sees an error (503)',
        `${down.status} ${down.state}`,
      );
      await wp('plugin', 'activate', 'livix-saas', '--quiet');

      // WhatsApp: the Customizer's number on every page, and a property's link names the property.
      await page.goto(`${BASE}/en/`);
      const wa = `https://wa.me/${WHATSAPP.replace(/\D/g, '')}`;
      check(
        (await page.locator(`a.fab-whatsapp[href="${wa}"]`).count()) === 1,
        'the WhatsApp button uses the Customizer number',
      );
      const property = urls.find((u) => /\/en\/propert(y|ies)\/[^/]+\/$/.test(u));
      if (property) {
        for (const lang of ['en', 'ar']) {
          await page.goto(property.replace('/en/', `/${lang}/`));
          const title = (await page.locator('h1').first().innerText()).trim();
          const hrefs = await page
            .locator(`a[href^="${wa}?text="]`)
            .evaluateAll((a) => a.map((x) => (x as HTMLAnchorElement).href));
          const text = hrefs.length ? decodeURIComponent(new URL(hrefs[0]!).searchParams.get('text') ?? '') : '';
          check(
            hrefs.length > 0 && text.includes(title),
            `${lang} property page: WhatsApp message names "${title}"`,
            text,
          );
        }
      }
      check(errors.length === 0, 'no script errors', errors.join(' | '));
      await page.close();
    }
  } finally {
    await browser.close();
  }
});
console.log(failed ? `✗ ${failed} check(s) failed` : '✓ leads reach the ERP through the plugin');
process.exit(failed ? 1 : 0);
