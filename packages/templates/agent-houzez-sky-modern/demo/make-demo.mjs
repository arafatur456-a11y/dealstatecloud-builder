// agent-houzez-sky-modern demo: Marsa Homes / منازل المرسى, a fictional brokerage. Ten listings, two projects, four agents.
// Photographs are from Unsplash (./unsplash.json, credits in ../MEDIA-CREDITS.md); this script draws the logo, favicon
// and floor plans and links the rest. Names, prices and figures are illustrative. Deterministic.
// Run: node packages/templates/agent-houzez-sky-modern/demo/make-demo.mjs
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

const NAVY = '#0a192f';
const CYAN = '#00a4e4';
const { out, photo, alt, listings, agents, project } = brokerDemo(dirname(fileURLToPath(import.meta.url)), {
  ink: NAVY,
  tint: CYAN,
});

// Brand mark: a sun over two waves.
const mark = (color) =>
  `<circle cx="28" cy="22" r="11" fill="${CYAN}"/><g fill="none" stroke="${color}" stroke-width="4" stroke-linecap="round"><path d="M6 40q5.5-6 11 0t11 0 11 0 11 0"/><path d="M12 50q4-5 8 0t8 0 8 0 8 0"/></g>`;
const logo = (color) =>
  svg(
    270,
    64,
    `${mark(color)}<text x="64" y="36" font-family="Arial, sans-serif" font-weight="700" font-size="25" fill="${color}">Marsa Homes</text><text x="64" y="57" font-family="Arial, sans-serif" font-size="15" fill="${color}">منازل المرسى</text>`,
  );
const logoLight = out.save('logo-light.svg', logo(NAVY));
const logoDark = out.save('logo-dark.svg', logo('#ffffff'));
const favicon = out.save(
  'favicon.svg',
  svg(
    64,
    64,
    `<rect width="64" height="64" rx="18" fill="${NAVY}"/><g transform="translate(6 3) scale(.93)">${mark('#ffffff')}</g>`,
  ),
);

const jeddah = L('Jeddah', 'جدة');
const khobar = L('Al Khobar', 'الخبر');
const yanbu = L('Yanbu', 'ينبع');
const umluj = L('Umluj', 'أملج');
const obhur = L('Obhur Al Shamaliyah', 'أبحر الشمالية');
const corniche = L('Corniche', 'الكورنيش');

const team = agents([
  {
    slug: 'majed-saedi',
    name: L('Majed Al Saedi', 'ماجد الصاعدي'),
    role: L('Managing partner', 'الشريك المدير'),
    region: jeddah,
    bio: L(
      'Majed has sailed and sold along the Obhur creek for fourteen years. He knows which jetties are private and which plots flood.\n\nHe leads the villa team and still does two viewings a day.',
      'يبحر ماجد ويبيع على خليج أبحر منذ أربعة عشر عاماً، ويعرف أي المراسي خاص وأي الأراضي تصلها المياه.\n\nيقود فريق الفلل وما زال يجري معاينتين كل يوم.',
    ),
    fal: '1200000301',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'majed@marsahomes.example',
    years: 14,
    closed_sar: 510000000,
    response_minutes: 20,
  },
  {
    slug: 'amal-bakri',
    name: L('Amal Bakri', 'أمل بكري'),
    role: L('Waterfront apartments', 'الشقق البحرية'),
    region: jeddah,
    bio: L(
      'Amal covers the towers on the Jeddah corniche. She compares service charges as closely as she compares views.\n\nOwners trust her with the keys, and buyers with the truth about lift queues.',
      'تغطي أمل أبراج كورنيش جدة، وتقارن رسوم الخدمات بالدقة نفسها التي تقارن بها الإطلالات.\n\nيأتمنها الملاك على المفاتيح، ويثق المشترون بصراحتها.',
    ),
    fal: '1200000302',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'amal@marsahomes.example',
    years: 9,
    closed_sar: 240000000,
    response_minutes: 15,
  },
  {
    slug: 'khalid-dosari',
    name: L('Khalid Al Dosari', 'خالد الدوسري'),
    role: L('Eastern Province', 'المنطقة الشرقية'),
    region: khobar,
    bio: L(
      'Khalid moves families to and from Al Khobar, many of them on company contracts.\n\nHe plans viewings around school hours and keeps a list of homes near each campus.',
      'ينقل خالد العائلات من الخبر وإليها، وكثير منهم بعقود شركات.\n\nيرتب المعاينات حول أوقات المدارس، ويحتفظ بقائمة للمنازل القريبة من كل مدرسة.',
    ),
    fal: '1200000303',
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    email: 'khalid@marsahomes.example',
    years: 11,
    closed_sar: 195000000,
    response_minutes: 25,
  },
  {
    slug: 'dina-hashem',
    name: L('Dina Hashem', 'دينا هاشم'),
    role: L('Holiday homes and rentals', 'منازل العطلات والإيجار'),
    region: umluj,
    bio: L(
      'Dina looks after beach houses in Umluj and Yanbu, from the first photo to the changeover on Thursday.\n\nShe tells owners what a season can really earn.',
      'تعتني دينا بالمنازل الشاطئية في أملج وينبع، من أول صورة حتى تبديل الضيوف يوم الخميس.\n\nوتخبر الملاك بما يمكن أن يدره الموسم فعلاً.',
    ),
    fal: '1200000304',
    languages: L('Arabic, English, Spanish', 'العربية والإنجليزية والإسبانية'),
    email: 'dina@marsahomes.example',
    years: 6,
    closed_sar: 88000000,
    response_minutes: 20,
  },
]);

const properties = listings([
  {
    slug: 'obhur-cube-villa',
    title: L('White cube villa in Obhur', 'فيلا المكعب الأبيض في أبحر'),
    description: L(
      'A crisp white villa on a raised plot, two streets from the creek. The planted wall hides the pool from the road.\n\nFive bedrooms, a sea-facing roof terrace and parking for a boat trailer.',
      'فيلا بيضاء بخطوط واضحة على أرض مرتفعة، على بعد شارعين من الخليج. يحجب السور المزروع المسبح عن الشارع.\n\nخمس غرف نوم وسطح يواجه البحر وموقف لمقطورة قارب.',
    ),
    price_sar: 7400000,
    type: 'villa',
    city: jeddah,
    district: obhur,
    bedrooms: 5,
    bathrooms: 6,
    garage: 3,
    area_sqm: 520,
    land_area_sqm: 600,
    features: ['pool', 'roof', 'sea_view', 'maid_room', 'smart_home'],
    geo: { lat: 21.7588, lng: 39.1012 },
    gallery: ['villa-white', 'pool-pergola', 'kitchen-yellow', 'bedroom-navy'],
    plan: 'villa',
    agent: 'majed-saedi',
  },
  {
    slug: 'half-moon-sand-villa',
    title: L('Sand villa by Half Moon Bay', 'فيلا رملية قرب شاطئ نصف القمر'),
    description: L(
      'Built in the colour of the beach, with palms on three sides and a shaded court for the afternoon.\n\nFour bedrooms and an annex for guests. The bay is an eight-minute drive.',
      'بُنيت بلون الشاطئ، يحيط بها النخيل من ثلاث جهات وفيها فناء مظلل للعصر.\n\nأربع غرف نوم وملحق للضيوف، والشاطئ على بعد ثماني دقائق بالسيارة.',
    ),
    price_sar: 5200000,
    type: 'villa',
    city: khobar,
    district: L('Al Aziziyah', 'العزيزية'),
    bedrooms: 4,
    bathrooms: 5,
    garage: 2,
    area_sqm: 440,
    land_area_sqm: 750,
    features: ['garden', 'annex', 'majlis', 'central_ac', 'parking'],
    geo: { lat: 26.1932, lng: 50.2018 },
    gallery: ['villa-sand', 'about', 'kitchen-blue', 'bedroom-sand'],
    plan: 'villa',
    agent: 'khalid-dosari',
  },
  {
    slug: 'umluj-round-house',
    title: L('The Round House in Umluj', 'المنزل الدائري في أملج'),
    description: L(
      'A curved white house on a lawn, close to the island boats. Every bedroom opens to the garden.\n\nThree bedrooms, sold furnished, with a record of summer lets.',
      'منزل أبيض منحنٍ على مسطح أخضر، قريب من قوارب الجزر. تنفتح كل غرفة نوم على الحديقة.\n\nثلاث غرف نوم، يباع مفروشاً مع سجل لتأجيره في الصيف.',
    ),
    price_sar: 3300000,
    type: 'chalet',
    city: umluj,
    district: L('Al Shati', 'الشاطئ'),
    bedrooms: 3,
    bathrooms: 3,
    garage: 2,
    area_sqm: 240,
    land_area_sqm: 700,
    features: ['garden', 'furnished', 'sea_view', 'parking'],
    geo: { lat: 25.0389, lng: 37.2652 },
    gallery: ['villa-curve', 'pool-sea', 'studio-sea', 'bedroom-sand'],
    plan: '3br',
    agent: 'dina-hashem',
  },
  {
    slug: 'creek-deck-villa',
    title: L('Villa with a deck over the creek', 'فيلا بمنصة فوق الخليج'),
    description: L(
      'The pool deck stands straight above the water, with steps down to a private jetty.\n\nSix bedrooms over three floors, a lift and a kitchen on the terrace.',
      'منصة المسبح فوق الماء مباشرة، ودرج ينزل إلى مرسى خاص.\n\nست غرف نوم على ثلاثة أدوار ومصعد ومطبخ على الشرفة.',
    ),
    price_sar: 13800000,
    type: 'villa',
    city: jeddah,
    district: obhur,
    bedrooms: 6,
    bathrooms: 8,
    garage: 4,
    area_sqm: 780,
    land_area_sqm: 900,
    features: ['pool', 'sea_view', 'elevator', 'smart_home', 'driver_room', 'security'],
    geo: { lat: 21.7661, lng: 39.0921 },
    gallery: ['pool-sea', 'about', 'kitchen-blue', 'bedroom-navy'],
    plan: 'villa',
    agent: 'majed-saedi',
  },
  {
    slug: 'corniche-steps-apartment',
    title: L('Stepped apartment on the corniche', 'شقة متدرجة على الكورنيش'),
    description: L(
      'Each floor steps back, so this fourth-floor home has a terrace open to the sky.\n\nThree bedrooms, two parking spaces and a pool shared by twenty homes.',
      'يتراجع كل دور عن الذي تحته، فتحظى هذه الشقة في الدور الرابع بشرفة مفتوحة على السماء.\n\nثلاث غرف نوم وموقفان ومسبح مشترك لعشرين شقة.',
    ),
    price_sar: 2750000,
    type: 'apartment',
    city: jeddah,
    district: L('Ash Shati', 'الشاطئ'),
    bedrooms: 3,
    bathrooms: 4,
    garage: 2,
    area_sqm: 205,
    features: ['balcony', 'pool', 'elevator', 'security'],
    geo: { lat: 21.6022, lng: 39.1088 },
    gallery: ['block-steps', 'kitchen-yellow', 'bedroom-navy'],
    plan: '3br',
    agent: 'amal-bakri',
  },
  {
    slug: 'khobar-corner-apartment',
    title: L('Corner apartment near the Khobar corniche', 'شقة زاوية قرب كورنيش الخبر'),
    description: L(
      'Windows on two streets and a breeze from the Gulf. The kitchen is new and pale blue.\n\nTwo bedrooms on the third floor of a building with a doorman.',
      'نوافذ على شارعين ونسيم من الخليج، ومطبخ جديد بلون أزرق فاتح.\n\nغرفتا نوم في الدور الثالث من مبنى فيه حارس.',
    ),
    price_sar: 1150000,
    type: 'apartment',
    city: khobar,
    district: corniche,
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 138,
    features: ['elevator', 'security', 'kitchen', 'parking'],
    geo: { lat: 26.2931, lng: 50.2199 },
    gallery: ['block-cream', 'kitchen-blue', 'bedroom-sand'],
    plan: '2br',
    agent: 'khalid-dosari',
  },
  {
    slug: 'arch-terrace-penthouse',
    title: L('Penthouse with stone arches', 'بنتهاوس بأقواس حجرية'),
    description: L(
      'The top floor of a stone building on the seafront, with a terrace on every side.\n\nFour bedrooms and a dining room for fourteen. The stone was cut in Yanbu.',
      'الدور الأخير من مبنى حجري على الواجهة البحرية، بشرفة في كل جهة.\n\nأربع غرف نوم وغرفة طعام لأربعة عشر شخصاً. قُطع الحجر في ينبع.',
    ),
    price_sar: 4900000,
    type: 'penthouse',
    status: 'reserved',
    city: yanbu,
    district: L('Royal Commission Seafront', 'واجهة الهيئة الملكية'),
    bedrooms: 4,
    bathrooms: 5,
    garage: 2,
    area_sqm: 360,
    features: ['sea_view', 'roof', 'elevator', 'maid_room'],
    geo: { lat: 23.9932, lng: 38.2067 },
    gallery: ['block-marina', 'pool-pergola', 'kitchen-yellow', 'bedroom-navy'],
    plan: '3br',
    agent: 'dina-hashem',
  },
  {
    slug: 'terraces-tower-rental',
    title: L('Sea-breeze rental in the Terraces tower', 'شقة للإيجار بنسيم البحر في برج الشرفات'),
    description: L(
      'A bright two-bedroom apartment on the ninth floor. The staggered terraces keep it private.\n\nYearly contract, with the gym, pool and one parking space included.',
      'شقة مضيئة بغرفتي نوم في الدور التاسع، تحفظ الشرفات المتعرجة خصوصيتها.\n\nعقد سنوي يشمل النادي والمسبح وموقف سيارة.',
    ),
    purpose: 'rent',
    price_sar: 96000,
    type: 'apartment',
    city: jeddah,
    district: L('Ash Shati', 'الشاطئ'),
    bedrooms: 2,
    bathrooms: 2,
    garage: 1,
    area_sqm: 132,
    features: ['balcony', 'gym', 'pool', 'elevator'],
    geo: { lat: 21.6041, lng: 39.1102 },
    gallery: ['block-terraces', 'studio-sea', 'bedroom-sand'],
    plan: '2br',
    agent: 'amal-bakri',
  },
  {
    slug: 'seaside-studio',
    title: L('Seaside studio in Yanbu', 'استوديو بحري في ينبع'),
    description: L(
      'One room, a glazed balcony and the sound of the water. Small, tidy and furnished.\n\nSuits a diver or an engineer on a site contract. Let by the year.',
      'غرفة واحدة وشرفة زجاجية وصوت الماء. صغير ومرتب ومفروش.\n\nيناسب محبي الغوص أو مهندساً بعقد عمل في المدينة. التأجير سنوي.',
    ),
    purpose: 'rent',
    price_sar: 38000,
    type: 'apartment',
    city: yanbu,
    district: corniche,
    bedrooms: 1,
    bathrooms: 1,
    area_sqm: 54,
    features: ['furnished', 'sea_view', 'balcony'],
    geo: { lat: 24.0861, lng: 38.0521 },
    gallery: ['studio-sea', 'beach-road'],
    plan: '1br',
    agent: 'dina-hashem',
    featured: false,
  },
  {
    slug: 'infinity-pool-villa-rental',
    title: L('Infinity-pool villa to rent', 'فيلا بمسبح لا متناهٍ للإيجار'),
    description: L(
      'A furnished villa on the quiet side of the creek, with a pergola beside the pool.\n\nFour bedrooms. The rent covers the gardener and the pool.',
      'فيلا مفروشة على الجهة الهادئة من الخليج، بعريشة بجوار المسبح.\n\nأربع غرف نوم، ويشمل الإيجار العناية بالحديقة والمسبح.',
    ),
    purpose: 'rent',
    price_sar: 420000,
    type: 'villa',
    city: jeddah,
    district: obhur,
    bedrooms: 4,
    bathrooms: 5,
    garage: 2,
    area_sqm: 410,
    land_area_sqm: 560,
    features: ['pool', 'furnished', 'garden', 'sea_view'],
    geo: { lat: 21.7631, lng: 39.0966 },
    gallery: ['pool-pergola', 'kitchen-yellow', 'bedroom-navy'],
    plan: 'townhouse',
    agent: 'majed-saedi',
    featured: false,
  },
]);

const projects = [
  project({
    slug: 'creek-terraces',
    name: L('Creek Terraces', 'شرفات الخليج'),
    summary: L('White apartments with staggered terraces above Obhur creek.', 'شقق بيضاء بشرفات متعرجة فوق خليج أبحر.'),
    description: L(
      'Every terrace is set half a step from the one above, so each home has both shade and sky.\n\nA promenade with a small marina office and a café runs along the water.',
      'تزاح كل شرفة نصف خطوة عن التي فوقها، فيحظى كل منزل بالظل والسماء معاً.\n\nيمتد على الماء ممشى فيه مكتب صغير للمرسى ومقهى.',
    ),
    status: 'under-construction',
    city: jeddah,
    district: obhur,
    geo: { lat: 21.7602, lng: 39.0978 },
    handover: '2027-Q4',
    cover: 'block-terraces',
    gallery: ['bay', 'pool-sea', 'kitchen-yellow', 'bedroom-navy'],
    types: ['1br', '2br', '3br'],
    units: { floors: 7, sqm: 13200, seed: 17 },
    code: 'CT',
    amenities: ['pool', 'gym', 'parking', 'security'],
  }),
  project({
    slug: 'palm-shore-villas',
    name: L('Palm Shore Villas', 'فلل شاطئ النخيل'),
    summary: L(
      'Sand-coloured villas and townhouses near Half Moon Bay.',
      'فلل وتاون هاوس بلون الرمل قرب شاطئ نصف القمر.',
    ),
    description: L(
      'Low homes among palms, with wind-shaded courts and a shared beach club.\n\nPlots were kept wide so that no villa looks into another.',
      'منازل منخفضة بين النخيل بأفنية محمية من الريح ونادٍ شاطئي مشترك.\n\nأُبقيت القطع واسعة حتى لا تطل فيلا على أخرى.',
    ),
    status: 'off-plan',
    city: khobar,
    district: L('Al Aziziyah', 'العزيزية'),
    geo: { lat: 26.1901, lng: 50.2055 },
    handover: '2028-Q3',
    cover: 'villa-sand',
    gallery: ['beach-road', 'about', 'kitchen-blue', 'bedroom-sand'],
    types: ['townhouse', 'villa'],
    units: { floors: 6, sqm: 9600, seed: 29 },
    code: 'PS',
    amenities: ['pool', 'security', 'mosque', 'parking'],
  }),
];

// ---------- Sections used on several pages ----------

const footer = () =>
  section('footer', 'broker-footer', {
    text: L(
      'Homes on the Red Sea and the Gulf, with agents who live beside them.',
      'منازل على البحر الأحمر والخليج مع وكلاء يسكنون بجوارها.',
    ),
    firstTitle: L('Homes', 'المنازل'),
    first: [
      { link: link('For sale', 'للبيع', '/properties?purpose=sale') },
      { link: link('To rent', 'للإيجار', '/properties?purpose=rent') },
      { link: link('With a sea view', 'بإطلالة بحرية', '/properties?feature=sea_view') },
      { link: link('New projects', 'مشاريع جديدة', '/projects') },
    ],
    secondTitle: L('Coast', 'الساحل'),
    second: [
      { link: link('Jeddah', 'جدة', to.city('Jeddah')) },
      { link: link('Al Khobar', 'الخبر', to.city('Al Khobar')) },
      { link: link('Yanbu', 'ينبع', to.city('Yanbu')) },
      { link: link('Umluj', 'أملج', to.city('Umluj')) },
    ],
    showContact: true,
    newsTitle: L('Coast letter', 'رسالة الساحل'),
    newsText: L('New homes by the water, twice a month.', 'منازل جديدة قرب الماء، مرتين في الشهر.'),
    form: 'newsletter',
  });
const badges = () =>
  section('trust', 'feature-cards', {
    layout: 'strip',
    columns: 'four',
    items: [
      feature(
        'shield',
        L('Licensed by REGA', 'مرخصون من الهيئة'),
        L('Every agent, every listing', 'كل وكيل وكل إعلان'),
      ),
      feature('handshake', L('No hidden fees', 'دون رسوم خفية'), L('Agreed in writing first', 'نتفق كتابةً أولاً')),
      feature(
        'award',
        L('Sixteen years by the sea', 'ستة عشر عاماً بجوار البحر'),
        L('The same team, the same coast', 'الفريق نفسه والساحل نفسه'),
      ),
      feature('headset', L('Here every day', 'معك كل يوم'), L('Until ten in the evening', 'حتى العاشرة مساءً')),
    ],
  });
const about = () =>
  section('about', 'sm-about', {
    eyebrow: L('About us', 'من نحن'),
    title: L('Local people, coast to coast', 'أهل المكان، من ساحل إلى ساحل'),
    text: L(
      'Our agents grew up beside the homes they sell. They know when the wind turns, where the current is gentle and which building fixes its lifts.',
      'نشأ وكلاؤنا بجوار المنازل التي يبيعونها، ويعرفون متى تتغير الريح وأين يهدأ التيار وأي مبنى يصلح مصاعده.',
    ),
    points: [
      { text: L('Surveyed before we list it', 'نفحص العقار قبل عرضه') },
      { text: L('Service charges shown up front', 'نوضح رسوم الخدمات من البداية') },
      { text: L('Help with moving, boats and schools', 'مساعدة في الانتقال والقوارب والمدارس') },
    ],
    cta: link('More about us', 'المزيد عنا', '/about'),
    image: photo('about'),
    imageAlt: alt('about'),
    figure: 98,
    figureSuffix: '%',
    figureLabel: L('of our clients would send a friend', 'من عملائنا يوصون بنا أصدقاءهم'),
  });
const numbers = () =>
  section('numbers', 'stats', {
    items: [
      stat(1850, '+', 'homes sold and let', 'منزل بيع وأُجّر'),
      stat(16, '', 'years on the coast', 'عاماً على الساحل'),
      stat(4, '', 'coastal cities', 'مدن ساحلية'),
      stat(24, '', 'days on average to an offer', 'يوماً في المتوسط حتى العرض'),
    ],
  });
const reviews = () =>
  section('reviews', 'review-cards', {
    eyebrow: L('Reviews', 'الآراء'),
    title: L('What our clients say', 'ماذا يقول عملاؤنا'),
    layout: 'cards',
    items: [
      {
        quote: L(
          'Majed took us to see the house at high tide and again at low. No one else thought of that.',
          'أخذنا ماجد لرؤية المنزل وقت المد ثم وقت الجزر، ولم يفكر أحد غيره في ذلك.',
        ),
        name: L('Rakan F.', 'راكان ف.'),
        role: L('Bought in Obhur', 'اشترى في أبحر'),
        rating: 5,
      },
      {
        quote: L(
          'Amal sent the service charges before I asked. That is why I bought from her.',
          'أرسلت أمل رسوم الخدمات قبل أن أسأل، ولهذا اشتريت عن طريقها.',
        ),
        name: L('Sara K.', 'سارة ك.'),
        role: L('Bought on the corniche', 'اشترت على الكورنيش'),
        rating: 5,
      },
      {
        quote: L(
          'Our beach house was let for eleven weeks last summer. Dina did all of it.',
          'أُجّر منزلنا الشاطئي أحد عشر أسبوعاً الصيف الماضي، وتولت دينا كل شيء.',
        ),
        name: L('Hatem B.', 'حاتم ب.'),
        role: L('Owner in Umluj', 'مالك في أملج'),
        rating: 4.5,
      },
    ],
  });
const features = () =>
  section('features', 'feature-cards', {
    eyebrow: L('Why Marsa Homes', 'لماذا نحن'),
    title: L('Buying by the sea is different', 'الشراء قرب البحر مختلف'),
    intro: L(
      'Salt, wind and title deeds need someone who has seen them before.',
      'الملوحة والريح والصكوك تحتاج إلى من تعامل معها من قبل.',
    ),
    layout: 'aside',
    columns: 'two',
    cta: link('Ask an agent', 'اسأل وكيلاً', '/contact'),
    items: [
      feature(
        'tools',
        L('Salt and structure check', 'فحص الملوحة والهيكل'),
        L(
          'An engineer looks at steel, glass and pumps before you sign.',
          'يفحص مهندس الحديد والزجاج والمضخات قبل توقيعك.',
        ),
      ),
      feature(
        'document',
        L('Shoreline papers', 'أوراق الواجهة البحرية'),
        L(
          'We confirm what belongs to the plot and what belongs to the beach.',
          'نتأكد مما يتبع الأرض وما يتبع الشاطئ.',
        ),
      ),
      feature(
        'chart',
        L('Honest rental figures', 'أرقام إيجار صادقة'),
        L('Real income from last season, not a forecast.', 'دخل فعلي من الموسم الماضي وليس توقعات.'),
      ),
      feature(
        'key',
        L('Care while you are away', 'عناية أثناء غيابك'),
        L('We air the house, run the taps and check the pool.', 'نهوّي المنزل ونشغّل المياه ونتفقد المسبح.'),
      ),
    ],
  });
const cta = () =>
  section('cta', 'cta-banner', {
    title: L('See three homes by the water this week', 'شاهد ثلاثة منازل قرب الماء هذا الأسبوع'),
    text: L(
      'Tell us your budget and your day. We will plan the route.',
      'أخبرنا بميزانيتك واليوم المناسب، وسنرتب الجولة.',
    ),
    cta: link('Plan my visit', 'رتّب زيارتي', '/contact#message'),
    secondaryCta: link('Browse homes', 'تصفح المنازل', '/properties'),
    image: photo('cta'),
  });
const agentsSection = () =>
  section('agents', 'agents-grid', {
    title: L('Meet the team', 'تعرّف على الفريق'),
    layout: 'portrait',
    people: peopleOf(team),
  });
const tiles = (uid, title, layout, items, extra = {}) =>
  section(uid, 'photo-tiles', {
    title,
    layout,
    items: items.map(([image, name, text, href]) => ({
      image: photo(image),
      title: name,
      text,
      link: link('See properties', 'شاهد العقارات', href),
    })),
    ...extra,
  });

const valuation = () =>
  section('valuation', 'form-band', {
    eyebrow: L('Selling or letting?', 'تبيع أو تؤجر؟'),
    title: L('What is your home worth?', 'كم يساوي منزلك؟'),
    form: 'valuation',
    points: [
      { text: L('Based on registered sales nearby', 'مبني على صفقات مسجلة قريبة') },
      { text: L('In writing within two working days', 'مكتوب خلال يومي عمل') },
      { text: L('Free, with no obligation', 'مجاني ودون التزام') },
    ],
  });

const common = commonPages({
  copy: {
    mortgage: 3000000,
    listings: {
      eyebrow: L('Properties', 'العقارات'),
      title: L('Homes along the coast', 'منازل على امتداد الساحل'),
      intro: L(
        'Villas, apartments and beach houses, from Umluj to Al Khobar.',
        'فلل وشقق ومنازل شاطئية من أملج إلى الخبر.',
      ),
    },
    projects: {
      eyebrow: L('Projects', 'المشاريع'),
      title: L('New homes by the water', 'منازل جديدة قرب الماء'),
    },
    contact: {
      eyebrow: L('Contact', 'تواصل معنا'),
      title: L('Say hello from anywhere', 'تواصل معنا من أي مكان'),
      intro: L(
        'Our offices open onto the corniche. The door is usually open too.',
        'تطل مكاتبنا على الكورنيش، وبابنا مفتوح في الغالب.',
      ),
    },
    contactForm: L('How can we help?', 'كيف نساعدك؟'),
  },
  image: { listings: photo('bay'), projects: photo('towers-bay'), contact: photo('jeddah') },
  footer,
});
const { hero, page } = common;
common.listings.sections.splice(-1, 0, cta());

common.contact.sections.splice(-1, 0, valuation());

const pages = {
  home: page(
    section('hero', 'sm-hero', {
      eyebrow: L('Homes on the Red Sea and the Gulf', 'منازل على البحر الأحمر والخليج'),
      title: L('Live where the city', 'عِش حيث تلتقي المدينة'),
      highlight: L('meets the sea', 'بالبحر'),
      intro: L(
        'Villas, apartments and beach houses, chosen by agents who live on the same coast.',
        'فلل وشقق ومنازل شاطئية يختارها وكلاء يسكنون الساحل نفسه.',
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
      searchPrice: true,
    }),
    badges(),
    section('featured', 'listings-slider', {
      eyebrow: L('Handpicked', 'مختارة بعناية'),
      title: L('Homes worth the drive', 'منازل تستحق المشوار'),
      source: { sort: 'featured', limit: 8 },
      cta: link('All homes', 'كل المنازل', '/properties'),
    }),
    about(),
    numbers(),
    reviews(),
    tiles('lifestyles', L('Pick your kind of coast', 'اختر ساحلك'), 'carousel', [
      [
        'pool-sea',
        L('On the water', 'على الماء'),
        L('Decks, jetties and creek views', 'منصات ومراسٍ وإطلالات'),
        '/properties?feature=sea_view',
      ],
      [
        'block-steps',
        L('Corniche living', 'حياة الكورنيش'),
        L('Apartments with a terrace', 'شقق بشرفات'),
        '/properties?type=apartment',
      ],
      [
        'pool-pergola',
        L('Homes with a pool', 'منازل بمسبح'),
        L('For long summers', 'لصيف طويل'),
        '/properties?feature=pool',
      ],
      [
        'villa-curve',
        L('Weekend houses', 'منازل نهاية الأسبوع'),
        L('Chalets near the islands', 'شاليهات قرب الجزر'),
        '/properties?type=chalet',
      ],
      [
        'villa-sand',
        L('Room for the family', 'مساحة للعائلة'),
        L('Villas with gardens', 'فلل بحدائق'),
        '/properties?type=villa',
      ],
    ]),
    features(),
    tiles('locations', L('Top locations', 'أبرز المواقع'), 'card', [
      ['jeddah', jeddah, L('Corniche towers and creek villas', 'أبراج الكورنيش وفلل الخليج'), to.city('Jeddah')],
      ['towers-bay', khobar, L('Gulf breeze, short commutes', 'نسيم الخليج ومشاوير قصيرة'), to.city('Al Khobar')],
      ['beach-road', yanbu, L('Diving, palms and quiet roads', 'غوص ونخيل وطرق هادئة'), to.city('Yanbu')],
      ['beach-hotel', umluj, L('Islands an hour from the door', 'جزر على بعد ساعة من بابك'), to.city('Umluj')],
    ]),
    cta(),
  ),
  ...common,
  about: page(
    hero(
      'about-hero',
      { eyebrow: L('About', 'من نحن'), title: L('Sixteen years beside the water', 'ستة عشر عاماً بجوار الماء') },
      photo('hero'),
    ),
    about(),
    numbers(),
    features(),
    reviews(),
    cta(),
  ),
  agents: page(
    hero(
      'agents-hero',
      { eyebrow: L('Agents', 'الوكلاء'), title: L('A person for every stretch of coast', 'وكيل لكل جزء من الساحل') },
      photo('jeddah'),
    ),
    agentsSection(),
    numbers(),
    valuation(),
    reviews(),
    cta(),
  ),
};

const config = siteConfig({
  id: 'marsa-homes-demo',
  template: 'agent-houzez-sky-modern',
  category: 'agent',
  brand: L('Marsa Homes', 'منازل المرسى'),
  tagline: L('Coastal homes from Jeddah to Khobar', 'منازل ساحلية من جدة إلى الخبر'),
  logo: logoLight,
  logoDark,
  faviconRef: favicon,
  email: 'hello@marsahomes.example',
  address: L('Corniche Road, Ash Shati, Jeddah', 'طريق الكورنيش، الشاطئ، جدة'),
  seo: {
    title: L('Marsa Homes | Coastal homes in Saudi Arabia', 'منازل المرسى | منازل ساحلية في السعودية'),
    description: L(
      'Villas, apartments and beach houses for sale and rent in Jeddah, Al Khobar, Yanbu and Umluj.',
      'فلل وشقق ومنازل شاطئية للبيع والإيجار في جدة والخبر وينبع وأملج.',
    ),
  },
  ogImage: photo('og'),
  forms: brokerForms({ enquiryTitle: L('Ask this agent', 'اسأل هذا الوكيل') }),
  pages,
  fal: '1200000300',
  cr: '4030000300',
});
out.site({ config, content: { properties, projects, agents: team } });
console.log(`agent-houzez-sky-modern demo written: ${properties.length} properties, ${projects.length} projects`);
