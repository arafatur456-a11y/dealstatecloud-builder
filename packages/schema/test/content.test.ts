import { describe, expect, it } from 'vitest';
import { parseSiteContent } from '../src/index';
import { codes, paths, sample } from './helpers';

const developer = () => sample('developer').content;
const agent = () => sample('agent').content;

describe('content', () => {
  it('requires payment plans to add up to 100%', () => {
    const content = developer();
    content.projects[0].paymentPlans[0].milestones[2].percent = 30;
    const [first] = parseSiteContent(content).problems;
    expect(first).toMatchObject({ path: 'content.projects.0.paymentPlans.0.milestones', code: 'dsb.paymentPlanTotal' });
    expect(first!.message.en).toBe('The payment plan adds up to 90%, not 100%.');
  });

  it('accepts fractional percentages that add up to 100%', () => {
    const content = developer();
    content.projects[0].paymentPlans[0].milestones = [
      { label: { en: 'a', ar: 'أ' }, percent: 33.33 },
      { label: { en: 'b', ar: 'ب' }, percent: 33.33 },
      { label: { en: 'c', ar: 'ج' }, percent: 33.34 },
    ];
    expect(parseSiteContent(content).ok).toBe(true);
  });

  it('links masterplan zones and units to things that exist', () => {
    const content = developer();
    content.projects[0].masterplan.zones[0].unit = 'Z-999';
    content.projects[0].units[0].type = '5br';
    expect(codes(parseSiteContent(content).problems)).toEqual(['dsb.unknownRef', 'dsb.unknownUnit']);
  });

  it('needs a rent period exactly when the property is for rent', () => {
    const content = agent();
    content.properties[1].rent_period = null;
    content.properties[0].rent_period = 'monthly';
    expect(paths(parseSiteContent(content).problems)).toEqual([
      'content.properties.0.rent_period',
      'content.properties.1.rent_period',
    ]);
  });

  it('only marks sale properties sold and rent properties rented', () => {
    const content = agent();
    content.properties[1].status = 'sold';
    expect(codes(parseSiteContent(content).problems)).toEqual(['dsb.statusPurpose']);
  });

  it('keeps property ids and slugs unique, and project links valid', () => {
    const content = agent();
    content.properties[1].property_id = 101;
    content.properties[2].slug = 'obhur-villa-pool';
    content.properties[2].project = 'unknown-project';
    expect(paths(parseSiteContent(content).problems)).toEqual([
      'content.properties.1.property_id',
      'content.properties.2.slug',
      'content.properties.2.project',
    ]);
  });

  it('uses the ERP property field names', () => {
    const result = parseSiteContent(agent());
    if (!result.ok) throw new Error('expected valid');
    expect(result.value.properties[0]).toMatchObject({
      property_id: 101,
      price_sar: 3450000,
      bedrooms: 5,
      area_sqm: 420,
    });
  });
});
