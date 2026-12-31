/** Enquiries, packages and invoices: their rules, shared by the dashboard's pages and its server. */
import { z } from 'zod';
import type { InvoiceStatus, LeadStatus, PackagePeriod } from '../db/schema';

export const LEAD_STATUSES = ['new', 'contacted', 'qualified', 'won', 'lost'] as const satisfies readonly LeadStatus[];
export const PERIODS = ['once', 'monthly', 'quarterly', 'yearly'] as const satisfies readonly PackagePeriod[];
export const INVOICE_STATUSES = ['draft', 'sent', 'paid', 'cancelled'] as const satisfies readonly InvoiceStatus[];
export const WEBHOOK_EVENTS = [
  'lead.created',
  'property.created',
  'property.updated',
  'property.deleted',
  'site.published',
] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

const text = (max: number) => z.string().trim().max(max, 'tooLong').default('');
const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'date')
  .refine((v) => !Number.isNaN(Date.parse(v)), 'date');
const optionalDay = z.preprocess((v) => (v === '' || v === undefined ? null : v), day.nullable());
/** An amount left empty is missing, not zero. */
const money = z.preprocess(
  (v) => (typeof v === 'string' && !v.trim() ? undefined : v),
  z
    .union([z.undefined(), z.coerce.number('number').min(0, 'number').max(9_999_999_999, 'number')])
    .transform((v, ctx) => {
      if (v !== undefined) return v;
      ctx.addIssue({ code: 'custom', message: 'required' });
      return z.NEVER;
    }),
);
const optionalCount = z.preprocess(
  (v) => (v === '' || v === undefined ? null : v),
  z.coerce.number('number').int('number').min(0, 'number').max(100_000, 'number').nullable(),
);
const email = z.union([z.literal(''), z.email('email').max(254)]).default('');

export const leadInput = z
  .object({
    name: z.string('required').trim().min(1, 'required').max(160, 'tooLong'),
    phone: text(32),
    email,
    message: text(3000),
    propertyId: optionalCount,
    agent: text(80),
    status: z.enum(LEAD_STATUSES).default('new'),
    note: text(3000),
  })
  .refine((v) => v.phone || v.email, { path: ['phone'], message: 'contact' });

export const packageInput = z
  .object({
    nameEn: text(120),
    nameAr: text(120),
    aboutEn: text(500),
    aboutAr: text(500),
    priceSar: money,
    period: z.enum(PERIODS),
    listings: optionalCount,
    featured: optionalCount,
    active: z.coerce.boolean().default(true),
  })
  .refine((v) => v.nameEn || v.nameAr, { path: ['nameEn'], message: 'required' });

export const invoiceInput = z.object({
  number: text(32),
  customer: z.string('required').trim().min(1, 'required').max(160, 'tooLong'),
  email,
  phone: text(32),
  packageId: z.preprocess((v) => v || null, z.string().max(24).nullable()),
  description: text(500),
  amountSar: money,
  vatPercent: z.coerce.number('number').min(0, 'number').max(100, 'number').default(15),
  status: z.enum(INVOICE_STATUSES).default('draft'),
  issuedOn: day,
  dueOn: optionalDay,
  paidOn: optionalDay,
});

/** VAT and total to the halala. */
export function invoiceTotal(invoice: { amountSar: number; vatPercent: number }) {
  const amount = Math.round(invoice.amountSar * 100);
  const vat = Math.round((amount * invoice.vatPercent) / 100);
  return { vat: vat / 100, total: (amount + vat) / 100 };
}
export const isOverdue = (i: { status: InvoiceStatus; dueOn: string | null }, today: string) =>
  i.status === 'sent' && i.dueOn !== null && i.dueOn < today;
