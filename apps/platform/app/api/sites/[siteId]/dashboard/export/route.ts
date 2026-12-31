/**
 * GET ?what=…: a file to keep or to use elsewhere. properties, leads, packages, invoices: CSV. backup: the site as
 * JSON. wordpress: content.xml, customizer.dat and Elementor templates for the DealState theme, with the media.
 */
import { zipFiles } from '@dsb/publisher';
import { loadTemplate } from '@dsb/renderer';
import type { SiteConfig, SiteContent } from '@dsb/schema';
import type { NextRequest } from 'next/server';
import { json, ownedSite } from '../../../../../../lib/api';
import { designMedia } from '../../../../../../lib/builder';
import { mediaRefs } from '../../../../../../lib/builder-model';
import { toCsv } from '../../../../../../lib/dashboard/model';
import { invoiceTotal } from '../../../../../../lib/dashboard/records';
import { listInvoices, listLeads, listPackages } from '../../../../../../lib/dashboard/store';
import { backup, propertiesCsv } from '../../../../../../lib/dashboard/transfer';
import { customizerDat, elementorTemplate, wxr } from '../../../../../../lib/dashboard/wp-export';
import { getDb } from '../../../../../../lib/db/index';
import { siteMediaFiles, type SiteRow } from '../../../../../../lib/sites';

export const runtime = 'nodejs';

const file = (name: string, type: string, body: string | Uint8Array) =>
  new Response(body as BodyInit, {
    headers: {
      'Content-Type': type,
      'Content-Disposition': `attachment; filename="${name}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });

const README = (design: string, live: boolean) => `DealState site for WordPress

1. Install and activate the DealState theme (dealstate-theme) in WordPress, with Elementor.
2. Import content.xml: Tools > Import > WordPress, or One Click Demo Import with a local file.
   It brings listings, projects, agents and the pages of the design "${design}".
3. customizer.dat sets the design, languages, brand and contact details (One Click Demo Import's Customizer file).
   Choose the logo and other pictures under Appearance > Customize.
4. elementor/*.json are the same pages as Elementor templates (Templates > Import Templates).
5. ${
  live
    ? 'Photos you uploaded are loaded from your published site.'
    : 'Photos you uploaded are in media/. Upload them to the WordPress media library, or publish the site first and export again: they are then loaded from it.'
}

Not included: blocks and styling that exist only in the visual builder, agencies, custom names and fields,
currencies and page addresses of your own.
Enquiries, packages and invoices are not in this file; export them as CSV from the dashboard.
`;

async function wordpress(site: SiteRow) {
  const db = getDb();
  const config = site.config as SiteConfig;
  const content = site.content as SiteContent;
  // The design as WordPress knows it: without the blocks that only the visual builder adds.
  const { manifest } = loadTemplate(site.templateId);
  const own = await siteMediaFiles(db, site.id);
  const shipped = new Set(designMedia(site.templateId).map((item) => item.path));
  const live = site.status === 'published' && Boolean(site.domain);
  const url = site.domain ?? 'https://your-site.example';
  const design = `https://your-site.example/wp-content/themes/dealstate-theme/dist/designs/${site.templateId}/demo/`;
  const uploaded = (ref: string) => ref.startsWith('media/') && (own.has(ref) || !shipped.has(ref));
  const media = (ref: string) => (uploaded(ref) && live ? `${url}/${ref}` : ref);
  const elementorMedia = (ref: string) =>
    ref.startsWith('media/') ? (uploaded(ref) && live ? `${url}/${ref}` : `${design}${ref}`) : ref;
  const files: { path: string; content: string | Buffer }[] = [
    { path: 'content.xml', content: wxr({ config, content, manifest, media, elementorMedia, url }) },
    { path: 'customizer.dat', content: customizerDat(config, site.templateId) },
    { path: 'README.txt', content: README(site.templateId, live) },
    ...Object.keys(config.pages).map((page) => ({
      path: `elementor/${page}.json`,
      content: JSON.stringify(elementorTemplate(config, manifest, page, elementorMedia), null, 2),
    })),
  ];
  if (!live)
    for (const ref of mediaRefs([config, content])) {
      const bytes = own.get(ref);
      if (bytes) files.push({ path: ref, content: bytes });
    }
  return file(`${site.erpSiteId}-wordpress.zip`, 'application/zip', zipFiles(files));
}

export async function GET(request: NextRequest, context: { params: Promise<{ siteId: string }> }) {
  const { siteId } = await context.params;
  const owned = await ownedSite(request, siteId, { limit: { name: 'dash-export', max: 200, windowMs: 3_600_000 } });
  if (owned.error) return owned.error;
  const { site } = owned;
  const db = getDb();
  const name = `${site.erpSiteId}-${new Date().toISOString().slice(0, 10)}`;
  const csv = (what: string, rows: unknown[][]) => file(`${name}-${what}.csv`, 'text/csv; charset=utf-8', toCsv(rows));
  switch (request.nextUrl.searchParams.get('what')) {
    case 'properties':
      return file(
        `${name}-properties.csv`,
        'text/csv; charset=utf-8',
        propertiesCsv((site.content as SiteContent).properties),
      );
    case 'leads': {
      const leads = await listLeads(db, siteId, 50_000);
      return csv('enquiries', [
        [
          'received_at',
          'name',
          'phone',
          'email',
          'purpose',
          'form',
          'status',
          'message',
          'property_id',
          'agent',
          'page',
          'source',
          'note',
        ],
        ...leads.map((l) => [
          l.receivedAt,
          l.name,
          l.phone,
          l.email,
          l.purpose,
          l.form,
          l.status,
          l.message,
          l.propertyId,
          l.agent,
          l.page,
          l.source,
          l.note,
        ]),
      ]);
    }
    case 'packages':
      return csv('packages', [
        ['name_en', 'name_ar', 'price_sar', 'period', 'listings', 'featured', 'active', 'about_en', 'about_ar'],
        ...(await listPackages(db, siteId)).map((p) => [
          p.nameEn,
          p.nameAr,
          p.priceSar,
          p.period,
          p.listings,
          p.featured,
          p.active,
          p.aboutEn,
          p.aboutAr,
        ]),
      ]);
    case 'invoices':
      return csv('invoices', [
        [
          'number',
          'customer',
          'email',
          'phone',
          'description',
          'amount_sar',
          'vat_percent',
          'vat_sar',
          'total_sar',
          'status',
          'issued_on',
          'due_on',
          'paid_on',
        ],
        ...(await listInvoices(db, siteId)).map((i) => {
          const { vat, total } = invoiceTotal(i);
          return [
            i.number,
            i.customer,
            i.email,
            i.phone,
            i.description,
            i.amountSar,
            i.vatPercent,
            vat,
            total,
            i.status,
            i.issuedOn,
            i.dueOn,
            i.paidOn,
          ];
        }),
      ]);
    case 'backup':
      return file(
        `${name}-backup.json`,
        'application/json',
        JSON.stringify(backup({ config: site.config as SiteConfig, content: site.content as SiteContent }), null, 2),
      );
    case 'wordpress':
      return wordpress(site);
    default:
      return json({ error: 'what' }, 400);
  }
}
