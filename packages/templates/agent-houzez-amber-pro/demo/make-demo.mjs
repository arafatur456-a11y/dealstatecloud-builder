// agent-houzez-amber-pro demo: Lantern Realty / فانوس العقارية, a fictional brokerage. Ten listings, two projects, four agents and four articles.
// Photographs are from Unsplash (./unsplash.json, credits in ../MEDIA-CREDITS.md); this script draws the logo, favicon
// and floor plans and links the rest. Names, prices and figures are illustrative. Deterministic.
// Run: node packages/templates/agent-houzez-amber-pro/demo/make-demo.mjs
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

const INK = '#161a23';
const AMBER = '#ffb800';
const { out, photo, alt, listings, agents, project } = brokerDemo(dirname(fileURLToPath(import.meta.url)), {
  ink: INK,
  tint: AMBER,
});

// Brand mark: a lantern.
const mark = (color) =>
  `<g fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"><path d="M22 6v6M13 20l9-8 9 8M12 20h20l-3 26H15zM11 52h22"/></g><path d="M22 25c5 6 5 9 0 15-5-6-5-9 0-15z" fill="${AMBER}"/>`;
const logo = (color) =>
  svg(
    270,
    64,
    `${mark(color)}<text x="50" y="36" font-family="Arial, sans-serif" font-weight="700" font-size="25" fill="${color}">Lantern Realty</text><text x="50" y="57" font-family="Arial, sans-serif" font-size="15" fill="${color}">فانوس العقارية</text>`,
  );
const logoLight = out.save('logo-light.svg', logo(INK));
const logoDark = out.save('logo-dark.svg', logo('#ffffff'));
const favicon = out.save(
  'favicon.svg',
  svg(
    64,
    64,
    `<rect width="64" height="64" rx="10" fill="${INK}"/><g transform="translate(10 3)">${mark('#ffffff')}</g>`,
  ),
);

const riyadh = L('Riyadh', 'الرياض');
const dammam = L('Dammam', 'الدمام');
const madinah = L('Madinah', 'المدينة المنورة');
const abha = L('Abha', 'أبها');
const narjis = L('Al Narjis', 'النرجس');
const arid = L('Al Arid', 'العارض');

const team = agents([
  {
    slug: 'nasser-mutairi',
    name: L('Nasser Al Mutairi', 'ناصر المطيري'),
    role: L('Senior valuer', 'مقيّم أول'),
    region: riyadh,
    bio: L(
      'Nasser has valued more than two thousand homes in north Riyadh. He carries a laser measure and a damp meter, and uses both.\n\nHis written estimates explain every adjustment, so you can argue with them.',
      'قيّم ناصر أكثر من ألفي منزل في شمال الرياض، ويحمل معه مقياس ليزر وجهاز كشف رطوبة ويستخدمهما.\n\nتشرح تقديراته المكتوبة كل تعديل، فيمكنك مناقشتها.',
    ),
    fal: '1200000401',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'nasser@lanternrealty.example',
    years: 20,
    closed_sar: 380000000,
    response_minutes: 30,
  },
  {
    slug: 'joud-anazi',
    name: L('Joud Al Anazi', 'جود العنزي'),
    role: L('Family homes', 'المنازل العائلية'),
    region: riyadh,
    bio: L(
      'Joud answers messages faster than anyone else in the office. She sells homes in Al Narjis and Al Arid, where she also lives.\n\nAsk her which streets flood and which corner shop opens late.',
      'جود أسرع من يرد على الرسائل في المكتب. تبيع المنازل في النرجس والعارض حيث تسكن أيضاً.\n\nاسألها أي الشوارع تتجمع فيها المياه وأي بقالة تفتح حتى وقت متأخر.',
    ),
    fal: '1200000402',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'joud@lanternrealty.example',
    years: 6,
    closed_sar: 115000000,
    response_minutes: 10,
  },
  {
    slug: 'adel-shammari',
    name: L('Adel Al Shammari', 'عادل الشمري'),
    role: L('Commercial property', 'العقار التجاري'),
    region: dammam,
    bio: L(
      'Adel lets shops, offices and stores in the Eastern Province. He checks the signage rules and the power supply before the rent.\n\nHalf of his tenants renew through him.',
      'يؤجر عادل المحلات والمكاتب والمستودعات في المنطقة الشرقية، ويتحقق من اشتراطات اللوحات والكهرباء قبل الإيجار.\n\nنصف مستأجريه يجددون عن طريقه.',
    ),
    fal: '1200000403',
    languages: L('Arabic, English, Urdu', 'العربية والإنجليزية والأردية'),
    email: 'adel@lanternrealty.example',
    years: 13,
    closed_sar: 170000000,
    response_minutes: 25,
  },
  {
    slug: 'salma-juhani',
    name: L('Salma Al Juhani', 'سلمى الجهني'),
    role: L('Madinah and Abha', 'المدينة المنورة وأبها'),
    region: madinah,
    bio: L(
      'Salma works between Madinah and the mountains of Abha. She has a soft spot for old stone houses.\n\nShe will tell you what a repair really costs before you fall in love.',
      'تعمل سلمى بين المدينة المنورة وجبال أبها، وتميل إلى البيوت الحجرية القديمة.\n\nوتخبرك بالتكلفة الفعلية للترميم قبل أن تتعلق بالمنزل.',
    ),
    fal: '1200000404',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'salma@lanternrealty.example',
    years: 9,
    closed_sar: 92000000,
    response_minutes: 20,
  },
]);

const properties = listings([
  {
    slug: 'arid-glass-gable',
    title: L('Glass gable house, Al Arid', 'منزل الواجهة الزجاجية، العارض'),
    description: L(
      'A tall glazed gable fills the living room with morning light. The carport fits two cars side by side.\n\nFive bedrooms, underfloor heating for winter and a garden on two sides.',
      'واجهة زجاجية عالية تملأ الصالة بضوء الصباح، ومظلة تتسع لسيارتين متجاورتين.\n\nخمس غرف نوم وتدفئة أرضية للشتاء وحديقة من جهتين.',
    ),
    price_sar: 3850000,
    type: 'villa',
    city: riyadh,
    district: arid,
    bedrooms: 5,
    bathrooms: 5,
    garage: 2,
    area_sqm: 410,
    land_area_sqm: 450,
    features: ['garden', 'smart_home', 'maid_room', 'central_ac'],
    geo: { lat: 24.8841, lng: 46.6151 },
    gallery: ['villa-gable', 'living-ring', 'kitchen-stone', 'bedroom-oak'],
    plan: 'villa',
    agent: 'joud-anazi',
  },
  {
    slug: 'narjis-fin-villa',
    title: L('Villa with vertical fins, Al Narjis', 'فيلا الشرائح العمودية، النرجس'),
    description: L(
      'Metal fins keep the western sun off the bedrooms and glow at sunset. The pool runs along the majlis.\n\nSix bedrooms and a basement cinema. Finished in 2025.',
      'تحجب الشرائح المعدنية شمس الغرب عن غرف النوم وتتوهج وقت الغروب، ويمتد المسبح بمحاذاة المجلس.\n\nست غرف نوم وقاعة سينما في القبو. اكتملت في 2025.',
    ),
    price_sar: 6750000,
    type: 'villa',
    city: riyadh,
    district: narjis,
    bedrooms: 6,
    bathrooms: 7,
    garage: 3,
    area_sqm: 620,
    land_area_sqm: 560,
    features: ['pool', 'majlis', 'elevator', 'smart_home', 'driver_room'],
    geo: { lat: 24.8731, lng: 46.6689 },
    gallery: ['villa-fins', 'kitchen-dark', 'dining-round', 'bedroom-gold'],
    plan: 'villa',
    agent: 'nasser-mutairi',
  },
  {
    slug: 'abha-garden-path',
    title: L('Garden path house, Abha', 'منزل ممر الحديقة، أبها'),
    description: L(
      'A white house at the end of a lit garden path, two thousand metres above the sea. You will need a jacket in July.\n\nFour bedrooms, a fireplace and mist most mornings.',
      'منزل أبيض في نهاية ممر حديقة مضاء، على ارتفاع ألفي متر عن سطح البحر. ستحتاج إلى معطف في يوليو.\n\nأربع غرف نوم ومدفأة وضباب في معظم الصباحات.',
    ),
    price_sar: 2100000,
    type: 'villa',
    city: abha,
    district: L('Al Manhal', 'المنهل'),
    bedrooms: 4,
    bathrooms: 4,
    garage: 2,
    area_sqm: 330,
    land_area_sqm: 700,
    features: ['garden', 'balcony', 'parking', 'kitchen'],
    geo: { lat: 18.2291, lng: 42.5053 },
    gallery: ['villa-garden', 'dining-round', 'kitchen-dark', 'bedroom-oak'],
    plan: 'townhouse',
    agent: 'salma-juhani',
  },
  {
    slug: 'dammam-balcony-villa',
    title: L('Planted balcony villa, Dammam', 'فيلا الشرفة المزروعة، الدمام'),
    description: L(
      'A white corner villa with greenery along the first floor. The yellow car is not included.\n\nFive bedrooms, close to the coast road and two schools.',
      'فيلا بيضاء على زاوية تزين الخضرة دورها الأول. السيارة الصفراء ليست ضمن السعر.\n\nخمس غرف نوم قرب طريق الساحل ومدرستين.',
    ),
    price_sar: 2950000,
    type: 'villa',
    city: dammam,
    district: L('Ash Shati', 'الشاطئ'),
    bedrooms: 5,
    bathrooms: 5,
    garage: 2,
    area_sqm: 385,
    land_area_sqm: 400,
    features: ['balcony', 'garden', 'maid_room', 'majlis'],
    geo: { lat: 26.4691, lng: 50.1163 },
    gallery: ['villa-balcony', 'living-ring', 'kitchen-stone', 'bedroom-gold'],
    plan: 'villa',
    agent: 'adel-shammari',
  },
  {
    slug: 'madinah-white-block',
    title: L('Three-bedroom apartment, Madinah', 'شقة بثلاث غرف نوم، المدينة المنورة'),
    description: L(
      'A quiet fifth-floor apartment, fifteen minutes by car from the Prophet’s Mosque.\n\nTwo balconies, a new lift and a small prayer room in the building.',
      'شقة هادئة في الدور الخامس، على بعد خمس عشرة دقيقة بالسيارة من المسجد النبوي.\n\nشرفتان ومصعد جديد ومصلى صغير في المبنى.',
    ),
    price_sar: 890000,
    type: 'apartment',
    city: madinah,
    district: L('Al Azhari', 'الأزهري'),
    bedrooms: 3,
    bathrooms: 3,
    garage: 1,
    area_sqm: 158,
    features: ['balcony', 'elevator', 'parking', 'central_ac'],
    geo: { lat: 24.4281, lng: 39.6452 },
    gallery: ['block-white', 'dining-round', 'bedroom-oak'],
    plan: '3br',
    agent: 'salma-juhani',
  },
  {
    slug: 'timber-gable-farmhouse',
    title: L('Timber gable house, Abha', 'منزل الواجهة الخشبية، أبها'),
    description: L(
      'Stone below, timber above, and a porch wide enough for the whole family. The land runs down to a stream.\n\nThree bedrooms and an outbuilding that could be a guesthouse.',
      'حجر في الأسفل وخشب في الأعلى وشرفة تتسع للعائلة كلها، وتنحدر الأرض حتى جدول ماء.\n\nثلاث غرف نوم ومبنى ملحق يصلح بيتاً للضيوف.',
    ),
    price_sar: 1650000,
    type: 'farm',
    status: 'reserved',
    city: abha,
    district: L('As Souda', 'السودة'),
    bedrooms: 3,
    bathrooms: 2,
    garage: 2,
    area_sqm: 210,
    land_area_sqm: 3200,
    features: ['garden', 'annex', 'parking'],
    geo: { lat: 18.2689, lng: 42.3662 },
    gallery: ['house-gable', 'kitchen-dark', 'bedroom-oak'],
    plan: '3br',
    agent: 'salma-juhani',
  },
  {
    slug: 'brick-panel-rental',
    title: L('City apartment to rent, Al Malqa', 'شقة للإيجار، الملقا'),
    description: L(
      'Two bedrooms in a new brick-panelled building, a short walk from cafés and a park.\n\nYearly lease through Ejar. The rent includes parking and water.',
      'غرفتا نوم في مبنى جديد بألواح من الطوب، على مسافة قصيرة من المقاهي وحديقة.\n\nعقد سنوي عبر منصة إيجار، ويشمل الإيجار الموقف والمياه.',
    ),
    purpose: 'rent',
    price_sar: 78000,
    type: 'apartment',
    city: riyadh,
    district: L('Al Malqa', 'الملقا'),
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 122,
    features: ['elevator', 'security', 'parking', 'kitchen'],
    geo: { lat: 24.8069, lng: 46.6109 },
    gallery: ['block-brick', 'living-ring', 'bedroom-gold'],
    plan: '2br',
    agent: 'joud-anazi',
  },
  {
    slug: 'dammam-private-office',
    title: L('Private office suite, Dammam', 'مكتب خاص، الدمام'),
    description: L(
      'A furnished office behind timber slats, with a reception desk and a meeting room for eight.\n\nFibre internet and two parking spaces are in the rent.',
      'مكتب مفروش خلف شرائح خشبية، فيه استقبال وغرفة اجتماعات لثمانية أشخاص.\n\nيشمل الإيجار الإنترنت وموقفين.',
    ),
    purpose: 'rent',
    price_sar: 92000,
    type: 'office',
    city: dammam,
    district: L('Al Muraikabat', 'المريكبات'),
    bedrooms: 0,
    bathrooms: 2,
    garage: 2,
    area_sqm: 115,
    features: ['furnished', 'elevator', 'security', 'parking'],
    geo: { lat: 26.4221, lng: 50.1021 },
    gallery: ['office'],
    agent: 'adel-shammari',
    featured: false,
  },
  {
    slug: 'khaleej-road-shop',
    title: L('Shop unit on the Gulf Road, Dammam', 'محل على طريق الخليج، الدمام'),
    description: L(
      'An empty unit with timber counters left by a bakery. Water and extraction are already in place.\n\nGood for a café. The municipality file is ready to transfer.',
      'محل فارغ بطاولات خشبية تركها مخبز سابق، والمياه والتهوية جاهزة.\n\nمناسب لمقهى، وملف البلدية جاهز للنقل.',
    ),
    purpose: 'rent',
    price_sar: 110000,
    type: 'shop',
    city: dammam,
    district: L('Ash Shati', 'الشاطئ'),
    bedrooms: 0,
    bathrooms: 1,
    area_sqm: 88,
    features: ['kitchen', 'parking', 'central_ac'],
    geo: { lat: 26.4672, lng: 50.1201 },
    gallery: ['shop'],
    agent: 'adel-shammari',
    featured: false,
  },
  {
    slug: 'pond-pavilion',
    title: L('Pavilion by the pond, Al Arid', 'منزل البركة، العارض'),
    description: L(
      'One long glass room beside a reflecting pond, with the bedrooms in a wing behind. Sold in October, five days after listing.\n\nFour bedrooms and a separate majlis.',
      'قاعة زجاجية طويلة بجوار بركة عاكسة، وغرف النوم في جناح خلفها. بيع في أكتوبر بعد خمسة أيام من عرضه.\n\nأربع غرف نوم ومجلس مستقل.',
    ),
    price_sar: 5400000,
    type: 'villa',
    status: 'sold',
    city: riyadh,
    district: arid,
    bedrooms: 4,
    bathrooms: 5,
    garage: 2,
    area_sqm: 470,
    land_area_sqm: 900,
    features: ['garden', 'majlis', 'smart_home', 'security'],
    geo: { lat: 24.8902, lng: 46.6098 },
    gallery: ['house-pond', 'house-dusk', 'dining-round', 'bedroom-gold'],
    plan: '3br',
    agent: 'nasser-mutairi',
    featured: false,
  },
]);

const projects = [
  project({
    slug: 'arid-lights',
    name: L('Arid Lights', 'أضواء العارض'),
    summary: L(
      'Townhouses and villas with tall windows in north Riyadh.',
      'تاون هاوس وفلل بنوافذ عالية في شمال الرياض.',
    ),
    description: L(
      'Eight short streets that end at a park. Every home has a double-height living room and a covered place for two cars.\n\nThe first row is finished and open for visits.',
      'ثمانية شوارع قصيرة تنتهي عند حديقة. لكل منزل صالة بارتفاع مزدوج وموقف مظلل لسيارتين.\n\nاكتمل الصف الأول وهو مفتوح للزيارة.',
    ),
    status: 'under-construction',
    city: riyadh,
    district: arid,
    geo: { lat: 24.8867, lng: 46.6124 },
    handover: '2027-Q1',
    cover: 'house-dusk',
    gallery: ['villa-gable', 'kitchen-stone', 'living-ring', 'bedroom-oak'],
    types: ['townhouse', 'villa'],
    units: { floors: 7, sqm: 8700, seed: 31 },
    code: 'AL',
    amenities: ['parking', 'security', 'mosque'],
  }),
  project({
    slug: 'taybah-residences',
    name: L('Taybah Residences', 'مساكن طيبة'),
    summary: L(
      'White apartment buildings in Madinah, handed over and ready.',
      'مبانٍ سكنية بيضاء في المدينة المنورة، مسلّمة وجاهزة.',
    ),
    description: L(
      'Three buildings around a garden, finished this spring. Shuttles to the Prophet’s Mosque leave from the gate at prayer times.\n\nThe remaining homes can be moved into at once.',
      'ثلاثة مبانٍ حول حديقة اكتملت هذا الربيع. تنطلق حافلات إلى المسجد النبوي من البوابة في أوقات الصلاة.\n\nالوحدات المتبقية جاهزة للسكن فوراً.',
    ),
    status: 'delivered',
    city: madinah,
    district: L('Al Azhari', 'الأزهري'),
    geo: { lat: 24.4297, lng: 39.6471 },
    handover: '2026-Q2',
    cover: 'block-white',
    gallery: ['block-brick', 'dining-round', 'kitchen-dark', 'bedroom-gold'],
    types: ['2br', '3br'],
    units: { floors: 6, sqm: 5600, seed: 9 },
    code: 'TR',
    amenities: ['mosque', 'parking', 'security'],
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
    'how-we-value-a-home',
    '2026-12-14',
    L('Valuation', 'التقييم'),
    'sums',
    0,
    L('How we put a price on a home', 'كيف نحدد سعر المنزل'),
    L('Three sales, five adjustments and one visit.', 'ثلاث صفقات وخمسة تعديلات وزيارة واحدة.'),
    L(
      'We begin with three homes that sold nearby in the last six months. Asking prices do not count. Only registered sales do.\n\nThen we adjust. Street width, direction, age, finish and parking each move the figure up or down, and we write down by how much.\n\nLast, we visit. A home that smells of damp is worth less than its photographs. A home with a mature garden is often worth more.',
      'نبدأ بثلاثة منازل بيعت بالقرب خلال الأشهر الستة الماضية. لا نعتمد أسعار الإعلانات بل الصفقات المسجلة فقط.\n\nثم نعدّل. عرض الشارع والاتجاه والعمر والتشطيب والمواقف ترفع الرقم أو تخفضه، ونكتب مقدار كل منها.\n\nوأخيراً نزور المنزل. فالمنزل الذي تفوح منه رائحة الرطوبة يساوي أقل من صوره، وصاحب الحديقة الناضجة يساوي أكثر غالباً.',
    ),
  ),
  post(
    'ready-for-photos',
    '2026-11-26',
    L('Selling', 'البيع'),
    'dining-round',
    1,
    L('One hour to get your home ready for photos', 'ساعة واحدة لتجهيز منزلك للتصوير'),
    L(
      'Open the curtains, hide the chargers, park in the next street.',
      'افتح الستائر وأخفِ الشواحن وأوقف سيارتك في الشارع المجاور.',
    ),
    L(
      'Start with light. Open every curtain and replace the bulbs that do not match.\n\nClear the kitchen counter until only one thing is left on it. Do the same in the bathrooms. Put the shoes away.\n\nMove your cars out of the picture. Then make tea for the photographer and leave the room.',
      'ابدأ بالضوء. افتح كل الستائر واستبدل المصابيح غير المتشابهة.\n\nأخلِ سطح المطبخ حتى لا يبقى عليه إلا شيء واحد، وافعل الأمر نفسه في دورات المياه، وأبعد الأحذية.\n\nأخرج سيارتك من الصورة، ثم قدّم الشاي للمصور واترك له الغرفة.',
    ),
  ),
  post(
    'north-riyadh-prices',
    '2026-11-05',
    L('Market', 'السوق'),
    'riyadh',
    0,
    L('Reading the north Riyadh market', 'قراءة سوق شمال الرياض'),
    L('Why two villas on one street can sell a year apart.', 'لماذا تباع فيلتان في الشارع نفسه بفارق عام.'),
    L(
      'Buyers in the north are choosing finished homes over plots, and they are choosing quickly when the paperwork is clean.\n\nA home with a missing completion certificate waits. We have seen two almost identical villas sell a year apart for that reason alone.\n\nIf you plan to sell in spring, order your documents now. It costs little and it saves the season.',
      'يفضل المشترون في الشمال المنازل الجاهزة على الأراضي، ويقررون بسرعة حين تكون الأوراق مكتملة.\n\nأما المنزل الذي تنقصه شهادة إتمام البناء فينتظر. رأينا فيلتين شبه متطابقتين تباعان بفارق عام لهذا السبب وحده.\n\nإن كنت تنوي البيع في الربيع فاطلب وثائقك الآن، فتكلفتها قليلة وتنقذ الموسم.',
    ),
  ),
  post(
    'first-viewing-questions',
    '2026-10-19',
    L('Buying', 'الشراء'),
    'viewing',
    1,
    L('Six questions for a first viewing', 'ستة أسئلة في المعاينة الأولى'),
    L('What to ask before you look at the kitchen.', 'ماذا تسأل قبل أن تنظر إلى المطبخ.'),
    L(
      'Why are they selling, and since when? How old are the pipes and the air conditioning? What does the electricity cost in August?\n\nWho owns the roof? Has the plan changed since the deed was issued? And which repairs would the owner make before the transfer?\n\nWrite the answers down in front of the agent. A good one will wait, and correct you.',
      'لماذا يبيعون ومنذ متى؟ كم عمر الأنابيب والتكييف؟ كم فاتورة الكهرباء في أغسطس؟\n\nلمن يعود السطح؟ هل تغير المخطط بعد صدور الصك؟ وما الإصلاحات التي سيجريها المالك قبل الإفراغ؟\n\nاكتب الإجابات أمام الوكيل، فالوكيل الجيد ينتظر ويصحح لك.',
    ),
  ),
];

// ---------- Sections used on several pages ----------

const footer = () =>
  section('footer', 'broker-footer', {
    text: L(
      'Local experts in Riyadh, Dammam, Madinah and Abha. We value first and sell second.',
      'خبراء محليون في الرياض والدمام والمدينة المنورة وأبها. نقيّم أولاً ثم نبيع.',
    ),
    firstTitle: L('Properties', 'العقارات'),
    first: [
      { link: link('For sale', 'للبيع', '/properties?purpose=sale') },
      { link: link('To rent', 'للإيجار', '/properties?purpose=rent') },
      { link: link('Projects', 'المشاريع', '/projects') },
      { link: link('Offices and shops', 'مكاتب ومحلات', '/properties?city=Dammam') },
    ],
    secondTitle: L('Services', 'الخدمات'),
    second: [
      { link: link('Home valuation', 'تقييم المنازل', '/sell') },
      { link: link('Find an agent', 'ابحث عن وكيل', '/agents') },
      { link: link('Blog', 'المدونة', '/journal') },
      { link: link('Contact', 'تواصل معنا', '/contact') },
    ],
    showContact: true,
    newsTitle: L('Prices in your district', 'الأسعار في حيك'),
    newsText: L('A short monthly email with recent sales.', 'رسالة شهرية قصيرة بالصفقات الحديثة.'),
    form: 'newsletter',
  });
const experts = () =>
  section('experts', 'ap-experts', {
    badge: L('Trusted by 1,500+ clients', 'موثوقون لدى أكثر من 1,500 عميل'),
    title: L('Find out what your home', 'اعرف كم'),
    highlight: L('is worth today', 'يساوي منزلك اليوم'),
    text: L(
      'A valuer who works in your district visits, measures and compares. You get a figure in writing and the reasons behind it.',
      'يزورك مقيّم يعمل في حيك، فيقيس ويقارن، ثم تحصل على رقم مكتوب مع أسبابه.',
    ),
    cta: link('Request a valuation', 'اطلب تقييماً', '/sell#valuation'),
    photo: photo('expert'),
    photoAlt: alt('expert'),
    items: [
      stat(20, '+', 'years of experience', 'عاماً من الخبرة'),
      stat(100, '+', 'homes on the market', 'منزل معروض'),
      stat(15, '+', 'districts covered', 'حياً نغطيه'),
      stat(750, '+', 'valuations a year', 'تقييم في السنة'),
    ],
  });
const services = (columns = 'four') =>
  section('services', 'feature-cards', {
    title: L('Local experts for every step', 'خبراء محليون لكل خطوة'),
    layout: 'cards',
    columns,
    cta: link('Talk to an expert', 'تحدث إلى خبير', '/contact'),
    items: [
      feature(
        'home',
        L('Buy a home', 'شراء منزل'),
        L('A shortlist of homes that fit, not a long one.', 'قائمة قصيرة بمنازل مناسبة.'),
        link('See homes', 'شاهد المنازل', '/properties?purpose=sale'),
      ),
      feature(
        'money',
        L('Sell a home', 'بيع منزل'),
        L('Priced from real sales and shown properly.', 'سعر من صفقات فعلية وعرض يليق به.'),
        link('Start here', 'ابدأ هنا', '/sell'),
      ),
      feature(
        'key',
        L('Rent a home', 'استئجار منزل'),
        L('Yearly leases through Ejar, without surprises.', 'عقود سنوية عبر إيجار دون مفاجآت.'),
        link('See rentals', 'شاهد الإيجارات', '/properties?purpose=rent'),
      ),
      feature(
        'calculator',
        L('Valuation', 'التقييم'),
        L('A written figure within two working days.', 'رقم مكتوب خلال يومي عمل.'),
        link('Request one', 'اطلب تقييماً', '/sell#valuation'),
      ),
      feature(
        'store',
        L('Shops and offices', 'محلات ومكاتب'),
        L('Space for work, with the permits checked.', 'مساحات عمل مع التحقق من التراخيص.'),
        link('See spaces', 'شاهد المساحات', '/properties?type=shop'),
      ),
      feature(
        'building',
        L('New projects', 'مشاريع جديدة'),
        L('Off-plan homes from builders we have visited.', 'وحدات على الخارطة من مطورين زرنا مواقعهم.'),
        link('See projects', 'شاهد المشاريع', '/projects'),
      ),
      feature(
        'people',
        L('Property care', 'إدارة الأملاك'),
        L('Tenants, repairs and rent, looked after.', 'نعتني بالمستأجرين والصيانة والتحصيل.'),
        link('Ask us', 'اسألنا', '/contact'),
      ),
      feature(
        'document',
        L('Contracts', 'العقود'),
        L('Deeds and contracts read before you sign.', 'نراجع الصكوك والعقود قبل توقيعك.'),
        link('Ask us', 'اسألنا', '/contact'),
      ),
    ],
  });
const agentsSection = (layout = 'compact') =>
  section('agents', 'agents-grid', {
    title: L('Talk to a local agent', 'تحدث إلى وكيل محلي'),
    layout,
    ...(layout === 'compact' ? { cta: link('All agents', 'كل الوكلاء', '/agents') } : {}),
    people: peopleOf(team),
  });
const reviews = () =>
  section('reviews', 'review-cards', {
    title: L('Five stars, in their words', 'خمس نجوم بكلماتهم'),
    layout: 'slider',
    items: [
      {
        quote: L(
          'Nasser explained every line of the valuation. We sold at that figure in five days.',
          'شرح لنا ناصر كل سطر في التقييم، وبعنا بالسعر نفسه خلال خمسة أيام.',
        ),
        name: L('Mansour H.', 'منصور ح.'),
        role: L('Sold in Al Arid', 'باع في العارض'),
        rating: 5,
      },
      {
        quote: L(
          'Joud answered at eleven at night, and had the keys ready at eight the next morning.',
          'ردت جود في الحادية عشرة ليلاً، وكانت المفاتيح جاهزة في الثامنة صباحاً.',
        ),
        name: L('Rana D.', 'رنا د.'),
        role: L('Renting in Al Malqa', 'مستأجرة في الملقا'),
        rating: 5,
      },
      {
        quote: L(
          'Salma told us what the roof would cost before we made an offer. She was off by very little.',
          'أخبرتنا سلمى بتكلفة السقف قبل أن نقدم عرضاً، وكان تقديرها قريباً جداً.',
        ),
        name: L('Ibrahim Q.', 'إبراهيم ق.'),
        role: L('Bought in Abha', 'اشترى في أبها'),
        rating: 5,
      },
    ],
  });
const posts = (show, title, extra = {}) => section('posts', 'posts-grid', { title, show, ...extra });
const worth = () =>
  section('worth', 'cta-banner', {
    title: L('Know what your home is worth today', 'اعرف كم يساوي منزلك اليوم'),
    text: L('Free, in writing, and yours to keep.', 'مجاناً وكتابةً، ويبقى لك.'),
    cta: link('Get a valuation', 'احصل على تقييم', '/sell#valuation'),
    image: photo('worth'),
  });

const common = commonPages({
  copy: {
    mortgage: 2500000,
    listings: {
      eyebrow: L('Properties', 'العقارات'),
      title: L('Homes and work space', 'منازل ومساحات عمل'),
      intro: L('Filter by city, size, price or feature.', 'صفِّ النتائج حسب المدينة أو المساحة أو السعر أو المزايا.'),
    },
    projects: {
      eyebrow: L('Projects', 'المشاريع'),
      title: L('New homes we have walked through', 'منازل جديدة زرناها بأنفسنا'),
    },
    contact: {
      eyebrow: L('Contact', 'تواصل معنا'),
      title: L('Get a local answer', 'احصل على إجابة محلية'),
      intro: L(
        'Call, message or fill in the form. We reply the same day.',
        'اتصل أو راسلنا أو املأ النموذج، ونرد في اليوم نفسه.',
      ),
    },
    contactForm: L('What can we do for you?', 'ماذا يمكننا أن نقدم لك؟'),
  },
  image: { listings: photo('house-dusk'), projects: photo('house-pond'), contact: photo('office') },
  footer,
});
const { hero, page } = common;
common.listings.sections.splice(-1, 0, worth());

const pages = {
  home: page(
    section('hero', 'ap-hero', {
      title: L('Let’s find a home', 'لنبحث عن منزل'),
      highlight: L('that fits you', 'يناسبك'),
      intro: L(
        'Local experts in Riyadh, Dammam, Madinah and Abha.',
        'خبراء محليون في الرياض والدمام والمدينة المنورة وأبها.',
      ),
      image: photo('hero'),
      imageAlt: alt('hero'),
      search: true,
      searchTabs: true,
      searchKeyword: true,
      searchType: true,
      searchCity: true,
      searchBeds: false,
      searchBaths: false,
      searchPrice: false,
      categories: [
        { icon: 'villa', link: link('Villas', 'فلل', '/properties?type=villa') },
        { icon: 'building', link: link('Apartments', 'شقق', '/properties?type=apartment') },
        { icon: 'briefcase', link: link('Offices', 'مكاتب', '/properties?type=office') },
        { icon: 'store', link: link('Shops', 'محلات', '/properties?type=shop') },
        { icon: 'home', link: link('Farmhouses', 'مزارع', '/properties?type=farm') },
        { icon: 'key', link: link('Rentals', 'للإيجار', '/properties?purpose=rent') },
      ],
    }),
    section('featured', 'listings-slider', {
      title: L('Featured properties', 'عقارات مميزة'),
      source: { sort: 'featured', limit: 7 },
      cta: link('All properties', 'كل العقارات', '/properties'),
    }),
    services(),
    experts(),
    section('types', 'photo-tiles', {
      title: L('Browse by property type', 'تصفح حسب نوع العقار'),
      layout: 'carousel',
      items: [
        ['villa-fins', 'Villas', 'فلل', '/properties?type=villa'],
        ['block-brick', 'Apartments', 'شقق', '/properties?type=apartment'],
        ['house-gable', 'Farmhouses', 'مزارع', '/properties?type=farm'],
        ['office', 'Offices', 'مكاتب', '/properties?type=office'],
        ['shop', 'Shops', 'محلات', '/properties?type=shop'],
      ].map(([image, en, ar, href]) => ({
        image: photo(image),
        title: L(en, ar),
        link: link('See properties', 'شاهد العقارات', href),
      })),
    }),
    agentsSection(),
    reviews(),
    posts('four', L('From our blog', 'من مدونتنا'), { cta: link('All articles', 'كل المقالات', '/journal') }),
    worth(),
  ),
  ...common,
  sell: page(
    hero(
      'sell-hero',
      {
        eyebrow: L('Valuation', 'التقييم'),
        title: L('What is your home worth?', 'كم يساوي منزلك؟'),
        intro: L('Ask a valuer who works in your district.', 'اسأل مقيّماً يعمل في حيك.'),
      },
      photo('worth'),
    ),
    section('valuation', 'form-band', {
      eyebrow: L('Free and written', 'مجاني ومكتوب'),
      title: L('Request your valuation', 'اطلب تقييم منزلك'),
      intro: L('Six short fields. We call you to arrange the visit.', 'ستة حقول قصيرة، ثم نتصل بك لترتيب الزيارة.'),
      points: [
        { text: L('A visit from a valuer who works nearby', 'زيارة من مقيّم يعمل بالقرب منك') },
        { text: L('Compared with registered sales, not adverts', 'مقارنة بالصفقات المسجلة لا بالإعلانات') },
        { text: L('In writing within two working days', 'مكتوب خلال يومي عمل') },
      ],
      form: 'valuation',
    }),
    section('steps', 'feature-cards', {
      title: L('How it works', 'كيف يتم ذلك'),
      layout: 'plain',
      columns: 'three',
      items: [
        feature(
          'calendar',
          L('1. We visit', '1. نزورك'),
          L('Half an hour to measure and take notes.', 'نصف ساعة للقياس وتدوين الملاحظات.'),
        ),
        feature(
          'chart',
          L('2. We compare', '2. نقارن'),
          L('With registered sales nearby, adjusted line by line.', 'مع الصفقات المسجلة القريبة، مع تعديل كل بند.'),
        ),
        feature(
          'document',
          L('3. You decide', '3. تقرر أنت'),
          L('You keep the report, whether you sell or not.', 'يبقى التقرير لك سواء بعت أم لا.'),
        ),
      ],
    }),
    experts(),
    reviews(),
    section('questions', 'faq', {
      title: L('About valuations', 'عن التقييم'),
      items: [
        {
          question: L('Is it a certified valuation?', 'هل هو تقييم معتمد؟'),
          answer: L(
            'No. It is a market estimate to help you set a price. Banks and courts need a report from a licensed Taqeem valuer, and we can refer you to one.',
            'لا، هو تقدير للسوق يساعدك على تحديد السعر. تحتاج البنوك والمحاكم إلى تقرير من مقيّم معتمد من «تقييم»، ويمكننا إرشادك إلى أحدهم.',
          ),
        },
        {
          question: L('Do I have to sell with you?', 'هل يجب أن أبيع عن طريقكم؟'),
          answer: L(
            'No. About a third of the people we visit decide to stay.',
            'لا، فنحو ثلث من نزورهم يقررون البقاء في منازلهم.',
          ),
        },
        {
          question: L('How long is the figure good for?', 'إلى متى يبقى الرقم صالحاً؟'),
          answer: L('About three months. After that we update it for free.', 'نحو ثلاثة أشهر، وبعدها نحدّثه مجاناً.'),
        },
      ],
    }),
  ),
  agents: page(
    hero(
      'agents-hero',
      { eyebrow: L('Agents', 'الوكلاء'), title: L('Find your local expert', 'اعثر على خبيرك المحلي') },
      photo('handover'),
    ),
    agentsSection('portrait'),
    experts(),
    reviews(),
  ),
  about: page(
    hero(
      'about-hero',
      { eyebrow: L('About', 'من نحن'), title: L('We know the street before the price', 'نعرف الشارع قبل السعر') },
      photo('riyadh'),
    ),
    section('story', 'about-split', {
      eyebrow: L('Our story', 'قصتنا'),
      title: L('Valuers who learned to sell', 'مقيّمون تعلموا البيع'),
      body: L(
        'Our founders spent ten years valuing homes for banks. Owners kept asking them to handle the sale as well, so in 2016 they did.\n\nValuation is still where we begin. It keeps the price honest and the viewings short.',
        'أمضى مؤسسونا عشر سنوات في تقييم المنازل للبنوك، وكان الملاك يطلبون منهم إتمام البيع أيضاً، ففعلوا في 2016.\n\nوما زلنا نبدأ بالتقييم، فهو يبقي السعر صادقاً والمعاينات قصيرة.',
      ),
      image: photo('viewing'),
      imageSide: 'end',
      points: [
        { text: L('Agents who live in the districts they serve', 'وكلاء يسكنون الأحياء التي يخدمونها') },
        { text: L('Every price explained in writing', 'كل سعر مشروح كتابةً') },
      ],
      cta: link('Meet the agents', 'تعرّف على الوكلاء', '/agents'),
    }),
    experts(),
    services(),
    worth(),
  ),
  journal: page(
    hero(
      'journal-hero',
      { eyebrow: L('Blog', 'المدونة'), title: L('Advice from the field', 'نصائح من الميدان') },
      photo('kitchen-stone'),
    ),
    posts('all', L('All articles', 'كل المقالات')),
    worth(),
  ),
  insight: page(
    section('article', 'post-article', {
      backLabel: L('All articles', 'كل المقالات'),
      ctaTitle: L('Want a figure for your own home?', 'تريد رقماً لمنزلك؟'),
      cta: link('Request a valuation', 'اطلب تقييماً', '/sell#valuation'),
    }),
    posts('three', L('More articles', 'مقالات أخرى')),
  ),
};

const config = siteConfig({
  id: 'lantern-realty-demo',
  template: 'agent-houzez-amber-pro',
  category: 'agent',
  brand: L('Lantern Realty', 'فانوس العقارية'),
  tagline: L('Local experts and home valuation', 'خبراء محليون وتقييم للمنازل'),
  logo: logoLight,
  logoDark,
  faviconRef: favicon,
  email: 'hello@lanternrealty.example',
  address: L('Anas Ibn Malik Road, Al Narjis, Riyadh', 'طريق أنس بن مالك، النرجس، الرياض'),
  seo: {
    title: L('Lantern Realty | Homes and valuations in KSA', 'فانوس العقارية | منازل وتقييم في السعودية'),
    description: L(
      'Homes, shops and offices for sale and rent, with free written valuations from local experts.',
      'منازل ومحلات ومكاتب للبيع والإيجار، مع تقييم مكتوب مجاني من خبراء محليين.',
    ),
  },
  ogImage: photo('og'),
  forms: brokerForms({ enquiryTitle: L('Message this agent', 'راسل هذا الوكيل') }),
  pages,
  fal: '1200000400',
  cr: '1010000400',
});
out.site({ config, content: { properties, projects, agents: team, insights } });
console.log(`agent-houzez-amber-pro demo written: ${properties.length} properties, ${insights.length} articles`);
