// dev-lumiere demo: a fictional lifestyle developer with soft pastel original art.
// Deterministic. Run: node packages/templates/dev-lumiere/demo/make-demo.mjs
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
  interior,
  link,
  siteConfig,
  stat,
  towers,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#d9cdfb', '#f3dcec', '#fbf1f6'],
  ground: '#e7dcf3',
  groundDark: '#d8c9ec',
  far: '#ddd0f2',
  wall: '#fbf8ff',
  wall2: '#ece4fa',
  accent: '#e58fb1',
  glass: '#8fb7d9',
  tree: '#7cc4a6',
  sun: '#fff6e8',
  room: '#f6f0fc',
  floor: '#e9d6c4',
  fabric: '#9c87f2',
  frame: '#5b3fd9',
  water: '#9fd8e6',
  site: {
    ground: '#f7f4fc',
    road: '#e8e1f4',
    park: '#dcf2e8',
    tree: '#8fcfb2',
    water: '#b8e3ef',
    plot: '#ffffff',
    plotLine: '#5b3fd9',
  },
};
const media = {
  hero: out.save('hero.svg', house(1600, 1000, P, 71, 'modern')),
  wide: out.save('wide.svg', towers(1600, 1000, P, 72, 3)),
  bento: out.save('bento.svg', interior(1200, 1500, P, 73, 'living')),
  story: out.save('story.svg', interior(1200, 1500, P, 74, 'pool')),
  logo: out.save('logo-light.svg', wordmark('SANA', '#1e1b2e', '#5b3fd9', 320, 64, 'Arial, sans-serif')),
  logoDark: out.save('logo-dark.svg', wordmark('SANA', '#ffffff', '#cbbcff', 320, 64, 'Arial, sans-serif')),
  favicon: out.save('favicon.svg', favicon('#5b3fd9', '#ffcadf')),
  og: out.save('og.svg', house(1200, 630, P, 75, 'modern')),
};
const records = [76, 77, 78].map((s, i) =>
  out.save(
    `record-${i + 1}.svg`,
    i === 1 ? towers(1600, 1000, P, s, 2) : house(1600, 1000, P, s, i ? 'coastal' : 'modern'),
  ),
);

const projects = developerProjects(
  out,
  P,
  [
    {
      slug: 'halo-park',
      name: L('Halo Park', 'هالو بارك'),
      summary: L(
        'Light-filled townhouses and villas around a ring-shaped park',
        'تاون هاوس وفلل مشرقة حول حديقة دائرية',
      ),
      description: L(
        'Every home faces a ring of gardens, play lawns and shaded walking loops, so children can cycle from door to park without crossing a road.\n\nDouble-height living rooms and clerestory windows bring soft daylight deep into each plan.',
        'تطل كل المنازل على حلقة من الحدائق والمروج ومسارات المشي المظللة، ليصل الأطفال بدراجاتهم من الباب إلى الحديقة دون عبور شارع.\n\nصالات بارتفاع مزدوج ونوافذ علوية تُدخل ضوء النهار الناعم إلى عمق كل مخطط.',
      ),
      city: L('Riyadh', 'الرياض'),
      district: L('Al Arid', 'العارض'),
      geo: { lat: 24.889, lng: 46.611 },
    },
    {
      slug: 'prism-residences',
      name: L('Prism Residences', 'مساكن بريزم'),
      summary: L('Apartments with glass-wrapped corners and rooftop gardens', 'شقق بزوايا زجاجية وحدائق على السطح'),
      description: L(
        'One- to three-bedroom apartments wrapped in fritted glass, with a rooftop garden and lap pool.',
        'شقق من غرفة إلى ثلاث غرف بواجهات زجاجية منقوشة، مع حديقة ومسبح على السطح.',
      ),
      city: L('Jeddah', 'جدة'),
      district: L('Al Shati', 'الشاطئ'),
    },
    {
      slug: 'dune-light-villas',
      name: L('Dune Light Villas', 'فلل ضوء الكثبان'),
      summary: L('Twenty-four villas by the water, delivered in 2025', 'أربع وعشرون فيلا على الماء، سُلّمت في 2025'),
      description: L(
        'Low, light villas with private gardens, completed and handed over in 2025.',
        'فلل منخفضة مشرقة بحدائق خاصة، اكتملت وسُلّمت في 2025.',
      ),
      city: L('Al Khobar', 'الخبر'),
      district: L('Half Moon Bay', 'نصف القمر'),
    },
  ],
  { main: 'house:modern', second: 'towers', third: 'house:coastal' },
);

const h = L;
const bento = (uid, eyebrow, title) => ({
  uid,
  type: 'lumiere-bento',
  data: {
    eyebrow,
    title,
    image: media.bento,
    items: [
      {
        icon: 'star',
        title: h('Daylight first', 'الضوء أولاً'),
        text: h('Every room gets direct daylight; no dark corridors.', 'تحصل كل غرفة على ضوء مباشر، بلا ممرات مظلمة.'),
      },
      {
        icon: 'map',
        title: h('Car-free streets', 'شوارع بلا سيارات'),
        text: h('Parking sits at the edge; the centre belongs to people.', 'المواقف على الأطراف، والوسط للناس.'),
      },
      {
        icon: 'layers',
        title: h('Flexible plans', 'مخططات مرنة'),
        text: h(
          'A spare room that can be a study, a nursery or a guest suite.',
          'غرفة إضافية تصلح مكتباً أو غرفة طفل أو جناح ضيوف.',
        ),
      },
      {
        icon: 'clock',
        title: h('On time, every time', 'في الموعد دائماً'),
        text: h('Every Sana project so far has handed over on schedule.', 'سُلّمت كل مشاريع سنا حتى الآن في موعدها.'),
      },
    ],
  },
});

const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'lumiere-hero',
        data: {
          eyebrow: h('Now launching: Halo Park', 'يُطلق الآن: هالو بارك'),
          title: h('Homes full of light', 'منازل مليئة بالضوء'),
          intro: h(
            'Bright, calm homes in neighbourhoods built around gardens. Designed for families who want more daylight and less traffic.',
            'منازل مشرقة وهادئة في أحياء مبنية حول الحدائق. صُممت للعائلات التي تريد ضوءاً أكثر وزحاماً أقل.',
          ),
          image: media.hero,
          cta: link('Explore Halo Park', 'استكشف هالو بارك', '/projects/halo-park'),
          secondaryCta: link('All projects', 'جميع المشاريع', '/projects'),
          cards: [
            stat(16, '', 'Homes available', 'منزلاً متاحاً'),
            stat(40, '%', 'Green space', 'مساحات خضراء'),
            stat(3, '', 'Parks inside', 'حدائق داخل الحي'),
          ],
        },
      },
      bento('features', h('Why Sana', 'لماذا سنا'), h('Designed around your day', 'مصممة حول يومك')),
      {
        uid: 'projects',
        type: 'projects-grid',
        data: {
          eyebrow: h('Projects', 'المشاريع'),
          title: h('Find your place', 'اعثر على مكانك'),
          source: {},
          layout: 'grid',
        },
      },
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          items: [
            stat(9, '', 'Years', 'سنوات'),
            stat(1400, '+', 'Families housed', 'عائلة تسكن معنا'),
            stat(98, '%', 'Would buy again', 'سيشترون مجدداً'),
            stat(100, '%', 'On-time handover', 'تسليم في الموعد'),
          ],
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Owners', 'الملاك'),
          title: h('Happy at home', 'سعداء في منازلهم'),
          items: [
            {
              quote: h('We barely switch the lights on before sunset.', 'نادراً ما نشعل الأضواء قبل الغروب.'),
              name: h('Lama R.', 'لمى ر.'),
              role: h('Dune Light Villas', 'فلل ضوء الكثبان'),
            },
            {
              quote: h(
                'The kids live in the park. We can see them from the kitchen.',
                'الأطفال يقضون وقتهم في الحديقة، ونراهم من المطبخ.',
              ),
              name: h('Turki M.', 'تركي م.'),
              role: h('Dune Light Villas', 'فلل ضوء الكثبان'),
            },
          ],
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: {
          eyebrow: h('Register', 'سجّل'),
          title: h('Get the Halo Park launch prices', 'احصل على أسعار إطلاق هالو بارك'),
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
          title: h('Bright places to live', 'أماكن مشرقة للعيش'),
          image: media.wide,
        },
      },
      {
        uid: 'all-projects',
        type: 'projects-grid',
        data: { title: h('All projects', 'جميع المشاريع'), source: {}, layout: 'featured' },
      },
      {
        uid: 'projects-cta',
        type: 'cta-banner',
        data: {
          title: h('Not sure which one fits?', 'لست متأكداً أيها يناسبك؟'),
          cta: link('Talk to us', 'تحدث إلينا', '/contact'),
        },
      },
    ],
  },
  project: developerProjectPage(),
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: { eyebrow: h('About', 'من نحن'), title: h('Light is our material', 'الضوء مادتنا'), image: media.wide },
      },
      {
        uid: 'about-story',
        type: 'about-split',
        data: {
          eyebrow: h('Our story', 'قصتنا'),
          title: h('We started with a window', 'بدأنا بنافذة'),
          body: h(
            'Sana began with a simple question: why are so many new homes so dark? Every plan we draw starts from where the sun rises and sets.',
            'بدأت سنا بسؤال بسيط: لماذا كثير من المنازل الجديدة مظلمة؟ كل مخطط نرسمه يبدأ من حيث تشرق الشمس وتغرب.',
          ),
          image: media.story,
          imageSide: 'end',
        },
      },
      bento(
        'about-values',
        h('What we promise', 'ما نعد به'),
        h('Five things in every Sana home', 'خمسة أشياء في كل منزل من سنا'),
      ),
      {
        uid: 'record',
        type: 'track-record',
        data: {
          eyebrow: h('Delivered', 'مُسلّمة'),
          title: h('Homes already lived in', 'منازل مسكونة بالفعل'),
          items: [
            {
              name: h('Dune Light Villas', 'فلل ضوء الكثبان'),
              place: h('Al Khobar', 'الخبر'),
              year: 2025,
              units: 24,
              image: records[0],
            },
            {
              name: h('Glow Residences', 'مساكن جلو'),
              place: h('Jeddah', 'جدة'),
              year: 2022,
              units: 180,
              image: records[1],
            },
            {
              name: h('Sunrise Court', 'ساحة الشروق'),
              place: h('Riyadh', 'الرياض'),
              year: 2019,
              units: 64,
              image: records[2],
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
          title: h('Come and see the light', 'تعال وشاهد الضوء'),
          image: media.wide,
        },
      },
      { uid: 'contact-details', type: 'contact-details', data: {} },
      {
        uid: 'contact-form',
        type: 'lead-form',
        data: { eyebrow: h('Message', 'رسالة'), title: h('How can we help?', 'كيف نساعدك؟'), form: 'contact' },
      },
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'sana-demo',
    template: 'dev-lumiere',
    category: 'developer',
    brand: L('Sana Developments', 'سنا للتطوير العقاري'),
    tagline: L('Homes full of light', 'منازل مليئة بالضوء'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'hello@sana.example',
    address: L('Sana Pavilion, Anas Ibn Malik Road, Riyadh', 'جناح سنا، طريق أنس بن مالك، الرياض'),
    seo: {
      title: L('Sana Developments | Homes full of light', 'سنا للتطوير العقاري | منازل مليئة بالضوء'),
      description: L(
        'Bright townhouses, villas and apartments around gardens in Riyadh, Jeddah and Al Khobar.',
        'تاون هاوس وفلل وشقق مشرقة حول الحدائق في الرياض وجدة والخبر.',
      ),
    },
    ogImage: media.og,
    forms: developerForms('Sana', 'سنا'),
    pages,
    cr: '1010000004',
  }),
  content: { projects, properties: [] },
});
console.log('dev-lumiere demo written');
