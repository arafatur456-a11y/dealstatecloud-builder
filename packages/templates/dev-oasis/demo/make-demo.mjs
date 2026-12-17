// dev-oasis demo: original SVG art, three fictional projects and the pages of the design.
// Deterministic. Run: node packages/templates/dev-oasis/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  PAYMENT_PLANS,
  PLANS,
  demoWriter,
  developerForms,
  favicon,
  floorplan,
  house,
  interior,
  link,
  masterplan,
  pattern,
  pdf,
  progressShot,
  stat,
  towers,
  unitsFromZones,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const P = {
  sky: ['#f3d9b5', '#f7e7cf', '#fbf3e6'],
  ground: '#d9c3a0',
  groundDark: '#c9ad85',
  far: '#cdb28c',
  wall: '#efe2cc',
  wall2: '#e4d1b3',
  accent: '#a55424',
  glass: '#4f6f6a',
  tree: '#3d6b52',
  sun: '#fff4dc',
  room: '#f3eadb',
  floor: '#c9a676',
  fabric: '#2d6a5b',
  frame: '#8a6a4a',
  water: '#4e9e9a',
  palms: true,
};
const dusk = { ...P, sky: ['#c77a4a', '#e9b07a', '#f6dcb6'], glass: '#3f5654', sun: '#ffe1b0' };

const media = {
  hero: out.save('hero-arch.svg', house(1200, 1500, P, 11, 'najdi')),
  heroWide: out.save('hero-wide.svg', house(1600, 1000, dusk, 12, 'modern')),
  about: out.save('about.svg', house(1200, 1500, dusk, 13, 'najdi')),
  court: out.save('courtyard.svg', interior(1200, 1200, P, 14, 'pool')),
  logo: out.save('logo-light.svg', wordmark('WAHAT', '#2a1e15', '#a55424')),
  logoDark: out.save('logo-dark.svg', wordmark('WAHAT', '#fff4e4', '#e0a070')),
  favicon: out.save('favicon.svg', favicon('#2a1e15', '#e0a070')),
  og: out.save('og.svg', house(1200, 630, P, 15, 'najdi')),
  pattern: out.save('pattern.svg', pattern(1600, 900, { bg: '#2d6a5b', line: '#e9c9a0' }, 'star')),
};
for (const [key, rooms] of Object.entries(PLANS)) out.save(`plans/${key}.svg`, floorplan(rooms, '#2a1e15', '#a55424'));

// Project 1: a garden community with a masterplan.
const mp = masterplan(
  {
    ground: '#efe3cf',
    road: '#dccaa9',
    park: '#cfe0c4',
    tree: '#5d8a63',
    water: '#7fb8b2',
    plot: '#fffaf3',
    plotLine: '#c59a6a',
  },
  [
    { prefix: 'TH', x: 14, y: 12, w: 7, h: 18, gap: 1.5, count: 6 },
    { prefix: 'TH', x: 14, y: 34, w: 7, h: 18, gap: 1.5, count: 6, start: 6 },
    { prefix: 'V', x: 14, y: 66, w: 12, h: 22, gap: 2, count: 4 },
  ],
);
const nakheel = {
  cover: out.save('nakheel/cover.svg', house(1600, 1000, P, 21, 'najdi')),
  gallery: [
    out.save('nakheel/majlis.svg', interior(1600, 1000, P, 22, 'majlis')),
    out.save('nakheel/living.svg', interior(1600, 1000, dusk, 23, 'living')),
    out.save('nakheel/pool.svg', interior(1600, 1000, P, 24, 'pool')),
    out.save('nakheel/kitchen.svg', interior(1600, 1000, P, 25, 'kitchen')),
    out.save('nakheel/bedroom.svg', interior(1600, 1000, dusk, 26, 'bedroom')),
  ],
  masterplan: out.save('nakheel/masterplan.svg', mp.art),
  progress: [12, 38, 61].map((p, i) =>
    out.save(`nakheel/progress-${i + 1}.svg`, progressShot(1600, 1000, P, 30 + i, p)),
  ),
};
out.save('nakheel/brochure-en.pdf', pdf('Al Nakheel Gardens - Brochure (demo)'));
out.save('nakheel/brochure-ar.pdf', pdf('Al Nakheel Gardens - Arabic brochure (demo)'));
const sidra = out.save('sidra/cover.svg', house(1600, 1000, dusk, 41, 'modern'));
const ghaf = out.save('ghaf/cover.svg', towers(1600, 1000, P, 42, 2));
const delivered = [43, 44, 45].map((s, i) =>
  out.save(`record-${i + 1}.svg`, house(1600, 1000, i === 1 ? dusk : P, s, i === 2 ? 'modern' : 'najdi')),
);

const brand = { en: 'Wahat Communities', ar: 'واحات للمجتمعات السكنية' };

const projects = [
  {
    slug: 'al-nakheel-gardens',
    name: L('Al Nakheel Gardens', 'حدائق النخيل'),
    summary: L(
      'Courtyard townhouses and villas around a palm park in north Riyadh',
      'تاون هاوس وفلل بأفنية حول حديقة نخيل شمال الرياض',
    ),
    description: L(
      'Al Nakheel Gardens is a walkable community of courtyard townhouses and villas, shaded by date palms and connected by quiet green lanes.\n\nEvery home opens onto a private courtyard, with a family majlis, a maid’s room and covered parking as standard.',
      'حدائق النخيل مجتمع سكني من التاون هاوس والفلل ذات الأفنية، تظللها أشجار النخيل وتربطها ممرات خضراء هادئة.\n\nيفتح كل منزل على فناء خاص، مع مجلس عائلي وغرفة خادمة ومواقف مظللة بشكل قياسي.',
    ),
    status: 'under-construction',
    city: L('Riyadh', 'الرياض'),
    district: L('Al Narjis', 'النرجس'),
    geo: { lat: 24.8605, lng: 46.6573 },
    handover: '2027-Q4',
    cover: nakheel.cover,
    gallery: nakheel.gallery,
    starting_price_sar: 1850000,
    unitTypes: [
      {
        id: 'th',
        label: L('Courtyard townhouse', 'تاون هاوس بفناء'),
        bedrooms: 4,
        floorplan: 'media/plans/townhouse.svg',
      },
      { id: 'villa', label: L('Palm villa', 'فيلا النخيل'), bedrooms: 5, floorplan: 'media/plans/villa.svg' },
    ],
    units: unitsFromZones(mp.zones, {
      TH: { type: 'th', area: 285, price: 1850000, floorplan: 'media/plans/townhouse.svg' },
      V: { type: 'villa', area: 410, price: 3200000, floorplan: 'media/plans/villa.svg' },
    }),
    masterplan: { image: nakheel.masterplan, zones: mp.zones },
    paymentPlans: PAYMENT_PLANS,
    progress: [
      {
        date: '2026-02',
        percent: 12,
        caption: L('Groundworks and foundations', 'أعمال الحفر والقواعد'),
        media: [nakheel.progress[0]],
      },
      {
        date: '2026-07',
        percent: 38,
        caption: L('Townhouse structures rising', 'ارتفاع هياكل التاون هاوس'),
        media: [nakheel.progress[1]],
      },
      {
        date: '2026-11',
        percent: 61,
        caption: L('Facades and courtyards', 'الواجهات والأفنية'),
        media: [nakheel.progress[2]],
      },
    ],
    brochures: [
      {
        label: L('Al Nakheel Gardens brochure', 'كتيّب حدائق النخيل'),
        file: { en: 'media/nakheel/brochure-en.pdf', ar: 'media/nakheel/brochure-ar.pdf' },
        gated: true,
      },
    ],
    amenities: ['park', 'pool', 'mosque', 'kids', 'gym', 'security'],
  },
  {
    slug: 'sidra-courtyards',
    name: L('Sidra Courtyards', 'أفنية السدرة'),
    summary: L('Contemporary family villas with shaded gardens in Jeddah', 'فلل عائلية عصرية بحدائق مظللة في جدة'),
    description: L(
      'Sidra Courtyards pairs clean contemporary lines with deep shade: planted courtyards, screened terraces and cool, light-filled interiors.',
      'تجمع أفنية السدرة بين الخطوط العصرية والظلال العميقة: أفنية مزروعة وشرفات مستورة ومساحات داخلية مضيئة وباردة.',
    ),
    status: 'launching',
    city: L('Jeddah', 'جدة'),
    district: L('Al Shati', 'الشاطئ'),
    handover: '2028-Q3',
    cover: sidra,
    starting_price_sar: 2650000,
    amenities: ['park', 'pool', 'clubhouse'],
  },
  {
    slug: 'ghaf-residences',
    name: L('Ghaf Residences', 'مساكن الغاف'),
    summary: L(
      'Garden apartments a short walk from the boulevard in Khobar',
      'شقق بحدائق على بعد خطوات من الممشى في الخبر',
    ),
    description: L(
      'Two mid-rise buildings of garden and terrace apartments, completed and handed over to their owners in 2025.',
      'مبنيان متوسطا الارتفاع من الشقق ذات الحدائق والشرفات، اكتملا وسُلّما لملاكهما في 2025.',
    ),
    status: 'delivered',
    city: L('Khobar', 'الخبر'),
    district: L('Al Aqrabiyah', 'العقربية'),
    handover: '2025-Q2',
    cover: ghaf,
    amenities: ['gym', 'parking', 'security'],
  },
];

const head = (en, ar) => L(en, ar);
const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'oasis-hero',
        data: {
          eyebrow: head('Family communities since 2009', 'مجتمعات عائلية منذ 2009'),
          title: head('Homes gathered around green courtyards', 'منازل تلتف حول أفنية خضراء'),
          intro: head(
            'Townhouses and villas designed for Saudi family life: shaded courtyards, generous majlis and neighbours you know by name.',
            'تاون هاوس وفلل صُممت لحياة الأسرة السعودية: أفنية مظللة ومجالس رحبة وجيران تعرفهم بالاسم.',
          ),
          image: media.hero,
          cta: link('Explore communities', 'استكشف المجتمعات', '/projects'),
          secondaryCta: link('Register interest', 'سجّل اهتمامك', '#register'),
          stats: [
            stat(1200, '+', 'families moved in', 'أسرة سكنت'),
            stat(7, '', 'communities delivered', 'مجتمعات مُسلّمة'),
          ],
        },
      },
      {
        uid: 'story',
        type: 'about-split',
        data: {
          eyebrow: head('Our approach', 'نهجنا'),
          title: head('Built around how families gather', 'نبني حول طريقة اجتماع الأسرة'),
          body: head(
            'We start every plan from the courtyard outwards. Shade, privacy and a place for guests come first; everything else follows.',
            'نبدأ كل مخطط من الفناء إلى الخارج. الظل والخصوصية ومكان للضيوف أولاً، وكل ما عدا ذلك يأتي بعدها.',
          ),
          image: media.about,
          points: [
            { text: head('Private courtyard in every home', 'فناء خاص في كل منزل') },
            { text: head('Separate family and guest entrances', 'مدخل منفصل للعائلة وآخر للضيوف') },
            { text: head('Ten-year structural warranty', 'ضمان إنشائي لعشر سنوات') },
          ],
          cta: link('About Wahat', 'عن واحات', '/about'),
          imageSide: 'end',
        },
      },
      {
        uid: 'projects',
        type: 'projects-grid',
        data: {
          eyebrow: head('Communities', 'المجتمعات'),
          title: head('Find your courtyard', 'اختر فناءك'),
          source: {},
          layout: 'featured',
          cta: link('All communities', 'جميع المجتمعات', '/projects'),
        },
      },
      {
        uid: 'courtyard',
        type: 'oasis-courtyard',
        data: {
          eyebrow: head('Shared spaces', 'مساحات مشتركة'),
          title: head('Life around the courtyard', 'حياة حول الفناء'),
          intro: head(
            'Every community is planned around one green heart that everyone can walk to.',
            'يُخطط كل مجتمع حول قلب أخضر واحد يصل إليه الجميع سيراً.',
          ),
          image: media.court,
          items: [
            {
              title: head('Palm park', 'حديقة النخيل'),
              text: head(
                'Shaded lawns and a jogging loop under mature palms.',
                'مسطحات مظللة ومسار جري تحت نخيل ناضج.',
              ),
            },
            {
              title: head('Family pool', 'مسبح عائلي'),
              text: head(
                'Separate ladies’ hours and a shallow pool for children.',
                'أوقات مخصصة للسيدات ومسبح ضحل للأطفال.',
              ),
            },
            {
              title: head('Community mosque', 'مسجد الحي'),
              text: head('Within a five-minute walk of every door.', 'على بعد خمس دقائق سيراً من كل منزل.'),
            },
            {
              title: head('Gated and calm', 'مسوّر وهادئ'),
              text: head('Cars stay at the edges; lanes belong to people.', 'السيارات على الأطراف والممرات للناس.'),
            },
          ],
        },
      },
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          eyebrow: head('In numbers', 'بالأرقام'),
          items: [
            stat(17, '', 'Years building', 'عاماً من البناء'),
            stat(1200, '+', 'Families housed', 'أسرة سكنت'),
            stat(98, '%', 'Handed over on time', 'سُلّمت في موعدها'),
            stat(4, '', 'Cities', 'مدن'),
          ],
        },
      },
      {
        uid: 'reviews',
        type: 'testimonials',
        data: {
          eyebrow: head('Residents', 'السكان'),
          title: head('Neighbours who chose us', 'جيران اختارونا'),
          items: [
            {
              quote: head(
                'The courtyard changed how our family spends evenings. The children play where we can see them.',
                'غيّر الفناء طريقة قضاء أسرتنا للمساء، فالأطفال يلعبون حيث نراهم.',
              ),
              name: head('Abu Faisal', 'أبو فيصل'),
              role: head('Al Nakheel Gardens', 'حدائق النخيل'),
              rating: 5,
            },
            {
              quote: head(
                'Clear payment plan, honest updates every month and keys on the promised day.',
                'خطة دفع واضحة وتحديثات صادقة كل شهر واستلام في الموعد الموعود.',
              ),
              name: head('Noura A.', 'نورة ع.'),
              role: head('Ghaf Residences', 'مساكن الغاف'),
              rating: 5,
            },
            {
              quote: head(
                'We visited six developments. Only here did the majlis feel like a real majlis.',
                'زرنا ستة مشاريع، وهنا فقط شعرنا أن المجلس مجلس حقيقي.',
              ),
              name: head('Khalid M.', 'خالد م.'),
              role: head('Sidra Courtyards', 'أفنية السدرة'),
              rating: 4,
            },
          ],
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: {
          eyebrow: head('Register', 'التسجيل'),
          title: head('Be first to choose your plot', 'كن أول من يختار قطعته'),
          intro: head(
            'Priority booking opens to registered families one week before public launch.',
            'يبدأ الحجز المبكر للأسر المسجلة قبل الإطلاق العام بأسبوع.',
          ),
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
          eyebrow: head('Communities', 'المجتمعات'),
          title: head('Places to put down roots', 'أماكن لتستقر فيها'),
          image: media.heroWide,
        },
      },
      {
        uid: 'all-projects',
        type: 'projects-grid',
        data: { title: head('Our communities', 'مجتمعاتنا'), source: {}, layout: 'grid' },
      },
      {
        uid: 'projects-cta',
        type: 'cta-banner',
        data: {
          title: head('Not sure which community fits?', 'لست متأكداً أي مجتمع يناسبك؟'),
          text: head('Tell us about your family and we will suggest a home.', 'أخبرنا عن أسرتك وسنقترح عليك منزلاً.'),
          cta: link('Talk to an advisor', 'تحدث مع مستشار', '/contact'),
        },
      },
    ],
  },
  project: {
    sections: [
      {
        uid: 'project-hero',
        type: 'project-hero',
        data: { cta: link('Register interest', 'سجّل اهتمامك', '#register'), showBrochure: true },
      },
      {
        uid: 'overview',
        type: 'project-overview',
        data: {
          eyebrow: head('Overview', 'نظرة عامة'),
          title: head('About the community', 'عن المجتمع'),
          showAmenities: true,
        },
      },
      {
        uid: 'gallery',
        type: 'project-gallery',
        data: { eyebrow: head('Gallery', 'المعرض'), title: head('Inside the homes', 'من داخل المنازل') },
      },
      {
        uid: 'masterplan',
        type: 'masterplan',
        data: {
          eyebrow: head('Masterplan', 'المخطط العام'),
          title: head('Choose your plot', 'اختر قطعتك'),
          intro: head('Select a plot to see its status and register interest.', 'اختر قطعة لترى حالتها وتسجّل اهتمامك.'),
          showLegend: true,
        },
      },
      {
        uid: 'residences',
        type: 'unit-types',
        data: {
          eyebrow: head('Homes', 'المنازل'),
          title: head('Townhouses and villas', 'تاون هاوس وفلل'),
          showUnitsTable: true,
        },
      },
      {
        uid: 'payment',
        type: 'payment-plan',
        data: {
          eyebrow: head('Payment plans', 'خطط الدفع'),
          title: head('Pay as it rises', 'ادفع مع تقدم البناء'),
          note: head('Escrow-protected under Wafi regulations.', 'محمية بحساب ضمان وفق أنظمة وافي.'),
        },
      },
      {
        uid: 'progress',
        type: 'construction-progress',
        data: { eyebrow: head('Construction', 'الإنشاء'), title: head('Progress on site', 'سير العمل في الموقع') },
      },
      {
        uid: 'brochure',
        type: 'brochures',
        data: {
          eyebrow: head('Brochure', 'الكتيّب'),
          title: head('Take the details home', 'خذ التفاصيل معك'),
          form: 'brochure',
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: { title: head('Reserve your home', 'احجز منزلك'), form: 'register-interest', showContact: true },
      },
    ],
  },
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: {
          eyebrow: head('About', 'من نحن'),
          title: head('Builders of neighbourhoods', 'بُناة أحياء'),
          image: media.heroWide,
        },
      },
      {
        uid: 'about-story',
        type: 'about-split',
        data: {
          eyebrow: head('Since 2009', 'منذ 2009'),
          title: head('A family company building for families', 'شركة عائلية تبني للعائلات'),
          body: head(
            'Wahat began with twelve townhouses in Riyadh. Seventeen years later we still walk every site with the families who will live there.\n\nOur architects, engineers and sales team sit together, so the promise made in the sales gallery is the one built on site.',
            'بدأت واحات باثني عشر منزلاً في الرياض. وبعد سبعة عشر عاماً ما زلنا نزور كل موقع مع الأسر التي ستسكنه.\n\nيعمل معماريونا ومهندسونا وفريق المبيعات معاً، فيُبنى في الموقع ما وُعد به في صالة المبيعات.',
          ),
          image: media.hero,
          imageSide: 'start',
        },
      },
      {
        uid: 'record',
        type: 'track-record',
        data: {
          eyebrow: head('Track record', 'سجل الإنجاز'),
          title: head('Delivered, on time', 'سُلّمت في موعدها'),
          items: [
            {
              name: head('Ghaf Residences', 'مساكن الغاف'),
              place: head('Khobar', 'الخبر'),
              year: 2025,
              units: 96,
              image: delivered[2],
            },
            {
              name: head('Rawda Villas', 'فلل الروضة'),
              place: head('Riyadh', 'الرياض'),
              year: 2022,
              units: 64,
              image: delivered[0],
            },
            {
              name: head('Areej Townhouses', 'تاون هاوس أريج'),
              place: head('Qassim', 'القصيم'),
              year: 2019,
              units: 120,
              image: delivered[1],
            },
          ],
        },
      },
      {
        uid: 'courtyard',
        type: 'oasis-courtyard',
        data: {
          title: head('What every community includes', 'ما يشمله كل مجتمع'),
          image: media.court,
          items: [
            {
              title: head('Shade first', 'الظل أولاً'),
              text: head('Trees planted before the first family moves in.', 'تُزرع الأشجار قبل انتقال أول أسرة.'),
            },
            {
              title: head('Escrow protected', 'حساب ضمان'),
              text: head('Your payments are held in a Wafi escrow account.', 'تُحفظ دفعاتك في حساب ضمان وفق وافي.'),
            },
            {
              title: head('After-sales team', 'فريق ما بعد البيع'),
              text: head('One number for every request, for ten years.', 'رقم واحد لكل طلب لمدة عشر سنوات.'),
            },
          ],
        },
      },
      {
        uid: 'about-cta',
        type: 'cta-banner',
        data: {
          title: head('Visit our sales gallery', 'زر صالة المبيعات'),
          cta: link('Get directions', 'احصل على الاتجاهات', '/contact'),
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
          eyebrow: head('Contact', 'تواصل'),
          title: head('We would love to host you', 'يسعدنا استقبالك'),
          image: media.heroWide,
        },
      },
      { uid: 'contact-details', type: 'contact-details', data: {} },
      {
        uid: 'register',
        type: 'lead-form',
        data: {
          eyebrow: head('Message us', 'راسلنا'),
          title: head('We reply the same day', 'نرد في اليوم نفسه'),
          form: 'contact',
        },
      },
      {
        uid: 'faq',
        type: 'faq',
        data: {
          eyebrow: head('Questions', 'أسئلة'),
          title: head('Before you visit', 'قبل زيارتك'),
          items: [
            {
              question: head('Can I book without visiting?', 'هل يمكنني الحجز دون زيارة؟'),
              answer: head(
                'Yes. An advisor can walk you through the plans by video call and send the booking form.',
                'نعم. يمكن لمستشارنا شرح المخططات عبر مكالمة فيديو وإرسال نموذج الحجز.',
              ),
            },
            {
              question: head('Do you work with banks?', 'هل تتعاملون مع البنوك؟'),
              answer: head(
                'We work with the main Saudi banks for off-plan financing and can introduce you.',
                'نتعامل مع البنوك السعودية الرئيسية لتمويل البيع على الخارطة ويمكننا تعريفك بها.',
              ),
            },
            {
              question: head('Where are payments held?', 'أين تُحفظ الدفعات؟'),
              answer: head(
                'In an escrow account registered with Wafi, released only as construction progresses.',
                'في حساب ضمان مسجل لدى وافي، ولا يُصرف إلا مع تقدم البناء.',
              ),
            },
          ],
        },
      },
    ],
  },
};

out.site({
  config: {
    schemaVersion: 1,
    site: {
      id: 'wahat-demo',
      category: 'developer',
      template: { id: 'dev-oasis', version: '1.0.0' },
      languages: { default: 'ar', enabled: ['ar', 'en'], digits: 'latn' },
      domain: null,
    },
    brand: {
      name: brand,
      tagline: L('Homes gathered around green courtyards', 'منازل تلتف حول أفنية خضراء'),
      logo: { light: media.logo, dark: media.logoDark },
      favicon: media.favicon,
      contact: {
        phone: '+966500000000',
        whatsapp: '+966500000000',
        email: 'sales@wahat.example',
        address: L('Sales gallery, Anas Ibn Malik Road, Riyadh', 'صالة المبيعات، طريق أنس بن مالك، الرياض'),
        hours: L('Sat–Thu, 10am–10pm', 'السبت–الخميس، 10 ص – 10 م'),
        mapUrl: 'https://www.google.com/maps/search/?api=1&query=24.8605,46.6573',
        social: { instagram: 'https://instagram.com/wahat.example', x: 'https://x.com/wahat_example' },
      },
      licenses: { cr: '1010000001' },
    },
    seo: {
      title: L('Wahat Communities | Courtyard homes for families', 'واحات للمجتمعات السكنية | منازل بأفنية للعائلات'),
      description: L(
        'Courtyard townhouses and villas in Riyadh, Jeddah and Khobar with escrow-protected payment plans.',
        'تاون هاوس وفلل بأفنية في الرياض وجدة والخبر بخطط دفع محمية بحساب ضمان.',
      ),
      ogImage: media.og,
    },
    forms: developerForms('Wahat', 'واحات'),
    pages,
  },
  content: { projects, properties: [] },
});
console.log('dev-oasis demo written');
