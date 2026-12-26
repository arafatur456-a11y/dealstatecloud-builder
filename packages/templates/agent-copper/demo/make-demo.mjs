// agent-copper demo: a fictional Saudi agency (Maskan) with original illustrated art and ten listings in
// Riyadh, Jeddah and Al-Khobar. Arabic is the default language. Figures are illustrative. Deterministic.
// Run: node packages/templates/agent-copper/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  PLANS,
  agentFaq,
  agentForms,
  agentPages,
  demoWriter,
  favicon,
  floorplan,
  house,
  interior,
  link,
  portrait,
  siteConfig,
  towers,
  wordmark,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));

// Day light, warm stone and copper.
const P = {
  sky: ['#e9c9a6', '#f3e2cc', '#fbf6ee'],
  ground: '#d9cbb6',
  groundDark: '#c6b49b',
  far: '#d8c3a8',
  wall: '#f5efe4',
  wall2: '#e3d6c2',
  accent: '#d4955e',
  glass: '#22252a',
  tree: '#56664a',
  sun: '#fff1dc',
  room: '#f3ede3',
  floor: '#b58d64',
  fabric: '#7a4a2a',
  frame: '#0e0f10',
  water: '#7fa3ad',
};
// Dusk: charcoal sky with a copper horizon, for the hero and the dark bands.
const DUSK = {
  ...P,
  sky: ['#141517', '#3b2a22', '#b0713f'],
  ground: '#2a2522',
  groundDark: '#1f1b19',
  far: '#4a3a30',
  wall: '#e8dccb',
  wall2: '#c9b49a',
  sun: '#f1b47a',
  tree: '#2f3a2c',
  glass: '#f0b77c',
};
const SEA = { ...P, sky: ['#b9d3da', '#e1ecec', '#f8f6f0'], far: '#9fb9bf', water: '#5f8f9c', ground: '#e6d8bf' };

const city = {
  riyadh: L('Riyadh', 'الرياض'),
  jeddah: L('Jeddah', 'جدة'),
  khobar: L('Al Khobar', 'الخبر'),
};
const district = {
  hittin: L('Hittin', 'حطين'),
  malqa: L('Al Malqa', 'الملقا'),
  yasmin: L('Al Yasmin', 'الياسمين'),
  obhur: L('Obhur Al Shamaliyah', 'أبحر الشمالية'),
  shati: L('Al Shati', 'الشاطئ'),
  corniche: L('Corniche', 'الكورنيش'),
};
const GEO = { riyadh: [24.77, 46.6], jeddah: [21.72, 39.1], khobar: [26.29, 50.21] };

// [slug, type, purpose, status, price, beds, baths, area, city, district, features, featured, art, title, description]
const specs = [
  [
    'villa-hittin',
    'villa',
    'sale',
    'available',
    4850000,
    6,
    7,
    520,
    'riyadh',
    'hittin',
    ['pool', 'majlis', 'maid_room', 'driver_room', 'garden', 'central_ac'],
    true,
    ['house', 'najdi', P],
    L('Hittin villa with courtyard and pool', 'فيلا حطين بفناء ومسبح خاص'),
    L(
      'A light-filled villa around a planted courtyard, with a separate guest majlis, a private pool and a two-car garage.',
      'فيلا مضيئة حول فناء مزروع، مع مجلس ضيوف مستقل ومسبح خاص ومرآب لسيارتين.',
    ),
  ],
  [
    'apartment-malqa',
    'apartment',
    'sale',
    'available',
    1650000,
    3,
    3,
    185,
    'riyadh',
    'malqa',
    ['garden', 'elevator', 'parking', 'security'],
    true,
    ['towers', null, P],
    L('Garden apartment in Al Malqa', 'شقة بحديقة خاصة في الملقا'),
    L(
      'A ground-floor apartment with its own garden, three bedrooms and open-plan living, steps from the boulevard.',
      'شقة في الدور الأرضي بحديقة خاصة وثلاث غرف نوم ومعيشة مفتوحة، على بعد خطوات من الممشى.',
    ),
  ],
  [
    'villa-obhur',
    'villa',
    'sale',
    'available',
    7200000,
    5,
    6,
    610,
    'jeddah',
    'obhur',
    ['sea_view', 'pool', 'roof', 'smart_home', 'majlis'],
    true,
    ['house', 'coastal', SEA],
    L('Sea-view villa in Obhur Al Shamaliyah', 'فيلا بإطلالة بحرية في أبحر الشمالية'),
    L(
      'Five bedrooms facing the Red Sea, a roof terrace for sunsets and an infinity pool on the lower deck.',
      'خمس غرف نوم تطل على البحر الأحمر، وسطح للغروب ومسبح لا متناهي في الطابق السفلي.',
    ),
  ],
  [
    'penthouse-corniche',
    'penthouse',
    'sale',
    'available',
    5400000,
    4,
    5,
    380,
    'khobar',
    'corniche',
    ['sea_view', 'elevator', 'roof', 'gym', 'security'],
    true,
    ['interior', 'living', SEA],
    L('Corniche penthouse with sea view', 'بنتهاوس بإطلالة بحرية على كورنيش الخبر'),
    L(
      'A double-height penthouse over the Gulf, with a private roof, a residents’ gym and 24-hour concierge.',
      'بنتهاوس بارتفاع مزدوج يطل على الخليج، مع سطح خاص ونادٍ رياضي للسكان وخدمة استقبال على مدار الساعة.',
    ),
  ],
  [
    'townhouse-yasmin',
    'townhouse',
    'sale',
    'reserved',
    2350000,
    4,
    5,
    310,
    'riyadh',
    'yasmin',
    ['roof', 'maid_room', 'parking', 'smart_home'],
    false,
    ['house', 'modern', P],
    L('Corner townhouse in Al Yasmin', 'تاون هاوس زاوية في الياسمين'),
    L(
      'A corner townhouse with a roof terrace, a two-car garage and a short walk to the park.',
      'تاون هاوس على زاوية بسطح خاص ومرآب لسيارتين وعلى بعد خطوات من الحديقة.',
    ),
  ],
  [
    'apartment-shati',
    'apartment',
    'rent',
    'available',
    120000,
    2,
    2,
    140,
    'jeddah',
    'shati',
    ['furnished', 'sea_view', 'elevator', 'gym'],
    false,
    ['interior', 'bedroom', SEA],
    L('Move-in ready furnished apartment, Al Shati', 'شقة مفروشة جاهزة للسكن في الشاطئ'),
    L(
      'New furniture, a balcony toward the sea and a gym in the building. Yearly lease.',
      'أثاث جديد وشرفة نحو البحر ونادٍ رياضي في المبنى. عقد سنوي.',
    ),
  ],
  [
    'villa-yasmin',
    'villa',
    'rent',
    'available',
    230000,
    5,
    6,
    450,
    'riyadh',
    'yasmin',
    ['garden', 'pool', 'annex', 'maid_room'],
    false,
    ['house', 'modern', P],
    L('Family villa with garden, Al Yasmin', 'فيلا عائلية بحديقة في الياسمين'),
    L(
      'Five bedrooms, a landscaped garden, a pool and a separate annex for guests.',
      'خمس غرف نوم وحديقة منسقة ومسبح وملحق مستقل للضيوف.',
    ),
  ],
  [
    'apartment-corniche',
    'apartment',
    'rent',
    'available',
    85000,
    2,
    2,
    125,
    'khobar',
    'corniche',
    ['elevator', 'parking', 'balcony'],
    false,
    ['towers', null, SEA],
    L('Move-in ready apartment near the Corniche', 'شقة جاهزة للسكن قرب الكورنيش'),
    L(
      'Two bedrooms, a balcony and covered parking, a five-minute walk from the waterfront.',
      'غرفتا نوم وشرفة ومواقف مظللة، على بعد خمس دقائق سيراً من الواجهة البحرية.',
    ),
  ],
  [
    'villa-hittin-sold',
    'villa',
    'sale',
    'sold',
    3950000,
    5,
    6,
    480,
    'riyadh',
    'hittin',
    ['pool', 'majlis', 'garden'],
    false,
    ['house', 'najdi', P],
    L('Modern villa near the boulevard', 'فيلا عصرية قرب الممشى'),
    L('Sold in 18 days at the asking price.', 'بيعت خلال 18 يوماً بالسعر المطلوب.'),
  ],
  [
    'duplex-malqa',
    'duplex',
    'rent',
    'rented',
    140000,
    4,
    4,
    260,
    'riyadh',
    'malqa',
    ['majlis', 'parking'],
    false,
    ['interior', 'majlis', P],
    L('Duplex with formal majlis', 'دوبلكس بمجلس رسمي'),
    L('Let to a family within a week.', 'أُجّر لعائلة خلال أسبوع.'),
  ],
];

const draw = ([kind, variant, palette], seed) =>
  kind === 'towers'
    ? towers(1600, 1000, palette, seed, 3)
    : kind === 'interior'
      ? interior(1600, 1000, palette, seed, variant)
      : house(1600, 1000, palette, seed, variant);

const properties = specs.map(
  ([slug, type, purpose, status, price, beds, baths, area, c, d, features, featured, art, title, description], i) => {
    const seed = 900 + i * 10;
    const rooms = ['living', 'majlis', 'bedroom', 'kitchen', 'pool'];
    const gallery = [
      out.save(`listings/${slug}/1.svg`, draw(art, seed)),
      out.save(`listings/${slug}/2.svg`, interior(1600, 1000, art[2], seed + 1, rooms[i % 5])),
      out.save(`listings/${slug}/3.svg`, interior(1600, 1000, art[2], seed + 2, rooms[(i + 2) % 5])),
      out.save(`listings/${slug}/4.svg`, interior(1600, 1000, art[2], seed + 3, rooms[(i + 3) % 5])),
    ];
    const plan = type === 'apartment' ? (beds > 2 ? '3br' : '2br') : type === 'townhouse' ? 'townhouse' : 'villa';
    return {
      property_id: 2001 + i,
      slug,
      title,
      description,
      purpose,
      price_sar: price,
      rent_period: purpose === 'rent' ? 'yearly' : null,
      type,
      status,
      city: city[c],
      district: district[d],
      bedrooms: beds,
      bathrooms: baths,
      area_sqm: area,
      ...(type === 'villa' ? { land_area_sqm: Math.round(area * 1.35), garage: 2 } : {}),
      features,
      geo: { lat: GEO[c][0] + ((i % 3) - 1) * 0.01, lng: GEO[c][1] + ((i % 4) - 1.5) * 0.012 },
      gallery,
      floorplans: [out.save(`plans/${plan}.svg`, floorplan(PLANS[plan], '#0e0f10', '#d4955e'))],
      featured,
    };
  },
);

const team = (variant, suit, scarf, sky) =>
  portrait(600, 600, { sky, accent: '#d4955e', suit, suitDark: '#0e0f10', scarf }, variant);

const media = {
  hero: out.save('hero.svg', house(1600, 1000, DUSK, 4242, 'modern')),
  wide: out.save('wide.svg', house(1600, 1000, DUSK, 4243, 'najdi')),
  valuation: out.save('valuation.svg', towers(1600, 1000, DUSK, 4244, 3)),
  team: out.save(
    'team.svg',
    portrait(
      1200,
      1500,
      { sky: ['#e9c9a6', '#fbf6ee'], accent: '#d4955e', suit: '#141517', suitDark: '#0e0f10', scarf: '#d4955e' },
      'a',
    ),
  ),
  members: [
    out.save('team/1.svg', team('a', '#141517', '#d4955e', ['#e9c9a6', '#fbf6ee'])),
    out.save('team/2.svg', team('b', '#3a2a22', '#f5f2ec', ['#d8c3a8', '#f5efe4'])),
    out.save('team/3.svg', team('a', '#22252a', '#e0a36d', ['#c9d6d8', '#f3efe8'])),
    out.save('team/4.svg', team('b', '#0e0f10', '#9a5a2b', ['#ead9c3', '#fbf9f5'])),
  ],
  districts: {
    hittin: out.save('districts/hittin.svg', house(1200, 1500, P, 5101, 'najdi')),
    malqa: out.save('districts/malqa.svg', towers(1200, 1500, P, 5102, 3)),
    yasmin: out.save('districts/yasmin.svg', house(1200, 1500, P, 5103, 'modern')),
    obhur: out.save('districts/obhur.svg', house(1200, 1500, SEA, 5104, 'coastal')),
    shati: out.save('districts/shati.svg', towers(1200, 1500, SEA, 5105, 2)),
    corniche: out.save(
      'districts/corniche.svg',
      towers(1200, 1500, { ...SEA, sky: ['#a9c4cc', '#dce7e7', '#f6f3ec'] }, 5106, 4),
    ),
  },
  journal: [
    out.save('journal/1.svg', interior(1600, 1000, P, 6101, 'majlis')),
    out.save('journal/2.svg', interior(1600, 1000, P, 6102, 'kitchen')),
    out.save('journal/3.svg', interior(1600, 1000, SEA, 6103, 'living')),
  ],
  logo: out.save('logo-light.svg', wordmark('MASKAN', '#0e0f10', '#d4955e', 320, 64, 'Georgia, serif')),
  logoDark: out.save('logo-dark.svg', wordmark('MASKAN', '#f5f2ec', '#e0a36d', 320, 64, 'Georgia, serif')),
  favicon: out.save('favicon.svg', favicon('#0e0f10', '#d4955e')),
  og: out.save('og.svg', house(1200, 630, DUSK, 4245, 'modern')),
};

const h = L;
const forms = {
  ...agentForms(),
  newsletter: {
    purpose: 'contact',
    title: L('Monthly market letter', 'نشرة السوق الشهرية'),
    fields: [
      { name: 'name', kind: 'text', required: true, label: L('Name', 'الاسم') },
      { name: 'email', kind: 'email', required: true, label: L('Email', 'البريد الإلكتروني') },
    ],
    submitLabel: L('Subscribe', 'اشترك'),
    success: L('Thank you. The next letter is on its way.', 'شكراً لك. ستصلك النشرة القادمة قريباً.'),
    erp: { category: 'buyer', opportunity_stage: 'new', tag: 'newsletter' },
  },
};

const stats = (uid) => ({
  uid,
  type: 'cp-stats',
  data: {
    eyebrow: h('By the numbers', 'بالأرقام'),
    title: h('Local knowledge. Real results.', 'معرفة محلية. نتائج ملموسة.'),
    intro: h(
      'Twelve years in Riyadh, Jeddah and Al-Khobar, measured in homes sold and families settled.',
      'اثنا عشر عاماً في الرياض وجدة والخبر، تُقاس بالمنازل المباعة والعائلات التي استقرت.',
    ),
    items: [
      {
        prefix: '+',
        value: 3.2,
        unit: h('bn SAR sold', 'مليار ر.س مبيعات'),
        label: h('Property sold since 2014', 'قيمة العقارات المباعة منذ 2014'),
      },
      { value: 18, unit: h('days', 'يوماً'), label: h('Average time to sell', 'متوسط مدة البيع') },
      { value: 97, suffix: '%', label: h('Of the asking price achieved', 'من السعر المطلوب يتحقق') },
      { value: 4.9, suffix: '/5', label: h('Client rating, 640 reviews', 'تقييم العملاء من 640 رأياً') },
    ],
  },
});

const districts = (uid) => ({
  uid,
  type: 'cp-districts',
  data: {
    eyebrow: h('Neighbourhoods', 'الأحياء'),
    title: h('The Kingdom, one neighbourhood at a time', 'المملكة، حياً تلو الآخر'),
    intro: h(
      'Six neighbourhoods we know street by street: schools, prices and the corners families love.',
      'ستة أحياء نعرفها شارعاً شارعاً: المدارس والأسعار والزوايا التي تحبها العائلات.',
    ),
    cta: link('All properties', 'جميع العقارات', '/properties'),
    items: [
      {
        name: district.hittin,
        city: city.riyadh,
        note: h('From 7,900 SAR/m²', 'من 7,900 ر.س/م²'),
        image: media.districts.hittin,
        link: link('Hittin homes', 'منازل حطين', '/properties?q=hittin'),
      },
      {
        name: district.malqa,
        city: city.riyadh,
        note: h('From 7,600 SAR/m²', 'من 7,600 ر.س/م²'),
        image: media.districts.malqa,
        link: link('Al Malqa homes', 'منازل الملقا', '/properties?q=malqa'),
      },
      {
        name: district.yasmin,
        city: city.riyadh,
        note: h('From 5,400 SAR/m²', 'من 5,400 ر.س/م²'),
        image: media.districts.yasmin,
        link: link('Al Yasmin homes', 'منازل الياسمين', '/properties?q=yasmin'),
      },
      {
        name: district.obhur,
        city: city.jeddah,
        note: h('Sea front, from 9,200 SAR/m²', 'واجهة بحرية، من 9,200 ر.س/م²'),
        image: media.districts.obhur,
        link: link('Obhur homes', 'منازل أبحر', '/properties?q=obhur'),
      },
      {
        name: district.shati,
        city: city.jeddah,
        note: h('From 8,100 SAR/m²', 'من 8,100 ر.س/م²'),
        image: media.districts.shati,
        link: link('Al Shati homes', 'منازل الشاطئ', '/properties?q=shati'),
      },
      {
        name: district.corniche,
        city: city.khobar,
        note: h('From 6,300 SAR/m²', 'من 6,300 ر.س/م²'),
        image: media.districts.corniche,
        link: link('Al Khobar homes', 'منازل الخبر', '/properties?q=corniche'),
      },
    ],
  },
});

const services = (uid) => ({
  uid,
  type: 'cp-services',
  data: {
    eyebrow: h('Services', 'الخدمات'),
    title: h('Your property in good hands', 'عقارك في أيدٍ أمينة'),
    items: [
      {
        title: h('Sell with confidence', 'بع بثقة'),
        text: h(
          'Pricing from recent deals, professional photography and a buyer list that is already waiting.',
          'تسعير من أحدث الصفقات، وتصوير احترافي، وقائمة مشترين جاهزة بالفعل.',
        ),
        link: link('Start selling', 'ابدأ البيع', '/contact#valuation'),
      },
      {
        title: h('Let with care', 'أجّر بعناية'),
        text: h(
          'Checked tenants, Ejar contracts and rent collected on time, with one person to call.',
          'مستأجرون موثوقون وعقود عبر منصة إيجار وتحصيل الإيجار في موعده، مع شخص واحد تتواصل معه.',
        ),
        link: link('Let your home', 'أجّر منزلك', '/contact#valuation'),
      },
      {
        title: h('Know your value', 'اعرف قيمة عقارك'),
        text: h(
          'A written valuation in 48 hours, compared with every similar sale in the neighbourhood.',
          'تقييم مكتوب خلال 48 ساعة، مقارنةً بكل صفقة مماثلة في الحي.',
        ),
        link: link('Free valuation', 'تقييم مجاني', '/contact#valuation'),
      },
    ],
  },
});

const teamSection = (uid) => ({
  uid,
  type: 'cp-team',
  data: {
    eyebrow: h('The team', 'الفريق'),
    title: h('A local team. A personal service.', 'فريق محلي. خدمة شخصية.'),
    text: h(
      'Eighteen licensed advisers who live in the neighbourhoods they sell. One adviser stays with you from the first viewing to the keys.',
      'ثمانية عشر مستشاراً مرخصاً يسكنون الأحياء التي يبيعون فيها. مستشار واحد يرافقك من أول معاينة حتى تسليم المفاتيح.',
    ),
    cta: link('Meet the team', 'تعرّف على الفريق', '/about'),
    image: media.team,
    members: [
      {
        name: h('Faisal Al-Otaibi', 'فيصل العتيبي'),
        role: h('Managing partner', 'الشريك المدير'),
        photo: media.members[0],
      },
      { name: h('Reem Al-Harbi', 'ريم الحربي'), role: h('Riyadh sales', 'مبيعات الرياض'), photo: media.members[1] },
      { name: h('Omar Bakr', 'عمر بكر'), role: h('Jeddah coast', 'ساحل جدة'), photo: media.members[2] },
      {
        name: h('Noura Al-Dossary', 'نورة الدوسري'),
        role: h('Eastern Province', 'المنطقة الشرقية'),
        photo: media.members[3],
      },
    ],
  },
});

const reviews = (uid) => ({
  uid,
  type: 'testimonials',
  data: {
    eyebrow: h('Clients', 'العملاء'),
    title: h('Good moves start with good advice', 'الخطوات الناجحة تبدأ بنصيحة جيدة'),
    items: [
      {
        quote: h(
          'They priced our Hittin villa from real sales, not hopes. It sold in three weeks.',
          'سعّروا فيلتنا في حطين من صفقات حقيقية لا من التمنيات، وبيعت خلال ثلاثة أسابيع.',
        ),
        name: h('Abdullah S.', 'عبدالله س.'),
        role: h('Sold in Hittin', 'باع في حطين'),
        rating: 5,
      },
      {
        quote: h(
          'We moved from Dubai and found a sea-view home in Obhur without a single wasted viewing.',
          'انتقلنا من دبي ووجدنا منزلاً بإطلالة بحرية في أبحر دون معاينة واحدة ضائعة.',
        ),
        name: h('Sara & Khalid', 'سارة وخالد'),
        role: h('Bought in Jeddah', 'اشتريا في جدة'),
        rating: 5,
      },
      {
        quote: h(
          'Our flat on the Corniche has been let for two years with no empty month.',
          'شقتنا على الكورنيش مؤجرة منذ عامين دون شهر شاغر واحد.',
        ),
        name: h('Mohammed A.', 'محمد ع.'),
        role: h('Landlord, Al-Khobar', 'مالك، الخبر'),
        rating: 5,
      },
      {
        quote: h(
          'Clear advice, quick answers on WhatsApp and a valuation that matched the final price.',
          'نصيحة واضحة وردود سريعة على واتساب وتقييم طابق سعر البيع النهائي.',
        ),
        name: h('Hessa M.', 'حصة م.'),
        role: h('Sold in Al Malqa', 'باعت في الملقا'),
        rating: 4.8,
      },
    ],
  },
});

const journal = (uid) => ({
  uid,
  type: 'cp-journal',
  data: {
    eyebrow: h('Journal', 'المجلة'),
    title: h('Ideas and insight for your next move', 'أفكار ورؤى لخطوتك القادمة'),
    items: [
      {
        topic: h('Guide', 'دليل'),
        date: h('December 2026', 'ديسمبر 2026'),
        title: h('Buying in north Riyadh: what a square metre gets you', 'الشراء شمال الرياض: ماذا يمنحك المتر المربع'),
        summary: h(
          'Hittin, Al Malqa and Al Yasmin side by side: prices, schools and commute times.',
          'حطين والملقا والياسمين جنباً إلى جنب: الأسعار والمدارس وأوقات التنقل.',
        ),
        image: media.journal[0],
        link: link('Homes in north Riyadh', 'منازل شمال الرياض', '/properties?city=Riyadh'),
      },
      {
        topic: h('Selling', 'البيع'),
        date: h('November 2026', 'نوفمبر 2026'),
        title: h('Five things to fix before you list', 'خمسة أمور تصلحها قبل عرض عقارك'),
        summary: h(
          'Small repairs that buyers notice first, and the ones that are not worth the money.',
          'إصلاحات صغيرة يلاحظها المشترون أولاً، وأخرى لا تستحق التكلفة.',
        ),
        image: media.journal[1],
        link: link('Book a valuation', 'احجز تقييماً', '/contact#valuation'),
      },
      {
        topic: h('Market', 'السوق'),
        date: h('October 2026', 'أكتوبر 2026'),
        title: h('Living by the sea: Jeddah and Al-Khobar compared', 'العيش قرب البحر: مقارنة بين جدة والخبر'),
        summary: h(
          'Two coasts, two markets. Where rents rose, where prices held, and why.',
          'ساحلان وسوقان. أين ارتفعت الإيجارات وأين ثبتت الأسعار، ولماذا.',
        ),
        image: media.journal[2],
        link: link('Sea-view homes', 'منازل بإطلالة بحرية', '/properties?q=sea_view'),
      },
    ],
  },
});

const valuation = (uid, image = media.valuation) => ({
  uid,
  type: 'cp-valuation',
  data: {
    eyebrow: h('Free valuation', 'تقييم مجاني'),
    title: h('Wondering what your property is worth?', 'هل تتساءل كم يساوي عقارك؟'),
    text: h(
      'Tell us where it is. An adviser who knows the street calls you within a day with a written estimate.',
      'أخبرنا بموقعه، وسيتصل بك مستشار يعرف الشارع خلال يوم بتقدير مكتوب.',
    ),
    points: [
      { text: h('Compared with every recent sale nearby', 'مقارنة بكل صفقة حديثة قريبة') },
      { text: h('Written estimate within 48 hours', 'تقدير مكتوب خلال 48 ساعة') },
      { text: h('No fee and no obligation', 'دون رسوم ودون التزام') },
    ],
    form: 'valuation',
    image,
  },
});

const newsletter = (uid = 'newsletter') => ({
  uid,
  type: 'cp-newsletter',
  data: {
    title: h('The market, once a month', 'السوق، مرة كل شهر'),
    text: h(
      'Prices, new listings and one honest opinion. No spam, unsubscribe any time.',
      'الأسعار والعروض الجديدة ورأي صريح واحد. دون رسائل مزعجة، ويمكنك إلغاء الاشتراك متى شئت.',
    ),
    form: 'newsletter',
  },
});

const shared = agentPages({
  image: media.wide,
  listingsTitle: h('Homes across the Kingdom', 'منازل في أنحاء المملكة'),
  contactTitle: h('Talk to an adviser', 'تحدث إلى مستشار'),
  mortgage: { price: 2400000, down: 20, rate: 5.5, years: 25 },
});
// The contact page's valuation form becomes the copper band (same anchor, #valuation).
shared.contact.sections = shared.contact.sections.map((s) =>
  s.uid === 'valuation' ? valuation('valuation', media.wide) : s,
);
shared.contact.sections.push(services('contact-services'), newsletter());
shared.listings.sections.splice(1, 0, districts('listing-districts'));
shared.listings.sections.push(newsletter());
shared.property.sections.push(newsletter());

const pages = {
  home: {
    sections: [
      {
        uid: 'hero',
        type: 'cp-hero',
        data: {
          eyebrow: h('Riyadh · Jeddah · Al-Khobar', 'الرياض · جدة · الخبر'),
          wordmark: h('MASKAN', 'مسكن'),
          title: h('Find a home that feels like yours', 'اعثر على منزل يشعر بأنه لك'),
          intro: h(
            'Villas, apartments and family homes across the Kingdom, chosen with people who know every street.',
            'فلل وشقق ومنازل عائلية في أنحاء المملكة، تختارها مع من يعرفون كل شارع.',
          ),
          primary: link('Browse homes', 'تصفح المنازل', '/properties?purpose=sale'),
          secondary: link('Find a rental', 'ابحث عن إيجار', '/properties?purpose=rent'),
          image: media.hero,
          featured: { ids: ['villa-hittin'], limit: 1 },
          featuredLabel: h('Featured home', 'منزل مميز'),
        },
      },
      {
        uid: 'search',
        type: 'cp-search',
        data: {
          title: h('What are you looking for?', 'عمّ تبحث؟'),
          tags: [
            { link: link('Family villas', 'فلل عائلية', '/properties?type=villa') },
            { link: link('Apartments with a garden', 'شقق بحديقة', '/properties?type=apartment&q=garden') },
            { link: link('Sea view', 'إطلالة بحرية', '/properties?q=sea_view') },
            { link: link('Move-in ready', 'جاهز للسكن', '/properties?q=furnished') },
          ],
        },
      },
      stats('numbers'),
      {
        uid: 'featured',
        type: 'listings-grid',
        data: {
          eyebrow: h('Featured', 'مختارات'),
          title: h('Homes worth a closer look', 'منازل تستحق نظرة عن قرب'),
          source: { filter: { status: 'available' }, sort: 'featured', limit: 3 },
          layout: 'grid',
          cta: link('All properties', 'جميع العقارات', '/properties'),
        },
      },
      districts('districts'),
      services('services'),
      teamSection('team'),
      reviews('reviews'),
      journal('journal'),
      valuation('valuation'),
      newsletter(),
    ],
  },
  ...shared,
  about: {
    sections: [
      {
        uid: 'about-hero',
        type: 'page-hero',
        data: {
          eyebrow: h('About', 'من نحن'),
          title: h('An agency built around neighbourhoods', 'وكالة تتمحور حول الأحياء'),
          image: media.wide,
        },
      },
      teamSection('team'),
      stats('about-numbers'),
      services('about-services'),
      reviews('about-reviews'),
      agentFaq(),
      newsletter(),
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'maskan-demo',
    template: 'agent-copper',
    category: 'agent',
    brand: L('Maskan', 'مسكن'),
    tagline: L('Homes across the Kingdom, chosen with care.', 'منازل في أنحاء المملكة، تُختار بعناية.'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'hello@maskan.example',
    address: L('King Fahd Road, Al Olaya, Riyadh', 'طريق الملك فهد، العليا، الرياض'),
    seo: {
      title: L('Maskan | Homes in Riyadh, Jeddah and Al-Khobar', 'مسكن | منازل في الرياض وجدة والخبر'),
      description: L(
        'Villas, apartments and family homes for sale and rent across Saudi Arabia, with a free valuation.',
        'فلل وشقق ومنازل عائلية للبيع والإيجار في المملكة العربية السعودية، مع تقييم مجاني.',
      ),
    },
    ogImage: media.og,
    forms,
    pages,
    fal: '1100000011',
    cr: '1010000011',
    profile: {
      photo: media.team,
      title: L('Licensed real estate brokerage', 'مكتب وساطة عقارية مرخص'),
      bio: L(
        'Maskan has helped families buy, sell and let homes in Riyadh, Jeddah and Al-Khobar since 2014.',
        'تساعد مسكن العائلات على شراء المنازل وبيعها وتأجيرها في الرياض وجدة والخبر منذ 2014.',
      ),
    },
  }),
  content: { projects: [], properties },
});
console.log('agent-copper demo written');
