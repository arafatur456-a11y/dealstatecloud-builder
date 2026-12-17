// agent-coast demo: a fictional seaside agency with original art and nine listings.
// Deterministic. Run: node packages/templates/agent-coast/demo/make-demo.mjs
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
  house,
  interior,
  link,
  portrait,
  siteConfig,
  stat,
  towers,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#8fc3e3', '#bfdff0', '#eef7fb'],
  ground: '#e9dcc3',
  groundDark: '#d9c8a6',
  far: '#a9cbe0',
  wall: '#ffffff',
  wall2: '#e3eef5',
  accent: '#f2b880',
  glass: '#3f86b5',
  tree: '#3f8a6b',
  sun: '#fff7e6',
  room: '#f4f9fc',
  floor: '#d8c3a0',
  fabric: '#0e6ba8',
  frame: '#0a3d62',
  water: '#2f8fc8',
};
const place = {
  city: L('Jeddah', 'جدة'),
  geo: [21.6, 39.11],
  districts: [L('Obhur', 'أبحر'), L('Al Shati', 'الشاطئ'), L('Al Hamra', 'الحمراء'), L('Al Zahra', 'الزهراء')],
};
const media = {
  hero: out.save('hero.svg', house(1600, 1000, P, 81, 'coastal')),
  wide: out.save('wide.svg', towers(1600, 1000, P, 82, 3)),
  areas: [
    out.save('area-1.svg', house(1200, 1500, P, 83, 'coastal')),
    out.save('area-2.svg', towers(1200, 1500, P, 84, 2)),
    out.save('area-3.svg', interior(1200, 1500, P, 85, 'pool')),
    out.save('area-4.svg', house(1200, 1500, P, 86, 'modern')),
  ],
  team: out.save(
    'team.svg',
    portrait(
      1200,
      1500,
      { sky: ['#bfdff0', '#eef7fb'], accent: '#0e6ba8', suit: '#0a3d62', suitDark: '#072a44', scarf: '#f2b880' },
      'a',
    ),
  ),
  logo: out.save('logo-light.svg', wordmark('MARSA HOMES', '#0f2233', '#0e6ba8', 320, 64, 'Arial, sans-serif')),
  logoDark: out.save('logo-dark.svg', wordmark('MARSA HOMES', '#ffffff', '#f2b880', 320, 64, 'Arial, sans-serif')),
  favicon: out.save('favicon.svg', favicon('#0e6ba8', '#f2b880')),
  og: out.save('og.svg', house(1200, 630, P, 87, 'coastal')),
};
const properties = agentListings(out, P, place, 400);
const h = L;

const areas = (uid) => ({
  uid,
  type: 'coast-areas',
  data: {
    eyebrow: h('Neighbourhoods', 'الأحياء'),
    title: h('Know the coast', 'اعرف الساحل'),
    items: [
      {
        name: h('Obhur', 'أبحر'),
        note: h('Marinas, beach clubs and villas with private jetties.', 'مراسٍ ونوادٍ شاطئية وفلل بمراسٍ خاصة.'),
        image: media.areas[0],
      },
      {
        name: h('Al Shati', 'الشاطئ'),
        note: h('Corniche towers and sea-view apartments.', 'أبراج الكورنيش وشقق بإطلالة بحرية.'),
        image: media.areas[1],
      },
      {
        name: h('Al Hamra', 'الحمراء'),
        note: h('Leafy streets close to the Corniche.', 'شوارع خضراء قريبة من الكورنيش.'),
        image: media.areas[2],
      },
      {
        name: h('Al Zahra', 'الزهراء'),
        note: h('Family villas near schools and parks.', 'فلل عائلية قرب المدارس والحدائق.'),
        image: media.areas[3],
      },
    ],
  },
});

const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'coast-hero',
        data: {
          eyebrow: h('Jeddah · Red Sea coast', 'جدة · ساحل البحر الأحمر'),
          title: h('Homes by the sea', 'منازل على البحر'),
          intro: h(
            'Villas, apartments and plots along the Jeddah coast, for sale and for rent.',
            'فلل وشقق وأراضٍ على ساحل جدة، للبيع والإيجار.',
          ),
          image: media.hero,
          search: true,
          cta: link('Browse all homes', 'تصفح كل المنازل', '/properties'),
        },
      },
      {
        uid: 'featured',
        type: 'listings-grid',
        data: {
          eyebrow: h('New this week', 'جديد هذا الأسبوع'),
          title: h('Fresh on the market', 'وصل حديثاً إلى السوق'),
          source: { filter: { status: 'available' }, sort: 'featured', limit: 3 },
          layout: 'grid',
          cta: link('All properties', 'جميع العقارات', '/properties'),
        },
      },
      areas('areas'),
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          items: [
            stat(15, '', 'Years on the coast', 'عاماً على الساحل'),
            stat(620, '+', 'Homes sold and let', 'منزلاً بيع وأُجّر'),
            stat(18, '', 'Agents', 'وسيطاً'),
            stat(4, '', 'Offices', 'مكاتب'),
          ],
        },
      },
      {
        uid: 'sold',
        type: 'sold-portfolio',
        data: {
          eyebrow: h('Recently closed', 'صفقات حديثة'),
          title: h('Sold and let', 'بيعت وأُجّرت'),
          source: { filter: { status: 'sold|rented' }, limit: 6 },
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Reviews', 'آراء'),
          title: h('What our clients say', 'ماذا يقول عملاؤنا'),
          items: [
            {
              quote: h(
                'They found us a sea-view flat within our budget in ten days.',
                'وجدوا لنا شقة بإطلالة بحرية ضمن ميزانيتنا خلال عشرة أيام.',
              ),
              name: h('Nawaf B.', 'نواف ب.'),
              role: h('Tenant, Al Shati', 'مستأجر، الشاطئ'),
              rating: 5,
            },
            {
              quote: h(
                'Clear advice on price, and the villa sold in a month.',
                'نصيحة واضحة في السعر، وبيعت الفيلا خلال شهر.',
              ),
              name: h('Hessa A.', 'حصة ع.'),
              role: h('Seller, Obhur', 'بائعة، أبحر'),
              rating: 5,
            },
          ],
        },
      },
      {
        uid: 'viewing',
        type: 'viewing-cta',
        data: {
          eyebrow: h('Viewings', 'المعاينات'),
          title: h('See it at sunset', 'شاهدها وقت الغروب'),
          text: h(
            'Evening and weekend viewings are the norm here, not the exception.',
            'المعاينات المسائية وفي عطلة الأسبوع هي القاعدة عندنا.',
          ),
          cta: link('Book a viewing', 'احجز معاينة', '/contact'),
          image: media.wide,
        },
      },
    ],
  },
  ...agentPages({
    image: media.wide,
    listingsTitle: h('Homes on the coast', 'منازل على الساحل'),
    contactTitle: h('Drop by the marina office', 'زورونا في مكتب المرسى'),
  }),
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('About', 'من نحن'),
          title: h('A coastal agency since 2011', 'وكالة ساحلية منذ 2011'),
          image: media.wide,
        },
      },
      {
        uid: 'bio',
        type: 'agent-bio',
        data: {
          eyebrow: h('Marsa Homes', 'مرسى للعقار'),
          title: h('Local agents who live by the sea', 'وسطاء محليون يسكنون قرب البحر'),
          image: media.team,
          stats: [
            stat(620, '+', 'Homes sold and let', 'منزلاً بيع وأُجّر'),
            stat(97, '%', 'Clients who recommend us', 'من العملاء يوصون بنا'),
          ],
          cta: link('Request a valuation', 'اطلب تقييماً', '/contact'),
        },
      },
      areas('about-areas'),
      agentFaq(),
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'marsa-demo',
    template: 'agent-coast',
    category: 'agent',
    brand: L('Marsa Homes', 'مرسى للعقار'),
    tagline: L('Homes by the sea', 'منازل على البحر'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'hello@marsa.example',
    address: L('Marina Walk, Obhur, Jeddah', 'ممشى المرسى، أبحر، جدة'),
    seo: {
      title: L('Marsa Homes | Coastal homes in Jeddah', 'مرسى للعقار | منازل ساحلية في جدة'),
      description: L(
        'Villas, apartments and plots for sale and rent along the Jeddah coast.',
        'فلل وشقق وأراضٍ للبيع والإيجار على ساحل جدة.',
      ),
    },
    ogImage: media.og,
    forms: agentForms(),
    pages,
    fal: '1100000002',
    profile: {
      photo: media.team,
      title: L('Licensed real estate brokerage', 'مكتب وساطة عقارية مرخص'),
      bio: L(
        'Marsa Homes is a team of eighteen agents covering the Jeddah coast from Al Hamra to Obhur.',
        'مرسى للعقار فريق من ثمانية عشر وسيطاً يغطي ساحل جدة من الحمراء حتى أبحر.',
      ),
    },
  }),
  content: { projects: [], properties },
});
console.log('agent-coast demo written');
