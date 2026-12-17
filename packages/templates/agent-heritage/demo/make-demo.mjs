// agent-heritage demo: a fictional family agency rooted in Najd, with original art and nine listings.
// Deterministic. Run: node packages/templates/agent-heritage/demo/make-demo.mjs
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
  link,
  portrait,
  siteConfig,
  stat,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#e8c49a', '#f1d9b8', '#f7eadb'],
  ground: '#d2a878',
  groundDark: '#bf9060',
  far: '#d9b48a',
  wall: '#e2bf94',
  wall2: '#c9996a',
  accent: '#8e3b1f',
  glass: '#5a3a26',
  tree: '#2f5d50',
  sun: '#fff1dc',
  room: '#efdcc2',
  floor: '#a8724a',
  fabric: '#8e3b1f',
  frame: '#2a1c12',
  water: '#6e9a90',
};
const place = {
  city: L('Riyadh', 'الرياض'),
  geo: [24.73, 46.58],
  districts: [L('Al Diriyah', 'الدرعية'), L('Al Murabba', 'المربع'), L('Irqah', 'عرقة'), L('Al Nakheel', 'النخيل')],
};
const media = {
  door: out.save('door.svg', house(1200, 1500, P, 111, 'najdi')),
  wide: out.save('wide.svg', house(1600, 1000, P, 112, 'najdi')),
  founder: out.save(
    'founder.svg',
    portrait(
      1200,
      1500,
      { sky: ['#f1d9b8', '#f7eadb'], accent: '#8e3b1f', suit: '#f3ece0', suitDark: '#d9cdb8', scarf: '#b8322a' },
      'a',
    ),
  ),
  logo: out.save('logo-light.svg', wordmark('BAB NAJD', '#2a1c12', '#8e3b1f')),
  logoDark: out.save('logo-dark.svg', wordmark('BAB NAJD', '#ffffff', '#f0c9a0')),
  favicon: out.save('favicon.svg', favicon('#8e3b1f', '#f3e7d3')),
  og: out.save('og.svg', house(1200, 630, P, 113, 'najdi')),
};
const properties = agentListings(out, P, place, 700);
const h = L;

const values = (uid) => ({
  uid,
  type: 'heritage-values',
  data: {
    eyebrow: h('Our values', 'قيمنا'),
    title: h('What we hold to', 'ما نتمسك به'),
    motif: h('Asala', 'أصالة'),
    items: [
      {
        title: h('Our word', 'الكلمة'),
        text: h(
          'A handshake still means something. What we agree, we keep.',
          'ما زالت المصافحة تعني شيئاً. ما نتفق عليه نلتزم به.',
        ),
      },
      {
        title: h('Neighbours', 'الجيرة'),
        text: h(
          'Three generations in the same districts. We know the streets, and the people.',
          'ثلاثة أجيال في الأحياء نفسها. نعرف الشوارع ونعرف الناس.',
        ),
      },
      {
        title: h('Hospitality', 'الكرم'),
        text: h(
          'Every viewing starts with coffee and ends with an honest opinion.',
          'كل معاينة تبدأ بالقهوة وتنتهي برأي صادق.',
        ),
      },
    ],
  },
});

const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'heritage-hero',
        data: {
          eyebrow: h('A family agency since 1998', 'وكالة عائلية منذ 1998'),
          title: h('Rooted in the city', 'متجذرون في المدينة'),
          intro: h(
            'Homes, farms and plots across Riyadh and Diriyah, sold and let by a family that has lived here for generations.',
            'منازل ومزارع وأراضٍ في الرياض والدرعية، تبيعها وتؤجرها عائلة سكنت هنا لأجيال.',
          ),
          image: media.door,
          cta: link('Browse homes', 'تصفح المنازل', '/properties'),
          search: true,
        },
      },
      {
        uid: 'featured',
        type: 'listings-grid',
        data: {
          eyebrow: h('Available', 'متاحة'),
          title: h('Homes on our books', 'منازل لدينا'),
          source: { filter: { status: 'available|reserved' }, sort: 'featured', limit: 3 },
          layout: 'grid',
          cta: link('All properties', 'جميع العقارات', '/properties'),
        },
      },
      values('values'),
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          items: [
            stat(27, '', 'Years', 'عاماً'),
            stat(3, '', 'Generations', 'أجيال'),
            stat(1500, '+', 'Families served', 'عائلة خدمناها'),
            stat(6, '', 'Districts', 'أحياء'),
          ],
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Trust', 'الثقة'),
          title: h('Families who came back', 'عائلات عادت إلينا'),
          items: [
            {
              quote: h(
                'They sold my father’s house twenty years ago, and mine last spring.',
                'باعوا بيت والدي قبل عشرين عاماً، وباعوا بيتي في الربيع الماضي.',
              ),
              name: h('Fahad A.', 'فهد ع.'),
              role: h('Al Murabba', 'المربع'),
              rating: 5,
            },
            {
              quote: h('Straight talk on price and patience with our questions.', 'صراحة في السعر وصبر على أسئلتنا.'),
              name: h('Mona K.', 'منى ك.'),
              role: h('Al Nakheel', 'النخيل'),
              rating: 5,
            },
          ],
        },
      },
      {
        uid: 'sold',
        type: 'sold-portfolio',
        data: {
          eyebrow: h('Recently', 'مؤخراً'),
          title: h('Handed over', 'سُلّمت'),
          source: { filter: { status: 'sold|rented' }, limit: 6 },
        },
      },
      {
        uid: 'viewing',
        type: 'viewing-cta',
        data: {
          eyebrow: h('Visit', 'زيارة'),
          title: h('Coffee is on us', 'القهوة علينا'),
          text: h('Book a viewing and we will meet you at the door.', 'احجز معاينة وسنستقبلك عند الباب.'),
          cta: link('Book a viewing', 'احجز معاينة', '/contact'),
          image: media.wide,
        },
      },
    ],
  },
  ...agentPages({
    image: media.wide,
    listingsTitle: h('Homes, farms and plots', 'منازل ومزارع وأراضٍ'),
    contactTitle: h('Our door is open', 'بابنا مفتوح'),
  }),
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('About', 'من نحن'),
          title: h('Three generations, one family', 'ثلاثة أجيال، عائلة واحدة'),
          image: media.wide,
        },
      },
      {
        uid: 'bio',
        type: 'agent-bio',
        data: {
          eyebrow: h('Bab Najd Realty', 'باب نجد للعقار'),
          title: h('Started in a small office in Al Murabba', 'بدأنا في مكتب صغير في المربع'),
          name: h('Abdulaziz Al-Qahtani', 'عبدالعزيز القحطاني'),
          role: h('Managing partner', 'الشريك المدير'),
          image: media.founder,
          stats: [stat(27, '', 'Years', 'عاماً'), stat(1500, '+', 'Families served', 'عائلة خدمناها')],
        },
      },
      values('about-values'),
      agentFaq(),
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'bab-najd-demo',
    template: 'agent-heritage',
    category: 'agent',
    brand: L('Bab Najd Realty', 'باب نجد للعقار'),
    tagline: L('Rooted in the city', 'متجذرون في المدينة'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'majlis@babnajd.example',
    address: L('Al Murabba, near the old palace, Riyadh', 'المربع، قرب القصر القديم، الرياض'),
    seo: {
      title: L('Bab Najd Realty | Family agency in Riyadh', 'باب نجد للعقار | وكالة عائلية في الرياض'),
      description: L(
        'Homes, farms and plots for sale and rent across Riyadh and Diriyah.',
        'منازل ومزارع وأراضٍ للبيع والإيجار في الرياض والدرعية.',
      ),
    },
    ogImage: media.og,
    forms: agentForms(),
    pages,
    fal: '1100000005',
    profile: {
      photo: media.founder,
      title: L('Family real estate agency', 'وكالة عقارية عائلية'),
      bio: L(
        'Bab Najd has helped families in Riyadh buy, sell and rent homes since 1998.',
        'تساعد باب نجد العائلات في الرياض على شراء المنازل وبيعها وتأجيرها منذ 1998.',
      ),
    },
  }),
  content: { projects: [], properties },
});
console.log('agent-heritage demo written');
