// dev-meridian demo: a fictional editorial-minded developer with original art.
// Deterministic. Run: node packages/templates/dev-meridian/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  demoWriter,
  developerForms,
  developerProjectPage,
  developerProjects,
  favicon,
  house,
  link,
  siteConfig,
  stat,
  towers,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#dfe4ea', '#eef0f2', '#f8f8f6'],
  ground: '#d8d6d0',
  groundDark: '#c9c6bf',
  far: '#c7cbd1',
  wall: '#f4f2ee',
  wall2: '#e2dfd8',
  accent: '#b3122e',
  glass: '#283646',
  tree: '#3c5245',
  sun: '#ffffff',
  room: '#f1efea',
  floor: '#b9a58a',
  fabric: '#1f3a5f',
  frame: '#121212',
  water: '#6f9bb5',
  site: {
    ground: '#f4f2ee',
    road: '#dedbd3',
    park: '#d7e2d5',
    tree: '#6d8b74',
    water: '#9cbdd0',
    plot: '#ffffff',
    plotLine: '#121212',
  },
};
const media = {
  cover: out.save('cover.svg', towers(1600, 1000, P, 51, 3)),
  wide: out.save('wide.svg', house(1600, 1000, P, 52, 'modern')),
  story: out.save('story.svg', towers(1200, 1600, P, 53, 2)),
  logo: out.save('logo-light.svg', wordmark('QALAM', '#121212', '#b3122e')),
  logoDark: out.save('logo-dark.svg', wordmark('QALAM', '#ffffff', '#e0566c')),
  favicon: out.save('favicon.svg', favicon('#121212', '#e0566c')),
  og: out.save('og.svg', towers(1200, 630, P, 54, 3)),
};
const records = [55, 56, 57].map((s, i) =>
  out.save(`record-${i + 1}.svg`, i === 1 ? towers(1600, 1000, P, s, 2) : house(1600, 1000, P, s, 'modern')),
);

const projects = developerProjects(
  out,
  P,
  [
    {
      slug: 'the-writers-quarter',
      name: L('The Writers’ Quarter', 'حي الكُتّاب'),
      summary: L('Townhouses and villas around a library garden in Riyadh', 'تاون هاوس وفلل حول حديقة مكتبة في الرياض'),
      description: L(
        'A neighbourhood planned around a public library garden: reading courts, shaded arcades and quiet streets lined with townhouses and villas.\n\nEach home has a study with north light and a terrace that looks onto the garden.',
        'حي مخطط حول حديقة مكتبة عامة: ساحات للقراءة وأروقة مظللة وشوارع هادئة تصطف عليها التاون هاوس والفلل.\n\nفي كل منزل مكتب بإضاءة شمالية وشرفة تطل على الحديقة.',
      ),
      city: L('Riyadh', 'الرياض'),
      district: L('Al Aqiq', 'العقيق'),
      geo: { lat: 24.7745, lng: 46.6285 },
    },
    {
      slug: 'margin-tower',
      name: L('Margin Tower', 'برج الهامش'),
      summary: L('A slender residential tower with views over the Corniche', 'برج سكني رشيق بإطلالة على الكورنيش'),
      description: L(
        'Thirty-two floors of apartments with deep loggias and a rooftop reading room.',
        'اثنان وثلاثون دوراً من الشقق بشرفات عميقة وقاعة قراءة على السطح.',
      ),
      city: L('Jeddah', 'جدة'),
      district: L('Al Hamra', 'الحمراء'),
    },
    {
      slug: 'folio-villas',
      name: L('Folio Villas', 'فلل فوليو'),
      summary: L('Twenty courtyard villas, completed in 2025', 'عشرون فيلا بفناء، اكتملت في 2025'),
      description: L(
        'A small, complete street of courtyard villas, handed over on schedule.',
        'شارع صغير مكتمل من الفلل ذات الأفنية، سُلّم في موعده.',
      ),
      city: L('Khobar', 'الخبر'),
      district: L('Al Hizam', 'الحزام'),
    },
  ],
  { main: 'house:modern', second: 'towers', third: 'house:coastal' },
);

const h = L;
const pages = {
  home: {
    sections: [
      {
        uid: 'cover',
        type: 'meridian-cover',
        data: {
          issue: h('Issue 17 · Winter 2026', 'العدد 17 · شتاء 2026'),
          title: h('Buildings with a point of view', 'مبانٍ لها رؤية'),
          intro: h(
            'Qalam designs and builds homes for people who read the fine print: honest materials, clear plans and neighbourhoods with a story.',
            'تصمم قلم وتبني منازل لمن يقرأ التفاصيل: مواد صادقة ومخططات واضحة وأحياء لها قصة.',
          ),
          image: media.cover,
          caption: h('Margin Tower, Jeddah. Launching spring 2027.', 'برج الهامش، جدة. يُطلق في ربيع 2027.'),
          cta: link('Read the projects', 'اقرأ المشاريع', '/projects'),
          headlines: [
            { text: h('A library garden at the heart of Al Aqiq', 'حديقة مكتبة في قلب العقيق') },
            { text: h('Why every home gets a north-lit study', 'لماذا في كل منزل مكتب بإضاءة شمالية') },
            { text: h('Folio Villas: handed over on day one', 'فلل فوليو: سُلّمت في يومها الأول') },
          ],
        },
      },
      {
        uid: 'index',
        type: 'meridian-index',
        data: { eyebrow: h('Contents', 'المحتويات'), title: h('In this issue', 'في هذا العدد'), source: {} },
      },
      {
        uid: 'story',
        type: 'about-split',
        data: {
          eyebrow: h('Editorial', 'افتتاحية'),
          title: h('We write the brief before we draw the plan', 'نكتب الفكرة قبل أن نرسم المخطط'),
          body: h(
            'Every Qalam project begins as a short essay: who will live here, how they will move through the day and what the street should feel like at dusk.\n\nOnly when the story holds do we start drawing.',
            'يبدأ كل مشروع من قلم بمقالة قصيرة: من سيسكن هنا، وكيف سيمضي يومه، وكيف ينبغي أن يبدو الشارع عند الغروب.\n\nولا نبدأ الرسم إلا حين تكتمل القصة.',
          ),
          image: media.story,
          cta: link('About Qalam', 'عن قلم', '/about'),
          imageSide: 'end',
        },
      },
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          eyebrow: h('By the numbers', 'بالأرقام'),
          items: [
            stat(11, '', 'Projects completed', 'مشروعاً مكتملاً'),
            stat(860, '', 'Homes delivered', 'منزلاً سُلّم'),
            stat(3, '', 'Architecture awards', 'جوائز معمارية'),
            stat(100, '%', 'Escrow protected', 'محمي بحساب ضمان'),
          ],
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Letters', 'رسائل'),
          title: h('From our residents', 'من سكاننا'),
          items: [
            {
              quote: h(
                'The study is the best room in the house. I did not know I needed it.',
                'المكتب أجمل غرفة في المنزل، ولم أكن أعلم أنني أحتاجه.',
              ),
              name: h('Huda S.', 'هدى س.'),
              role: h('Folio Villas', 'فلل فوليو'),
            },
            {
              quote: h(
                'Monthly site letters told us exactly where things stood. No surprises.',
                'أخبرتنا رسائل الموقع الشهرية بكل شيء بدقة، بلا مفاجآت.',
              ),
              name: h('Faris A.', 'فارس ع.'),
              role: h('The Writers’ Quarter', 'حي الكُتّاب'),
            },
          ],
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: {
          eyebrow: h('Subscribe', 'اشترك'),
          title: h('Be first to read about new launches', 'كن أول من يعلم بالإطلاقات الجديدة'),
          form: 'register-interest',
          showContact: true,
        },
      },
    ],
  },
  projects: {
    sections: [
      {
        uid: 'projects-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('Projects', 'المشاريع'),
          title: h('The full collection', 'المجموعة الكاملة'),
          image: media.wide,
        },
      },
      { uid: 'index', type: 'meridian-index', data: { title: h('Every project', 'جميع المشاريع'), source: {} } },
      {
        uid: 'all-projects',
        type: 'projects-grid',
        data: { eyebrow: h('Gallery', 'معرض'), title: h('At a glance', 'لمحة سريعة'), source: {}, layout: 'grid' },
      },
    ],
  },
  project: developerProjectPage(),
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: { eyebrow: h('About', 'من نحن'), title: h('A developer that edits', 'مطوّر يُحرّر'), image: media.wide },
      },
      {
        uid: 'about-story',
        type: 'about-split',
        data: {
          eyebrow: h('Since 2012', 'منذ 2012'),
          title: h('Small team, long sentences', 'فريق صغير وجمل طويلة'),
          body: h(
            'Qalam is a team of architects, engineers and writers. We take on few projects and see every one through, from the first sketch to the last snag.',
            'قلم فريق من المعماريين والمهندسين والكتّاب. نتولى مشاريع قليلة ونتابع كلاً منها من أول رسم حتى آخر ملاحظة.',
          ),
          image: media.story,
          imageSide: 'start',
        },
      },
      {
        uid: 'record',
        type: 'track-record',
        data: {
          eyebrow: h('Archive', 'الأرشيف'),
          title: h('Back issues', 'أعداد سابقة'),
          items: [
            {
              name: h('Folio Villas', 'فلل فوليو'),
              place: h('Khobar', 'الخبر'),
              year: 2025,
              units: 20,
              image: records[0],
            },
            {
              name: h('Colophon Residences', 'مساكن الخاتمة'),
              place: h('Jeddah', 'جدة'),
              year: 2022,
              units: 140,
              image: records[1],
            },
            {
              name: h('Serif Townhouses', 'تاون هاوس سيريف'),
              place: h('Riyadh', 'الرياض'),
              year: 2019,
              units: 48,
              image: records[2],
            },
          ],
        },
      },
      {
        uid: 'about-cta',
        type: 'cta-banner',
        data: { title: h('Visit the studio', 'زر الاستوديو'), cta: link('Contact us', 'تواصل معنا', '/contact') },
      },
    ],
  },
  contact: {
    sections: [
      {
        uid: 'contact-hero',
        type: 'page-hero',
        data: { eyebrow: h('Contact', 'تواصل'), title: h('Write to us', 'اكتب لنا'), image: media.wide },
      },
      { uid: 'contact-details', type: 'contact-details', data: {} },
      {
        uid: 'register',
        type: 'lead-form',
        data: {
          eyebrow: h('Message', 'رسالة'),
          title: h('We answer every letter', 'نرد على كل رسالة'),
          form: 'contact',
        },
      },
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'qalam-demo',
    template: 'dev-meridian',
    category: 'developer',
    brand: L('Qalam Developments', 'قلم للتطوير العقاري'),
    tagline: L('Buildings with a point of view', 'مبانٍ لها رؤية'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'studio@qalam.example',
    address: L('Studio 4, Prince Sultan Road, Jeddah', 'استوديو 4، طريق الأمير سلطان، جدة'),
    seo: {
      title: L('Qalam Developments | Homes with a story', 'قلم للتطوير العقاري | منازل لها قصة'),
      description: L(
        'Townhouses, villas and apartments in Riyadh, Jeddah and Khobar, designed around how people live.',
        'تاون هاوس وفلل وشقق في الرياض وجدة والخبر، صُممت حول أسلوب حياة ساكنيها.',
      ),
    },
    ogImage: media.og,
    forms: developerForms('Qalam', 'قلم'),
    pages,
    cr: '4030000002',
  }),
  content: { projects, properties: [] },
});
console.log('dev-meridian demo written');
