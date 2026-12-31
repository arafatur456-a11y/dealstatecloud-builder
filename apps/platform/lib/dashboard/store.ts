/** The dashboard's own tables: enquiries, page views, packages and invoices of one site. */
import { and, count, desc, eq, gte, inArray, sql, sum } from 'drizzle-orm';
import { randomId } from '../crypto';
import type { Db } from '../db/index';
import { siteInvoices, siteLeads, sitePackages, siteViews, type LeadDetails } from '../db/schema';
import { invoiceInput, leadInput, packageInput } from './records';

export type Errors = Record<string, string>;
export type Saved =
  { ok: true; id: string } | { ok: false; reason: 'not-found' } | { ok: false; reason: 'invalid'; errors: Errors };
const errorsOf = (issues: { path: PropertyKey[]; message: string }[]): Saved => ({
  ok: false,
  reason: 'invalid',
  errors: Object.fromEntries(issues.map((i) => [String(i.path[0] ?? ''), i.message])),
});
const affected = (result: unknown) => (result as [{ affectedRows: number }])[0].affectedRows;
const duplicate = (error: unknown) =>
  ((error as { cause?: { errno?: number } }).cause?.errno ?? (error as { errno?: number }).errno) === 1062;

/* ------------------------------------------------------------------ enquiries */

export async function listLeads(db: Db, siteId: string, limit = 2000) {
  const rows = await db
    .select()
    .from(siteLeads)
    .where(eq(siteLeads.siteId, siteId))
    .orderBy(desc(siteLeads.receivedAt))
    .limit(limit);
  return rows.map(({ siteId: _site, sourceKey: _key, receivedAt, updatedAt: _at, ...lead }) => ({
    ...lead,
    message: lead.message ?? '',
    note: lead.note ?? '',
    receivedAt: receivedAt.toISOString(),
  }));
}
export type LeadView = Awaited<ReturnType<typeof listLeads>>[number];

export async function saveLead(db: Db, siteId: string, id: string | null, input: unknown): Promise<Saved> {
  const parsed = leadInput.safeParse(input);
  if (!parsed.success) return errorsOf(parsed.error.issues);
  const now = new Date();
  const values = { ...parsed.data, updatedAt: now };
  if (id) {
    const result = await db
      .update(siteLeads)
      .set(values)
      .where(and(eq(siteLeads.siteId, siteId), eq(siteLeads.id, id)));
    return affected(result) ? { ok: true, id } : { ok: false, reason: 'not-found' };
  }
  const key = randomId();
  await db.insert(siteLeads).values({
    ...values,
    id: key,
    siteId,
    sourceKey: key,
    source: 'manual',
    form: '',
    purpose: 'contact',
    details: {},
    lang: 'ar',
    page: '',
    receivedAt: now,
  });
  return { ok: true, id: key };
}

/** Status of one or many enquiries, or their removal. */
export async function changeLeads(db: Db, siteId: string, ids: string[], change: { status: string } | 'delete') {
  if (!ids.length) return 0;
  const where = and(eq(siteLeads.siteId, siteId), inArray(siteLeads.id, ids));
  if (change === 'delete') return affected(await db.delete(siteLeads).where(where));
  const status = leadInput.shape.status.parse(change.status);
  return affected(await db.update(siteLeads).set({ status, updatedAt: new Date() }).where(where));
}

/** A lead as the bridge stores it (packages/bridge-php/php/lib/lead.php), checked field by field. */
export interface SentLead {
  id: number;
  lead: Record<string, unknown>;
}
const string = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '');
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const strings = (value: unknown) =>
  Object.fromEntries(
    Object.entries(record(value))
      .slice(0, 20)
      .map(([k, v]) => [k.slice(0, 40), string(v, 200)]),
  );

/** Stores a published site's enquiries. One that is known already is left as the owner has it. */
export async function receiveLeads(db: Db, siteId: string, sent: SentLead[]) {
  const added: { id: string; name: string; phone: string; email: string; purpose: string; page: string }[] = [];
  for (const { id: number, lead } of sent) {
    const contact = record(lead.contact);
    const answers = (Array.isArray(lead.answers) ? lead.answers : []).slice(0, 30).map((raw) => {
      const answer = record(raw);
      const label = record(answer.label);
      return {
        name: string(answer.name, 60),
        kind: string(answer.kind, 20),
        label: { en: string(label.en, 80), ar: string(label.ar, 80) },
        value: typeof answer.value === 'boolean' ? answer.value : string(answer.value, 3000),
      };
    });
    const context = strings(lead.context);
    const title = record(lead.title);
    const property = /^\d{1,9}$/.exec(context.property ?? '')?.[0];
    const details: LeadDetails = {
      answers: answers
        .filter((a) => !['name', 'phone', 'email'].includes(a.name) && a.kind !== 'textarea' && a.value !== '')
        .map(({ label, value }) => ({ label, value })),
      context,
      utm: strings(lead.utm),
    };
    const now = new Date();
    const at = Number(lead.at) > 0 ? new Date(Math.min(Number(lead.at) * 1000, now.getTime())) : now;
    const row = {
      id: randomId(),
      siteId,
      sourceKey: `site-${number}`,
      source: 'website' as const,
      form: string(title.en, 80) || string(lead.form, 80),
      purpose: string(lead.purpose, 32) || 'contact',
      name: string(contact.name, 160) || '—',
      phone: string(contact.phone, 32),
      email: string(contact.email, 254),
      message:
        answers
          .filter((a) => a.kind === 'textarea' && a.value)
          .map((a) => a.value)
          .join('\n\n') || null,
      details,
      propertyId: property ? Number(property) : null,
      agent: string(context.agent, 80),
      lang: lead.lang === 'en' ? ('en' as const) : ('ar' as const),
      page: string(lead.page, 400),
      status: 'new' as const,
      note: null,
      receivedAt: at,
      updatedAt: now,
    };
    try {
      await db.insert(siteLeads).values(row);
      added.push({
        id: row.id,
        name: row.name,
        phone: row.phone,
        email: row.email,
        purpose: row.purpose,
        page: row.page,
      });
    } catch (error) {
      if (!duplicate(error)) throw error;
    }
  }
  return added;
}

export async function countNewLeads(db: Db, siteIds: string[]): Promise<number> {
  if (!siteIds.length) return 0;
  const [row] = await db
    .select({ n: count() })
    .from(siteLeads)
    .where(and(inArray(siteLeads.siteId, siteIds), eq(siteLeads.status, 'new')));
  return row?.n ?? 0;
}

/* ------------------------------------------------------------------ views */

const dayOf = (date: Date) => date.toISOString().slice(0, 10);

export async function countView(db: Db, siteId: string, path: string, now = new Date()) {
  await db
    .insert(siteViews)
    .values({ siteId, day: dayOf(now), path: path.slice(0, 190), views: 1 })
    .onDuplicateKeyUpdate({ set: { views: sql`${siteViews.views} + 1` } });
}

export async function siteNumbers(db: Db, siteId: string, days = 30, now = new Date()) {
  const from = dayOf(new Date(now.getTime() - (days - 1) * 86_400_000));
  const mine = and(eq(siteViews.siteId, siteId), gte(siteViews.day, from));
  const [byDay, top, [leads], [fresh]] = await Promise.all([
    db
      .select({ day: siteViews.day, views: sum(siteViews.views).mapWith(Number) })
      .from(siteViews)
      .where(mine)
      .groupBy(siteViews.day),
    db
      .select({ path: siteViews.path, views: sum(siteViews.views).mapWith(Number) })
      .from(siteViews)
      .where(mine)
      .groupBy(siteViews.path)
      .orderBy(desc(sum(siteViews.views)))
      .limit(5),
    db
      .select({ n: count() })
      .from(siteLeads)
      .where(and(eq(siteLeads.siteId, siteId), gte(siteLeads.receivedAt, new Date(`${from}T00:00:00Z`)))),
    db
      .select({ n: count() })
      .from(siteLeads)
      .where(and(eq(siteLeads.siteId, siteId), eq(siteLeads.status, 'new'))),
  ]);
  const known = new Map(byDay.map((r) => [String(r.day), r.views]));
  const series = Array.from({ length: days }, (_, i) => {
    const day = dayOf(new Date(now.getTime() - (days - 1 - i) * 86_400_000));
    return { day, views: known.get(day) ?? 0 };
  });
  return {
    series,
    views: series.reduce((total, d) => total + d.views, 0),
    top,
    leads: leads?.n ?? 0,
    newLeads: fresh?.n ?? 0,
  };
}

/* ------------------------------------------------------------------ packages and invoices */

export async function listPackages(db: Db, siteId: string) {
  const rows = await db
    .select()
    .from(sitePackages)
    .where(eq(sitePackages.siteId, siteId))
    .orderBy(sitePackages.createdAt);
  return rows.map(({ siteId: _s, createdAt: _c, updatedAt: _u, ...row }) => row);
}
export type PackageView = Awaited<ReturnType<typeof listPackages>>[number];

export async function savePackage(db: Db, siteId: string, id: string | null, input: unknown): Promise<Saved> {
  const parsed = packageInput.safeParse(input);
  if (!parsed.success) return errorsOf(parsed.error.issues);
  const now = new Date();
  if (id) {
    const result = await db
      .update(sitePackages)
      .set({ ...parsed.data, updatedAt: now })
      .where(and(eq(sitePackages.siteId, siteId), eq(sitePackages.id, id)));
    return affected(result) ? { ok: true, id } : { ok: false, reason: 'not-found' };
  }
  const key = randomId();
  await db.insert(sitePackages).values({ ...parsed.data, id: key, siteId, createdAt: now, updatedAt: now });
  return { ok: true, id: key };
}
export const deletePackage = (db: Db, siteId: string, id: string) =>
  db.delete(sitePackages).where(and(eq(sitePackages.siteId, siteId), eq(sitePackages.id, id)));

export async function listInvoices(db: Db, siteId: string) {
  const rows = await db
    .select()
    .from(siteInvoices)
    .where(eq(siteInvoices.siteId, siteId))
    .orderBy(desc(siteInvoices.issuedOn), desc(siteInvoices.createdAt))
    .limit(5000);
  return rows.map(({ siteId: _s, createdAt: _c, updatedAt: _u, ...row }) => row);
}
export type InvoiceView = Awaited<ReturnType<typeof listInvoices>>[number];

/** Creates or changes an invoice. One without a number gets the year's next: INV-2026-0001. */
export async function saveInvoice(db: Db, siteId: string, id: string | null, input: unknown): Promise<Saved> {
  const parsed = invoiceInput.safeParse(input);
  if (!parsed.success) return errorsOf(parsed.error.issues);
  const now = new Date();
  const data = { ...parsed.data, paidOn: parsed.data.status === 'paid' ? (parsed.data.paidOn ?? dayOf(now)) : null };
  const own = Boolean(data.number);
  for (let attempt = 0; attempt < 5; attempt += 1) {
    if (!own) {
      const prefix = `INV-${data.issuedOn.slice(0, 4)}-`;
      const [last] = await db
        .select({ number: siteInvoices.number })
        .from(siteInvoices)
        .where(and(eq(siteInvoices.siteId, siteId), sql`${siteInvoices.number} REGEXP ${`^${prefix}[0-9]+$`}`))
        .orderBy(desc(sql`CAST(SUBSTRING(${siteInvoices.number}, ${prefix.length + 1}) AS UNSIGNED)`))
        .limit(1);
      data.number = `${prefix}${String(Number(last?.number.slice(prefix.length) ?? 0) + 1).padStart(4, '0')}`;
    }
    try {
      if (id) {
        const result = await db
          .update(siteInvoices)
          .set({ ...data, updatedAt: now })
          .where(and(eq(siteInvoices.siteId, siteId), eq(siteInvoices.id, id)));
        return affected(result) ? { ok: true, id } : { ok: false, reason: 'not-found' };
      }
      const key = randomId();
      await db.insert(siteInvoices).values({ ...data, id: key, siteId, createdAt: now, updatedAt: now });
      return { ok: true, id: key };
    } catch (error) {
      if (!duplicate(error)) throw error;
      if (own) return { ok: false, reason: 'invalid', errors: { number: 'taken' } };
    }
  }
  return { ok: false, reason: 'invalid', errors: { number: 'taken' } };
}
export const deleteInvoice = (db: Db, siteId: string, id: string) =>
  db.delete(siteInvoices).where(and(eq(siteInvoices.siteId, siteId), eq(siteInvoices.id, id)));

/* ------------------------------------------------------------------ sample records */

/** Rows to look around with, only where a module is empty; marked as samples and never made up as real activity. */
export async function addSamples(
  db: Db,
  siteId: string,
  what: 'leads' | 'billing',
  now = new Date(),
): Promise<boolean> {
  const ago = (days: number) => new Date(now.getTime() - days * 86_400_000);
  if (what === 'leads') {
    if ((await listLeads(db, siteId, 1)).length) return false;
    const rows = [
      [
        'Sample: Sara',
        '+966500000001',
        'viewing',
        'new',
        0,
        'I would like to visit this week. / أرغب في الزيارة هذا الأسبوع.',
      ],
      ['Sample: Omar', '+966500000002', 'contact', 'contacted', 2, 'Is the price negotiable? / هل السعر قابل للتفاوض؟'],
      ['Sample: Lina', '+966500000003', 'valuation', 'qualified', 5, 'What is my villa worth? / كم تساوي فيلتي؟'],
    ] as const;
    await db.insert(siteLeads).values(
      rows.map(([name, phone, purpose, status, days, message]) => {
        const id = randomId();
        return {
          id,
          siteId,
          sourceKey: `sample-${id}`,
          source: 'sample' as const,
          form: '',
          purpose,
          name,
          phone,
          email: '',
          message,
          details: {},
          propertyId: null,
          agent: '',
          lang: 'en' as const,
          page: '',
          status,
          note: null,
          receivedAt: ago(days),
          updatedAt: now,
        };
      }),
    );
    return true;
  }
  if ((await listPackages(db, siteId)).length || (await listInvoices(db, siteId)).length) return false;
  const packages = [
    { nameEn: 'Sample: Basic', nameAr: 'نموذج: الأساسية', priceSar: 199, listings: 10, featured: 1 },
    { nameEn: 'Sample: Professional', nameAr: 'نموذج: الاحترافية', priceSar: 499, listings: 50, featured: 5 },
  ];
  const ids: string[] = [];
  for (const p of packages) {
    const saved = await savePackage(db, siteId, null, { ...p, period: 'monthly', active: true });
    if (saved.ok) ids.push(saved.id);
  }
  await saveInvoice(db, siteId, null, {
    customer: 'Sample customer / عميل نموذجي',
    packageId: ids[0],
    description: 'Sample: Basic, 1 month / نموذج: الأساسية، شهر',
    amountSar: 199,
    vatPercent: 15,
    status: 'draft',
    issuedOn: dayOf(now),
    dueOn: dayOf(ago(-14)),
  });
  return true;
}
