// agent-houzez-olive-editorial demo: Olive Lane / درب الزيتون, a fictional brokerage. Ten listings, two projects, four agents, six neighbourhoods and five articles.
// Photographs are from Unsplash (./unsplash.json, credits in ../MEDIA-CREDITS.md); this script draws the logo, favicon
// and floor plans and links the rest. Names, prices and figures are illustrative. Deterministic.
// Run: node packages/templates/agent-houzez-olive-editorial/demo/make-demo.mjs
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

const INK = '#1a1d20';
const OLIVE = '#76b82a';
const { out, photo, alt, listings, agents, project } = brokerDemo(dirname(fileURLToPath(import.meta.url)), {
  ink: INK,
  tint: OLIVE,
});

// Brand mark: an olive sprig.
const mark = (stem) =>
  `<path d="M10 54C16 38 24 24 40 10" fill="none" stroke="${stem}" stroke-width="2.6" stroke-linecap="round"/><g fill="${OLIVE}"><ellipse cx="15" cy="30" rx="5" ry="11" transform="rotate(-38 15 30)"/><ellipse cx="34" cy="34" rx="5" ry="11" transform="rotate(74 34 34)"/><ellipse cx="26" cy="13" rx="4.5" ry="10" transform="rotate(-30 26 13)"/></g>`;
const logo = (color) =>
  svg(
    250,
    64,
    `${mark(color)}<text x="58" y="36" font-family="Georgia, serif" font-size="28" fill="${color}">Olive Lane</text><text x="58" y="57" font-family="Georgia, serif" font-size="15" fill="${color}">درب الزيتون</text>`,
  );
const logoLight = out.save('logo-light.svg', logo(INK));
const logoDark = out.save('logo-dark.svg', logo('#ffffff'));
const favicon = out.save(
  'favicon.svg',
  svg(
    64,
    64,
    `<rect width="64" height="64" fill="${INK}"/><g transform="translate(7 1) scale(.96)">${mark('#ffffff')}</g>`,
  ),
);

const riyadh = L('Riyadh', 'الرياض');
const diriyah = L('Diriyah', 'الدرعية');
const jeddah = L('Jeddah', 'جدة');
const area = {
  hittin: L('Hittin', 'حطين'),
  malqa: L('Al Malqa', 'الملقا'),
  nakheel: L('Al Nakheel', 'النخيل'),
  diplomatic: L('Diplomatic Quarter', 'حي السفارات'),
  bujairi: L('Al Bujairi', 'البجيري'),
  shati: L('Ash Shati', 'الشاطئ'),
};

const team = agents([
  {
    slug: 'yousef-otaibi',
    name: L('Yousef Al Otaibi', 'يوسف العتيبي'),
    role: L('Founder', 'المؤسس'),
    region: riyadh,
    bio: L(
      'Yousef edited an architecture magazine before he sold his first house. He still writes the text of every exclusive himself.\n\nHe takes on twelve homes a year, all in west Riyadh and Diriyah.',
      'كان يوسف محرراً في مجلة معمارية قبل أن يبيع أول منزل، وما زال يكتب بنفسه نص كل عقار حصري.\n\nيتولى اثني عشر منزلاً في السنة، كلها في غرب الرياض والدرعية.',
    ),
    fal: '1200000201',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'yousef@olivelane.example',
    years: 18,
    closed_sar: 640000000,
    response_minutes: 45,
  },
  {
    slug: 'lama-dossari',
    name: L('Lama Al Dossari', 'لمى الدوسري'),
    role: L('Gardens and villas', 'الحدائق والفلل'),
    region: riyadh,
    bio: L(
      'Lama trained as a landscape architect. She can tell you which trees on a plot will survive the summer and what a new garden costs.\n\nShe works in Al Nakheel, Al Malqa and the Diplomatic Quarter.',
      'درست لمى هندسة الحدائق، وتستطيع أن تخبرك أي أشجار الأرض ستصمد في الصيف وكم تكلف حديقة جديدة.\n\nتعمل في النخيل والملقا وحي السفارات.',
    ),
    fal: '1200000202',
    languages: L('Arabic, English, Italian', 'العربية والإنجليزية والإيطالية'),
    email: 'lama@olivelane.example',
    years: 9,
    closed_sar: 210000000,
    response_minutes: 30,
  },
  {
    slug: 'sami-rashed',
    name: L('Sami Al Rashed', 'سامي الراشد'),
    role: L('Apartments', 'الشقق'),
    region: riyadh,
    bio: L(
      'Sami knows the small apartment buildings that never appear on the portals. Owners call him first.\n\nHe also looks after yearly lets for clients who live abroad.',
      'يعرف سامي المباني السكنية الصغيرة التي لا تظهر في المنصات، ويتصل به الملاك أولاً.\n\nويدير كذلك التأجير السنوي لعملاء يقيمون خارج المملكة.',
    ),
    fal: '1200000203',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'sami@olivelane.example',
    years: 7,
    closed_sar: 120000000,
    response_minutes: 20,
  },
  {
    slug: 'huda-zahrani',
    name: L('Huda Al Zahrani', 'هدى الزهراني'),
    role: L('Jeddah', 'جدة'),
    region: jeddah,
    bio: L(
      'Huda sells homes along the Jeddah coast and in the older districts behind it.\n\nShe keeps a notebook on every street: the wind, the noise at school time, and who bakes the best bread.',
      'تبيع هدى المنازل على ساحل جدة وفي الأحياء الأقدم خلفه.\n\nوتحتفظ بدفتر عن كل شارع: الهواء، والضجيج وقت المدارس، وأفضل مخبز فيه.',
    ),
    fal: '1200000204',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'huda@olivelane.example',
    years: 11,
    closed_sar: 265000000,
    response_minutes: 30,
  },
]);

const properties = listings([
  {
    slug: 'palm-screen-house',
    title: L('The Palm Screen House', 'منزل ستار النخيل'),
    description: L(
      'Timber slats and pale stone behind a row of palms planted in 1998. The house is one room deep, so every space has light from two sides.\n\nFive bedrooms, a library and a kitchen that opens to a gravel court.',
      'شرائح خشبية وحجر فاتح خلف صف من النخيل زُرع عام 1998. عمق المنزل غرفة واحدة، فيدخل الضوء كل مساحة من جهتين.\n\nخمس غرف نوم ومكتبة ومطبخ ينفتح على فناء من الحصى.',
    ),
    price_sar: 7850000,
    type: 'villa',
    city: riyadh,
    district: area.hittin,
    bedrooms: 5,
    bathrooms: 6,
    garage: 2,
    area_sqm: 540,
    land_area_sqm: 625,
    features: ['garden', 'majlis', 'maid_room', 'central_ac', 'kitchen'],
    geo: { lat: 24.7661, lng: 46.6021 },
    gallery: ['villa-timber', 'living-view', 'dining-long', 'bedroom-warm'],
    plan: 'villa',
    agent: 'yousef-otaibi',
  },
  {
    slug: 'carved-gable-house',
    title: L('The Carved House', 'المنزل المنقوش'),
    description: L(
      'The upper floor is wrapped in carved timber, a pattern the owner drew from his grandfather’s door.\n\nFour bedrooms, a roof terrace that faces the wadi, and a workshop beside the garage.',
      'يلتف حول الدور العلوي خشب منقوش استوحى المالك رسمه من باب جده.\n\nأربع غرف نوم وسطح يواجه الوادي وورشة بجوار المرآب.',
    ),
    price_sar: 6200000,
    type: 'villa',
    city: diriyah,
    district: area.bujairi,
    bedrooms: 4,
    bathrooms: 5,
    garage: 2,
    area_sqm: 430,
    land_area_sqm: 510,
    features: ['roof', 'garden', 'majlis', 'annex'],
    geo: { lat: 24.7368, lng: 46.5744 },
    gallery: ['villa-screen', 'living-family', 'kitchen-oak', 'bedroom-plant'],
    plan: 'villa',
    agent: 'yousef-otaibi',
  },
  {
    slug: 'long-lawn-villa',
    title: L('Long Lawn Villa', 'فيلا المرج الطويل'),
    description: L(
      'A forty-metre lawn, a line of palms and a low white house at the end of it. Few plots in Al Nakheel are still this size.\n\nSix bedrooms, a separate guest wing and a pool hidden behind the hedge.',
      'مسطح أخضر بطول أربعين متراً وصف من النخيل ومنزل أبيض منخفض في آخره. قليلة هي الأراضي بهذه المساحة في النخيل.\n\nست غرف نوم وجناح ضيوف مستقل ومسبح خلف السياج النباتي.',
    ),
    price_sar: 12400000,
    type: 'villa',
    city: riyadh,
    district: area.nakheel,
    bedrooms: 6,
    bathrooms: 8,
    garage: 4,
    area_sqm: 760,
    land_area_sqm: 1450,
    features: ['pool', 'garden', 'majlis', 'annex', 'driver_room', 'maid_room'],
    geo: { lat: 24.7463, lng: 46.6512 },
    gallery: ['villa-palms', 'living-view', 'dining-long', 'bedroom-cream'],
    plan: 'villa',
    agent: 'lama-dossari',
  },
  {
    slug: 'hanging-garden-house',
    title: L('House with the Hanging Garden', 'منزل الحديقة المعلقة'),
    description: L(
      'Three floors on a narrow plot, with plants falling from the first-floor terrace to the street.\n\nThe ground floor can be a studio with its own entrance. The family lives above it.',
      'ثلاثة أدوار على أرض ضيقة، تتدلى نباتات شرفتها الأولى حتى الشارع.\n\nيصلح الدور الأرضي مرسماً أو مكتباً بمدخل مستقل، وتسكن العائلة فوقه.',
    ),
    price_sar: 3950000,
    type: 'townhouse',
    city: riyadh,
    district: area.malqa,
    bedrooms: 4,
    bathrooms: 4,
    garage: 1,
    area_sqm: 320,
    land_area_sqm: 240,
    features: ['garden', 'balcony', 'parking', 'central_ac'],
    geo: { lat: 24.8061, lng: 46.6142 },
    gallery: ['house-green', 'kitchen-oak', 'living-family', 'bedroom-plant'],
    plan: 'townhouse',
    agent: 'lama-dossari',
  },
  {
    slug: 'brick-curve-apartment',
    title: L('Apartment on the Brick Curve', 'شقة المنحنى الطوبي'),
    description: L(
      'A second-floor corner in a brick building with rounded balconies, five minutes on foot from the Jeddah shore.\n\nThree bedrooms, high ceilings and the original terrazzo in the hall.',
      'زاوية في الدور الثاني من مبنى طوبي بشرفات مستديرة، على بعد خمس دقائق سيراً من شاطئ جدة.\n\nثلاث غرف نوم وأسقف مرتفعة وأرضية التيرازو الأصلية في البهو.',
    ),
    price_sar: 2350000,
    type: 'apartment',
    city: jeddah,
    district: area.shati,
    bedrooms: 3,
    bathrooms: 3,
    garage: 1,
    area_sqm: 194,
    features: ['balcony', 'elevator', 'parking', 'kitchen'],
    geo: { lat: 21.5982, lng: 39.1112 },
    gallery: ['block-brick', 'living-view', 'dining-long', 'bedroom-cream'],
    plan: '3br',
    agent: 'huda-zahrani',
  },
  {
    slug: 'garden-terrace-villa',
    title: L('Garden Terrace Villa', 'فيلا جلسة الحديقة'),
    description: L(
      'The table on the terrace seats twelve, and in winter it is the busiest room of the house.\n\nFive bedrooms and a kitchen garden in the Diplomatic Quarter, beside the wadi path.',
      'تتسع طاولة الجلسة الخارجية لاثني عشر شخصاً، وهي في الشتاء أكثر أركان المنزل حياة.\n\nخمس غرف نوم وحديقة للمطبخ في حي السفارات، بجوار ممشى الوادي.',
    ),
    price_sar: 8900000,
    type: 'villa',
    status: 'reserved',
    city: riyadh,
    district: area.diplomatic,
    bedrooms: 5,
    bathrooms: 6,
    garage: 2,
    area_sqm: 580,
    land_area_sqm: 900,
    features: ['garden', 'security', 'maid_room', 'majlis'],
    geo: { lat: 24.6812, lng: 46.6224 },
    gallery: ['terrace', 'living-family', 'kitchen-oak', 'bedroom-warm'],
    plan: 'villa',
    agent: 'lama-dossari',
  },
  {
    slug: 'wadi-timber-cabin',
    title: L('Timber House by the Wadi', 'منزل خشبي عند الوادي'),
    description: L(
      'A two-bedroom timber house on a green plot, built as a weekend place and now lived in all year.\n\nA well waters the garden. There is permission for a second building.',
      'منزل خشبي بغرفتي نوم على أرض خضراء، بُني لعطلات نهاية الأسبوع ويُسكن اليوم طوال العام.\n\nتُسقى الحديقة من بئر، ويوجد تصريح لبناء ثانٍ.',
    ),
    price_sar: 2900000,
    type: 'farm',
    city: diriyah,
    district: L('Wadi Hanifah', 'وادي حنيفة'),
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 160,
    land_area_sqm: 1800,
    features: ['garden', 'parking', 'annex'],
    geo: { lat: 24.7291, lng: 46.5692 },
    gallery: ['cabin', 'terrace', 'bedroom-plant'],
    plan: '2br',
    agent: 'yousef-otaibi',
  },
  {
    slug: 'valley-view-apartment',
    title: L('Valley View Apartment', 'شقة إطلالة الوادي'),
    description: L(
      'A fourth-floor apartment with one long window over Wadi Hanifah. The leather sofa stays with the home.\n\nLet by the year through Ejar, with parking and a storeroom.',
      'شقة في الدور الرابع بنافذة طويلة تطل على وادي حنيفة، ويبقى الأثاث الجلدي مع المنزل.\n\nتؤجر سنوياً عبر منصة إيجار، مع موقف ومستودع.',
    ),
    purpose: 'rent',
    price_sar: 145000,
    type: 'apartment',
    city: riyadh,
    district: area.diplomatic,
    bedrooms: 2,
    bathrooms: 3,
    garage: 1,
    area_sqm: 168,
    features: ['furnished', 'elevator', 'security', 'parking'],
    geo: { lat: 24.6842, lng: 46.6191 },
    gallery: ['living-view', 'kitchen-oak', 'bedroom-cream'],
    plan: '2br',
    agent: 'sami-rashed',
  },
  {
    slug: 'cream-kitchen-duplex',
    title: L('Duplex with a Cream Kitchen', 'دوبلكس المطبخ الكريمي'),
    description: L(
      'A family room and kitchen that work as one space, with three bedrooms upstairs and a study under the stairs.\n\nThe street ends at a park, so there is no through traffic.',
      'غرفة عائلية ومطبخ يعملان كمساحة واحدة، وثلاث غرف نوم في الأعلى ومكتب تحت الدرج.\n\nينتهي الشارع عند حديقة، فلا تمر به سيارات عابرة.',
    ),
    purpose: 'rent',
    price_sar: 190000,
    type: 'duplex',
    city: riyadh,
    district: area.malqa,
    bedrooms: 3,
    bathrooms: 4,
    garage: 2,
    area_sqm: 265,
    features: ['garden', 'kitchen', 'central_ac', 'parking'],
    geo: { lat: 24.8107, lng: 46.6098 },
    gallery: ['living-family', 'dining-long', 'bedroom-warm'],
    plan: '3br',
    agent: 'sami-rashed',
    featured: false,
  },
  {
    slug: 'long-table-apartment',
    title: L('The Long Table Apartment', 'شقة المائدة الطويلة'),
    description: L(
      'Bought by a couple who cook, and planned around a four-metre table. Sold in November.\n\nTwo bedrooms and a balcony that gets the morning sun.',
      'اشتراها زوجان يحبان الطبخ، وصُممت حول مائدة بطول أربعة أمتار. بيعت في نوفمبر.\n\nغرفتا نوم وشرفة تصلها شمس الصباح.',
    ),
    price_sar: 1780000,
    type: 'apartment',
    status: 'sold',
    city: jeddah,
    district: L('Al Rawdah', 'الروضة'),
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 142,
    features: ['balcony', 'elevator', 'kitchen'],
    geo: { lat: 21.5642, lng: 39.1553 },
    gallery: ['dining-long', 'kitchen-oak', 'bedroom-plant'],
    plan: '2br',
    agent: 'huda-zahrani',
    featured: false,
  },
]);

const projects = [
  project({
    slug: 'the-olive-courts',
    name: L('The Olive Courts', 'أفنية الزيتون'),
    summary: L(
      'Villas and townhouses around three planted courts in Diriyah.',
      'فلل وتاون هاوس حول ثلاثة أفنية مزروعة في الدرعية.',
    ),
    description: L(
      'Forty olive trees were moved here before the first wall went up. The homes stand around them in three courts, with cars kept at the edge.\n\nMud-coloured render, deep windows and roof terraces follow the old town nearby.',
      'نُقلت أربعون شجرة زيتون إلى الموقع قبل بناء أول جدار، وتلتف المنازل حولها في ثلاثة أفنية وتبقى السيارات عند الأطراف.\n\nلون الطين والنوافذ العميقة والأسطح مستوحاة من البلدة القديمة المجاورة.',
    ),
    status: 'under-construction',
    city: diriyah,
    district: area.bujairi,
    geo: { lat: 24.7382, lng: 46.5767 },
    handover: '2027-Q2',
    cover: 'villa-screen',
    gallery: ['terrace', 'living-family', 'kitchen-oak', 'bedroom-warm'],
    types: ['townhouse', 'villa'],
    units: { floors: 7, sqm: 12500, seed: 4 },
    code: 'OC',
    amenities: ['security', 'mosque', 'parking'],
  }),
  project({
    slug: 'brick-row',
    name: L('Brick Row', 'صف الطوب'),
    summary: L(
      'A small brick building of one- to three-bedroom homes by the sea.',
      'مبنى طوبي صغير بشقق من غرفة إلى ثلاث غرف نوم قرب البحر.',
    ),
    description: L(
      'Eighteen apartments on six floors, a short walk from the Jeddah shore. The rounded balconies keep the sun off the glass.\n\nThe ground floor will hold a bakery and a small courtyard for residents.',
      'ثماني عشرة شقة في ستة أدوار على مسافة قصيرة من شاطئ جدة. تحجب الشرفات المستديرة الشمس عن الزجاج.\n\nيضم الدور الأرضي مخبزاً وفناء صغيراً للسكان.',
    ),
    status: 'off-plan',
    city: jeddah,
    district: area.shati,
    geo: { lat: 21.5991, lng: 39.1124 },
    handover: '2028-Q1',
    cover: 'block-brick',
    gallery: ['jeddah-shore', 'dining-long', 'living-view', 'bedroom-cream'],
    types: ['1br', '2br', '3br'],
    units: { floors: 6, sqm: 11800, seed: 13 },
    code: 'BR',
    amenities: ['parking', 'security', 'concierge'],
  }),
];

const post = (slug, date, category, image, author, title, excerpt, body) => ({
  slug,
  date,
  category,
  image: photo(image),
  author: team[author].name,
  title,
  excerpt,
  body,
});
const insights = [
  post(
    'reading-a-floor-plan',
    '2026-12-08',
    L('Buying', 'الشراء'),
    'dining-long',
    0,
    L('How to read a floor plan in five minutes', 'كيف تقرأ مخطط المنزل في خمس دقائق'),
    L('Start with the front door, then follow the morning.', 'ابدأ من الباب الرئيسي ثم اتبع خطوات الصباح.'),
    L(
      'Put a finger on the front door and walk in. Where do guests go, and what do they see on the way? In a good plan the majlis is close to the door and the family rooms are out of sight.\n\nNext, follow a school morning. Count the steps from the bedrooms to the bathrooms, then to the kitchen and the car. If two people must pass in a corridor less than a metre wide, you will notice it every day.\n\nLast, find north. West-facing glass without shade is the most expensive thing on a Riyadh plan. Ask what covers it.',
      'ضع إصبعك على الباب الرئيسي وادخل. إلى أين يتجه الضيوف وماذا يرون في طريقهم؟ في المخطط الجيد يكون المجلس قريباً من الباب وتبقى غرف العائلة بعيدة عن النظر.\n\nثم اتبع صباح يوم دراسي. عُدّ الخطوات من غرف النوم إلى دورات المياه ثم المطبخ فالسيارة. إذا كان على شخصين المرور في ممر أضيق من متر، فستلاحظ ذلك كل يوم.\n\nوأخيراً حدد الشمال. الزجاج المواجه للغرب دون تظليل هو أغلى ما في مخطط بالرياض، فاسأل عما يظلله.',
    ),
  ),
  post(
    'palms-worth-keeping',
    '2026-11-21',
    L('Gardens', 'الحدائق'),
    'villa-palms',
    1,
    L('Old palms are worth keeping', 'النخيل المعمّر يستحق البقاء'),
    L(
      'What a mature tree adds to a home, and what it costs to move one.',
      'ماذا تضيف الشجرة المعمّرة إلى المنزل وكم يكلف نقلها.',
    ),
    L(
      'A palm of twenty years shades a west wall better than any film on the glass. It also takes a crane, a good contractor and two summers of care to replace.\n\nBefore you buy a plot with trees, ask who waters them and from where. A drip line on a timer is cheap. A dead row of palms is not.\n\nIf you plan to build, mark the trees on the first sketch. Architects who meet them late tend to remove them.',
      'نخلة عمرها عشرون عاماً تظلل الجدار الغربي أفضل من أي عازل على الزجاج، واستبدالها يحتاج إلى رافعة ومقاول جيد وعناية صيفين.\n\nقبل شراء أرض فيها أشجار، اسأل من يسقيها ومن أين. الري بالتنقيط مع مؤقت رخيص، أما صف من النخيل الميت فليس كذلك.\n\nوإن كنت تنوي البناء فحدد الأشجار في أول رسم، فالمعماري الذي يعرف بها متأخراً يميل إلى إزالتها.',
    ),
  ),
  post(
    'a-day-in-the-quarter',
    '2026-11-02',
    L('Neighbourhoods', 'الأحياء'),
    'terrace',
    1,
    L('A day in the Diplomatic Quarter', 'يوم في حي السفارات'),
    L(
      'Early runners, late dinners and the quietest streets in the city.',
      'عدّاؤون مبكرون وعشاء متأخر وأهدأ شوارع المدينة.',
    ),
    L(
      'By six the wadi path already has its regulars. The gates mean a slower drive in, and also streets where children still cycle.\n\nHomes here change hands rarely. Most were built in the eighties, with thick walls and gardens larger than you expect. Budget for new pipes.\n\nIn the evening the cafés around the square fill up. If you like to hear your neighbours, live near it. If not, choose the edge that faces the valley.',
      'في السادسة صباحاً يكون رواد ممشى الوادي قد بدؤوا. البوابات تبطئ الدخول، لكنها تبقي الشوارع آمنة لدراجات الأطفال.\n\nنادراً ما تتبدل ملكية المنازل هنا. بُني معظمها في الثمانينيات بجدران سميكة وحدائق أكبر مما تتوقع، فضع في ميزانيتك تجديد الأنابيب.\n\nوفي المساء تمتلئ المقاهي حول الساحة. إن كنت تحب سماع جيرانك فاسكن قربها، وإلا فاختر الجهة المطلة على الوادي.',
    ),
  ),
  post(
    'what-exclusive-means',
    '2026-10-15',
    L('Selling', 'البيع'),
    'meeting',
    0,
    L('What “exclusive” should mean', 'ماذا يجب أن تعني كلمة «حصري»'),
    L('One agent, one price, and a report every Sunday.', 'وكيل واحد وسعر واحد وتقرير كل أحد.'),
    L(
      'A home with five agents gets five prices. Buyers see that and wait. An exclusive only makes sense if the agent does more in return.\n\nAsk for three things in writing: who takes the photographs, how many viewings they expect in the first month, and when they will tell you the price is wrong.\n\nWe send owners a report every Sunday with the names, the dates and the honest remarks. Some weeks it is short.',
      'المنزل الذي يعرضه خمسة وسطاء يصبح له خمسة أسعار، ويرى المشترون ذلك فينتظرون. لا معنى للحصرية إلا إذا قدم الوكيل المزيد مقابلها.\n\nاطلب ثلاثة أمور مكتوبة: من يصور المنزل، وكم معاينة يتوقع في الشهر الأول، ومتى سيخبرك بأن السعر غير مناسب.\n\nنرسل للملاك تقريراً كل أحد بالأسماء والمواعيد والملاحظات الصريحة، ويكون قصيراً في بعض الأسابيع.',
    ),
  ),
  post(
    'renting-out-from-abroad',
    '2026-09-28',
    L('Renting', 'الإيجار'),
    'studio',
    2,
    L('Letting your home while you live abroad', 'تأجير منزلك وأنت خارج المملكة'),
    L('The paperwork, the keys and the call at midnight.', 'المعاملات والمفاتيح والاتصال في منتصف الليل.'),
    L(
      'Register the lease on Ejar and the rent becomes simple to collect and simple to prove. Your representative can do it with a power of attorney.\n\nLeave two sets of keys and a folder: meters, warranties, and the name of a plumber who answers.\n\nAgree in advance how much your agent may spend on a repair without asking. A small limit prevents most of the calls at midnight.',
      'وثّق العقد في منصة إيجار ليصبح تحصيل الإيجار وإثباته سهلين، ويستطيع وكيلك الشرعي إتمام ذلك.\n\nاترك نسختين من المفاتيح وملفاً يضم العدادات والضمانات ورقم سباك يرد على الهاتف.\n\nاتفق مسبقاً على المبلغ الذي يحق لوكيلك صرفه على الإصلاح دون الرجوع إليك، فحد بسيط يغنيك عن معظم اتصالات منتصف الليل.',
    ),
  ),
];

// ---------- Sections used on several pages ----------

const footer = () =>
  section('footer', 'broker-footer', {
    text: L(
      'Exclusive homes and the neighbourhoods around them, written about honestly since 2008.',
      'منازل حصرية والأحياء من حولها، نكتب عنها بصدق منذ 2008.',
    ),
    firstTitle: L('Explore', 'تصفح'),
    first: [
      { link: link('Exclusive homes', 'منازل حصرية', '/properties') },
      { link: link('Neighbourhoods', 'الأحياء', '/neighbourhoods') },
      { link: link('Projects', 'المشاريع', '/projects') },
      { link: link('The blog', 'المدونة', '/journal') },
    ],
    secondTitle: L('Company', 'الشركة'),
    second: [
      { link: link('About us', 'من نحن', '/about') },
      { link: link('Our agents', 'وكلاؤنا', '/agents') },
      { link: link('List your home', 'اعرض منزلك', '/contact#message') },
    ],
    showContact: true,
  });
const newsletter = () =>
  section('newsletter', 'newsletter', {
    title: L('Newsletter sign-up', 'اشترك في نشرتنا'),
    text: L('One home, one street and one opinion, every month.', 'منزل وشارع ورأي، كل شهر.'),
    form: 'newsletter',
  });
const places = (uid, title, extra = {}) =>
  section(uid, 'photo-tiles', {
    title,
    layout: 'mosaic',
    items: [
      [
        'riyadh-air',
        area.hittin,
        L('Quiet streets above the escarpment', 'شوارع هادئة فوق حافة الجبل'),
        '/properties?q=Hittin',
      ],
      ['house-green', area.malqa, L('Young families, new parks', 'عائلات شابة وحدائق جديدة'), '/properties?q=Malqa'],
      ['palms-street', area.nakheel, L('Large plots, old palms', 'أراضٍ واسعة ونخيل معمّر'), '/properties?q=Nakheel'],
      [
        'jeddah-shore',
        area.shati,
        L('The sea at the end of the road', 'البحر في آخر الشارع'),
        '/properties?city=Jeddah',
      ],
      ['riyadh-tower', area.diplomatic, L('Gardens and wadi paths', 'حدائق وممرات الوادي'), '/properties?q=Diplomatic'],
      ['villa-screen', area.bujairi, L('Next to the old town', 'بجوار البلدة القديمة'), '/properties?city=Diriyah'],
    ].map(([image, name, text, href]) => ({
      image: photo(image),
      title: name,
      text,
      link: link('See properties', 'شاهد العقارات', href),
    })),
    ...extra,
  });
const split = (uid = 'selection') =>
  section(uid, 'oe-split', {
    eyebrow: L('Exclusives', 'حصرياً'),
    title: L('Discover our finest selection', 'اكتشف أرقى اختياراتنا'),
    text: L(
      'We take on few homes and spend time in each one before we write a word. You will not find most of them anywhere else.',
      'نتولى عدداً قليلاً من المنازل، ونقضي وقتاً في كل منها قبل أن نكتب عنها كلمة. ومعظمها لن تجده في مكان آخر.',
    ),
    cta: link('See the exclusives', 'شاهد العقارات الحصرية', '/properties'),
    image: photo('split'),
    imageAlt: alt('split'),
  });
const services = () =>
  section('services', 'feature-cards', {
    title: L('What we do', 'ماذا نقدم'),
    layout: 'plain',
    columns: 'three',
    items: [
      feature(
        'home',
        L('Selling your home', 'بيع منزلك'),
        L('Photography, words and viewings, handled by one person.', 'التصوير والكتابة والمعاينات يتولاها شخص واحد.'),
      ),
      feature(
        'search',
        L('Finding a home', 'البحث عن منزل'),
        L('Tell us how you live and we will send you three homes.', 'أخبرنا كيف تعيش وسنرسل لك ثلاثة منازل.'),
      ),
      feature(
        'key',
        L('Letting and care', 'التأجير والعناية'),
        L('Tenants, rent and repairs while you are away.', 'المستأجرون والإيجار والصيانة أثناء غيابك.'),
      ),
      feature(
        'calculator',
        L('Valuation', 'التقييم'),
        L('A written figure, and the sales behind it.', 'رقم مكتوب والصفقات التي بُني عليها.'),
      ),
      feature(
        'sofa',
        L('Interiors', 'التصميم الداخلي'),
        L('Small changes that make a home easier to sell or live in.', 'تعديلات بسيطة تسهّل بيع المنزل أو العيش فيه.'),
      ),
      feature(
        'document',
        L('Contracts', 'العقود'),
        L('Clear papers, read to you line by line.', 'أوراق واضحة نقرؤها معك سطراً سطراً.'),
      ),
    ],
  });
const agentsSection = () =>
  section('agents', 'agents-grid', {
    title: L('Our agents', 'وكلاؤنا'),
    intro: L('Licensed, verified and easy to reach.', 'مرخصون وموثقون ويسهل الوصول إليهم.'),
    layout: 'round',
    people: peopleOf(team),
  });
const reviews = () =>
  section('reviews', 'review-cards', {
    title: L('Letters from clients', 'رسائل من عملائنا'),
    layout: 'cards',
    items: [
      {
        quote: L(
          'Lama told us not to buy the first house we loved. She was right about the garden wall.',
          'نصحتنا لمى بعدم شراء أول منزل أحببناه، وكانت محقة بشأن سور الحديقة.',
        ),
        name: L('Maha and Bader', 'مها وبدر'),
        role: L('Bought in Al Nakheel', 'اشتريا في النخيل'),
      },
      {
        quote: L(
          'The text about our house was so true that my mother asked for a copy.',
          'كان النص المكتوب عن منزلنا صادقاً إلى حد أن والدتي طلبت نسخة منه.',
        ),
        name: L('Turki A.', 'تركي ع.'),
        role: L('Sold in Al Malqa', 'باع في الملقا'),
      },
    ],
  });

const valuation = () =>
  section('valuation', 'form-band', {
    eyebrow: L('Selling?', 'تفكر في البيع؟'),
    title: L('Ask for a valuation', 'اطلب تقييماً'),
    form: 'valuation',
    points: [
      { text: L('Based on registered sales nearby', 'مبني على صفقات مسجلة قريبة') },
      { text: L('In writing within two working days', 'مكتوب خلال يومي عمل') },
      { text: L('Free, with no obligation', 'مجاني ودون التزام') },
    ],
  });

const common = commonPages({
  copy: {
    mortgage: 4000000,
    listings: {
      eyebrow: L('Properties', 'العقارات'),
      title: L('Every home has a story', 'لكل منزل حكاية'),
      intro: L('Our exclusives, for sale and to rent.', 'عقاراتنا الحصرية للبيع والإيجار.'),
    },
    projects: {
      eyebrow: L('Off-plan', 'على الخارطة'),
      title: L('Small projects, carefully drawn', 'مشاريع صغيرة مرسومة بعناية'),
    },
    contact: {
      eyebrow: L('Contact', 'تواصل معنا'),
      title: L('Come in for coffee', 'تفضل لفنجان قهوة'),
      intro: L('Or write to us. We read everything.', 'أو اكتب إلينا، فنحن نقرأ كل رسالة.'),
    },
    contactForm: L('Tell us about your home, or the one you want', 'أخبرنا عن منزلك أو عن المنزل الذي تريده'),
  },
  image: { listings: photo('terrace'), projects: photo('villa-timber'), contact: photo('office-garden') },
  footer,
});
const { hero, page } = common;

common.contact.sections.splice(-1, 0, valuation());

const pages = {
  home: page(
    section('hero', 'oe-hero', {
      title: L('Homes with a story to tell', 'منازل لها حكاية'),
      intro: L(
        'Exclusive houses and apartments in Riyadh, Diriyah and Jeddah.',
        'منازل وشقق حصرية في الرياض والدرعية وجدة.',
      ),
      image: photo('hero'),
      imageAlt: alt('hero'),
      search: true,
      searchTabs: true,
      searchKeyword: true,
      searchType: true,
      searchCity: true,
      searchBeds: true,
      searchBaths: false,
      searchPrice: false,
    }),
    section('featured', 'listings-grid', {
      title: L('Featured exclusives', 'عقارات حصرية مختارة'),
      source: { sort: 'featured', limit: 6 },
      layout: 'grid',
      cta: link('All homes', 'كل المنازل', '/properties'),
    }),
    split(),
    places('places', L('Neighbourhoods we write about', 'أحياء نكتب عنها'), {
      cta: link('All neighbourhoods', 'كل الأحياء', '/neighbourhoods'),
    }),
    agentsSection(),
    services(),
    section('posts', 'posts-grid', {
      title: L('From the blog', 'من المدونة'),
      show: 'four',
      cta: link('Read the blog', 'اقرأ المدونة', '/journal'),
    }),
    newsletter(),
  ),
  ...common,
  neighbourhoods: page(
    hero(
      'places-hero',
      {
        eyebrow: L('Neighbourhoods', 'الأحياء'),
        title: L('Choose the street before the house', 'اختر الشارع قبل المنزل'),
        intro: L(
          'Six places we know well, and the homes on the market in each.',
          'ستة أماكن نعرفها جيداً والمنازل المعروضة في كل منها.',
        ),
      },
      photo('riyadh-air'),
    ),
    places('places', L('Where to live', 'أين تسكن')),
    section('notes', 'about-split', {
      eyebrow: L('Local notes', 'ملاحظات محلية'),
      title: L('What the map does not show', 'ما لا تظهره الخريطة'),
      body: L(
        'We walk each neighbourhood in the morning, at school time and late in the evening. Then we note the shade, the traffic and the shops people really use.\n\nAsk any agent for the notes on a street. They are free, and they are frank.',
        'نمشي في كل حي صباحاً ووقت المدارس وفي آخر المساء، ثم ندوّن الظل والحركة والمحلات التي يستخدمها الناس فعلاً.\n\nاطلب من أي وكيل ملاحظاتنا عن الشارع، فهي مجانية وصريحة.',
      ),
      image: photo('palms-street'),
      imageSide: 'start',
      cta: link('Ask about a street', 'اسأل عن شارع', '/contact'),
    }),
    section('homes', 'listings-grid', {
      title: L('On the market now', 'معروضة الآن'),
      source: { filter: { status: 'available' }, sort: 'newest', limit: 3 },
      layout: 'grid',
      cta: link('All homes', 'كل المنازل', '/properties'),
    }),
    newsletter(),
  ),
  about: page(
    hero(
      'about-hero',
      { eyebrow: L('About', 'من نحن'), title: L('We write before we sell', 'نكتب قبل أن نبيع') },
      photo('office-garden'),
    ),
    section('story', 'about-split', {
      eyebrow: L('Our story', 'قصتنا'),
      title: L('A small office with a long memory', 'مكتب صغير بذاكرة طويلة'),
      body: L(
        'Olive Lane began as a column about houses. Readers kept asking whether the homes were for sale, so in 2008 the column became a brokerage.\n\nWe are still a small team. Each of us represents a dozen homes at most, and we say no more often than yes.',
        'بدأنا بعمود صحفي عن المنازل. كان القراء يسألون دائماً هل هي للبيع، فتحول العمود في 2008 إلى شركة وساطة.\n\nما زلنا فريقاً صغيراً. يمثل كل منا اثني عشر منزلاً على الأكثر، ونقول لا أكثر مما نقول نعم.',
      ),
      image: photo('meeting'),
      imageSide: 'end',
      points: [
        { text: L('Exclusive listings only', 'عقارات حصرية فقط') },
        { text: L('One agent from the first call to the keys', 'وكيل واحد من أول اتصال حتى المفاتيح') },
      ],
      cta: link('Meet the agents', 'تعرّف على الوكلاء', '/agents'),
    }),
    section('numbers', 'stats', {
      items: [
        stat(18, '', 'years of writing about homes', 'عاماً من الكتابة عن المنازل'),
        stat(48, '', 'homes a year, at most', 'منزلاً في السنة على الأكثر'),
        stat(94, '%', 'sold to our own readers', 'بيعت لقرائنا'),
        stat(6, '', 'neighbourhoods', 'أحياء'),
      ],
    }),
    reviews(),
    services(),
    newsletter(),
  ),
  agents: page(
    hero(
      'agents-hero',
      {
        eyebrow: L('Agents', 'الوكلاء'),
        title: L('Four people, twelve homes each', 'أربعة أشخاص، ولكل منهم اثنا عشر منزلاً'),
      },
      photo('meeting'),
    ),
    agentsSection(),
    valuation(),
    newsletter(),
  ),
  journal: page(
    hero(
      'journal-hero',
      { eyebrow: L('Blog', 'المدونة'), title: L('Notes on homes and streets', 'ملاحظات عن المنازل والشوارع') },
      photo('studio'),
    ),
    section('posts', 'posts-grid', { title: L('All articles', 'كل المقالات'), show: 'all' }),
    newsletter(),
  ),
  insight: page(
    section('article', 'post-article', {
      backLabel: L('All articles', 'كل المقالات'),
      ctaTitle: L('Thinking about a move? Ask the author.', 'تفكر في الانتقال؟ اسأل الكاتب.'),
      cta: link('Contact us', 'تواصل معنا', '/contact'),
    }),
    section('more', 'posts-grid', { title: L('More to read', 'اقرأ أيضاً'), show: 'four' }),
    newsletter(),
  ),
};

const config = siteConfig({
  id: 'olive-lane-demo',
  template: 'agent-houzez-olive-editorial',
  category: 'agent',
  brand: L('Olive Lane', 'درب الزيتون'),
  tagline: L('Exclusive homes and honest words', 'منازل حصرية وكلمات صادقة'),
  logo: logoLight,
  logoDark,
  faviconRef: favicon,
  email: 'hello@olivelane.example',
  address: L('Diplomatic Quarter, Riyadh', 'حي السفارات، الرياض'),
  seo: {
    title: L('Olive Lane | Exclusive homes in Riyadh and Jeddah', 'درب الزيتون | منازل حصرية في الرياض وجدة'),
    description: L(
      'Exclusive houses and apartments in Riyadh, Diriyah and Jeddah, with honest notes on six neighbourhoods.',
      'منازل وشقق حصرية في الرياض والدرعية وجدة، مع ملاحظات صريحة عن ستة أحياء.',
    ),
  },
  ogImage: photo('og'),
  forms: brokerForms({ enquiryTitle: L('Write to this agent', 'راسل هذا الوكيل') }),
  pages,
  fal: '1200000200',
  cr: '1010000200',
});
out.site({ config, content: { properties, projects, agents: team, insights } });
console.log(`agent-houzez-olive-editorial demo written: ${properties.length} properties, ${insights.length} articles`);
