// agent-copper demo: a fictional Saudi agency (Maskan) with ten listings in Riyadh, Jeddah and Al-Khobar.
// Photographs are from Unsplash, chosen in ./unsplash.json and downloaded into ./media by
// `npm run media:unsplash -- fetch agent-copper` (credits in ../MEDIA-CREDITS.md); this script only links them. Arabic is the default language. Figures are illustrative.
// Deterministic.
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
  link,
  siteConfig,
  wordmark,
} from '../../scripts/demo-kit.mjs';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));

// Scene names for listing covers ([scene, option]): see cover() below.
const P = 'day';
const SEA = 'sea';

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

const demoDir = dirname(fileURLToPath(import.meta.url));
const unsplash = JSON.parse(readFileSync(join(demoDir, 'unsplash.json'), 'utf8'));
// What a photo shows, in both languages (for the photos that carry their own alt text).
const altOf = (name) => unsplash.slots[name].alt;
// A downloaded photograph in ./media (see ./unsplash.json).
const photo = (name) => {
  if (!existsSync(join(demoDir, 'media', name))) {
    throw new Error(`media/${name} is missing: run npm run media:unsplash -- fetch agent-copper`);
  }
  return `media/${name}`;
};

// Rooms shared by the listings' galleries (each listing shows three of them).
const rooms = {
  livingWarm: photo('rooms/living-warm.jpg'),
  sunWarm: photo('rooms/light-warm.jpg'),
  curvePale: photo('rooms/curve-pale.jpg'),
  livingPale: photo('rooms/living-pale.jpg'),
  sunPale: photo('rooms/light-pale.jpg'),
  arcade: photo('rooms/arcade.jpg'),
  terrace: photo('rooms/terrace.jpg'),
  curveWarm: photo('rooms/curve-warm.jpg'),
};
const roomPool = [
  rooms.livingWarm,
  rooms.sunWarm,
  rooms.curvePale,
  rooms.livingPale,
  rooms.sunPale,
  rooms.arcade,
  rooms.curveWarm,
];

const covers = specs.map((spec) => photo(`listings/${spec[0]}.jpg`));

// Who markets each listing (one of the agents below); their profile page lists it.
const LISTING_AGENT = {
  'villa-hittin': 'faisal-al-otaibi',
  'villa-hittin-sold': 'faisal-al-otaibi',
  'villa-yasmin': 'faisal-al-otaibi',
  'apartment-malqa': 'reem-al-harbi',
  'townhouse-yasmin': 'reem-al-harbi',
  'duplex-malqa': 'reem-al-harbi',
  'villa-obhur': 'omar-bakr',
  'apartment-shati': 'omar-bakr',
  'penthouse-corniche': 'noura-al-dossary',
  'apartment-corniche': 'noura-al-dossary',
};

const properties = specs.map(
  ([slug, type, purpose, status, price, beds, baths, area, c, d, features, featured, art, title, description], i) => {
    void art;
    const pick = (k) => roomPool[(i * 2 + k) % roomPool.length];
    const gallery = [covers[i], features.includes('sea_view') ? rooms.terrace : pick(0), pick(1), pick(3)];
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
      agent: LISTING_AGENT[slug],
    };
  },
);

const media = {
  hero: photo('hero.jpg'),
  wide: photo('wide.jpg'),
  valuation: photo('valuation.jpg'),
  team: photo('team.jpg'),
  members: [1, 2, 3, 4].map((n) => photo(`team/${n}.jpg`)),
  districts: Object.fromEntries(
    ['hittin', 'malqa', 'yasmin', 'obhur', 'shati', 'corniche'].map((d) => [d, photo(`districts/${d}.jpg`)]),
  ),
  journal: [1, 2, 3].map((n) => photo(`journal/${n}.jpg`)),
  logo: out.save('logo-light.svg', wordmark('MASKAN', '#0e0f10', '#d4955e', 320, 64, 'Georgia, serif')),
  logoDark: out.save('logo-dark.svg', wordmark('MASKAN', '#f5f2ec', '#e0a36d', 320, 64, 'Georgia, serif')),
  favicon: out.save('favicon.svg', favicon('#0e0f10', '#d4955e')),
  og: photo('og.jpg'),
};

// The agency's advisers: each has a profile page at /<lang>/agents/<slug>/ (the "agent" page).
const area = (d, c) => ({ name: district[d], city: city[c], image: media.districts[d] });
const agents = [
  {
    slug: 'faisal-al-otaibi',
    name: L('Faisal Al-Otaibi', 'فيصل العتيبي'),
    role: L('Managing partner', 'الشريك المدير'),
    region: L('Riyadh', 'الرياض'),
    bio: L(
      'Faisal started selling homes in north Riyadh in 2009 and still walks every villa before it is listed. He leads the agency, prices the largest homes himself and stays with sellers from the first valuation to the transfer at the notary.\n\nHe is known for honest pricing from recent sales, and for saying no when a home is not ready for the market yet.',
      'بدأ فيصل بيع المنازل شمال الرياض عام 2009، وما زال يزور كل فيلا قبل عرضها. يقود الوكالة ويسعّر المنازل الكبرى بنفسه، ويرافق البائعين من التقييم الأول حتى الإفراغ.\n\nيُعرف بتسعير صادق مبني على الصفقات الأخيرة، وبقول «لا» حين لا يكون المنزل جاهزاً للسوق بعد.',
    ),
    photo: media.members[0],
    fal: '1100000101',
    languages: L('Arabic, English', 'العربية، الإنجليزية'),
    phone: '+966500000001',
    whatsapp: '+966500000001',
    email: 'faisal@agency.example',
    years: 16,
    closed_sar: 412_000_000,
    response_minutes: 30,
    areas: [area('hittin', 'riyadh'), area('yasmin', 'riyadh'), area('malqa', 'riyadh')],
  },
  {
    slug: 'reem-al-harbi',
    name: L('Reem Al-Harbi', 'ريم الحربي'),
    role: L('Riyadh sales', 'مبيعات الرياض'),
    region: L('North Riyadh', 'شمال الرياض'),
    bio: L(
      'Reem helps families and first-time buyers find apartments and townhouses in Al Malqa and Al Yasmin. She knows which compounds have the best schools nearby and which streets stay quiet at night.\n\nBefore every viewing she sends a short note with the price history of the building, so you arrive knowing what to ask.',
      'تساعد ريم العائلات ومن يشترون لأول مرة في إيجاد الشقق والتاون هاوس في الملقا والياسمين. تعرف أي المجمعات قريبة من أفضل المدارس وأي الشوارع تبقى هادئة ليلاً.\n\nقبل كل معاينة ترسل ملاحظة قصيرة بتاريخ أسعار المبنى، لتصل وأنت تعرف ما تسأل عنه.',
    ),
    photo: media.members[1],
    fal: '1100000102',
    languages: L('Arabic, English', 'العربية، الإنجليزية'),
    phone: '+966500000002',
    whatsapp: '+966500000002',
    email: 'reem@agency.example',
    years: 7,
    closed_sar: 138_000_000,
    response_minutes: 15,
    areas: [area('malqa', 'riyadh'), area('yasmin', 'riyadh')],
  },
  {
    slug: 'omar-bakr',
    name: L('Omar Bakr', 'عمر بكر'),
    role: L('Jeddah coast', 'ساحل جدة'),
    region: L('Jeddah', 'جدة'),
    bio: L(
      'Omar covers the Jeddah coast from Al Shati to Obhur Al Shamaliyah: sea-view villas, furnished apartments and homes for families moving from abroad. He grew up by the Corniche and still swims there on Fridays.\n\nHe arranges virtual viewings for buyers outside the Kingdom and checks every lease before it is signed.',
      'يغطي عمر ساحل جدة من الشاطئ حتى أبحر الشمالية: فلل بإطلالة بحرية وشقق مفروشة ومنازل للعائلات القادمة من الخارج. نشأ قرب الكورنيش وما زال يسبح هناك أيام الجمعة.\n\nينظّم معاينات افتراضية للمشترين خارج المملكة، ويراجع كل عقد إيجار قبل توقيعه.',
    ),
    photo: media.members[2],
    fal: '1100000103',
    languages: L('Arabic, English, Urdu', 'العربية، الإنجليزية، الأردية'),
    phone: '+966500000003',
    whatsapp: '+966500000003',
    email: 'omar@agency.example',
    years: 9,
    closed_sar: 196_000_000,
    response_minutes: 20,
    areas: [area('obhur', 'jeddah'), area('shati', 'jeddah')],
  },
  {
    slug: 'noura-al-dossary',
    name: L('Noura Al-Dossary', 'نورة الدوسري'),
    role: L('Eastern Province', 'المنطقة الشرقية'),
    region: L('Al Khobar and Dammam', 'الخبر والدمام'),
    bio: L(
      'Noura looks after homes along the Al Khobar Corniche, from penthouses with Gulf views to family apartments near the waterfront. Many of her clients move to the Eastern Province for work, so she plans viewings around their first week in the city.\n\nShe answers in Arabic or English, and usually within the hour.',
      'تهتم نورة بالمنازل على امتداد كورنيش الخبر، من البنتهاوس المطلة على الخليج إلى الشقق العائلية قرب الواجهة البحرية. كثير من عملائها ينتقلون إلى المنطقة الشرقية للعمل، فتخطط المعاينات حول أسبوعهم الأول في المدينة.\n\nتجيب بالعربية أو الإنجليزية، وغالباً خلال ساعة.',
    ),
    photo: media.members[3],
    fal: '1100000104',
    languages: L('Arabic, English', 'العربية، الإنجليزية'),
    phone: '+966500000004',
    whatsapp: '+966500000004',
    email: 'noura@agency.example',
    years: 11,
    closed_sar: 164_000_000,
    response_minutes: 45,
    areas: [area('corniche', 'khobar')],
  },
];

const h = L;
const agent = agentForms();
const forms = {
  ...agent,
  // The calculator asks for contact details only to send the estimate; it writes the estimate into "details".
  valuation: {
    ...agent.valuation,
    title: L('Send this estimate to an adviser', 'أرسل هذا التقدير إلى مستشار'),
    intro: L(
      'We check it against live sales nearby and call you within a day.',
      'نراجعه مقابل الصفقات الحالية القريبة ونتصل بك خلال يوم.',
    ),
    fields: [
      agent.valuation.fields[0],
      agent.valuation.fields[1],
      { name: 'details', kind: 'textarea', label: L('Your property', 'عقارك') },
    ],
    submitLabel: L('Request an adviser review', 'اطلب مراجعة مستشار'),
    success: L(
      'Thank you. An adviser will call you within a day with a checked estimate.',
      'شكراً لك. سيتصل بك مستشار خلال يوم بتقدير مُراجَع.',
    ),
  },
  // The finance calculator writes its figures into "details"; contact details are asked only to send them.
  financing: {
    purpose: 'contact',
    title: L('Talk to a financing adviser', 'تحدث إلى مستشار تمويل'),
    intro: L(
      'We compare offers from Saudi banks for this budget and call you within a day.',
      'نقارن عروض البنوك السعودية لهذه الميزانية ونتصل بك خلال يوم.',
    ),
    fields: [
      agent.valuation.fields[0],
      agent.valuation.fields[1],
      { name: 'details', kind: 'textarea', label: L('Your budget', 'ميزانيتك') },
    ],
    submitLabel: L('Send my estimate', 'أرسل تقديري'),
    success: L(
      'Thank you. A financing adviser will call you within a day.',
      'شكراً لك. سيتصل بك مستشار تمويل خلال يوم.',
    ),
    erp: { category: 'buyer', opportunity_stage: 'new', tag: 'financing' },
  },
  // On an agent's profile page: the lead carries the agent ("agent" context) to the ERP notes.
  agent: {
    purpose: 'viewing',
    title: L('Message this adviser', 'راسل هذا المستشار'),
    intro: L(
      'Ask about a home or a neighbourhood. They will reply in person.',
      'اسأل عن منزل أو حي، وسيرد عليك شخصياً.',
    ),
    fields: [
      agent.valuation.fields[0],
      agent.valuation.fields[1],
      { name: 'email', kind: 'email', label: L('Email', 'البريد الإلكتروني') },
      { name: 'message', kind: 'textarea', label: L('Your question', 'سؤالك') },
    ],
    submitLabel: L('Send to the adviser', 'أرسل إلى المستشار'),
    success: L('Thank you. The adviser will be in touch shortly.', 'شكراً لك. سيتواصل معك المستشار قريباً.'),
    erp: { category: 'buyer', opportunity_stage: 'new', tag: 'agent-profile' },
  },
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

const districts = (uid, cta = link('All neighbourhoods', 'جميع الأحياء', '/neighbourhoods')) => ({
  uid,
  type: 'cp-districts',
  data: {
    eyebrow: h('Neighbourhoods', 'الأحياء'),
    title: h('The Kingdom, one neighbourhood at a time', 'المملكة، حياً تلو الآخر'),
    intro: h(
      'Six neighbourhoods we know street by street: schools, prices and the corners families love.',
      'ستة أحياء نعرفها شارعاً شارعاً: المدارس والأسعار والزوايا التي تحبها العائلات.',
    ),
    cta,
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
        link: link('Start selling', 'ابدأ البيع', '/sell'),
      },
      {
        title: h('Let with care', 'أجّر بعناية'),
        text: h(
          'Checked tenants, Ejar contracts and rent collected on time, with one person to call.',
          'مستأجرون موثوقون وعقود عبر منصة إيجار وتحصيل الإيجار في موعده، مع شخص واحد تتواصل معه.',
        ),
        link: link('Let your home', 'أجّر منزلك', '/sell'),
      },
      {
        title: h('Know your value', 'اعرف قيمة عقارك'),
        text: h(
          'A written valuation in 48 hours, compared with every similar sale in the neighbourhood.',
          'تقييم مكتوب خلال 48 ساعة، مقارنةً بكل صفقة مماثلة في الحي.',
        ),
        link: link('Free valuation', 'تقييم مجاني', '/sell#valuation'),
      },
    ],
  },
});

const teamSection = (uid, cta = link('Meet the team', 'تعرّف على الفريق', '/agents')) => ({
  uid,
  type: 'cp-team',
  data: {
    eyebrow: h('The team', 'الفريق'),
    title: h('A local team. A personal service.', 'فريق محلي. خدمة شخصية.'),
    text: h(
      'Eighteen licensed advisers who live in the neighbourhoods they sell. One adviser stays with you from the first viewing to the keys.',
      'ثمانية عشر مستشاراً مرخصاً يسكنون الأحياء التي يبيعون فيها. مستشار واحد يرافقك من أول معاينة حتى تسليم المفاتيح.',
    ),
    cta,
    image: media.team,
    imageAlt: altOf('team.jpg'),
    members: [
      {
        name: h('Faisal Al-Otaibi', 'فيصل العتيبي'),
        role: h('Managing partner', 'الشريك المدير'),
        photo: media.members[0],
        agent: 'faisal-al-otaibi',
      },
      {
        name: h('Reem Al-Harbi', 'ريم الحربي'),
        role: h('Riyadh sales', 'مبيعات الرياض'),
        photo: media.members[1],
        agent: 'reem-al-harbi',
      },
      {
        name: h('Omar Bakr', 'عمر بكر'),
        role: h('Jeddah coast', 'ساحل جدة'),
        photo: media.members[2],
        agent: 'omar-bakr',
      },
      {
        name: h('Noura Al-Dossary', 'نورة الدوسري'),
        role: h('Eastern Province', 'المنطقة الشرقية'),
        photo: media.members[3],
        agent: 'noura-al-dossary',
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

const journal = (uid, { cta = link('All articles', 'جميع المقالات', '/journal'), more = [] } = {}) => ({
  uid,
  type: 'cp-journal',
  data: {
    eyebrow: h('Journal', 'المجلة'),
    title: h('Ideas and insight for your next move', 'أفكار ورؤى لخطوتك القادمة'),
    ...(cta ? { cta } : {}),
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
        link: link('Book a valuation', 'احجز تقييماً', '/sell#valuation'),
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
      ...(more
        ? [
            {
              topic: h('Renting', 'الإيجار'),
              date: h('September 2026', 'سبتمبر 2026'),
              title: h('Renting a family home: the contract, line by line', 'استئجار منزل عائلي: العقد بنداً بنداً'),
              summary: h(
                'Ejar, deposits, maintenance and what to agree before you sign.',
                'منصة إيجار والتأمين والصيانة، وما يجب الاتفاق عليه قبل التوقيع.',
              ),
              image: rooms.livingPale,
              link: link('Homes to rent', 'منازل للإيجار', '/properties?purpose=rent'),
            },
            {
              topic: h('Design', 'التصميم'),
              date: h('August 2026', 'أغسطس 2026'),
              title: h('Light, shade and the Najdi courtyard', 'الضوء والظل والفناء النجدي'),
              summary: h(
                'How new villas borrow old ideas to stay cool through the summer.',
                'كيف تستعير الفلل الجديدة أفكاراً قديمة لتبقى باردة طوال الصيف.',
              ),
              image: rooms.arcade,
              link: link('Villas for sale', 'فلل للبيع', '/properties?type=villa'),
            },
            {
              topic: h('Selling', 'البيع'),
              date: h('July 2026', 'يوليو 2026'),
              title: h('What the price per square metre does not tell you', 'ما لا يخبرك به سعر المتر المربع'),
              summary: h(
                'Orientation, street width and finish: why two homes on one street sell apart.',
                'الاتجاه وعرض الشارع والتشطيب: لماذا يختلف سعر منزلين في الشارع نفسه.',
              ),
              image: rooms.curveWarm,
              link: link('Estimate your home', 'قدّر قيمة منزلك', '/sell#valuation'),
            },
          ]
        : []),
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
    // Typical recent prices per m² (sale) and per m² a year (rent), by district.
    areas: [
      [city.riyadh, district.hittin, 7900, 480],
      [city.riyadh, district.malqa, 7600, 450],
      [city.riyadh, district.yasmin, 5400, 360],
      [city.riyadh, L('Al Nakheel', 'النخيل'), 8100, 460],
      [city.jeddah, district.obhur, 9200, 520],
      [city.jeddah, district.shati, 8100, 470],
      [city.jeddah, L('Al Rawdah', 'الروضة'), 6200, 380],
      [city.khobar, district.corniche, 6300, 400],
      [city.khobar, L('Al Hamra', 'الحمراء'), 5600, 360],
      [city.khobar, L('Al Olaya', 'العليا'), 5200, 340],
    ].map(([c, d, sale, rent]) => ({ city: c, district: d, sale, rent })),
    spread: 8,
    note: h(
      'A starting point from recent sales in each district, not a formal valuation. An adviser checks it before you decide.',
      'نقطة بداية من الصفقات الحديثة في كل حي، وليست تقييماً رسمياً. يراجعه مستشار قبل أن تقرر.',
    ),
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
          imageAlt: altOf('hero.jpg'),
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

// Standalone pages for the header menu: /sell/, /neighbourhoods/, /agents/ and /journal/.
const hero = (uid, eyebrow, title, intro, image) => ({
  uid,
  type: 'page-hero',
  data: { eyebrow, title, intro, image },
});
pages.sell = {
  sections: [
    hero(
      'sell-hero',
      h('Sell or let', 'بيع أو تأجير'),
      h('Know your price before you decide', 'اعرف سعرك قبل أن تقرر'),
      h(
        'An instant estimate from recent sales in your district, then a written valuation from an adviser who knows the street.',
        'تقدير فوري من الصفقات الحديثة في حيك، ثم تقييم مكتوب من مستشار يعرف الشارع.',
      ),
      media.valuation,
    ),
    valuation('valuation', media.wide),
    services('sell-services'),
    stats('sell-numbers'),
    reviews('sell-reviews'),
    agentFaq(),
    newsletter(),
  ],
};
// Typical home prices per neighbourhood (SAR), for the finance calculator and its ?area= links.
const AREAS = [
  ['hittin', district.hittin, 3600000],
  ['malqa', district.malqa, 3200000],
  ['yasmin', district.yasmin, 2400000],
  ['obhur', district.obhur, 4200000],
  ['shati', district.shati, 3900000],
  ['corniche', district.corniche, 1900000],
];
const mortgageSection = (uid) => ({
  uid,
  type: 'cp-mortgage',
  data: {
    eyebrow: h('Home finance', 'التمويل العقاري'),
    title: h('What would your monthly instalment be?', 'كم سيكون قسطك الشهري؟'),
    intro: h(
      'Pick a neighbourhood or a budget and adjust the down payment, term and profit rate. The figures update as you go.',
      'اختر حياً أو ميزانية وعدّل الدفعة الأولى والمدة ونسبة الربح. تتحدث الأرقام فوراً.',
    ),
    note: h(
      'Saudi banks usually finance up to 90% of a first home (10% down) and 70% of other homes. Rates here are estimates; your bank sets the final profit rate.',
      'تموّل البنوك السعودية عادة حتى 90٪ من المنزل الأول (دفعة 10٪) و70٪ من غيره. النسب هنا تقديرية، ويحدد البنك نسبة الربح النهائية.',
    ),
    price: 2400000,
    down: 20,
    downNote: h('First home: from 10%. Second home: from 30%.', 'المنزل الأول: من 10٪. المنزل الثاني: من 30٪.'),
    rate: 5.5,
    years: 25,
    areas: AREAS.map(([slug, name, price]) => ({ name, slug, price })),
    presets: [
      { label: h('First home · 1.2M', 'المنزل الأول · 1.2 مليون'), price: 1200000, down: 10, years: 25 },
      { label: h('Family villa · 3.5M', 'فيلا عائلية · 3.5 مليون'), price: 3500000, down: 20, years: 25 },
      { label: h('Investment flat · 900K', 'شقة استثمارية · 900 ألف'), price: 900000, down: 30, years: 15 },
    ],
    form: 'financing',
  },
});
// On this page each neighbourhood opens the calculator on itself.
const neighbourhoodCards = districts('neighbourhood-list', link('All properties', 'جميع العقارات', '/properties'));
neighbourhoodCards.data.items = neighbourhoodCards.data.items.map((item, index) => ({
  ...item,
  link: link(
    `Finance a home in ${item.name.en}`,
    `موّل منزلاً في ${item.name.ar}`,
    `/neighbourhoods?area=${AREAS[index][0]}#mortgage`,
  ),
}));
pages.neighbourhoods = {
  sections: [
    hero(
      'neighbourhoods-hero',
      h('Neighbourhoods', 'الأحياء'),
      h('Where to live, street by street', 'أين تسكن، شارعاً شارعاً'),
      h(
        'Prices, schools and the everyday feel of six neighbourhoods in Riyadh, Jeddah and Al-Khobar.',
        'الأسعار والمدارس وطابع الحياة اليومية في ستة أحياء بالرياض وجدة والخبر.',
      ),
      media.districts.yasmin,
    ),
    neighbourhoodCards,
    mortgageSection('mortgage'),
    stats('neighbourhood-numbers'),
    {
      uid: 'neighbourhood-homes',
      type: 'listings-grid',
      data: {
        eyebrow: h('Available now', 'متاح الآن'),
        title: h('Homes in these neighbourhoods', 'منازل في هذه الأحياء'),
        source: { filter: { status: 'available' }, sort: 'newest', limit: 3 },
        layout: 'grid',
        cta: link('All properties', 'جميع العقارات', '/properties'),
      },
    },
    newsletter(),
  ],
};
pages.agents = {
  sections: [
    hero(
      'agents-hero',
      h('Agents', 'المستشارون'),
      h('Advisers who live where they sell', 'مستشارون يسكنون حيث يبيعون'),
      h(
        'Every adviser is licensed by the Real Estate General Authority and stays with you from the first call to the keys.',
        'كل مستشار مرخص من الهيئة العامة للعقار ويرافقك من أول اتصال حتى تسليم المفاتيح.',
      ),
      media.team,
    ),
    teamSection('agents-team', link('Talk to an adviser', 'تحدث إلى مستشار', '/contact')),
    services('agents-services'),
    reviews('agents-reviews'),
    newsletter(),
  ],
};
// One page per agent (content.agents), at /agents/<slug>/.
pages.agent = {
  sections: [
    { uid: 'agent-profile', type: 'cp-agent-profile', data: {} },
    {
      uid: 'agent-listings',
      type: 'cp-agent-listings',
      data: {
        title: h('On the market now', 'معروضة الآن'),
        intro: h(
          'Homes this adviser is marketing now. Each opens its own page with photos, plans and a viewing form.',
          'منازل يسوّقها هذا المستشار الآن، ولكل منها صفحتها بالصور والمخططات ونموذج المعاينة.',
        ),
      },
    },
    {
      uid: 'agent-areas',
      type: 'cp-agent-areas',
      data: {
        title: h('Streets they know by heart', 'شوارع يعرفها عن ظهر قلب'),
        intro: h(
          'The neighbourhoods this adviser covers. Open one to see every home on the market there.',
          'الأحياء التي يغطيها هذا المستشار. افتح أحدها لترى كل المنازل المعروضة فيه.',
        ),
      },
    },
    {
      uid: 'agent-contact',
      type: 'cp-agent-contact',
      data: {
        title: h('Book a viewing or ask a question', 'احجز معاينة أو اطرح سؤالاً'),
        form: 'agent',
        intro: h(
          'Write to this adviser directly, or call and WhatsApp them during office hours.',
          'راسل هذا المستشار مباشرة، أو اتصل به وراسله عبر واتساب خلال ساعات العمل.',
        ),
      },
    },
  ],
};
pages.journal = {
  sections: [
    hero(
      'journal-hero',
      h('Journal', 'المجلة'),
      h('Notes from the market', 'ملاحظات من السوق'),
      h(
        'Guides, prices and honest advice for buying, selling and renting in the Kingdom.',
        'أدلة وأسعار ونصائح صريحة للشراء والبيع والإيجار في المملكة.',
      ),
      media.journal[0],
    ),
    journal('journal-list', { cta: null, more: true }),
    newsletter(),
  ],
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
  content: { projects: [], properties, agents },
});
console.log('agent-copper demo written');
