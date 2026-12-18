/**
 * Checks what the WordPress theme read back in tests/content-roundtrip.php: the content must pass the platform's
 * schema, and the ERP records the theme gives livix-saas must equal the platform's records for the same content
 * (apps/platform/lib/erp-records.ts), links aside: WordPress has its own addresses.
 *
 *   npx tsx scripts/wp-content-check.ts <roundtrip.json>...
 */
import { readFileSync } from 'node:fs';
import { siteContentSchema, type SiteConfig } from '@dsb/schema';
import { erpRecords, type ErpRecord } from '../apps/platform/lib/erp-records';

let failed = 0;
for (const file of process.argv.slice(2)) {
  const data = JSON.parse(readFileSync(file, 'utf8')) as {
    design: string;
    lang: 'en' | 'ar';
    content: unknown;
    erp: ErpRecord[];
  };
  const parsed = siteContentSchema.safeParse(data.content);
  if (!parsed.success) {
    failed++;
    console.error(`${data.design}: schema: ${JSON.stringify(parsed.error.issues.slice(0, 5))}`);
    continue;
  }
  const config = { site: { domain: '', languages: { default: data.lang } } } as unknown as SiteConfig;
  const want = erpRecords(config, parsed.data, []);
  const problems: string[] = [];
  if (want.size !== data.erp.length) problems.push(`want ${want.size} records, got ${data.erp.length}`);
  for (const got of data.erp) {
    const expected = want.get(Number(got.property_id));
    if (!expected) {
      problems.push(`unexpected record ${got.property_id}`);
      continue;
    }
    const { url: _a, ...a } = expected;
    const { url, ...b } = got;
    if (JSON.stringify(Object.entries(a).sort()) !== JSON.stringify(Object.entries(b).sort())) {
      problems.push(`record ${got.property_id}:\n  want ${JSON.stringify(a)}\n  got  ${JSON.stringify(b)}`);
    }
    if (typeof url !== 'string' || !/^https?:\/\//.test(url)) problems.push(`record ${got.property_id}: url ${url}`);
  }
  if (problems.length) {
    failed++;
    console.error(`${data.design}: ${problems.length} problem(s)\n${problems.slice(0, 5).join('\n')}`);
  } else {
    console.log(`${data.design}: schema ok, ${data.erp.length} ERP records match the platform's`);
  }
}
process.exit(failed ? 1 : 0);
