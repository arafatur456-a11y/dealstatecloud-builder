// Drives the platform in Chromium: sign-up → onboarding wizard → dashboard → preview (AR and EN) → form in the
// preview → sign out → wrong password → sign in. Fails on console errors and failed requests.
//   node scripts/qa-platform.mjs [--url http://localhost:3000] [--shots qa-shots/platform]
import { mkdirSync } from 'node:fs';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const arg = (name, fallback) => (args.includes(`--${name}`) ? args[args.indexOf(`--${name}`) + 1] : fallback);
const base = arg('url', 'http://localhost:3000');
const shots = arg('shots', '');
if (shots) mkdirSync(shots, { recursive: true });

const problems = [];
const fail = (message) => {
  problems.push(message);
  console.error(`✗ ${message}`);
};
const check = (ok, message) => (ok ? console.log(`✓ ${message}`) : fail(message));

const browser = await chromium.launch();
const context = await browser.newContext({ locale: 'en-US', viewport: { width: 1280, height: 900 } });
const page = await context.newPage();
page.on('console', (m) => m.type() === 'error' && fail(`console error on ${page.url()}: ${m.text()}`));
page.on('pageerror', (e) => fail(`page error on ${page.url()}: ${e.message}`));
// Next cancels its own prefetch / RSC requests when a navigation wins (net::ERR_ABORTED); that is not a fault.
page.on(
  'requestfailed',
  (r) => r.failure()?.errorText !== 'net::ERR_ABORTED' && fail(`request failed: ${r.url()} ${r.failure()?.errorText}`),
);
page.on('response', (r) => r.status() >= 500 && fail(`HTTP ${r.status()} ${r.url()}`));
const shot = async (name, target = page) =>
  shots && (await target.screenshot({ path: `${shots}/${name}.png`, fullPage: true }));

const email = `qa-${Date.now()}@example.com`;
const password = 'correct horse battery';

// Sign up
await page.goto(`${base}/`);
await shot('01-home');
await page.getByRole('banner').getByRole('link', { name: 'Get started' }).click();
await page.waitForURL('**/sign-up');
await page.getByLabel('Your name').fill('Noura Al-Harbi');
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password').fill('short');
await page.getByRole('button', { name: 'Create account' }).click();
await page.getByText('Use at least 10 characters.').waitFor();
check(true, 'sign-up refuses a short password');
await page.getByLabel('Password').fill(password);
await page.getByRole('button', { name: 'Create account' }).click();
await page.waitForURL('**/onboarding');
check(true, 'sign-up opens the onboarding wizard');

// Wizard
await shot('02-step-category');
await page.getByRole('button', { name: 'Next' }).click();
check(await page.getByText('This field is required.').isVisible(), 'the wizard asks for a category');
await page.getByText('Real estate developer').click();
await page.getByRole('button', { name: 'Next' }).click();
await page.getByRole('heading', { name: 'Choose a design' }).waitFor();
await page.getByText('Skyline', { exact: true }).click();
await shot('03-step-design');
await page.getByRole('button', { name: 'Next' }).click();
await page.getByLabel('Name in English').fill('Noura Homes');
await page.getByLabel('Name in Arabic').fill('نورة هومز');
await page.getByLabel('Tagline in English (optional)').fill('Homes for growing families');
await shot('04-step-brand');
await page.getByRole('button', { name: 'Next' }).click();
await page.getByLabel('Mobile number').fill('٠٥٥١٢٣٤٥٦٧');
await page.getByLabel('FAL licence number (optional)').fill('123');
await page.getByRole('button', { name: 'Create my website' }).click();
await page.getByText('Enter the 10-digit number.').waitFor();
check(true, 'the server checks the FAL number and shows it on the right step');
await page.getByLabel('FAL licence number (optional)').fill('');
await shot('05-step-contact');
await page.getByRole('button', { name: 'Create my website' }).click();
await page.waitForURL('**/dashboard?created=*');
await page.getByText('Your website is ready').waitFor();
const createdId = new URL(page.url()).searchParams.get('created');
const card = page.locator(`[data-site-id="${createdId}"]`);
const erpId = await card.getAttribute('data-site');
check(
  /^noura-homes(-\d+)?$/.test(erpId ?? ''),
  `the dashboard lists the new site with an ERP id from its name (${erpId})`,
);
await shot('06-dashboard');

// Preview, Arabic then English
const previewAr = await card.getByRole('link', { name: 'Arabic' }).getAttribute('href');
const preview = await context.newPage();
preview.on(
  'console',
  // The visit to a missing page logs its 404 on purpose.
  (m) =>
    m.type() === 'error' && !preview.url().includes('/nothing-here/') && fail(`preview console error: ${m.text()}`),
);
preview.on('requestfailed', (r) => fail(`preview request failed: ${r.url()}`));
const bad = [];
preview.on(
  'response',
  (r) => r.status() >= 400 && !r.url().endsWith('/favicon.ico') && bad.push(`${r.status()} ${r.url()}`),
);
await preview.goto(base + previewAr);
check((await preview.locator('html').getAttribute('dir')) === 'rtl', 'the Arabic preview is right to left');
check((await preview.title()).includes('نورة هومز'), 'the Arabic preview carries the Arabic brand name');
const logo = await preview.locator('header img').first().getAttribute('src');
check(Boolean(logo?.includes('/media/brand/logo-light.svg')), `the header shows the generated logo (${logo})`);
const tel = await preview.locator('a[href^="tel:"]').first().getAttribute('href');
check(tel === 'tel:+966551234567', `the phone typed in Arabic digits is normalised (${tel})`);
const outside = await preview.$$eval(
  'a[href^="/"]',
  (links, prefix) => links.map((a) => a.getAttribute('href')).filter((h) => !h.startsWith(prefix)),
  previewAr.replace(/ar\/$/, ''),
);
check(outside.length === 0, `every link stays inside the preview ${outside.slice(0, 3).join(' ')}`);
await preview.waitForTimeout(600);
await shot('07-preview-ar', preview);
await preview.locator('a[hreflang="en"], a[lang="en"]').first().click();
await preview.waitForURL('**/en/**');
check(
  (await preview.locator('html').getAttribute('lang')) === 'en',
  'the language switch leads to the English preview',
);
check((await preview.title()).includes('Noura Homes'), 'the English preview carries the English brand name');
await preview.goto(base + previewAr.replace(/ar\/$/, 'en/contact/'));
const form = preview.locator('form[data-dsb-form]').first();
await form.locator('input[name="name"]').fill('Test Visitor');
await form.locator('input[name="phone"]').fill('0500000001');
const consent = form.locator('input[name="consent"]');
if (await consent.count()) await consent.check();
await preview.waitForTimeout(1600);
await form.locator('button[type="submit"]').click();
await preview
  .waitForFunction(
    () => document.querySelector('form[data-dsb-form]')?.getAttribute('data-state') === 'success',
    null,
    { timeout: 5000 },
  )
  .then(
    () => check(true, 'a form in the preview is accepted (not sent to the ERP)'),
    async () => fail(`the preview form did not succeed (state ${await form.getAttribute('data-state')})`),
  );
await shot('08-preview-en-contact', preview);
const notFound = await preview.goto(base + previewAr.replace(/ar\/$/, 'en/nothing-here/'));
check(notFound.status() === 404, 'unknown preview pages answer 404 with the site’s 404 page');
check(
  bad.filter((b) => !b.includes('/nothing-here/')).length === 0,
  `no failed responses in the preview ${bad.join(' ')}`,
);
await preview.close();

// Another account cannot open this preview
const stranger = await browser.newContext();
const strangerPage = await stranger.newPage();
await strangerPage.goto(base + previewAr);
check(strangerPage.url().endsWith('/sign-in'), 'signed-out visitors are sent to sign-in, not to the preview');
await stranger.close();

// Language switch of the platform itself
await page.getByRole('button', { name: 'العربية' }).click();
await page.getByRole('heading', { name: 'مواقعي' }).waitFor();
check((await page.locator('html').getAttribute('dir')) === 'rtl', 'the platform switches to Arabic, right to left');
await shot('09-dashboard-ar');
await page.getByRole('button', { name: 'English' }).click();
await page.getByRole('heading', { name: 'My sites' }).waitFor();

// Sign out, wrong password, sign in
await page.getByRole('button', { name: 'Sign out' }).click();
await page.waitForURL(`${base}/`);
await page.goto(`${base}/dashboard`);
check(page.url().endsWith('/sign-in'), 'the dashboard needs a session');
await page.getByLabel('Email').fill(email);
await page.getByLabel('Password').fill('wrong password!!');
await page.getByRole('button', { name: 'Sign in' }).click();
await page.getByText('The email or password is not correct.').waitFor();
check(true, 'a wrong password is refused');
await page.getByLabel('Password').fill(password);
await page.getByRole('button', { name: 'Sign in' }).click();
await page.waitForURL('**/dashboard');
check(await page.locator(`[data-site-id="${createdId}"]`).isVisible(), 'signing in again shows the site');

// Phone width
await page.setViewportSize({ width: 390, height: 844 });
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
check(!overflow, 'the dashboard fits a 390 px phone without sideways scrolling');
await shot('10-dashboard-phone');

await browser.close();
if (problems.length) {
  console.error(`\n${problems.length} problem(s)`);
  process.exit(1);
}
console.log('\nPlatform QA passed');
