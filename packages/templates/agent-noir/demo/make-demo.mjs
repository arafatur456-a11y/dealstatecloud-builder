// agent-noir demo: a fictional agent's personal brand with original art and nine listings.
// Deterministic. Run: node packages/templates/agent-noir/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  agentForms,
  agentListings,
  demoWriter,
  favicon,
  house,
  link,
  portrait,
  stat,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#1a1714', '#2a241d', '#4a3d2d'],
  ground: '#1b1814',
  groundDark: '#12100d',
  far: '#2b251e',
  wall: '#e9dfcd',
  wall2: '#cfc2a9',
  accent: '#d6bc8c',
  glass: '#2f3a3f',
  tree: '#2b3a2e',
  sun: '#f1dcae',
  room: '#2a2520',
  floor: '#5a4a38',
  fabric: '#c9b48a',
  frame: '#0f0e0c',
  water: '#2c5560',
};
const place = {
  city: L('Riyadh', 'الرياض'),
  geo: [24.77, 46.64],
  districts: [L('Hittin', 'حطين'), L('Al Olaya', 'العليا'), L('Al Malqa', 'الملقا'), L('Al Yasmin', 'الياسمين')],
};
const media = {
  portrait: out.save(
    'portrait.svg',
    portrait(
      1200,
      1500,
      { sky: ['#2a241d', '#15120f'], accent: '#d6bc8c', suit: '#1d1b19', suitDark: '#0b0a09', scarf: '#14120f' },
      'b',
    ),
  ),
  hero: out.save('hero.svg', house(1600, 1000, P, 7, 'modern')),
  logo: out.save('logo-light.svg', wordmark('SARA AL-MUTAIRI', '#f3ecdf', '#d6bc8c', 360)),
  logoDark: out.save('logo-dark.svg', wordmark('SARA AL-MUTAIRI', '#14110b', '#8f7b57', 360)),
  favicon: out.save('favicon.svg', favicon('#0d0c0b', '#d6bc8c')),
  og: out.save('og.svg', house(1200, 630, P, 8, 'modern')),
};
const properties = agentListings(out, P, place, 300);

const h = L;
const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'noir-hero',
        data: {
          eyebrow: h('Prime residential · Riyadh', 'عقارات سكنية فاخرة · الرياض'),
          title: h('Prime homes, quietly sold', 'عقارات فاخرة تُباع بهدوء'),
          intro: h(
            'Private sales and lettings of villas and penthouses in north Riyadh, handled personally from first viewing to handover.',
            'بيع وتأجير خاص للفلل والبنتهاوس شمال الرياض، بمتابعة شخصية من أول معاينة حتى التسليم.',
          ),
          image: media.portrait,
          cta: link('View properties', 'تصفح العقارات', '/properties'),
          search: true,
        },
      },
      {
        uid: 'featured',
        type: 'listings-grid',
        data: {
          eyebrow: h('Selected', 'مختارات'),
          title: h('Currently representing', 'أمثلها حالياً'),
          source: { filter: { status: 'available|reserved' }, sort: 'featured', limit: 3 },
          layout: 'grid',
          cta: link('All properties', 'جميع العقارات', '/properties'),
        },
      },
      {
        uid: 'quote',
        type: 'noir-quote',
        data: {
          quote: h(
            'I represent fewer homes, so each one gets my full attention.',
            'أمثّل عدداً أقل من العقارات لينال كل منها اهتمامي الكامل.',
          ),
          name: h('Sara Al-Mutairi', 'سارة المطيري'),
          stats: [
            stat(12, '', 'Years in prime', 'عاماً في الفاخر'),
            stat(340, '+', 'Homes sold', 'منزلاً بِيع'),
            stat(21, '', 'Average days to sell', 'متوسط أيام البيع'),
          ],
        },
      },
      {
        uid: 'sold',
        type: 'sold-portfolio',
        data: {
          eyebrow: h('Track record', 'سجل الصفقات'),
          title: h('Recently closed', 'صفقات حديثة'),
          source: { filter: { status: 'sold|rented' }, limit: 6 },
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Clients', 'العملاء'),
          title: h('In their words', 'بكلماتهم'),
          items: [
            {
              quote: h(
                'Sold above our expectations, without a single open house.',
                'بيعت بأعلى من توقعاتنا دون يوم مفتوح واحد.',
              ),
              name: h('A. Al-Rashid', 'ع. الراشد'),
              role: h('Villa in Hittin', 'فيلا في حطين'),
              rating: 5,
            },
            {
              quote: h(
                'Sara found the right tenant in a week and handled every detail.',
                'وجدت سارة المستأجر المناسب خلال أسبوع وتابعت كل التفاصيل.',
              ),
              name: h('M. Al-Qahtani', 'م. القحطاني'),
              role: h('Duplex in Al Olaya', 'دوبلكس في العليا'),
              rating: 5,
            },
          ],
        },
      },
      {
        uid: 'mortgage',
        type: 'mortgage',
        data: {
          eyebrow: h('Financing', 'التمويل'),
          title: h('Plan the numbers first', 'خطط للأرقام أولاً'),
          price: 4500000,
          down: 30,
          rate: 5.25,
          years: 20,
        },
      },
      {
        uid: 'viewing',
        type: 'viewing-cta',
        data: {
          eyebrow: h('Private viewing', 'معاينة خاصة'),
          title: h('See a home on your schedule', 'شاهد المنزل في الوقت الذي يناسبك'),
          text: h(
            'Evenings and weekends included. I accompany every viewing myself.',
            'بما في ذلك المساء وعطلات نهاية الأسبوع، وأرافق كل معاينة بنفسي.',
          ),
          cta: link('Book a viewing', 'احجز معاينة', '/contact'),
          image: media.hero,
        },
      },
    ],
  },
  listings: {
    sections: [
      {
        uid: 'listings-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('Properties', 'العقارات'),
          title: h('Homes I represent', 'منازل أمثلها'),
          image: media.hero,
        },
      },
      {
        uid: 'results',
        type: 'listings-grid',
        data: { title: h('Search the portfolio', 'ابحث في المحفظة'), source: {}, filters: true, layout: 'grid' },
      },
      {
        uid: 'mortgage',
        type: 'mortgage',
        data: { title: h('Estimate your payment', 'احسب قسطك'), price: 3000000, down: 25, rate: 5.5, years: 25 },
      },
    ],
  },
  property: {
    sections: [
      { uid: 'property-hero', type: 'property-hero', data: {} },
      { uid: 'details', type: 'property-details', data: { form: 'viewing', showMap: true } },
      {
        uid: 'mortgage',
        type: 'mortgage',
        data: { title: h('Finance this home', 'موّل هذا المنزل'), price: 3000000, down: 30, rate: 5.25, years: 20 },
      },
      {
        uid: 'similar',
        type: 'listings-grid',
        data: {
          eyebrow: h('More homes', 'منازل أخرى'),
          title: h('You may also like', 'قد يعجبك أيضاً'),
          source: { filter: { status: 'available' }, sort: 'featured', limit: 3 },
          layout: 'grid',
        },
      },
    ],
  },
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('About', 'نبذة'),
          title: h('One agent, fully accountable', 'وسيط واحد، مسؤولية كاملة'),
          image: media.hero,
        },
      },
      {
        uid: 'bio',
        type: 'agent-bio',
        data: {
          eyebrow: h('Sara Al-Mutairi', 'سارة المطيري'),
          title: h('Twelve years in prime Riyadh', 'اثنا عشر عاماً في عقارات الرياض الفاخرة'),
          stats: [
            stat(340, '+', 'Homes sold', 'منزلاً بِيع'),
            stat(98, '%', 'Asking price achieved', 'من السعر المطلوب'),
          ],
          cta: link('Request a valuation', 'اطلب تقييماً', '/contact'),
        },
      },
      {
        uid: 'quote',
        type: 'noir-quote',
        data: {
          quote: h('Discretion is not a service. It is the whole job.', 'الكتمان ليس خدمة إضافية، بل هو جوهر العمل.'),
          name: h('Sara Al-Mutairi', 'سارة المطيري'),
        },
      },
      {
        uid: 'faq',
        type: 'faq',
        data: {
          eyebrow: h('Questions', 'أسئلة'),
          title: h('Working together', 'كيف نعمل معاً'),
          items: [
            {
              question: h('Do you list homes publicly?', 'هل تعرضين العقارات علناً؟'),
              answer: h(
                'Only when you want to. Many of my sales happen off-market, with buyers I already know.',
                'فقط إذا رغبت. كثير من صفقاتي تتم بعيداً عن السوق مع مشترين أعرفهم.',
              ),
            },
            {
              question: h('What is your fee?', 'ما هي العمولة؟'),
              answer: h(
                'A fixed percentage agreed in writing before marketing begins, as the FAL regulations require.',
                'نسبة ثابتة يُتفق عليها كتابياً قبل بدء التسويق وفق أنظمة فال.',
              ),
            },
          ],
        },
      },
    ],
  },
  contact: {
    sections: [
      {
        uid: 'contact-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('Contact', 'تواصل'),
          title: h('Let’s talk privately', 'لنتحدث على انفراد'),
          image: media.hero,
        },
      },
      { uid: 'contact-details', type: 'contact-details', data: {} },
      {
        uid: 'valuation',
        type: 'lead-form',
        data: {
          eyebrow: h('Selling or letting?', 'تبيع أو تؤجر؟'),
          title: h('Request a confidential valuation', 'اطلب تقييماً سرياً'),
          form: 'valuation',
          showContact: true,
        },
      },
    ],
  },
};

out.site({
  config: {
    schemaVersion: 1,
    site: {
      id: 'noir-demo',
      category: 'agent',
      template: { id: 'agent-noir', version: '1.0.0' },
      languages: { default: 'ar', enabled: ['ar', 'en'], digits: 'latn' },
      domain: null,
    },
    brand: {
      name: L('Sara Al-Mutairi', 'سارة المطيري'),
      tagline: L('Prime homes, quietly sold', 'عقارات فاخرة تُباع بهدوء'),
      logo: { light: media.logo, dark: media.logoDark },
      favicon: media.favicon,
      contact: {
        phone: '+966500000000',
        whatsapp: '+966500000000',
        email: 'sara@noir.example',
        address: L('By appointment, Al Olaya, Riyadh', 'بموعد مسبق، العليا، الرياض'),
        hours: L('Sun–Thu, 9am–9pm', 'الأحد–الخميس، 9 ص – 9 م'),
        social: { instagram: 'https://instagram.com/noir.example', linkedin: 'https://linkedin.com/in/noir-example' },
      },
      licenses: { fal: '1100000001' },
      profile: {
        photo: media.portrait,
        title: L('Licensed real estate broker', 'وسيطة عقارية مرخصة'),
        bio: L(
          'I advise owners and buyers of prime homes in north Riyadh. Every client works with me directly, from pricing to the final handover of keys.',
          'أقدم الاستشارة لملاك ومشتري العقارات الفاخرة شمال الرياض، ويعمل كل عميل معي مباشرة من التسعير حتى تسليم المفاتيح.',
        ),
      },
    },
    seo: {
      title: L('Sara Al-Mutairi | Prime homes in Riyadh', 'سارة المطيري | عقارات فاخرة في الرياض'),
      description: L(
        'Villas, penthouses and prime apartments for sale and rent in north Riyadh.',
        'فلل وبنتهاوس وشقق فاخرة للبيع والإيجار شمال الرياض.',
      ),
      ogImage: media.og,
    },
    forms: agentForms(),
    pages,
  },
  content: { projects: [], properties },
});
console.log('agent-noir demo written');
