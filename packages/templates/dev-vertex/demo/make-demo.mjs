// dev-vertex demo: a fictional architecture-led developer with original art.
// Deterministic. Run: node packages/templates/dev-vertex/demo/make-demo.mjs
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
  sky: ['#c9cbcc', '#dcdddb', '#ecece9'],
  ground: '#bdbdb8',
  groundDark: '#a9a9a3',
  far: '#b5b7b8',
  wall: '#e6e6e2',
  wall2: '#cfcfca',
  accent: '#c2410c',
  glass: '#2b2f33',
  tree: '#4a5a4f',
  sun: '#f6f6f3',
  room: '#e9e9e5',
  floor: '#9b968d',
  fabric: '#3b3b3b',
  frame: '#151515',
  water: '#7e98a6',
  site: {
    ground: '#ecece9',
    road: '#d2d2cd',
    park: '#d4ddd2',
    tree: '#6f8475',
    water: '#a5bcc8',
    plot: '#ffffff',
    plotLine: '#151515',
  },
};
const media = {
  hero: out.save('hero.svg', towers(1200, 1500, P, 61, 2)),
  wide: out.save('wide.svg', towers(1600, 1000, P, 62, 3)),
  print: out.save('blueprint.svg', house(1200, 1500, P, 63, 'modern')),
  story: out.save('story.svg', house(1200, 1500, P, 64, 'modern')),
  logo: out.save('logo-light.svg', wordmark('RAKIZA', '#151515', '#c2410c', 320, 64, 'Arial, sans-serif')),
  logoDark: out.save('logo-dark.svg', wordmark('RAKIZA', '#ffffff', '#f97316', 320, 64, 'Arial, sans-serif')),
  favicon: out.save('favicon.svg', favicon('#151515', '#f97316')),
  og: out.save('og.svg', towers(1200, 630, P, 65, 3)),
};
const records = [66, 67, 68].map((s, i) =>
  out.save(`record-${i + 1}.svg`, i === 0 ? house(1600, 1000, P, s, 'modern') : towers(1600, 1000, P, s, i + 1)),
);

const projects = developerProjects(
  out,
  P,
  [
    {
      slug: 'axis-residences',
      name: L('Axis Residences', 'مساكن المحور'),
      summary: L(
        'Townhouses and villas on a single landscaped spine in north Riyadh',
        'تاون هاوس وفلل على محور واحد منسّق في شمال الرياض',
      ),
      description: L(
        'A straight, tree-lined spine runs the length of the site. Every home opens onto it; cars stay at the edges.\n\nFacades are fair-faced concrete and bronze screens, detailed to age well in the sun.',
        'يمتد محور مستقيم تصطف عليه الأشجار على طول الموقع. تطل عليه كل المنازل، وتبقى السيارات على الأطراف.\n\nالواجهات من الخرسانة الظاهرة وشاشات البرونز، مصممة لتشيخ بجمال تحت الشمس.',
      ),
      city: L('Riyadh', 'الرياض'),
      district: L('Al Narjis', 'النرجس'),
      geo: { lat: 24.8571, lng: 46.6612 },
    },
    {
      slug: 'monolith-towers',
      name: L('Monolith Towers', 'أبراج مونوليث'),
      summary: L('Two residential towers joined by a sky bridge', 'برجان سكنيان يربطهما جسر معلّق'),
      description: L(
        'Apartments from one to four bedrooms, with a shared sky bridge of pools and gardens on level 28.',
        'شقق من غرفة إلى أربع غرف، مع جسر معلّق مشترك من المسابح والحدائق في الدور 28.',
      ),
      city: L('Riyadh', 'الرياض'),
      district: L('King Abdullah Financial District', 'مركز الملك عبدالله المالي'),
    },
    {
      slug: 'plane-villas',
      name: L('Plane Villas', 'فلل بلين'),
      summary: L('Thirty flat-roofed villas, delivered in 2024', 'ثلاثون فيلا بأسطح مستوية، سُلّمت في 2024'),
      description: L(
        'Single-storey courtyard villas with roof terraces, completed and fully occupied.',
        'فلل من دور واحد بأفنية وأسطح مفتوحة، مكتملة ومسكونة بالكامل.',
      ),
      city: L('Dammam', 'الدمام'),
      district: L('Al Shati', 'الشاطئ'),
    },
  ],
  { main: 'house:modern', second: 'towers', third: 'house:modern' },
);

const h = L;
const blueprint = (uid) => ({
  uid,
  type: 'vertex-blueprint',
  data: {
    eyebrow: h('Design principles', 'مبادئ التصميم'),
    title: h('Every line has a reason', 'لكل خط سبب'),
    image: media.print,
    points: [
      {
        title: h('Deep overhangs', 'بروزات عميقة'),
        text: h(
          'Roofs reach 1.8 m past the glass to keep the summer sun off.',
          'تمتد الأسقف 1.8 م أمام الزجاج لتحجب شمس الصيف.',
        ),
        x: 52,
        y: 34,
      },
      {
        title: h('Cross ventilation', 'تهوية متقاطعة'),
        text: h(
          'Openings on opposite walls let evening air pass through every room.',
          'فتحات في جدران متقابلة تمرر هواء المساء في كل غرفة.',
        ),
        x: 30,
        y: 60,
      },
      {
        title: h('Thermal mass', 'كتلة حرارية'),
        text: h(
          'Thick concrete walls hold the cool of the night into the day.',
          'جدران خرسانية سميكة تحفظ برودة الليل خلال النهار.',
        ),
        x: 72,
        y: 66,
      },
    ],
  },
});

const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'vertex-hero',
        data: {
          eyebrow: h('Rakiza Developments', 'ركيزة للتطوير العقاري'),
          title: h('Built on clear lines', 'مبنية على خطوط واضحة'),
          intro: h(
            'Homes drawn with restraint and built with care: honest concrete, generous light and plans with nothing to hide.',
            'منازل مرسومة بتأنٍ ومبنية بعناية: خرسانة صادقة وضوء وافر ومخططات لا تخفي شيئاً.',
          ),
          image: media.hero,
          cta: link('Explore projects', 'استكشف المشاريع', '/projects'),
          secondaryCta: link('Book a visit', 'احجز زيارة', '/contact'),
          stats: [
            stat(14, '', 'Years building', 'عاماً من البناء'),
            stat(1200, '+', 'Homes delivered', 'منزل سُلّم'),
            stat(6, '', 'Projects', 'مشاريع'),
            stat(0, '', 'Late handovers', 'تسليم متأخر'),
          ],
        },
      },
      {
        uid: 'projects',
        type: 'projects-grid',
        data: {
          eyebrow: h('Projects', 'المشاريع'),
          title: h('Current work', 'أعمالنا الحالية'),
          source: {},
          layout: 'featured',
        },
      },
      blueprint('principles'),
      {
        uid: 'story',
        type: 'about-split',
        data: {
          eyebrow: h('Studio', 'الاستوديو'),
          title: h('Architects first, developers second', 'معماريون أولاً ومطورون ثانياً'),
          body: h(
            'Rakiza was founded by architects who were tired of seeing good drawings value-engineered away. We keep design and construction under one roof so the building you buy is the building we drew.',
            'أسسها معماريون سئموا رؤية التصاميم الجيدة تُختصر لخفض التكلفة. نجمع التصميم والتنفيذ تحت سقف واحد ليكون المبنى الذي تشتريه هو المبنى الذي رسمناه.',
          ),
          image: media.story,
          cta: link('About Rakiza', 'عن ركيزة', '/about'),
          imageSide: 'start',
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: h('Owners', 'الملاك'),
          title: h('Lived in, not just looked at', 'منازل تُعاش، لا تُشاهد فقط'),
          items: [
            {
              quote: h(
                'The house is cooler in August than our old one was in April.',
                'منزلنا في أغسطس أبرد من منزلنا القديم في أبريل.',
              ),
              name: h('Majed K.', 'ماجد ك.'),
              role: h('Plane Villas', 'فلل بلين'),
            },
            {
              quote: h(
                'They handed over the keys on the date written in the contract.',
                'سلّمونا المفاتيح في التاريخ المكتوب في العقد.',
              ),
              name: h('Reem T.', 'ريم ت.'),
              role: h('Plane Villas', 'فلل بلين'),
            },
          ],
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: {
          eyebrow: h('Register', 'سجّل'),
          title: h('Hear about new launches first', 'اعرف بالإطلاقات الجديدة أولاً'),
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
          title: h('Built and building', 'ما بنيناه وما نبنيه'),
          image: media.wide,
        },
      },
      {
        uid: 'all-projects',
        type: 'projects-grid',
        data: { title: h('All projects', 'جميع المشاريع'), source: {}, layout: 'grid' },
      },
      {
        uid: 'projects-cta',
        type: 'cta-banner',
        data: {
          title: h('See a finished home in person', 'شاهد منزلاً مكتملاً على الطبيعة'),
          cta: link('Book a visit', 'احجز زيارة', '/contact'),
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
        data: {
          eyebrow: h('About', 'من نحن'),
          title: h('Design and build, one team', 'تصميم وتنفيذ بفريق واحد'),
          image: media.wide,
        },
      },
      {
        uid: 'about-numbers',
        type: 'stats',
        data: {
          eyebrow: h('Since 2012', 'منذ 2012'),
          items: [
            stat(14, '', 'Years', 'عاماً'),
            stat(1200, '+', 'Homes', 'منزل'),
            stat(38, '', 'Architects and engineers', 'معمارياً ومهندساً'),
            stat(100, '%', 'Escrow protected', 'محمي بحساب ضمان'),
          ],
        },
      },
      blueprint('about-principles'),
      {
        uid: 'record',
        type: 'track-record',
        data: {
          eyebrow: h('Delivered', 'مُسلّمة'),
          title: h('Finished projects', 'مشاريع مكتملة'),
          items: [
            {
              name: h('Plane Villas', 'فلل بلين'),
              place: h('Dammam', 'الدمام'),
              year: 2024,
              units: 30,
              image: records[0],
            },
            {
              name: h('Slab House', 'بيت سلاب'),
              place: h('Riyadh', 'الرياض'),
              year: 2021,
              units: 220,
              image: records[1],
            },
            {
              name: h('Column Court', 'ساحة الأعمدة'),
              place: h('Khobar', 'الخبر'),
              year: 2017,
              units: 96,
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
        data: { eyebrow: h('Contact', 'تواصل'), title: h('Visit the studio', 'زر الاستوديو'), image: media.wide },
      },
      { uid: 'contact-details', type: 'contact-details', data: {} },
      {
        uid: 'contact-form',
        type: 'lead-form',
        data: {
          eyebrow: h('Message', 'رسالة'),
          title: h('Tell us what you are looking for', 'أخبرنا بما تبحث عنه'),
          form: 'contact',
        },
      },
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'rakiza-demo',
    template: 'dev-vertex',
    category: 'developer',
    brand: L('Rakiza Developments', 'ركيزة للتطوير العقاري'),
    tagline: L('Built on clear lines', 'مبنية على خطوط واضحة'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'studio@rakiza.example',
    address: L('Building 12, King Fahd Road, Riyadh', 'مبنى 12، طريق الملك فهد، الرياض'),
    seo: {
      title: L('Rakiza Developments | Architecture-led homes', 'ركيزة للتطوير العقاري | منازل يقودها التصميم'),
      description: L(
        'Townhouses, villas and towers in Riyadh and Dammam, designed and built by one team.',
        'تاون هاوس وفلل وأبراج في الرياض والدمام، يصممها وينفذها فريق واحد.',
      ),
    },
    ogImage: media.og,
    forms: developerForms('Rakiza', 'ركيزة'),
    pages,
    cr: '1010000003',
  }),
  content: { projects, properties: [] },
});
console.log('dev-vertex demo written');
