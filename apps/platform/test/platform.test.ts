/**
 * Platform logic against a real MariaDB/MySQL: accounts, sessions, rate limits, site creation, preview.
 * DSB_TEST_DATABASE_URL points at a database these tests may wipe (CI: a MariaDB service).
 */
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type mysql from 'mysql2/promise';
import { authenticate, createSession, deleteSession, registerUser, userForToken } from '../lib/auth';
import { decryptSecret, encryptSecret, hashPassword, verifyPassword } from '../lib/crypto';
import { createDb, type Db } from '../lib/db/index';
import { migrate } from '../lib/db/migrate';
import { sessions, sites } from '../lib/db/schema';
import { normalizePhone } from '../lib/phone';
import { renderPreview } from '../lib/preview';
import { hit } from '../lib/rate-limit';
import {
  buildStarterSite,
  createSite,
  deleteSite,
  erpIdFrom,
  listSites,
  onboardingSchema,
  siteForOwner,
  siteMediaFiles,
} from '../lib/sites';

process.env.DSB_ENCRYPTION_KEY ??= Buffer.alloc(32, 7).toString('base64');
const url = process.env.DSB_TEST_DATABASE_URL ?? 'mysql://dsb:dsb@127.0.0.1:3306/dsb_test';

const answers = (overrides: Record<string, string> = {}) =>
  onboardingSchema.parse({
    category: 'developer',
    templateId: 'dev-skyline',
    nameEn: 'Noura Homes',
    nameAr: 'نورة هومز',
    taglineEn: 'Homes for families',
    taglineAr: 'منازل للعائلات',
    defaultLang: 'ar',
    phone: '٠٥٥١٢٣٤٥٦٧',
    email: 'Sales@Noura.example',
    fal: '1234567890',
    ...overrides,
  });

describe('crypto, phone numbers, ERP ids', () => {
  it('hashes passwords with scrypt and checks them', async () => {
    const hash = await hashPassword('correct horse battery');
    expect(hash).toMatch(/^scrypt\$16384\$8\$1\$/);
    expect(await verifyPassword('correct horse battery', hash)).toBe(true);
    expect(await verifyPassword('wrong horse battery', hash)).toBe(false);
  });

  it('encrypts ERP keys so that changed data or another key fails', () => {
    const sealed = encryptSecret('k'.repeat(48));
    expect(sealed).not.toContain('kkkk');
    expect(decryptSecret(sealed)).toBe('k'.repeat(48));
    const [v, iv, tag, data] = sealed.split('.');
    const changed = `${data!.startsWith('A') ? 'B' : 'A'}${data!.slice(1)}`;
    expect(() => decryptSecret([v, iv, tag, changed].join('.'))).toThrow();
    expect(() => decryptSecret(sealed, Buffer.alloc(32, 1))).toThrow();
  });

  it('normalises Saudi numbers as people type them', () => {
    for (const input of ['0551234567', '٠٥٥١٢٣٤٥٦٧', '+966 55 123 4567', '00966551234567', '551234567'])
      expect(normalizePhone(input), input).toBe('+966551234567');
    expect(normalizePhone('+44 20 7946 0958')).toBe('+442079460958');
    expect(normalizePhone('12345')).toBeNull();
  });

  it('makes ERP site ids the ERP accepts', () => {
    expect(erpIdFrom('Noura Homes')).toBe('noura-homes');
    expect(erpIdFrom('  Al-Rajhi Développement & Co.  ')).toBe('al-rajhi-developpement-co');
    expect(erpIdFrom('نورة')).toBe('site');
    expect(erpIdFrom('x'.repeat(80))).toHaveLength(26);
  });
});

describe('starter site', () => {
  it('is the design demo with the customer brand, contact and licence, and valid', () => {
    const built = buildStarterSite(answers(), 'noura-homes');
    if (!built.ok) throw new Error(JSON.stringify(built.problems));
    const { config, content, media } = built.site;
    expect(config.site).toMatchObject({ id: 'noura-homes', category: 'developer', domain: null });
    expect(config.site.languages.default).toBe('ar');
    expect(config.brand.name).toEqual({ en: 'Noura Homes', ar: 'نورة هومز' });
    expect(config.brand.contact).toMatchObject({ phone: '+966551234567', email: 'sales@noura.example', social: {} });
    expect(config.brand.licenses).toEqual({ fal: '1234567890' });
    const all = JSON.stringify({ config, content });
    expect(all).not.toMatch(/Aurum|أوروم|aurum\.example/);
    expect(media.map((m) => m.path).sort()).toEqual([
      'media/brand/favicon.svg',
      'media/brand/logo-dark.svg',
      'media/brand/logo-light.svg',
    ]);
    expect(String(media[0]!.bytes)).toContain('نورة هومز');
  });

  it('refuses wrong answers with field codes the wizard shows', () => {
    const result = onboardingSchema.safeParse({
      category: 'developer',
      templateId: 'dev-skyline',
      nameEn: 'N',
      phone: '123',
      email: 'x',
      fal: '12',
    });
    expect(result.success).toBe(false);
    const codes = Object.fromEntries(result.error!.issues.map((i) => [i.path[0], i.message]));
    expect(codes).toMatchObject({
      nameEn: 'required',
      nameAr: 'required',
      phone: 'phone',
      email: 'email',
      fal: 'tenDigits',
    });
  });
});

describe('with the database', () => {
  let db: Db;
  let pool: mysql.Pool;

  beforeAll(async () => {
    ({ db, pool } = createDb(url));
    await pool.query('SET FOREIGN_KEY_CHECKS = 0');
    for (const table of [
      'publish_jobs',
      'site_deploy',
      'erp_outbox',
      'site_media',
      'sites',
      'sessions',
      'rate_limits',
      'users',
      'schema_migrations',
    ])
      await pool.query(`DROP TABLE IF EXISTS ${table}`);
    await pool.query('SET FOREIGN_KEY_CHECKS = 1');
    expect(await migrate(pool, join(import.meta.dirname, '..', 'migrations'))).toEqual([
      '0001_init.sql',
      '0002_builder.sql',
      '0003_erp_sync.sql',
      '0004_publish.sql',
      '0005_template_backup.sql',
      '0006_dashboard.sql',
    ]);
    expect(await migrate(pool, join(import.meta.dirname, '..', 'migrations'))).toEqual([]);
  });

  afterAll(async () => {
    await pool?.end();
  });

  const signUp = (email: string) =>
    registerUser(db, { name: 'Noura', email, password: 'correct horse battery', lang: 'ar' }).then((r) => {
      if (!r.ok) throw new Error(r.error);
      return r.user;
    });

  it('registers once per email and signs in only with the right password', async () => {
    const user = await signUp('noura@example.com');
    expect(
      await registerUser(db, { name: 'X', email: 'noura@example.com', password: 'x'.repeat(12), lang: 'en' }),
    ).toEqual({
      ok: false,
      error: 'email_taken',
    });
    expect(await authenticate(db, ' NOURA@example.com ', 'correct horse battery')).toMatchObject({ id: user.id });
    expect(await authenticate(db, 'noura@example.com', 'wrong')).toBeNull();
    expect(await authenticate(db, 'nobody@example.com', 'correct horse battery')).toBeNull();
  });

  it('keeps sessions as hashes, ends them, and ignores expired ones', async () => {
    const user = await signUp('session@example.com');
    const { token } = await createSession(db, user.id, { ip: '1.2.3.4' });
    const [stored] = await db.select().from(sessions);
    expect(stored!.id).not.toBe(token);
    expect((await userForToken(db, token))?.user.email).toBe('session@example.com');
    await deleteSession(db, token);
    expect(await userForToken(db, token)).toBeNull();

    const old = await createSession(db, user.id);
    await pool.query('UPDATE sessions SET expires_at = NOW() - INTERVAL 1 MINUTE');
    expect(await userForToken(db, old.token)).toBeNull();
    expect(await userForToken(db, 'made-up')).toBeNull();
  });

  it('counts hits per window across calls', async () => {
    const results = [];
    for (let i = 0; i < 4; i += 1) results.push(await hit(db, 'test:key', 3, 60_000));
    expect(results).toEqual([true, true, true, false]);
    await pool.query("UPDATE rate_limits SET window_start = NOW() - INTERVAL 2 MINUTE WHERE k = 'test:key'");
    expect(await hit(db, 'test:key', 3, 60_000)).toBe(true);
  });

  it('two people signing up or naming a site alike at the same moment both get a proper answer', async () => {
    const same = await Promise.all(
      [1, 2, 3].map(() =>
        registerUser(db, { name: 'Twin', email: 'twin@example.com', password: 'correct horse battery', lang: 'en' }),
      ),
    );
    expect(same.filter((r) => r.ok)).toHaveLength(1);
    const owner = await signUp('at-once@example.com');
    const named = { ...answers(), nameEn: 'Same Moment' };
    const made = await Promise.all([1, 2, 3, 4].map(() => createSite(db, owner.id, named)));
    expect(made.every((r) => r.ok)).toBe(true);
    const ids = (await listSites(db, owner.id)).map((s) => s.erpSiteId).sort();
    expect(ids).toEqual(['same-moment', 'same-moment-2', 'same-moment-3', 'same-moment-4']);
    for (const site of made) if (site.ok) await deleteSite(db, site.id, owner.id);
  });

  it('creates sites with unique ERP ids, an encrypted key, and only their owner can read them', async () => {
    const owner = await signUp('owner@example.com');
    const other = await signUp('other@example.com');
    const first = await createSite(db, owner.id, answers());
    const second = await createSite(db, owner.id, answers());
    if (!first.ok || !second.ok) throw new Error('site not created');
    const listed = await listSites(db, owner.id);
    expect(listed.map((s) => s.erpSiteId).sort()).toEqual(['noura-homes', 'noura-homes-2']);
    expect(await listSites(db, other.id)).toEqual([]);

    const row = await siteForOwner(db, first.id, owner.id);
    expect(row).toMatchObject({ templateId: 'dev-skyline', status: 'draft', category: 'developer' });
    expect(decryptSecret(row!.secretEnc)).toMatch(/^[A-Za-z0-9]{48}$/);
    expect(row!.siteUid).toMatch(/^[0-9a-f-]{36}$/);
    expect(await siteForOwner(db, first.id, other.id)).toBeNull();

    expect(await deleteSite(db, second.id, other.id)).toBe(false);
    expect(await deleteSite(db, second.id, owner.id)).toBe(true);
    expect((await siteMediaFiles(db, second.id)).size).toBe(0);
    expect(await db.select().from(sites)).toHaveLength(1);
  });

  it('renders the preview under /preview/<id>/ with the site media from the database', async () => {
    const owner = await signUp('preview@example.com');
    const created = await createSite(db, owner.id, answers());
    if (!created.ok) throw new Error('site not created');
    const row = (await siteForOwner(db, created.id, owner.id))!;
    const files = await renderPreview({ ...row, media: () => siteMediaFiles(db, row.id) });
    const home = String(files.get('ar/index.html'));
    expect(home).toContain('<html lang="ar" dir="rtl"');
    expect(home).toContain(`src="/preview/${row.id}/media/brand/logo-light.svg"`);
    expect(String(files.get('media/brand/logo-light.svg'))).toContain('نورة هومز');
    expect(files.has('media/hero-sky.svg')).toBe(true);
    // Cached per version: the same site and update time give the same result object.
    expect(await renderPreview({ ...row, media: () => siteMediaFiles(db, row.id) })).toBe(files);
  }, 30_000);
});
