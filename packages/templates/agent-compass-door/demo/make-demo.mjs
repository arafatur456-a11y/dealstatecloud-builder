// agent-compass-door demo: a fictional international brokerage (Dar Albusla / دار البوصلة) selling homes in six
// markets: Saudi Arabia, the UAE, Spain, Italy, Hungary, and Thailand & Indonesia. Photographs are from Unsplash,
// chosen in ./unsplash.json and downloaded into ./media by `npm run media:unsplash -- fetch agent-compass-door`
// (credits in ../MEDIA-CREDITS.md); the dotted world map is drawn by ./make-map.mjs from Natural Earth (public
// domain). This script only links them and draws the logo and plans. Arabic is the default language. Figures are
// illustrative. Deterministic.
// Run: node packages/templates/agent-compass-door/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  PAYMENT_PLANS,
  PLANS,
  agentFaq,
  agentForms,
  agentPages,
  demoWriter,
  developerForms,
  floorplan,
  link,
  siteConfig,
  stat,
  svg,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const photo = (name) => `media/${name}`;

const INK = '#0e0f10';
const SAND = '#f6f2eb';
const COPPER = '#d4955e';
const COPPER_LIGHT = '#e2ac78';

// ---------- Brand marks: the compass needle splits like a double door ----------

const needle = (color, x = 0, y = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})"><circle cx="60" cy="60" r="54" fill="none" stroke="${color}" stroke-width="3"/><path d="M60 10v9M60 101v9M10 60h9M101 60h9" stroke="${color}" stroke-width="3" stroke-linecap="round"/><path d="M60 20 68 60 60 100 52 60z" fill="${color}" fill-opacity=".22" stroke="${color}" stroke-width="2.4" stroke-linejoin="round"/><path d="M60 20 68 60H52z" fill="${color}"/><path d="M60 22V98" stroke="${color}" stroke-width="1.2" stroke-opacity=".6"/></g>`;

const logo = (text, sub, color, accent) =>
  svg(
    380,
    64,
    `${needle(accent, 0, 4, 0.47)}<text x="70" y="34" font-family="Georgia, serif" font-size="25" letter-spacing="3" fill="${color}">${text}</text><text x="71" y="54" font-family="Georgia, serif" font-size="13" letter-spacing="2" fill="${accent}">${sub}</text>`,
  );

const media = {
  logo: out.save('logo-light.svg', logo('DAR ALBUSLA', 'دار البوصلة', INK, COPPER)),
  logoDark: out.save('logo-dark.svg', logo('DAR ALBUSLA', 'دار البوصلة', SAND, COPPER_LIGHT)),
  favicon: out.save(
    'favicon.svg',
    svg(64, 64, `<rect width="64" height="64" rx="14" fill="${INK}"/>${needle(COPPER_LIGHT, 4, 4, 0.47)}`),
  ),
  monogram: out.save('monogram.svg', svg(240, 240, needle(COPPER, 0, 0, 2))),
  hero: photo('hero.jpg'),
  og: photo('og.jpg'),
  offMarket: photo('off-market.jpg'),
  skyline: photo('skyline.jpg'),
  about: photo('about.jpg'),
  map: photo('world-dots.svg'),
  interiors: [1, 2, 3, 4].map((n) => photo(`developments/interior-${n}.jpg`)),
};
for (const [key, rooms] of Object.entries(PLANS)) out.save(`plans/${key}.svg`, floorplan(rooms, INK, COPPER));

// ---------- Markets ----------

const city = {
  riyadh: L('Riyadh', 'الرياض'),
  jeddah: L('Jeddah', 'جدة'),
  dubai: L('Dubai', 'دبي'),
  marbella: L('Marbella', 'ماربيا'),
  estepona: L('Estepona', 'إستيبونا'),
  como: L('Lake Como', 'بحيرة كومو'),
  positano: L('Positano', 'بوزيتانو'),
  budapest: L('Budapest', 'بودابست'),
  bali: L('Bali', 'بالي'),
  phuket: L('Phuket', 'بوكيت'),
};

const countries = [
  {
    slug: 'saudi-arabia',
    name: L('Saudi Arabia', 'المملكة العربية السعودية'),
    tagline: L('Riyadh and the Red Sea coast of Jeddah', 'الرياض وساحل جدة على البحر الأحمر'),
    summary: L(
      'Our home market. Family villas in the north of Riyadh, apartments close to the business districts and sea-front homes in Obhur. We handle the search, the negotiation and the paperwork with the notary and the bank.',
      'سوقنا الأول. فلل عائلية في شمال الرياض، وشقق قريبة من المناطق التجارية، ومنازل على البحر في أبحر. نتولى البحث والتفاوض والإجراءات مع كتابة العدل والبنك.',
    ),
    image: photo('countries/saudi-arabia.jpg'),
    cities: [{ name: city.riyadh }, { name: city.jeddah }],
    geo: { lat: 24.71, lng: 46.68 },
  },
  {
    slug: 'uae',
    name: L('United Arab Emirates', 'الإمارات العربية المتحدة'),
    tagline: L('Dubai Marina, Palm Jumeirah and Downtown', 'دبي مارينا ونخلة جميرا ووسط المدينة'),
    summary: L(
      'Freehold apartments and villas in Dubai, from ready homes to new launches with payment plans. Our Dubai desk speaks Arabic and English and works with registered developers only.',
      'شقق وفلل بنظام التملك الحر في دبي، من المنازل الجاهزة إلى المشاريع الجديدة بخطط سداد. يتحدث فريقنا في دبي العربية والإنجليزية ويتعامل مع المطورين المسجلين فقط.',
    ),
    image: photo('countries/uae.jpg'),
    cities: [{ name: city.dubai }],
    geo: { lat: 25.2, lng: 55.27 },
  },
  {
    slug: 'spain',
    name: L('Spain', 'إسبانيا'),
    tagline: L('Marbella and Estepona on the Costa del Sol', 'ماربيا وإستيبونا على كوستا ديل سول'),
    summary: L(
      'Villas in the hills above Marbella and new homes by the sea in Estepona. We work with a local lawyer on every purchase and can help with residence by investment.',
      'فلل في التلال المطلة على ماربيا ومنازل جديدة على البحر في إستيبونا. نعمل مع محامٍ محلي في كل عملية شراء ونساعد في الإقامة عبر الاستثمار.',
    ),
    image: photo('countries/spain.jpg'),
    cities: [{ name: city.marbella }, { name: city.estepona }],
    geo: { lat: 36.51, lng: -4.88 },
  },
  {
    slug: 'italy',
    name: L('Italy', 'إيطاليا'),
    tagline: L('Lake Como and the Amalfi Coast', 'بحيرة كومو وساحل أمالفي'),
    summary: L(
      'Historic villas on Lake Como and houses above the sea in Positano. Many of the best homes here never reach the portals; we hear about them from local partners.',
      'فلل تاريخية على بحيرة كومو ومنازل فوق البحر في بوزيتانو. كثير من أفضل المنازل هنا لا يصل إلى المواقع العقارية، ونعرف عنها من شركائنا المحليين.',
    ),
    image: photo('countries/italy.jpg'),
    cities: [{ name: city.como }, { name: city.positano }],
    geo: { lat: 45.98, lng: 9.25 },
  },
  {
    slug: 'hungary',
    name: L('Hungary', 'المجر'),
    tagline: L('Apartments in central Budapest', 'شقق في وسط بودابست'),
    summary: L(
      'Classic apartments on the Pest side of the Danube, a favourite for rental yield and for families with children at university in Budapest.',
      'شقق كلاسيكية في جانب بشت من نهر الدانوب، مفضلة للعائد الإيجاري وللعائلات التي يدرس أبناؤها في جامعات بودابست.',
    ),
    image: photo('countries/hungary.jpg'),
    cities: [{ name: city.budapest }],
    geo: { lat: 47.5, lng: 19.04 },
  },
  {
    slug: 'thailand-indonesia',
    name: L('Thailand & Indonesia', 'تايلاند وإندونيسيا'),
    tagline: L('Pool villas in Phuket and Bali', 'فلل بمسابح خاصة في بوكيت وبالي'),
    summary: L(
      'Holiday villas with private pools on the west coast of Phuket and the cliffs of Bali, often sold with a rental programme run by the resort.',
      'فلل للعطلات بمسابح خاصة على الساحل الغربي لبوكيت ومنحدرات بالي، تُباع غالباً مع برنامج تأجير يديره المنتجع.',
    ),
    image: photo('countries/thailand-indonesia.jpg'),
    cities: [{ name: city.phuket }, { name: city.bali }],
    geo: { lat: 7.88, lng: 98.39 },
  },
];

const district = {
  hittin: L('Hittin', 'حطين'),
  malqa: L('Al Malqa', 'الملقا'),
  obhur: L('Obhur Al Shamaliyah', 'أبحر الشمالية'),
  marina: L('Dubai Marina', 'دبي مارينا'),
  palm: L('Palm Jumeirah', 'نخلة جميرا'),
  andalucia: L('Nueva Andalucía', 'نويفا أندلوسيا'),
  seafront: L('New Golden Mile', 'الميل الذهبي الجديد'),
  tremezzo: L('Tremezzo', 'تريميتسو'),
  positano: L('Fornillo', 'فورنيلو'),
  belvaros: L('Belváros, District V', 'بيلفاروش، الحي الخامس'),
  uluwatu: L('Uluwatu', 'أولواتو'),
  kamala: L('Kamala', 'كامالا'),
  kafd: L('King Abdullah Financial District', 'مركز الملك عبدالله المالي'),
  harbour: L('Dubai Creek Harbour', 'خور دبي'),
};

const GEO = {
  riyadh: [24.77, 46.63],
  jeddah: [21.75, 39.1],
  dubai: [25.08, 55.14],
  marbella: [36.5, -4.95],
  estepona: [36.42, -5.15],
  como: [45.98, 9.23],
  positano: [40.63, 14.48],
  budapest: [47.5, 19.05],
  bali: [-8.82, 115.09],
  phuket: [7.95, 98.28],
};

// [slug, type, purpose, status, price, beds, baths, area, city, district, features, featured, title, description]
const specs = [
  [
    'villa-riyadh',
    'villa',
    'sale',
    'available',
    6200000,
    6,
    7,
    560,
    'riyadh',
    'hittin',
    ['pool', 'majlis', 'garden', 'maid_room', 'driver_room', 'central_ac'],
    true,
    L('Courtyard villa with pool in Hittin', 'فيلا بفناء ومسبح في حطين'),
    L(
      'A family villa around a shaded courtyard, with a men’s majlis, a private pool and a garden on a quiet street in north Riyadh.',
      'فيلا عائلية حول فناء مظلل، بمجلس رجال ومسبح خاص وحديقة في شارع هادئ شمال الرياض.',
    ),
  ],
  [
    'apartment-riyadh',
    'apartment',
    'rent',
    'available',
    185000,
    3,
    3,
    210,
    'riyadh',
    'malqa',
    ['elevator', 'parking', 'central_ac', 'city_view', 'gym'],
    false,
    L('Three-bedroom apartment in Al Malqa', 'شقة بثلاث غرف نوم في الملقا'),
    L(
      'A bright corner apartment with city views, covered parking and a residents’ gym, ten minutes from KAFD.',
      'شقة زاوية مشمسة بإطلالة على المدينة ومواقف مظللة ونادٍ رياضي للسكان، على بعد عشر دقائق من المركز المالي.',
    ),
  ],
  [
    'villa-jeddah',
    'villa',
    'sale',
    'available',
    8900000,
    5,
    6,
    640,
    'jeddah',
    'obhur',
    ['sea_view', 'pool', 'garden', 'roof'],
    true,
    L('Sea-front villa in North Obhur', 'فيلا على البحر في أبحر الشمالية'),
    L(
      'Direct views over the Red Sea from every main room, a pool on the terrace and a private jetty on the creek.',
      'إطلالة مباشرة على البحر الأحمر من كل الغرف الرئيسية، ومسبح على الشرفة ومرسى خاص على الشرم.',
    ),
  ],
  [
    'apartment-dubai',
    'apartment',
    'sale',
    'available',
    3400000,
    2,
    3,
    140,
    'dubai',
    'marina',
    ['sea_view', 'balcony', 'gym', 'elevator', 'parking'],
    true,
    L('Marina apartment with sea view', 'شقة في المارينا بإطلالة بحرية'),
    L(
      'A two-bedroom apartment on a high floor with a long balcony over the marina and the sea beyond.',
      'شقة بغرفتي نوم في طابق مرتفع بشرفة طويلة تطل على المارينا والبحر.',
    ),
  ],
  [
    'villa-dubai',
    'villa',
    'sale',
    'available',
    21000000,
    5,
    6,
    720,
    'dubai',
    'palm',
    ['sea_view', 'pool', 'garden', 'smart_home'],
    false,
    L('Beach villa on Palm Jumeirah', 'فيلا شاطئية في نخلة جميرا'),
    L(
      'A frond villa with its own beach, an infinity pool and a garden facing the Dubai skyline.',
      'فيلا على أحد سعف النخلة بشاطئ خاص ومسبح لا متناهي وحديقة تواجه أفق دبي.',
    ),
  ],
  [
    'villa-marbella',
    'villa',
    'sale',
    'available',
    14500000,
    5,
    5,
    610,
    'marbella',
    'andalucia',
    ['pool', 'garden', 'city_view', 'smart_home'],
    true,
    L('Contemporary villa in Nueva Andalucía', 'فيلا معاصرة في نويفا أندلوسيا'),
    L(
      'Glass, stone and a long pool in the golf valley above Marbella, five minutes from Puerto Banús.',
      'زجاج وحجر ومسبح طويل في وادي الغولف فوق ماربيا، على بعد خمس دقائق من بويرتو بانوس.',
    ),
  ],
  [
    'villa-estepona',
    'villa',
    'sale',
    'available',
    7800000,
    4,
    4,
    380,
    'estepona',
    'seafront',
    ['sea_view', 'pool', 'roof'],
    false,
    L('New villa by the sea in Estepona', 'فيلا جديدة على البحر في إستيبونا'),
    L(
      'A finished new-build with a roof terrace over the Mediterranean and a short walk to the beach.',
      'منزل جديد مكتمل بسطح يطل على البحر المتوسط، على مسافة قصيرة سيراً من الشاطئ.',
    ),
  ],
  [
    'villa-como',
    'villa',
    'sale',
    'reserved',
    18000000,
    6,
    6,
    690,
    'como',
    'tremezzo',
    ['sea_view', 'garden', 'pool'],
    true,
    L('Lakefront villa in Tremezzo', 'فيلا على البحيرة في تريميتسو'),
    L(
      'A restored nineteenth-century villa with a boathouse, terraced gardens and its own landing on Lake Como.',
      'فيلا مرممة من القرن التاسع عشر بمرفأ قوارب وحدائق متدرجة ورصيف خاص على بحيرة كومو.',
    ),
  ],
  [
    'house-amalfi',
    'townhouse',
    'sale',
    'available',
    9600000,
    4,
    4,
    320,
    'positano',
    'positano',
    ['sea_view', 'roof', 'furnished'],
    false,
    L('Cliffside house in Positano', 'منزل على المنحدر في بوزيتانو'),
    L(
      'Four floors of whitewashed rooms stepping down the cliff, each with a terrace over the bay.',
      'أربعة طوابق من الغرف البيضاء تنحدر مع الجرف، لكل منها شرفة تطل على الخليج.',
    ),
  ],
  [
    'apartment-budapest',
    'apartment',
    'sale',
    'available',
    2100000,
    3,
    2,
    165,
    'budapest',
    'belvaros',
    ['elevator', 'balcony', 'city_view'],
    false,
    L('Classic apartment by the Danube', 'شقة كلاسيكية بجوار الدانوب'),
    L(
      'High ceilings, parquet floors and a balcony with a view of the river, in a restored building in the inner city.',
      'أسقف عالية وأرضيات باركيه وشرفة تطل على النهر، في مبنى مرمم في وسط المدينة.',
    ),
  ],
  [
    'villa-bali',
    'villa',
    'sale',
    'available',
    4900000,
    4,
    4,
    450,
    'bali',
    'uluwatu',
    ['pool', 'garden', 'sea_view', 'furnished'],
    true,
    L('Clifftop pool villa in Uluwatu', 'فيلا بمسبح على المنحدر في أولواتو'),
    L(
      'A furnished villa with an infinity pool facing the Indian Ocean, sold with a managed rental programme.',
      'فيلا مفروشة بمسبح لا متناهي يواجه المحيط الهندي، تُباع مع برنامج تأجير مُدار.',
    ),
  ],
  [
    'villa-phuket',
    'villa',
    'sale',
    'sold',
    5600000,
    4,
    5,
    480,
    'phuket',
    'kamala',
    ['pool', 'sea_view', 'garden'],
    false,
    L('Pool villa above Kamala Bay', 'فيلا بمسبح فوق خليج كامالا'),
    L(
      'A hillside villa with sunset views over the Andaman Sea, sold this year to a family from Riyadh.',
      'فيلا على التل بإطلالة على غروب الشمس فوق بحر أندامان، بيعت هذا العام لعائلة من الرياض.',
    ),
  ],
];

const properties = specs.map(
  ([slug, type, purpose, status, price, beds, baths, area, c, d, features, featured, title, description], i) => {
    const plan = type === 'apartment' ? (beds > 2 ? '3br' : '2br') : type === 'townhouse' ? 'townhouse' : 'villa';
    return {
      property_id: 3001 + i,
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
      ...(type === 'villa' ? { land_area_sqm: Math.round(area * 1.6), garage: 2 } : {}),
      features,
      geo: { lat: GEO[c][0] + ((i % 3) - 1) * 0.008, lng: GEO[c][1] + ((i % 4) - 1.5) * 0.01 },
      gallery: [photo(`listings/${slug}.jpg`), media.interiors[i % 4], media.interiors[(i + 1) % 4]],
      floorplans: [`media/plans/${plan}.svg`],
      featured,
    };
  },
);

// ---------- New developments ----------

function units(prefix, floors, types) {
  const list = [];
  for (let f = floors[0]; f <= floors[1]; f += 3) {
    types.forEach(([type, area, price], k) => {
      const n = (f * 7 + k * 3) % 10;
      list.push({
        id: `${prefix}-${f}0${k + 1}`,
        type,
        floor: f,
        area_sqm: area,
        price_sar: Math.round((price * (1 + f * 0.006)) / 1000) * 1000,
        status: n < 2 ? 'sold' : n < 4 ? 'reserved' : 'available',
        floorplan: `media/plans/${type}.svg`,
      });
    });
  }
  return list;
}

const UNIT_TYPES = [
  { id: '1br', label: L('One bedroom', 'غرفة نوم واحدة'), bedrooms: 1, floorplan: 'media/plans/1br.svg' },
  { id: '2br', label: L('Two bedrooms', 'غرفتا نوم'), bedrooms: 2, floorplan: 'media/plans/2br.svg' },
  { id: '3br', label: L('Three bedrooms', 'ثلاث غرف نوم'), bedrooms: 3, floorplan: 'media/plans/3br.svg' },
];

const projects = [
  {
    slug: 'albusla-residences-riyadh',
    name: L('Albusla Residences', 'مساكن البوصلة'),
    summary: L(
      'Apartments with views over the financial district, from one to three bedrooms.',
      'شقق تطل على المركز المالي، من غرفة إلى ثلاث غرف نوم.',
    ),
    description: L(
      'A tower of 180 homes beside the King Abdullah Financial District, with a sky lounge, a pool deck and a direct walk to the metro. Payments follow the construction under an escrow account.',
      'برج من 180 منزلاً بجوار مركز الملك عبدالله المالي، مع صالة علوية وسطح للمسبح وممر مباشر إلى المترو. تُسدد الدفعات مع تقدم البناء عبر حساب ضمان.',
    ),
    status: 'under-construction',
    city: city.riyadh,
    district: district.kafd,
    geo: { lat: 24.76, lng: 46.64 },
    handover: '2028-Q2',
    cover: photo('developments/tower-riyadh.jpg'),
    gallery: media.interiors,
    starting_price_sar: 1350000,
    unitTypes: UNIT_TYPES,
    units: units(
      'A',
      [4, 28],
      [
        ['1br', 82, 1350000],
        ['2br', 128, 2050000],
        ['3br', 176, 2900000],
      ],
    ),
    paymentPlans: PAYMENT_PLANS,
    amenities: ['pool', 'gym', 'concierge', 'parking', 'security', 'smart'],
  },
  {
    slug: 'harbour-line-dubai',
    name: L('Harbour Line', 'هاربر لاين'),
    summary: L(
      'Waterfront apartments at Dubai Creek Harbour with a post-handover plan.',
      'شقق على الواجهة المائية في خور دبي بخطة سداد بعد التسليم.',
    ),
    description: L(
      'Two slim towers on the water at Dubai Creek Harbour, with a promenade, a marina and a park at the foot of the buildings. Launch prices with 70% payable after handover.',
      'برجان على الماء في خور دبي، مع ممشى ومرسى وحديقة عند أسفل المباني. أسعار الإطلاق مع سداد 70% بعد التسليم.',
    ),
    status: 'launching',
    city: city.dubai,
    district: district.harbour,
    geo: { lat: 25.2, lng: 55.35 },
    handover: '2029-Q1',
    cover: photo('developments/tower-dubai.jpg'),
    gallery: [media.interiors[2], media.interiors[3], media.interiors[0]],
    starting_price_sar: 1680000,
    unitTypes: UNIT_TYPES,
    units: units(
      'H',
      [5, 35],
      [
        ['1br', 76, 1680000],
        ['2br', 118, 2480000],
        ['3br', 165, 3600000],
      ],
    ),
    paymentPlans: [PAYMENT_PLANS[1]],
    amenities: ['pool', 'gym', 'park', 'retail', 'spa', 'concierge'],
  },
];

// ---------- Forms ----------

const forms = {
  ...agentForms(),
  'register-interest': developerForms('Dar Albusla', 'دار البوصلة')['register-interest'],
  callback: {
    purpose: 'contact',
    title: L('Request a callback', 'اطلب اتصالاً'),
    intro: L(
      'Tell us what you are looking for and where. An adviser for that country will call you back the same day.',
      'أخبرنا بما تبحث عنه وأين. سيتصل بك مستشار لتلك الدولة في اليوم نفسه.',
    ),
    fields: [
      { name: 'name', kind: 'text', required: true, label: L('Full name', 'الاسم الكامل') },
      {
        name: 'phone',
        kind: 'phone',
        required: true,
        label: L('Mobile', 'الجوال'),
        placeholder: L('+966 5x xxx xxxx', '‎+966 5x xxx xxxx'),
      },
      { name: 'city', kind: 'select', optionsFrom: 'properties.cities', label: L('Where', 'أين') },
      { name: 'message', kind: 'textarea', label: L('What are you looking for?', 'ما الذي تبحث عنه؟') },
    ],
    submitLabel: L('Call me back', 'اتصلوا بي'),
    success: L('Thank you. An adviser will call you back today.', 'شكراً لك. سيتصل بك أحد المستشارين اليوم.'),
    erp: { category: 'buyer', opportunity_stage: 'hot', tag: 'callback' },
  },
};

// ---------- Sections ----------

const callbackLink = (href = '/contact#callback') => link('Request a callback', 'اطلب اتصالاً', href);
const clean = (data) => Object.fromEntries(Object.entries(data).filter(([, v]) => v !== null));
const hero = (uid, eyebrow, title, intro, image) => ({
  uid,
  type: 'page-hero',
  data: { eyebrow, title, intro, image },
});

const SERVICES = [
  [
    'brokerage',
    L('Buying and selling', 'البيع والشراء'),
    L(
      'One adviser from the first viewing to the keys, in any of our six countries.',
      'مستشار واحد من أول معاينة حتى استلام المفاتيح، في أي من دولنا الست.',
    ),
  ],
  [
    'valuation',
    L('Valuation', 'التقييم'),
    L('A written market valuation within 48 hours, free of charge.', 'تقييم سوقي مكتوب خلال 48 ساعة، مجاناً.'),
  ],
  [
    'energy',
    L('Energy certificates', 'شهادات الطاقة'),
    L(
      'The energy rating European buyers and banks ask for, arranged with certified assessors.',
      'تصنيف الطاقة الذي يطلبه المشترون والبنوك في أوروبا، مع مقيّمين معتمدين.',
    ),
  ],
  [
    'mortgage',
    L('Mortgage advice', 'استشارات التمويل'),
    L(
      'Offers from banks that lend to non-residents, compared side by side.',
      'عروض من بنوك تموّل غير المقيمين، تُقارن جنباً إلى جنب.',
    ),
  ],
  [
    'legal',
    L('Legal and notary', 'الشؤون القانونية والتوثيق'),
    L(
      'Independent lawyers check titles, contracts and permits before you sign.',
      'محامون مستقلون يراجعون الصكوك والعقود والتراخيص قبل التوقيع.',
    ),
  ],
  [
    'contracting',
    L('Renovation', 'الترميم'),
    L(
      'Trusted contractors, fixed quotes and a site report every week.',
      'مقاولون موثوقون وعروض ثابتة وتقرير أسبوعي من الموقع.',
    ),
  ],
  [
    'interior',
    L('Interior design', 'التصميم الداخلي'),
    L(
      'Furnish a holiday home or stage a home for sale, ready in weeks.',
      'تأثيث منزل للعطلات أو تجهيز منزل للبيع، جاهز خلال أسابيع.',
    ),
  ],
  [
    'international',
    L('Residency and relocation', 'الإقامة والانتقال'),
    L(
      'Golden visas, residence by investment and school searches for your family.',
      'التأشيرات الذهبية والإقامة عبر الاستثمار والبحث عن مدارس لعائلتك.',
    ),
  ],
];

const services = (uid, extra = {}) => ({
  uid,
  type: 'cd-services',
  data: clean({
    eyebrow: L('Services', 'الخدمات'),
    title: L('Everything around the purchase', 'كل ما يحيط بعملية الشراء'),
    intro: L(
      'Choose a service to see what it includes. One call covers all of them.',
      'اختر خدمة لترى ما تشمله. مكالمة واحدة تغطيها كلها.',
    ),
    items: SERVICES.map(([key, title, text]) => ({
      key,
      icon: key,
      title,
      text,
      link: link('Ask about this', 'اسأل عن هذه الخدمة', '/contact#callback'),
    })),
    ...extra,
  }),
});

const offmarket = (uid, cta = callbackLink('#callback')) => ({
  uid,
  type: 'cd-offmarket',
  data: {
    eyebrow: L('Off-market', 'خارج السوق'),
    title: L('Not every home is advertised', 'ليس كل منزل معروضاً'),
    text: L(
      'In addition to those advertised on public websites, there are other properties available for sale.',
      'إلى جانب العقارات المعلن عنها في المواقع العامة، هناك عقارات أخرى متاحة للبيع.',
    ),
    cta,
    image: media.offMarket,
    imageAlt: L('A villa terrace at dusk with its lights on', 'شرفة فيلا عند الغسق وأضواؤها مضاءة'),
    listedLabel: L('On the portals', 'في المواقع العقارية'),
    listedShare: L('60%', '60%'),
    listedText: L('of the homes we sell are advertised.', 'من المنازل التي نبيعها معلن عنها.'),
    offLabel: L('Off-market', 'خارج السوق'),
    offShare: L('40%', '40%'),
    offText: L('are sold quietly, to buyers on our list.', 'تُباع بهدوء لمشترين على قائمتنا.'),
  },
});

const markets = (uid, extra = {}) => ({
  uid,
  type: 'cd-markets',
  data: clean({
    eyebrow: L('Six countries', 'ست دول'),
    title: L('Where we sell', 'أين نبيع'),
    intro: L(
      'Choose a pin to see the market. Each country has its own adviser who lives there.',
      'اختر دبوساً لترى السوق. لكل دولة مستشار خاص يعيش فيها.',
    ),
    cta: link('All countries', 'كل الدول', '/countries'),
    map: media.map,
    spotlightLabel: L('Market spotlight', 'تحت الضوء'),
    ...extra,
  }),
});

const featured = (uid, extra = {}) => ({
  uid,
  type: 'cd-featured',
  data: clean({
    eyebrow: L('Featured', 'مختارة'),
    title: L('Homes we would buy ourselves', 'منازل كنا سنشتريها لأنفسنا'),
    cta: link('All properties', 'كل العقارات', '/properties'),
    items: { filter: { status: 'available' }, sort: 'featured', limit: 8 },
    ...extra,
  }),
});

const developments = (uid, extra = {}) => ({
  uid,
  type: 'cd-developments',
  data: clean({
    eyebrow: L('New developments', 'مشاريع جديدة'),
    title: L('Tomorrow’s homes', 'منازل الغد'),
    intro: L(
      'Off-plan homes from developers we have worked with, with payment plans.',
      'منازل على الخريطة من مطورين عملنا معهم، بخطط سداد.',
    ),
    cta: link('All projects', 'كل المشاريع', '/projects'),
    items: { limit: 2 },
    ...extra,
  }),
});

const REVIEWS = [
  [
    L(
      'They found us a villa in Marbella that was never listed, and handled everything with the lawyer in Arabic.',
      'وجدوا لنا فيلا في ماربيا لم تُعرض أبداً، وتولوا كل شيء مع المحامي بالعربية.',
    ),
    L('Faisal A.', 'فيصل ع.'),
    L('Bought in Spain', 'اشترى في إسبانيا'),
  ],
  [
    L(
      'Clear advice, honest prices and a callback the same afternoon. We sold our Jeddah home in five weeks.',
      'نصيحة واضحة وأسعار صادقة واتصال في المساء نفسه. بعنا منزلنا في جدة خلال خمسة أسابيع.',
    ),
    L('Huda K.', 'هدى ك.'),
    L('Sold in Jeddah', 'باعت في جدة'),
  ],
  [
    L(
      'Our adviser in Dubai compared three launches for us and was right about the one to choose.',
      'قارن مستشارنا في دبي ثلاثة مشاريع لنا وكان محقاً في اختياره.',
    ),
    L('Omar S.', 'عمر س.'),
    L('Invested in Dubai', 'استثمر في دبي'),
  ],
];

const reviews = (uid, extra = {}) => ({
  uid,
  type: 'cd-reviews',
  data: clean({
    eyebrow: L('Reviews', 'التقييمات'),
    title: L('What our clients say', 'ماذا يقول عملاؤنا'),
    rating: 5,
    source: L('Google · 214 reviews', 'جوجل · 214 تقييماً'),
    cta: link('All reviews', 'كل التقييمات', '/reviews'),
    items: REVIEWS.map(([quote, name, role]) => ({ quote, name, role, rating: 5 })),
    ...extra,
  }),
});

const door = (uid, cta = callbackLink('#callback')) => ({
  uid,
  type: 'cd-door',
  data: {
    title: L('Our door is open.', 'بابنا مفتوح.'),
    text: L('Selling, buying or investing, in six countries.', 'بيعاً أو شراءً أو استثماراً، في ست دول.'),
    cta,
    image: media.skyline,
    imageAlt: L('A penthouse terrace over the city skyline at dusk', 'شرفة بنتهاوس تطل على أفق المدينة عند الغسق'),
    logo: media.monogram,
    speed: 1,
    height: 220,
    editorOpen: true,
  },
});

const callbackForm = (uid = 'callback') => ({
  uid,
  type: 'lead-form',
  data: {
    eyebrow: L('Talk to us', 'تحدث إلينا'),
    title: L('Request a callback', 'اطلب اتصالاً'),
    form: 'callback',
    image: media.about,
    showContact: true,
  },
});

const shared = agentPages({
  image: media.about,
  listingsTitle: L('Homes in six countries', 'منازل في ست دول'),
  contactTitle: L('Talk to an adviser', 'تحدث إلى مستشار'),
  mortgage: { price: 4000000, down: 30, rate: 5.25, years: 20 },
});
shared.contact.sections = [
  hero(
    'contact-hero',
    L('Contact', 'تواصل'),
    L('Talk to an adviser', 'تحدث إلى مستشار'),
    L(
      'One number for all six countries. We answer in Arabic and English.',
      'رقم واحد للدول الست. نجيب بالعربية والإنجليزية.',
    ),
    media.about,
  ),
  {
    uid: 'contact-details',
    type: 'contact-details',
    data: { eyebrow: L('Visit us', 'زورونا'), title: L('Our Riyadh office', 'مكتبنا في الرياض') },
  },
  callbackForm(),
];

const pages = {
  home: {
    seo: {
      title: L('Dar Albusla | Homes in six countries', 'دار البوصلة | منازل في ست دول'),
      description: L(
        'Buy, sell or invest in Saudi Arabia, the UAE, Spain, Italy, Hungary, Thailand and Indonesia with one adviser.',
        'اشترِ أو بِع أو استثمر في السعودية والإمارات وإسبانيا وإيطاليا والمجر وتايلاند وإندونيسيا مع مستشار واحد.',
      ),
    },
    sections: [
      {
        uid: 'hero',
        type: 'cd-hero',
        data: {
          eyebrow: L('Dar Albusla · Since 2009', 'دار البوصلة · منذ 2009'),
          title: L('Your compass in the property market', 'بوصلتك في سوق العقار'),
          intro: L(
            'Homes to buy and rent in six countries, with one adviser from the first call to the keys.',
            'منازل للشراء والإيجار في ست دول، مع مستشار واحد من أول اتصال حتى المفاتيح.',
          ),
          image: media.hero,
          imageAlt: L('A white villa with a pool at sunset', 'فيلا بيضاء بمسبح عند الغروب'),
          waterfrontLabel: L('Waterfront', 'على الواجهة المائية'),
          waterfrontFeature: 'sea_view',
        },
      },
      offmarket('off-market'),
      markets('countries'),
      featured('featured'),
      services('services'),
      developments('developments'),
      reviews('reviews'),
      door('door'),
      callbackForm(),
    ],
  },
  ...shared,
  projects: {
    sections: [
      hero(
        'projects-hero',
        L('Projects', 'المشاريع'),
        L('New developments', 'مشاريع جديدة'),
        L('Off-plan homes in Riyadh and Dubai, with payment plans.', 'منازل على الخريطة في الرياض ودبي، بخطط سداد.'),
        photo('developments/tower-dubai.jpg'),
      ),
      developments('developments', { eyebrow: L('Launching now', 'تُطلق الآن'), cta: null, items: { limit: 4 } }),
      {
        uid: 'all-projects',
        type: 'projects-grid',
        data: { title: L('Every project', 'كل المشاريع'), source: {}, layout: 'grid' },
      },
      callbackForm(),
    ],
  },
  project: {
    sections: [
      {
        uid: 'project-hero',
        type: 'project-hero',
        data: { cta: link('Register interest', 'سجّل اهتمامك', '#register'), showBrochure: false },
      },
      {
        uid: 'overview',
        type: 'project-overview',
        data: { eyebrow: L('Overview', 'نظرة عامة'), title: L('About the project', 'عن المشروع'), showAmenities: true },
      },
      {
        uid: 'gallery',
        type: 'project-gallery',
        data: { eyebrow: L('Gallery', 'المعرض'), title: L('Inside the homes', 'من داخل المنازل') },
      },
      {
        uid: 'residences',
        type: 'unit-types',
        data: { eyebrow: L('Homes', 'المنازل'), title: L('Choose your home', 'اختر منزلك'), showUnitsTable: true },
      },
      {
        uid: 'payment',
        type: 'payment-plan',
        data: {
          eyebrow: L('Payment plans', 'خطط الدفع'),
          title: L('Pay as it rises', 'ادفع مع تقدم البناء'),
          note: L('Payments are held in an escrow account.', 'تُحفظ الدفعات في حساب ضمان.'),
        },
      },
      {
        uid: 'register',
        type: 'lead-form',
        data: { title: L('Register your interest', 'سجّل اهتمامك'), form: 'register-interest', showContact: true },
      },
    ],
  },
  'off-market': {
    sections: [
      hero(
        'off-market-hero',
        L('Off-market', 'خارج السوق'),
        L('Homes that are never advertised', 'منازل لا يُعلن عنها أبداً'),
        L(
          'Owners who want privacy sell through us quietly. Tell us what you are looking for and we will call you.',
          'الملاك الذين يفضّلون الخصوصية يبيعون عبرنا بهدوء. أخبرنا بما تبحث عنه وسنتصل بك.',
        ),
        media.offMarket,
      ),
      offmarket('how-it-works'),
      featured('listed', {
        eyebrow: L('On the market', 'في السوق'),
        title: L('Advertised this month', 'معروضة هذا الشهر'),
      }),
      services('services', { title: L('What we arrange for you', 'ما نرتبه لك') }),
      reviews('reviews'),
      door('door'),
      callbackForm(),
    ],
  },
  services: {
    sections: [
      hero(
        'services-hero',
        L('Services', 'الخدمات'),
        L('Everything around the purchase', 'كل ما يحيط بعملية الشراء'),
        L(
          'Eight services, one adviser. Use as many as you need, in any of our countries.',
          'ثماني خدمات ومستشار واحد. استخدم ما تحتاجه منها، في أي من دولنا.',
        ),
        media.about,
      ),
      services('services', { title: L('Our services', 'خدماتنا') }),
      offmarket('off-market'),
      markets('countries', { cta: null }),
      reviews('reviews'),
      door('door'),
      callbackForm(),
    ],
  },
  countries: {
    sections: [
      hero(
        'countries-hero',
        L('Countries', 'الدول'),
        L('Six countries, one adviser', 'ست دول ومستشار واحد'),
        L(
          'From Riyadh to Bali, each market has an adviser who lives there and speaks your language.',
          'من الرياض إلى بالي، لكل سوق مستشار يعيش فيه ويتحدث لغتك.',
        ),
        photo('countries/spain.jpg'),
      ),
      markets('markets', { cta: null }),
      developments('developments'),
      featured('featured'),
      door('door'),
    ],
  },
  country: { sections: [{ uid: 'country', type: 'cd-country', data: {} }, callbackForm()] },
  about: {
    sections: [
      hero(
        'about-hero',
        L('About us', 'من نحن'),
        L('A compass, not a catalogue', 'بوصلة لا كتالوج'),
        L(
          'We started in Riyadh in 2009 helping families buy homes abroad. Today we sell in six countries.',
          'بدأنا في الرياض عام 2009 نساعد العائلات على شراء منازل في الخارج. اليوم نبيع في ست دول.',
        ),
        media.about,
      ),
      {
        uid: 'story',
        type: 'about-split',
        data: {
          eyebrow: L('Our story', 'قصتنا'),
          title: L('One adviser, from the first call to the keys', 'مستشار واحد، من أول اتصال حتى المفاتيح'),
          body: L(
            'Buying abroad means a new language, new laws and a new bank. We give you one adviser who knows all three, and who stays with you after the sale.',
            'الشراء في الخارج يعني لغة جديدة وقوانين جديدة وبنكاً جديداً. نمنحك مستشاراً واحداً يعرفها كلها، ويبقى معك بعد البيع.',
          ),
          image: media.offMarket,
          points: [
            { text: L('Licensed in Saudi Arabia and the UAE', 'مرخصون في السعودية والإمارات') },
            { text: L('Partner lawyers in every country', 'محامون شركاء في كل دولة') },
            { text: L('Arabic and English, always', 'العربية والإنجليزية دائماً') },
          ],
          cta: callbackLink(),
          imageSide: 'end',
        },
      },
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          title: L('In numbers', 'بالأرقام'),
          items: [
            stat(6, '', 'countries', 'دول'),
            stat(1400, '+', 'homes sold', 'منزل مُباع'),
            stat(17, '', 'years', 'عاماً'),
            stat(40, '%', 'sold off-market', 'بيعت خارج السوق'),
          ],
        },
      },
      markets('countries'),
      services('services'),
      reviews('reviews'),
      door('door', callbackLink()),
    ],
  },
  knowledge: {
    sections: [
      hero(
        'knowledge-hero',
        L('Knowledge base', 'قاعدة المعرفة'),
        L('Buying abroad, explained', 'الشراء في الخارج، بوضوح'),
        L('Short answers to the questions our clients ask most.', 'إجابات قصيرة عن الأسئلة التي يطرحها عملاؤنا أكثر.'),
        media.about,
      ),
      {
        uid: 'guide',
        type: 'rich-text',
        data: {
          eyebrow: L('Guide', 'دليل'),
          title: L('The five steps of a purchase abroad', 'الخطوات الخمس للشراء في الخارج'),
          body: L(
            '1. Brief. Tell us the country, budget and use: home, holiday or rental.\n2. Shortlist. We send listed and off-market homes that fit.\n3. Viewings. In person or by video, with your adviser.\n4. Checks. An independent lawyer checks the title and the contract.\n5. Completion. Signing at the notary, transfer and the keys.',
            '1. الطلب. أخبرنا بالدولة والميزانية والغرض: سكن أو عطلات أو تأجير.\n2. القائمة. نرسل لك منازل معروضة وأخرى خارج السوق تناسبك.\n3. المعاينة. حضورياً أو بالفيديو مع مستشارك.\n4. التحقق. يراجع محامٍ مستقل الصك والعقد.\n5. الإتمام. التوقيع لدى كاتب العدل والتحويل واستلام المفاتيح.',
          ),
        },
      },
      {
        ...agentFaq('faq'),
        data: {
          eyebrow: L('Questions', 'أسئلة'),
          title: L('Frequently asked', 'الأسئلة الشائعة'),
          items: [
            {
              question: L(
                'Can I buy property abroad as a Saudi resident?',
                'هل يمكنني شراء عقار في الخارج وأنا مقيم في السعودية؟',
              ),
              answer: L(
                'Yes. All six of our countries allow foreign buyers to own homes, with some limits on land in Thailand and Indonesia that we explain before you choose.',
                'نعم. تسمح دولنا الست للمشترين الأجانب بتملك المنازل، مع بعض القيود على الأراضي في تايلاند وإندونيسيا نشرحها قبل أن تختار.',
              ),
            },
            {
              question: L('What does an off-market home mean?', 'ما معنى منزل خارج السوق؟'),
              answer: L(
                'A home the owner sells privately, without advertising. We match it to buyers on our list and arrange a discreet viewing.',
                'منزل يبيعه مالكه بخصوصية دون إعلان. نطابقه مع المشترين على قائمتنا ونرتب معاينة بسرية.',
              ),
            },
            {
              question: L('Which currency are prices in?', 'بأي عملة تُعرض الأسعار؟'),
              answer: L(
                'Prices are set in Saudi riyals. The USD and EUR switch at the top of the page shows an approximate conversion; the final price is agreed in the local currency.',
                'الأسعار بالريال السعودي. يعرض زر الدولار واليورو أعلى الصفحة تحويلاً تقريبياً، ويُتفق على السعر النهائي بالعملة المحلية.',
              ),
            },
            {
              question: L('Do you charge buyers a fee?', 'هل تتقاضون رسوماً من المشتري؟'),
              answer: L(
                'In most countries the seller pays our fee. Where a buyer’s fee applies, we tell you in writing before the first viewing.',
                'في معظم الدول يدفع البائع أتعابنا. وحيث تنطبق رسوم على المشتري نخبرك بها كتابياً قبل أول معاينة.',
              ),
            },
          ],
        },
      },
      {
        uid: 'ask',
        type: 'cta-banner',
        data: {
          title: L('Still have a question?', 'ما زال لديك سؤال؟'),
          text: L('An adviser will call you back today.', 'سيتصل بك مستشار اليوم.'),
          cta: callbackLink(),
          image: media.skyline,
        },
      },
    ],
  },
  reviews: {
    sections: [
      hero(
        'reviews-hero',
        L('Reviews', 'التقييمات'),
        L('Rated 5.0 by our clients', 'تقييم 5.0 من عملائنا'),
        L(
          'Every review is from a client who bought, sold or rented with us.',
          'كل تقييم من عميل اشترى أو باع أو استأجر معنا.',
        ),
        media.about,
      ),
      reviews('reviews', {
        cta: null,
        items: [
          ...REVIEWS.map(([quote, name, role]) => ({ quote, name, role, rating: 5 })),
          {
            quote: L(
              'We rent out our Bali villa through their programme and the reports arrive every month, on time.',
              'نؤجر فيلتنا في بالي عبر برنامجهم وتصلنا التقارير كل شهر في موعدها.',
            ),
            name: L('Nasser M.', 'ناصر م.'),
            role: L('Owner in Bali', 'مالك في بالي'),
            rating: 5,
          },
          {
            quote: L(
              'A Budapest apartment for our daughter’s studies, found and furnished in a month.',
              'شقة في بودابست لدراسة ابنتنا، وُجدت وأُثثت خلال شهر.',
            ),
            name: L('Reem T.', 'ريم ت.'),
            role: L('Bought in Hungary', 'اشترت في المجر'),
            rating: 5,
          },
          {
            quote: L(
              'They were honest that our first choice on Lake Como was overpriced. The second was perfect.',
              'كانوا صادقين بأن خيارنا الأول في بحيرة كومو مبالغ في سعره. وكان الثاني مثالياً.',
            ),
            name: L('Khalid R.', 'خالد ر.'),
            role: L('Bought in Italy', 'اشترى في إيطاليا'),
            rating: 5,
          },
        ],
      }),
      featured('featured'),
      door('door', callbackLink()),
    ],
  },
  account: {
    sections: [
      {
        uid: 'account',
        type: 'cd-account',
        data: {
          title: L('My account', 'حسابي'),
          intro: L(
            'Homes you save with the heart are kept on this device. Send us the list and an adviser will call you.',
            'المنازل التي تحفظها بالقلب تُحفظ على هذا الجهاز. أرسل لنا القائمة وسيتصل بك أحد المستشارين.',
          ),
          cta: callbackLink(),
          source: { limit: 48 },
        },
      },
    ],
  },
};

out.site({
  config: siteConfig({
    id: 'dar-albusla-demo',
    template: 'agent-compass-door',
    category: 'agent',
    brand: L('Dar Albusla', 'دار البوصلة'),
    tagline: L('Your compass in the property market.', 'بوصلتك في سوق العقار.'),
    logo: media.logo,
    logoDark: media.logoDark,
    faviconRef: media.favicon,
    email: 'hello@agency.example',
    address: L('Olaya Street, Al Olaya, Riyadh', 'شارع العليا، حي العليا، الرياض'),
    seo: {
      title: L('Dar Albusla | Homes in six countries', 'دار البوصلة | منازل في ست دول'),
      description: L(
        'Villas and apartments to buy and rent in Saudi Arabia, the UAE, Spain, Italy, Hungary, Thailand and Indonesia.',
        'فلل وشقق للشراء والإيجار في السعودية والإمارات وإسبانيا وإيطاليا والمجر وتايلاند وإندونيسيا.',
      ),
    },
    ogImage: media.og,
    forms,
    pages,
    fal: '1100000021',
    cr: '1010000021',
  }),
  content: { projects, properties, countries },
});
console.log('agent-compass-door demo written');
