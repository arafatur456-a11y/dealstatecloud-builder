// agent-houzez-crm-blue demo: Cobalt Key / مفتاح كوبالت, a fictional brokerage. Ten listings, two projects, four agents.
// Photographs are from Unsplash (./unsplash.json, credits in ../MEDIA-CREDITS.md); this script draws the logo, favicon
// and floor plans and links the rest. Names, prices and figures are illustrative. Deterministic.
// Run: node packages/templates/agent-houzez-crm-blue/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stat, svg } from '../../scripts/demo-kit.mjs';
import {
  L,
  brokerDemo,
  brokerForms,
  commonPages,
  feature,
  link,
  peopleOf,
  section,
  siteConfig,
  to,
} from '../../scripts/broker-kit.mjs';

const INK = '#05162e';
const BLUE = '#0096ff';
const { out, photo, alt, listings, agents, project } = brokerDemo(dirname(fileURLToPath(import.meta.url)), {
  ink: INK,
  tint: BLUE,
});

// Brand mark: a key whose bow is a house.
const mark = (color) =>
  `<g fill="none" stroke="${color}" stroke-width="4" stroke-linejoin="round" stroke-linecap="round"><path d="M6 26 22 12l16 14v18H6z"/><path d="M38 36h22M52 36v9M60 36v7"/></g><circle cx="22" cy="32" r="4" fill="${color}"/>`;
const logo = (color) =>
  svg(
    270,
    64,
    `${mark(BLUE)}<text x="74" y="36" font-family="Arial, sans-serif" font-weight="700" font-size="26" fill="${color}">Cobalt Key</text><text x="74" y="57" font-family="Arial, sans-serif" font-size="15" fill="${color}">مفتاح كوبالت</text>`,
  );
const logoLight = out.save('logo-light.svg', logo('#0b2545'));
const logoDark = out.save('logo-dark.svg', logo('#ffffff'));
const favicon = out.save(
  'favicon.svg',
  svg(
    64,
    64,
    `<rect width="64" height="64" rx="12" fill="#0b2545"/><g transform="translate(2 4) scale(.92)">${mark(BLUE)}</g>`,
  ),
);
// Partner marks: plain shapes and invented names.
const partner = (file, name, shape) =>
  out.save(
    `partners/${file}.svg`,
    svg(
      180,
      48,
      `<g fill="#475569">${shape}</g><text x="46" y="31" font-family="Arial, sans-serif" font-weight="700" font-size="18" fill="#475569">${name}</text>`,
    ),
  );
const partners = [
  ['Rawasi Bank', partner('rawasi', 'Rawasi Bank', '<path d="M4 38 20 10l16 28z"/>')],
  ['Sahl Finance', partner('sahl', 'Sahl Finance', '<circle cx="20" cy="24" r="15"/>')],
  [
    'Ittqan Survey',
    partner('ittqan', 'Ittqan Survey', '<path d="M6 10h28v28H6zM14 18v12h12V18z" fill-rule="evenodd"/>'),
  ],
  ['Naqla Movers', partner('naqla', 'Naqla Movers', '<path d="M4 14h20v20H4zM26 20h8l4 7v7H26z"/>')],
  ['Dar Insure', partner('dar', 'Dar Insure', '<path d="M20 8l14 5v11c0 8-6 13-14 16C12 37 6 32 6 24V13z"/>')],
].map(([name, file]) => ({ name: L(name, name), logo: file }));

const riyadh = L('Riyadh', 'الرياض');
const jeddah = L('Jeddah', 'جدة');
const khobar = L('Al Khobar', 'الخبر');
const dammam = L('Dammam', 'الدمام');

const team = agents([
  {
    slug: 'faisal-harbi',
    name: L('Faisal Al Harbi', 'فيصل الحربي'),
    role: L('Head of sales, Riyadh', 'مدير المبيعات، الرياض'),
    region: riyadh,
    bio: L(
      'Faisal has sold family homes in north Riyadh since 2011. He starts with your budget and school run, then shows no more than five homes.\n\nHe answers his own phone, and every offer is in writing the same day.',
      'يبيع فيصل المنازل العائلية في شمال الرياض منذ 2011. يبدأ بميزانيتك وموقع المدارس، ثم يعرض عليك خمسة منازل على الأكثر.\n\nيرد على هاتفه بنفسه، ويكتب كل عرض في اليوم نفسه.',
    ),
    fal: '1200000101',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'faisal@cobaltkey.example',
    years: 15,
    closed_sar: 420000000,
    response_minutes: 15,
  },
  {
    slug: 'noura-qahtani',
    name: L('Noura Al Qahtani', 'نورة القحطاني'),
    role: L('Apartments and rentals', 'الشقق والإيجارات'),
    region: riyadh,
    bio: L(
      'Noura looks after apartments and yearly leases, from the first viewing to the Ejar contract.\n\nShe keeps a list of buildings with good maintenance and tells you which ones to avoid.',
      'تتولى نورة الشقق وعقود الإيجار السنوية، من أول معاينة حتى عقد إيجار الموثق.\n\nتحتفظ بقائمة للمباني جيدة الصيانة، وتخبرك بما يجب تجنبه.',
    ),
    fal: '1200000102',
    languages: L('Arabic, English, French', 'العربية والإنجليزية والفرنسية'),
    email: 'noura@cobaltkey.example',
    years: 8,
    closed_sar: 96000000,
    response_minutes: 20,
  },
  {
    slug: 'omar-ghamdi',
    name: L('Omar Al Ghamdi', 'عمر الغامدي'),
    role: L('Offices and shops', 'المكاتب والمحلات'),
    region: khobar,
    bio: L(
      'Omar finds workspace for growing companies in Riyadh and the Eastern Province. He reads the service-charge clauses so you do not have to.\n\nBefore property he ran his father’s shops in Dammam.',
      'يبحث عمر عن مقرات للشركات النامية في الرياض والمنطقة الشرقية، ويراجع بنود رسوم الخدمات نيابة عنك.\n\nقبل العقار أدار محلات والده في الدمام.',
    ),
    fal: '1200000103',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'omar@cobaltkey.example',
    years: 12,
    closed_sar: 188000000,
    response_minutes: 30,
  },
  {
    slug: 'reem-shehri',
    name: L('Reem Al Shehri', 'ريم الشهري'),
    role: L('Villas, Jeddah', 'الفلل، جدة'),
    region: jeddah,
    bio: L(
      'Reem covers north Jeddah, where she grew up. She measures every room herself and publishes the floor plan with the listing.\n\nMost of her clients come from people she has already moved.',
      'تغطي ريم شمال جدة حيث نشأت. تقيس كل غرفة بنفسها وتنشر المخطط مع الإعلان.\n\nمعظم عملائها جاؤوا بتوصية ممن ساعدتهم من قبل.',
    ),
    fal: '1200000104',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'reem@cobaltkey.example',
    years: 10,
    closed_sar: 235000000,
    response_minutes: 25,
  },
]);

const properties = listings([
  {
    slug: 'narjis-white-villa',
    title: L('White villa in Al Narjis', 'فيلا بيضاء في النرجس'),
    description: L(
      'A two-storey villa on a corner plot, finished in 2024. Deep balconies shade the south side, and the kitchen opens to the garden.\n\nFive bedrooms are upstairs. The guest majlis has its own door and washroom.',
      'فيلا من دورين على أرض زاوية، اكتملت في 2024. تظلل الشرفات العميقة الواجهة الجنوبية، وينفتح المطبخ على الحديقة.\n\nخمس غرف نوم في الدور العلوي، ولمجلس الضيوف باب ومغاسل مستقلة.',
    ),
    price_sar: 4350000,
    type: 'villa',
    city: riyadh,
    district: L('Al Narjis', 'النرجس'),
    bedrooms: 5,
    bathrooms: 6,
    garage: 2,
    area_sqm: 465,
    land_area_sqm: 420,
    features: ['majlis', 'garden', 'maid_room', 'smart_home', 'central_ac'],
    geo: { lat: 24.8712, lng: 46.6724 },
    gallery: ['villa-white', 'living-corner', 'dining', 'bedroom-grey'],
    plan: 'villa',
    agent: 'faisal-harbi',
  },
  {
    slug: 'olaya-tower-apartment',
    title: L('Apartment above Olaya Street', 'شقة فوق شارع العليا'),
    description: L(
      'Three bedrooms on the 14th floor, with city views from the living room and the main bedroom.\n\nThe building has a gym, two parking spaces per home and a metro station four minutes away on foot.',
      'ثلاث غرف نوم في الدور الرابع عشر، بإطلالة على المدينة من الصالة وغرفة النوم الرئيسية.\n\nفي المبنى نادٍ رياضي وموقفان لكل شقة، ومحطة المترو على بعد أربع دقائق سيراً.',
    ),
    price_sar: 2150000,
    type: 'apartment',
    city: riyadh,
    district: L('Al Olaya', 'العليا'),
    bedrooms: 3,
    bathrooms: 3,
    garage: 2,
    area_sqm: 186,
    features: ['city_view', 'elevator', 'gym', 'security', 'parking'],
    geo: { lat: 24.6954, lng: 46.6851 },
    gallery: ['tower-glass', 'lounge', 'kitchen-white', 'bedroom-white'],
    plan: '3br',
    agent: 'noura-qahtani',
  },
  {
    slug: 'muhammadiyah-glass-villa',
    title: L('Glass-stair villa in Al Muhammadiyah', 'فيلا الدرج الزجاجي في المحمدية'),
    description: L(
      'Built around a three-storey glass stair that brings daylight to the middle of the house.\n\nSix bedrooms, a family room on each floor and a roof terrace with an outdoor kitchen.',
      'بُنيت حول درج زجاجي بارتفاع ثلاثة أدوار يوصل ضوء النهار إلى وسط المنزل.\n\nست غرف نوم وصالة عائلية في كل دور وسطح بمطبخ خارجي.',
    ),
    price_sar: 6900000,
    type: 'villa',
    city: jeddah,
    district: L('Al Muhammadiyah', 'المحمدية'),
    bedrooms: 6,
    bathrooms: 7,
    garage: 3,
    area_sqm: 610,
    land_area_sqm: 500,
    features: ['elevator', 'roof', 'majlis', 'driver_room', 'maid_room', 'smart_home'],
    geo: { lat: 21.6531, lng: 39.1267 },
    gallery: ['villa-bronze', 'living-corner', 'kitchen-white', 'bedroom-white'],
    plan: 'villa',
    agent: 'reem-shehri',
  },
  {
    slug: 'yasmin-townhouse',
    title: L('Townhouse with a courtyard in Al Yasmin', 'تاون هاوس بفناء في الياسمين'),
    description: L(
      'Four bedrooms on a quiet inner street, with a planted court between the house and the garage.\n\nThe ground floor is one open room. A study beside the entrance works as a guest bedroom.',
      'أربع غرف نوم في شارع داخلي هادئ، وفناء مزروع بين المنزل والمرآب.\n\nالدور الأرضي قاعة واحدة مفتوحة، ويصلح المكتب بجوار المدخل غرفة للضيوف.',
    ),
    price_sar: 2680000,
    type: 'townhouse',
    city: riyadh,
    district: L('Al Yasmin', 'الياسمين'),
    bedrooms: 4,
    bathrooms: 4,
    garage: 1,
    area_sqm: 298,
    land_area_sqm: 220,
    features: ['garden', 'central_ac', 'kitchen', 'parking'],
    geo: { lat: 24.8226, lng: 46.6452 },
    gallery: ['house-stone', 'dining', 'kitchen-tile', 'bedroom-grey'],
    plan: 'townhouse',
    agent: 'faisal-harbi',
  },
  {
    slug: 'khobar-loft',
    title: L('Loft with a wide window in Al Khobar', 'لوفت بنافذة عريضة في الخبر'),
    description: L(
      'A single large room with a raw concrete ceiling, a sleeping gallery and a separate study.\n\nTwo streets from the corniche. The price includes the fitted kitchen and air conditioning.',
      'قاعة كبيرة واحدة بسقف خرساني ومساحة نوم علوية ومكتب منفصل.\n\nعلى بعد شارعين من الكورنيش. يشمل السعر المطبخ والتكييف.',
    ),
    price_sar: 1240000,
    type: 'apartment',
    city: khobar,
    district: L('Al Olaya', 'العليا'),
    bedrooms: 1,
    bathrooms: 2,
    garage: 1,
    area_sqm: 128,
    features: ['elevator', 'kitchen', 'central_ac', 'parking'],
    geo: { lat: 26.3021, lng: 50.1893 },
    gallery: ['loft', 'kitchen-tile', 'bedroom-grey'],
    plan: '1br',
    agent: 'omar-ghamdi',
  },
  {
    slug: 'rawdah-family-apartment',
    title: L('Family apartment in Al Rawdah', 'شقة عائلية في الروضة'),
    description: L(
      'Four bedrooms with corner windows on the third floor of a small building. There are only eight neighbours.\n\nThe kitchen was replaced last year. A primary school is across the road.',
      'أربع غرف نوم بنوافذ زاوية في الدور الثالث من مبنى صغير لا يضم سوى ثمانية جيران.\n\nجُدد المطبخ العام الماضي، والمدرسة الابتدائية مقابل المبنى.',
    ),
    price_sar: 1580000,
    type: 'apartment',
    status: 'reserved',
    city: jeddah,
    district: L('Al Rawdah', 'الروضة'),
    bedrooms: 4,
    bathrooms: 4,
    garage: 1,
    area_sqm: 212,
    features: ['balcony', 'elevator', 'maid_room', 'parking'],
    geo: { lat: 21.5647, lng: 39.1561 },
    gallery: ['block-corner', 'lounge', 'dining', 'bedroom-white'],
    plan: '3br',
    agent: 'reem-shehri',
  },
  {
    slug: 'malaz-rental',
    title: L('Two-bedroom rental in Al Malaz', 'شقة للإيجار بغرفتي نوم في الملز'),
    description: L(
      'Bright rooms, two balconies and a quiet side street close to King Abdullah Park.\n\nYearly contract through Ejar. Rent covers parking and building maintenance.',
      'غرف مضيئة وشرفتان وشارع جانبي هادئ قرب حديقة الملك عبدالله.\n\nعقد سنوي عبر منصة إيجار، ويشمل الإيجار الموقف وصيانة المبنى.',
    ),
    purpose: 'rent',
    price_sar: 62000,
    type: 'apartment',
    city: riyadh,
    district: L('Al Malaz', 'الملز'),
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 118,
    features: ['balcony', 'elevator', 'parking'],
    geo: { lat: 24.6652, lng: 46.7381 },
    gallery: ['block-white', 'lounge', 'kitchen-tile', 'bedroom-white'],
    plan: '2br',
    agent: 'noura-qahtani',
  },
  {
    slug: 'king-fahd-road-office',
    title: L('Office floor on King Fahd Road', 'دور مكتبي على طريق الملك فهد'),
    description: L(
      'A fitted floor with four glass meeting rooms, a pantry and space for forty desks.\n\nReady to move into. Six basement parking spaces are included in the yearly rent.',
      'دور مجهز بأربع غرف اجتماعات زجاجية ومطبخ تحضيري ومساحة لأربعين مكتباً.\n\nجاهز للانتقال، ويشمل الإيجار السنوي ستة مواقف في القبو.',
    ),
    purpose: 'rent',
    price_sar: 540000,
    type: 'office',
    city: riyadh,
    district: L('Al Olaya', 'العليا'),
    bedrooms: 0,
    bathrooms: 4,
    garage: 6,
    area_sqm: 420,
    features: ['elevator', 'security', 'parking', 'central_ac'],
    geo: { lat: 24.7116, lng: 46.6746 },
    gallery: ['office', 'city'],
    agent: 'omar-ghamdi',
  },
  {
    slug: 'dammam-corner-shop',
    title: L('Corner shop in Al Faisaliyah', 'محل زاوية في الفيصلية'),
    description: L(
      'A shop unit on two busy streets, with a seven-metre glass front and a storeroom behind.\n\nFitted last year for a clothes shop. The fittings can stay.',
      'محل على شارعين حيويين بواجهة زجاجية بطول سبعة أمتار ومستودع خلفي.\n\nجُهز العام الماضي لمتجر ملابس، ويمكن إبقاء التجهيزات.',
    ),
    purpose: 'rent',
    price_sar: 135000,
    type: 'shop',
    city: dammam,
    district: L('Al Faisaliyah', 'الفيصلية'),
    bedrooms: 0,
    bathrooms: 1,
    area_sqm: 96,
    features: ['central_ac', 'parking'],
    geo: { lat: 26.4031, lng: 50.0712 },
    gallery: ['shop'],
    agent: 'omar-ghamdi',
    featured: false,
  },
  {
    slug: 'shati-furnished-apartment',
    title: L('Furnished apartment in Ash Shati', 'شقة مفروشة في الشاطئ'),
    description: L(
      'Two bedrooms, furnished down to the kettle, five minutes from the Jeddah corniche.\n\nSuits a family between homes or a company guest. Let by the year.',
      'غرفتا نوم مفروشتان بكل التفاصيل، على بعد خمس دقائق من كورنيش جدة.\n\nتناسب عائلة بين منزلين أو ضيوف الشركات. التأجير سنوي.',
    ),
    purpose: 'rent',
    price_sar: 88000,
    type: 'apartment',
    city: jeddah,
    district: L('Ash Shati', 'الشاطئ'),
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 134,
    features: ['furnished', 'elevator', 'security', 'balcony'],
    geo: { lat: 21.6012, lng: 39.1105 },
    gallery: ['kitchen-white', 'living-corner', 'bedroom-grey'],
    plan: '2br',
    agent: 'reem-shehri',
    featured: false,
  },
]);

const projects = [
  project({
    slug: 'narjis-yards',
    name: L('Narjis Yards', 'أفنية النرجس'),
    summary: L('Townhouses and villas around shared gardens.', 'تاون هاوس وفلل حول حدائق مشتركة.'),
    description: L(
      'Three rows of homes face planted yards instead of the street, so children can play in sight of the kitchens.\n\nHanded over with air conditioning, kitchens and a ten-year structural warranty.',
      'ثلاثة صفوف من المنازل تواجه أفنية مزروعة بدل الشارع، ليلعب الأطفال على مرأى من المطابخ.\n\nتُسلم المنازل مع التكييف والمطابخ وضمان هيكلي لعشر سنوات.',
    ),
    status: 'under-construction',
    city: riyadh,
    district: L('Al Narjis', 'النرجس'),
    geo: { lat: 24.8751, lng: 46.6781 },
    handover: '2027-Q3',
    cover: 'house-stone',
    gallery: ['villa-white', 'kitchen-white', 'dining', 'bedroom-white'],
    types: ['townhouse', 'villa'],
    units: { floors: 6, sqm: 8900, seed: 21 },
    code: 'NY',
    amenities: ['parking', 'security', 'mosque'],
  }),
  project({
    slug: 'olaya-heights',
    name: L('Olaya Heights', 'مرتفعات العليا'),
    summary: L('One- to three-bedroom apartments beside the metro.', 'شقق من غرفة إلى ثلاث غرف نوم بجوار المترو.'),
    description: L(
      'A 16-storey building on a side street off Olaya, a short walk from the metro and the business district.\n\nEvery home has a balcony. The gym and lounge are on the top floor, where the view is.',
      'مبنى من 16 دوراً في شارع جانبي متفرع من العليا، على مسافة قصيرة من المترو ومنطقة الأعمال.\n\nلكل شقة شرفة، والنادي والصالة في الدور الأخير حيث الإطلالة.',
    ),
    status: 'off-plan',
    city: riyadh,
    district: L('Al Olaya', 'العليا'),
    geo: { lat: 24.6987, lng: 46.6823 },
    handover: '2028-Q2',
    cover: 'tower-glass',
    gallery: ['city', 'living-corner', 'kitchen-tile', 'bedroom-grey'],
    types: ['1br', '2br', '3br'],
    units: { floors: 6, sqm: 11200, seed: 8 },
    code: 'OH',
    amenities: ['gym', 'parking', 'security', 'concierge'],
  }),
];

// ---------- Sections used on several pages ----------

const footer = () =>
  section('footer', 'broker-footer', {
    text: L(
      'A licensed brokerage in Riyadh, Jeddah and the Eastern Province. Every enquiry gets a call back the same day.',
      'شركة وساطة مرخصة في الرياض وجدة والمنطقة الشرقية. نعاود الاتصال بكل من يستفسر في اليوم نفسه.',
    ),
    firstTitle: L('Discover', 'اكتشف'),
    first: [
      { link: link('Homes for sale', 'منازل للبيع', '/properties?purpose=sale') },
      { link: link('Homes to rent', 'منازل للإيجار', '/properties?purpose=rent') },
      { link: link('New projects', 'مشاريع جديدة', '/projects') },
      { link: link('Our agents', 'وكلاؤنا', '/agents') },
    ],
    secondTitle: L('Cities', 'المدن'),
    second: [
      { link: link('Riyadh', 'الرياض', to.city('Riyadh')) },
      { link: link('Jeddah', 'جدة', to.city('Jeddah')) },
      { link: link('Al Khobar', 'الخبر', to.city('Al Khobar')) },
      { link: link('Dammam', 'الدمام', to.city('Dammam')) },
    ],
    showContact: true,
    newsTitle: L('New homes by email', 'منازل جديدة عبر البريد'),
    newsText: L('One email a week, only with new listings.', 'رسالة واحدة أسبوعياً بالعقارات الجديدة فقط.'),
    form: 'newsletter',
  });
const estimate = () =>
  section('estimate', 'cb-estimate', {
    title: L('Get your home estimation', 'احصل على تقدير لمنزلك'),
    text: L(
      'Tell us about the home. We compare it with recent sales nearby and send you a written figure.',
      'أخبرنا عن المنزل، ونقارنه بالصفقات الحديثة القريبة ونرسل لك رقماً مكتوباً.',
    ),
    points: [
      { text: L('Based on real sales, not asking prices', 'مبني على صفقات فعلية لا على أسعار الإعلانات') },
      { text: L('In writing within two working days', 'مكتوب خلال يومي عمل') },
      { text: L('Free, with no obligation to sell', 'مجاني ودون التزام بالبيع') },
    ],
    image: photo('estimate'),
    form: 'valuation',
  });
const agentsSection = (layout = 'round', title = L('Meet our agents', 'تعرّف على وكلائنا')) =>
  section('agents', 'agents-grid', {
    title,
    intro: L('Call the person, not a switchboard.', 'اتصل بالشخص مباشرة لا بمركز اتصال.'),
    layout,
    people: peopleOf(team),
  });
const reviews = () =>
  section('reviews', 'review-cards', {
    title: L('What clients say', 'ماذا يقول عملاؤنا'),
    layout: 'cards',
    items: [
      {
        quote: L(
          'I filled in the form at nine in the evening and Faisal called at half past. We signed three weeks later.',
          'عبأت النموذج في التاسعة مساءً واتصل فيصل في التاسعة والنصف. وقّعنا بعد ثلاثة أسابيع.',
        ),
        name: L('Abdulaziz M.', 'عبدالعزيز م.'),
        role: L('Bought in Al Narjis', 'اشترى في النرجس'),
        rating: 5,
      },
      {
        quote: L(
          'Their estimate was lower than I hoped, and exactly what the villa sold for.',
          'كان تقديرهم أقل مما تمنيت، وهو بالضبط السعر الذي بيعت به الفيلا.',
        ),
        name: L('Hanan S.', 'حنان س.'),
        role: L('Sold in Al Muhammadiyah', 'باعت في المحمدية'),
        rating: 4.5,
      },
    ],
  });
const reasons = () =>
  section('why', 'feature-cards', {
    title: L('Why clients choose Cobalt Key', 'لماذا يختارنا العملاء'),
    layout: 'plain',
    columns: 'three',
    items: [
      feature(
        'headset',
        L('Same-day answers', 'رد في اليوم نفسه'),
        L(
          'Every enquiry goes to a named agent, who calls you that day.',
          'يصل كل استفسار إلى وكيل محدد يتصل بك في اليوم نفسه.',
        ),
        link('Read more', 'اقرأ المزيد', '/contact'),
      ),
      feature(
        'chart',
        L('Prices from real sales', 'أسعار من صفقات فعلية'),
        L(
          'We show you what similar homes sold for, street by street.',
          'نعرض لك أسعار بيع المنازل المشابهة، شارعاً بشارع.',
        ),
        link('Read more', 'اقرأ المزيد', '/about'),
      ),
      feature(
        'shield',
        L('Licensed and checked', 'مرخصون وموثقون'),
        L('Each agent holds a FAL licence, and we check every deed.', 'كل وكيل يحمل رخصة فال، ونتحقق من كل صك.'),
        link('Read more', 'اقرأ المزيد', '/agents'),
      ),
      feature(
        'money',
        L('Help with finance', 'مساعدة في التمويل'),
        L(
          'We compare offers from the banks before you make an offer on a home.',
          'نقارن عروض البنوك قبل أن تقدم عرضك على المنزل.',
        ),
        link('Read more', 'اقرأ المزيد', '/contact'),
      ),
      feature(
        'document',
        L('Paperwork handled', 'إنجاز المعاملات'),
        L(
          'Contracts, Ejar registration and transfer, with someone beside you.',
          'العقود وتوثيق إيجار والإفراغ، مع من يرافقك فيها.',
        ),
        link('Read more', 'اقرأ المزيد', '/about'),
      ),
      feature(
        'key',
        L('After the keys', 'بعد استلام المفاتيح'),
        L(
          'We help with movers, meters and the first month’s snags.',
          'نساعدك في النقل والعدادات وملاحظات الشهر الأول.',
        ),
        link('Read more', 'اقرأ المزيد', '/contact'),
      ),
    ],
  });

const common = commonPages({
  copy: {
    mortgage: 2000000,
    listings: {
      eyebrow: L('Properties', 'العقارات'),
      title: L('Homes, offices and shops', 'منازل ومكاتب ومحلات'),
      intro: L('Everything we have on the market today.', 'كل ما نعرضه في السوق اليوم.'),
    },
    projects: {
      eyebrow: L('Projects', 'المشاريع'),
      title: L('New homes from developers we know', 'منازل جديدة من مطورين نعرفهم'),
    },
    contact: {
      eyebrow: L('Contact', 'تواصل معنا'),
      title: L('Tell us what you need', 'أخبرنا بما تحتاج'),
      intro: L(
        'Leave a message or call. We answer every day except Friday.',
        'اترك رسالة أو اتصل بنا. نرد كل يوم عدا الجمعة.',
      ),
    },
    contactForm: L('A question, a viewing or a home to sell', 'سؤال أو معاينة أو منزل للبيع'),
  },
  image: { listings: photo('city'), projects: photo('villa-white'), contact: photo('office') },
  footer,
});
const { hero, page } = common;
// The estimate form also stands on the listings and contact pages.
common.listings.sections.splice(-1, 0, estimate());
common.contact.sections.splice(-2, 0, estimate());

const pages = {
  home: page(
    section('hero', 'cb-hero', {
      title: L('Find the right home. Talk to a person today.', 'اعثر على المنزل المناسب، وتحدث إلى شخص اليوم.'),
      intro: L(
        'Homes, offices and shops across Riyadh, Jeddah and the Eastern Province.',
        'منازل ومكاتب ومحلات في الرياض وجدة والمنطقة الشرقية.',
      ),
      cta: link('Browse properties', 'تصفح العقارات', '/properties'),
      image: photo('hero'),
      imageAlt: alt('hero'),
      form: 'enquiry',
      search: true,
      searchTabs: true,
      searchKeyword: true,
      searchType: true,
      searchCity: true,
      searchBeds: true,
      searchBaths: true,
      searchPrice: true,
    }),
    section('featured', 'listings-grid', {
      title: L('Featured listings', 'عقارات مميزة'),
      source: { sort: 'featured', limit: 6 },
      layout: 'grid',
      cta: link('All listings', 'كل العقارات', '/properties'),
    }),
    estimate(),
    reasons(),
    agentsSection(),
    section('areas', 'photo-tiles', {
      title: L('Explore by lifestyle', 'اختر ما يناسب حياتك'),
      layout: 'overlay',
      items: [
        ['villa-white', 'Family villas', 'فلل عائلية', '/properties?type=villa'],
        ['loft', 'City lofts', 'لوفت في المدينة', '/properties?type=apartment'],
        ['house-stone', 'Townhouses', 'تاون هاوس', '/properties?type=townhouse'],
        ['block-white', 'Yearly rentals', 'إيجار سنوي', '/properties?purpose=rent'],
        ['office', 'Offices', 'مكاتب', '/properties?type=office'],
        ['shop', 'Shops', 'محلات', '/properties?type=shop'],
      ].map(([image, en, ar, href]) => ({
        image: photo(image),
        title: L(en, ar),
        link: link('See properties', 'شاهد العقارات', href),
      })),
    }),
    reviews(),
    section('partners', 'partners', { title: L('Partners we work with', 'شركاء نعمل معهم'), items: partners }),
  ),
  ...common,
  about: page(
    hero(
      'about-hero',
      { eyebrow: L('About us', 'من نحن'), title: L('A brokerage that calls back', 'شركة وساطة تعاود الاتصال') },
      photo('city'),
    ),
    section('story', 'about-split', {
      eyebrow: L('Our story', 'قصتنا'),
      title: L('Started with one phone, in 2011', 'بدأنا بهاتف واحد عام 2011'),
      body: L(
        'Our founders kept missing calls from agents when they looked for their own homes. So they opened an office with one rule: every enquiry is answered the same day.\n\nThe rule still holds, with four senior agents and a system that shows who has not yet been called.',
        'كان المؤسسون يعانون من عدم رد الوسطاء حين بحثوا عن منازلهم، فافتتحوا مكتباً بقاعدة واحدة: الرد على كل استفسار في اليوم نفسه.\n\nوما زالت القاعدة قائمة، مع أربعة وكلاء خبراء ونظام يوضح من لم نتصل به بعد.',
      ),
      image: photo('lounge'),
      points: [
        { text: L('Offices in Riyadh, Jeddah and Al Khobar', 'مكاتب في الرياض وجدة والخبر') },
        { text: L('Every agent licensed by the Real Estate Authority', 'كل الوكلاء مرخصون من الهيئة العامة للعقار') },
      ],
      cta: link('Talk to us', 'تحدث إلينا', '/contact'),
      imageSide: 'end',
    }),
    section('numbers', 'stats', {
      items: [
        stat(15, '', 'years in the market', 'عاماً في السوق'),
        stat(1240, '+', 'homes sold and let', 'منزل بيع وأُجّر'),
        stat(18, '', 'minutes, as a rule, to call back', 'دقيقة في المعتاد لمعاودة الاتصال'),
        stat(4, '', 'cities', 'مدن'),
      ],
    }),
    reasons(),
    reviews(),
  ),
  agents: page(
    hero(
      'agents-hero',
      { eyebrow: L('Agents', 'الوكلاء'), title: L('The people who pick up', 'من يرد على اتصالك') },
      photo('office'),
    ),
    agentsSection('round', L('Our team', 'فريقنا')),
    estimate(),
  ),
};

const config = siteConfig({
  id: 'cobalt-key-demo',
  template: 'agent-houzez-crm-blue',
  category: 'agent',
  brand: L('Cobalt Key', 'مفتاح كوبالت'),
  tagline: L('Homes, offices and shops across Saudi Arabia', 'منازل ومكاتب ومحلات في أنحاء السعودية'),
  logo: logoLight,
  logoDark,
  faviconRef: favicon,
  email: 'hello@cobaltkey.example',
  address: L('King Fahd Road, Al Olaya, Riyadh', 'طريق الملك فهد، العليا، الرياض'),
  seo: {
    title: L('Cobalt Key | Property in Riyadh, Jeddah and Khobar', 'مفتاح كوبالت | عقارات في الرياض وجدة والخبر'),
    description: L(
      'Homes, offices and shops for sale and rent, free home estimates and agents who call back the same day.',
      'منازل ومكاتب ومحلات للبيع والإيجار، وتقدير مجاني لمنزلك، ووكلاء يعاودون الاتصال في اليوم نفسه.',
    ),
  },
  ogImage: photo('og'),
  forms: brokerForms({
    enquiryTitle: L('Get in touch', 'تواصل معنا'),
    enquiryIntro: L('We call back the same day.', 'نعاود الاتصال في اليوم نفسه.'),
  }),
  pages,
  fal: '1200000100',
  cr: '1010000100',
});
out.site({ config, content: { properties, projects, agents: team } });
console.log(`agent-houzez-crm-blue demo written: ${properties.length} properties, ${projects.length} projects`);
