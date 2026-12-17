// agent-atelier demo: a fictional boutique agency with warm original art and nine listings.
// Deterministic. Run: node packages/templates/agent-atelier/demo/make-demo.mjs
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
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#e9cdb4', '#f2e0cf', '#f8eee4'],
  ground: '#d8c2a6',
  groundDark: '#c6aa88',
  far: '#dcc3a8',
  wall: '#f4ebe0',
  wall2: '#e2d2bf',
  accent: '#b8754f',
  glass: '#6b5848',
  tree: '#6f7a4f',
  sun: '#fff3e2',
  room: '#f1e7da',
  floor: '#b38d68',
  fabric: '#7a4a2e',
  frame: '#2b2420',
  water: '#7fa3a0',
};
const place = {
  city: L('Al Khobar', 'الخبر'),
  geo: [26.28, 50.2],
  districts: [
    L('Al Rakah', 'الراكة'),
    L('Al Olaya', 'العليا'),
    L('Al Hizam Al Akhdar', 'الحزام الأخضر'),
    L('Al Corniche', 'الكورنيش'),
  ],
};
const media = {
  main: out.save('hero-1.svg', interior(1200, 1500, P, 91, 'majlis')),
  two: out.save('hero-2.svg', house(1200, 1500, P, 92, 'najdi')),
  three: out.save('hero-3.svg', interior(1200, 1500, P, 93, 'kitchen')),
  wide: out.save('wide.svg', house(1600, 1000, P, 94, 'modern')),
  founder: out.save(
    'founder.svg',
    portrait(
      1200,
      1500,
      { sky: ['#e9cdb4', '#f8eee4'], accent: '#7a4a2e', suit: '#5b3a26', suitDark: '#3b2518', scarf: '#d8c2a6' },
      'a',
    ),
  ),
  logo: out.save('logo-light.svg', wordmark('DAR AL-TEEN', '#2b2420', '#7a4a2e')),
  logoDark: out.save('logo-dark.svg', wordmark('DAR AL-TEEN', '#ffffff', '#e0b08f')),
  favicon: out.save('favicon.svg', favicon('#7a4a2e', '#f4ebe0')),
  og: out.save('og.svg', house(1200, 630, P, 95, 'najdi')),
};
const properties = agentListings(out, P, place, 500);
const h = L;

const services = (uid) => ({
  uid,
  type: 'atelier-services',
  data: {
    eyebrow: h('Services', 'الخدمات'),
    title: h('How we can help', 'كيف نساعدك'),
    intro: h(
      'A small studio, so every client works with a partner, not a call centre.',
      'استوديو صغير، لذا يعمل كل عميل مع شريك لا مع مركز اتصال.',
    ),
    cta: link('Request a valuation', 'اطلب تقييماً', '/contact'),
    items: [
      {
        title: h('Selling', 'البيع'),
        text: h(
          'Pricing from real sales nearby, professional photography and a short list of serious buyers.',
          'تسعير مبني على صفقات قريبة فعلية، وتصوير احترافي، وقائمة قصيرة من المشترين الجادين.',
        ),
      },
      {
        title: h('Letting', 'التأجير'),
        text: h(
          'Tenant checks, Ejar contracts and a single point of contact for the whole lease.',
          'التحقق من المستأجرين وعقود إيجار وجهة تواصل واحدة طوال مدة العقد.',
        ),
      },
      {
        title: h('Buying', 'الشراء'),
        text: h(
          'We search on and off the market and negotiate on your side only.',
          'نبحث داخل السوق وخارجه ونفاوض لصالحك فقط.',
        ),
      },
      {
        title: h('Interiors advice', 'استشارات التصميم الداخلي'),
        text: h(
          'Small changes before listing that help a home sell faster.',
          'تعديلات بسيطة قبل العرض تساعد على بيع المنزل أسرع.',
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
        type: 'atelier-hero',
        data: {
          eyebrow: h('Boutique agency · Al Khobar', 'وكالة بوتيك · الخبر'),
          title: h('Homes with character', 'منازل لها طابع'),
          intro: h(
            'A small, independent agency for homes with good bones: courtyard villas, renovated classics and quiet apartments by the sea.',
            'وكالة صغيرة مستقلة لمنازل أصيلة: فلل بأفنية، ومنازل كلاسيكية مجددة، وشقق هادئة قرب البحر.',
          ),
          image: media.main,
          image2: media.two,
          image3: media.three,
          cta: link('See the collection', 'شاهد المجموعة', '/properties'),
          search: true,
        },
      },
      {
        uid: 'featured',
        type: 'listings-grid',
        data: {
          eyebrow: h('The collection', 'المجموعة'),
          title: h('Homes we love right now', 'منازل نحبها الآن'),
          source: { filter: { status: 'available|reserved' }, sort: 'featured', limit: 3 },
          layout: 'grid',
          cta: link('All properties', 'جميع العقارات', '/properties'),
        },
      },
      services('services'),
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Kind words', 'كلمات طيبة'),
          title: h('From people we have helped', 'ممن ساعدناهم'),
          items: [
            {
              quote: h(
                'They understood why we loved the house and found buyers who loved it too.',
                'فهموا لماذا أحببنا المنزل ووجدوا مشترين أحبوه أيضاً.',
              ),
              name: h('Dalal F.', 'دلال ف.'),
              role: h('Seller, Al Rakah', 'بائعة، الراكة'),
              rating: 5,
            },
            {
              quote: h(
                'Honest about every flaw, which is exactly why we trusted them.',
                'صادقون في كل عيب، ولهذا وثقنا بهم.',
              ),
              name: h('Omar S.', 'عمر س.'),
              role: h('Buyer, Al Corniche', 'مشترٍ، الكورنيش'),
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
          title: h('Found new owners', 'وجدت ملاكاً جدداً'),
          source: { filter: { status: 'sold|rented' }, limit: 6 },
        },
      },
      {
        uid: 'viewing',
        type: 'viewing-cta',
        data: {
          eyebrow: h('Private viewing', 'معاينة خاصة'),
          title: h('Come for coffee, stay for the house', 'تعال لفنجان قهوة وابقَ من أجل المنزل'),
          text: h('Viewings are unhurried and always accompanied.', 'معاينات هادئة وبمرافقة دائماً.'),
          cta: link('Book a viewing', 'احجز معاينة', '/contact'),
          image: media.wide,
        },
      },
    ],
  },
  ...agentPages({
    image: media.wide,
    listingsTitle: h('The collection', 'المجموعة'),
    contactTitle: h('Visit the studio', 'زر الاستوديو'),
  }),
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: { eyebrow: h('About', 'من نحن'), title: h('Small on purpose', 'صغار عن قصد'), image: media.wide },
      },
      {
        uid: 'bio',
        type: 'agent-bio',
        data: {
          eyebrow: h('Founder', 'المؤسِّسة'),
          title: h('Started by an architect who loved old houses', 'أسستها معمارية تعشق البيوت القديمة'),
          name: h('Noura Al-Dossary', 'نورة الدوسري'),
          role: h('Founder and licensed broker', 'المؤسِّسة ووسيطة مرخصة'),
          image: media.founder,
          stats: [stat(9, '', 'Years', 'سنوات'), stat(210, '+', 'Homes placed', 'منزلاً')],
        },
      },
      services('about-services'),
      agentFaq(),
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'dar-al-teen-demo',
    template: 'agent-atelier',
    category: 'agent',
    brand: L('Dar Al-Teen Realty', 'دار الطين للعقار'),
    tagline: L('Homes with character', 'منازل لها طابع'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'studio@daralteen.example',
    address: L('Studio 2, Prince Turki Street, Al Khobar', 'استوديو 2، شارع الأمير تركي، الخبر'),
    seo: {
      title: L('Dar Al-Teen Realty | Boutique agency in Al Khobar', 'دار الطين للعقار | وكالة بوتيك في الخبر'),
      description: L(
        'Character homes, courtyard villas and sea-view apartments for sale and rent in Al Khobar.',
        'منازل ذات طابع وفلل بأفنية وشقق بإطلالة بحرية للبيع والإيجار في الخبر.',
      ),
    },
    ogImage: media.og,
    forms: agentForms(),
    pages,
    fal: '1100000003',
    profile: {
      photo: media.founder,
      title: L('Boutique real estate brokerage', 'وساطة عقارية بوتيك'),
      bio: L(
        'Dar Al-Teen is an independent agency of five, founded in 2017.',
        'دار الطين وكالة مستقلة من خمسة أشخاص، تأسست عام 2017.',
      ),
    },
  }),
  content: { projects: [], properties },
});
console.log('agent-atelier demo written');
