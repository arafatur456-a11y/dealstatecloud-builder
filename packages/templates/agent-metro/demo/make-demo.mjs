// agent-metro demo: a fictional data-led city agency with original art and nine listings.
// Market figures are illustrative only. Deterministic.
// Run: node packages/templates/agent-metro/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  agentFaq,
  agentForms,
  agentListings,
  agentPages,
  demoWriter,
  favicon,
  link,
  portrait,
  siteConfig,
  stat,
  towers,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#b9c6ff', '#dfe5ff', '#f5f7ff'],
  ground: '#d7d7d2',
  groundDark: '#c2c2bc',
  far: '#c9cfe6',
  wall: '#f4f4f2',
  wall2: '#dcdcd8',
  accent: '#1f4bff',
  glass: '#1b1f2e',
  tree: '#3e5a44',
  sun: '#f7ffd0',
  room: '#f1f1ef',
  floor: '#a7a39a',
  fabric: '#1f4bff',
  frame: '#0a0a0a',
  water: '#6f8fd9',
};
const place = {
  city: L('Riyadh', 'الرياض'),
  geo: [24.71, 46.67],
  districts: [L('Al Malqa', 'الملقا'), L('Al Olaya', 'العليا'), L('Al Narjis', 'النرجس'), L('Al Sahafa', 'الصحافة')],
};
const media = {
  wide: out.save('wide.svg', towers(1600, 1000, P, 101, 3)),
  team: out.save(
    'team.svg',
    portrait(
      1200,
      1500,
      { sky: ['#dfe5ff', '#f5f7ff'], accent: '#1f4bff', suit: '#0a0a0a', suitDark: '#000000', scarf: '#d7ff3a' },
      'b',
    ),
  ),
  logo: out.save('logo-light.svg', wordmark('NABD', '#0a0a0a', '#1f4bff', 320, 64, 'Arial, sans-serif')),
  logoDark: out.save('logo-dark.svg', wordmark('NABD', '#ffffff', '#d7ff3a', 320, 64, 'Arial, sans-serif')),
  favicon: out.save('favicon.svg', favicon('#0a0a0a', '#d7ff3a')),
  og: out.save('og.svg', towers(1200, 630, P, 102, 3)),
};
const properties = agentListings(out, P, place, 600);
const h = L;

const market = (uid) => ({
  uid,
  type: 'metro-market',
  data: {
    eyebrow: h('Market data', 'بيانات السوق'),
    title: h('The market by district', 'السوق حسب الحي'),
    intro: h(
      'Asking prices for villas and apartments in the districts we cover, updated every quarter.',
      'أسعار الطلب للفلل والشقق في الأحياء التي نغطيها، تُحدّث كل ربع سنة.',
    ),
    max: 9000,
    note: h('Illustrative figures for this demo site.', 'أرقام توضيحية لهذا الموقع التجريبي.'),
    items: [
      { name: h('Al Malqa', 'الملقا'), price: 7600, change: 6.4, trend: 'up', days: 34 },
      { name: h('Al Olaya', 'العليا'), price: 8400, change: 3.1, trend: 'up', days: 41 },
      { name: h('Al Narjis', 'النرجس'), price: 5200, change: 8.9, trend: 'up', days: 27 },
      { name: h('Al Sahafa', 'الصحافة'), price: 6100, change: -1.2, trend: 'down', days: 52 },
      { name: h('Hittin', 'حطين'), price: 7900, change: 0.4, trend: 'flat', days: 45 },
    ],
  },
});

const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'metro-hero',
        data: {
          eyebrow: h('Riyadh · residential', 'الرياض · سكني'),
          title: h('Know the market. Move first.', 'اعرف السوق. وتحرك أولاً.'),
          intro: h(
            'Homes for sale and rent in north Riyadh, priced with data and sold with speed.',
            'منازل للبيع والإيجار شمال الرياض، مسعّرة بالبيانات وتُباع بسرعة.',
          ),
          search: true,
          ticker: [
            { label: h('Al Malqa villas', 'فلل الملقا'), value: h('SAR 7,600/m²', '7,600 ر.س/م²'), trend: 'up' },
            { label: h('Al Olaya apartments', 'شقق العليا'), value: h('SAR 8,400/m²', '8,400 ر.س/م²'), trend: 'up' },
            { label: h('Average days to sell', 'متوسط أيام البيع'), value: h('38 days', '38 يوماً'), trend: 'down' },
            { label: h('Rents, 12 months', 'الإيجارات خلال 12 شهراً'), value: h('+5.2%', '+5.2%'), trend: 'up' },
            { label: h('Al Sahafa', 'الصحافة'), value: h('SAR 6,100/m²', '6,100 ر.س/م²'), trend: 'down' },
          ],
        },
      },
      {
        uid: 'featured',
        type: 'listings-grid',
        data: {
          eyebrow: h('Live listings', 'عروض حالية'),
          title: h('Just listed', 'أُدرجت للتو'),
          source: { filter: { status: 'available' }, sort: 'featured', limit: 3 },
          layout: 'grid',
          cta: link('All properties', 'جميع العقارات', '/properties'),
        },
      },
      market('market'),
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          items: [
            stat(38, '', 'Average days to sell', 'متوسط أيام البيع'),
            stat(99, '%', 'Of asking price', 'من السعر المطلوب'),
            stat(480, '+', 'Deals closed', 'صفقة مغلقة'),
            stat(24, 'h', 'Valuation turnaround', 'لإنجاز التقييم'),
          ],
        },
      },
      {
        uid: 'mortgage',
        type: 'mortgage',
        data: {
          eyebrow: h('Numbers first', 'الأرقام أولاً'),
          title: h('What will it cost a month?', 'كم سيكلف شهرياً؟'),
          price: 2400000,
          down: 20,
          rate: 5.5,
          years: 25,
        },
      },
      {
        uid: 'sold',
        type: 'sold-portfolio',
        data: {
          eyebrow: h('Closed', 'مغلقة'),
          title: h('Recent deals', 'صفقات حديثة'),
          source: { filter: { status: 'sold|rented' }, limit: 6 },
        },
      },
      {
        uid: 'viewing',
        type: 'viewing-cta',
        data: {
          eyebrow: h('Selling?', 'تبيع؟'),
          title: h('Get a data-backed valuation in 24 hours', 'احصل على تقييم مبني على البيانات خلال 24 ساعة'),
          text: h(
            'We compare your home with every comparable sale in the district.',
            'نقارن منزلك بكل صفقة مماثلة في الحي.',
          ),
          cta: link('Request a valuation', 'اطلب تقييماً', '/contact'),
          image: media.wide,
        },
      },
    ],
  },
  ...agentPages({
    image: media.wide,
    listingsTitle: h('Every listing, filtered your way', 'كل العروض كما تريد'),
    contactTitle: h('Talk to the team', 'تحدث إلى الفريق'),
    mortgage: { price: 2400000, down: 20, rate: 5.5, years: 25 },
  }),
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('About', 'من نحن'),
          title: h('An agency that reads the numbers', 'وكالة تقرأ الأرقام'),
          image: media.wide,
        },
      },
      {
        uid: 'bio',
        type: 'agent-bio',
        data: {
          eyebrow: h('Nabd Realty', 'نبض العقارية'),
          title: h('Analysts and agents on one desk', 'محللون ووسطاء على مكتب واحد'),
          image: media.team,
          stats: [
            stat(480, '+', 'Deals closed', 'صفقة مغلقة'),
            stat(38, '', 'Average days to sell', 'متوسط أيام البيع'),
          ],
          cta: link('Request a valuation', 'اطلب تقييماً', '/contact'),
        },
      },
      market('about-market'),
      agentFaq(),
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'nabd-demo',
    template: 'agent-metro',
    category: 'agent',
    brand: L('Nabd Realty', 'نبض العقارية'),
    tagline: L('Know the market. Move first.', 'اعرف السوق. وتحرك أولاً.'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'desk@nabd.example',
    address: L('Floor 9, Olaya Towers, Riyadh', 'الدور 9، أبراج العليا، الرياض'),
    seo: {
      title: L('Nabd Realty | Data-led agency in Riyadh', 'نبض العقارية | وكالة تعتمد على البيانات في الرياض'),
      description: L(
        'Homes for sale and rent in north Riyadh, priced with market data.',
        'منازل للبيع والإيجار شمال الرياض، مسعّرة ببيانات السوق.',
      ),
    },
    ogImage: media.og,
    forms: agentForms(),
    pages,
    fal: '1100000004',
    profile: {
      photo: media.team,
      title: L('Licensed real estate brokerage', 'مكتب وساطة عقارية مرخص'),
      bio: L(
        'Nabd pairs every agent with an analyst, so prices start from data rather than guesses.',
        'تقرن نبض كل وسيط بمحلل، ليبدأ التسعير من البيانات لا من التخمين.',
      ),
    },
  }),
  content: { projects: [], properties },
});
console.log('agent-metro demo written');
