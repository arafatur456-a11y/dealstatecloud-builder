// dev-emarat-floors demo: a fictional Saudi developer (Dar Altawabiq / دار الطوابق, "house of floors") with four
// projects known by their codes (C2 and C5 in Riyadh, E4 on the Red Sea coast, EA 04 in the Asir highlands), two
// holiday-home destinations and four articles. Photographs are from Unsplash, chosen in ./unsplash.json and
// downloaded into ./media by `npm run media:unsplash -- fetch dev-emarat-floors` (credits in ../MEDIA-CREDITS.md);
// this script draws the logo, favicon and floor plans and links the rest. Arabic is the default language. Figures
// are illustrative. Deterministic.
// Run: node packages/templates/dev-emarat-floors/demo/make-demo.mjs
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  L,
  PAYMENT_PLANS,
  PLANS,
  demoWriter,
  developerForms,
  floorplan,
  link,
  rng,
  siteConfig,
  stat,
  svg,
} from '../../scripts/demo-kit.mjs';

const out = demoWriter(dirname(fileURLToPath(import.meta.url)));
const photo = (name) => `media/${name}`;

const FOREST = '#0b281f';
const IVORY = '#f5f1e8';
const GOLD = '#c8a25a';

// ---------- Brand marks: four floors, stepping back as they rise ----------

const floors = (color, x = 0, y = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="${color}"><rect x="0" y="44" width="56" height="8"/><rect x="6" y="31" width="44" height="8"/><rect x="12" y="18" width="32" height="8"/><rect x="18" y="5" width="20" height="8"/></g>`;

const logo = (color, accent) =>
  svg(
    420,
    64,
    `${floors(accent, 0, 4)}<text x="74" y="34" font-family="Georgia, serif" font-size="24" letter-spacing="4" fill="${color}">DAR ALTAWABIQ</text><text x="75" y="55" font-family="Georgia, serif" font-size="14" letter-spacing="1" fill="${accent}">دار الطوابق</text>`,
  );

const media = {
  logo: out.save('logo-light.svg', logo(FOREST, '#8a6a2a')),
  logoDark: out.save('logo-dark.svg', logo(IVORY, GOLD)),
  favicon: out.save(
    'favicon.svg',
    svg(64, 64, `<rect width="64" height="64" rx="10" fill="${FOREST}"/>${floors(GOLD, 4, 4)}`),
  ),
  exterior: photo('hero/exterior.jpg'),
  facade: photo('hero/facade.jpg'),
  interior: photo('hero/interior.jpg'),
  location: photo('location.jpg'),
  lobby: photo('lobby.jpg'),
  careers: photo('careers.jpg'),
  corporate: photo('corporate/facade.jpg'),
  drafting: photo('corporate/drafting.jpg'),
};
for (const [key, rooms] of Object.entries(PLANS)) out.save(`plans/${key}.svg`, floorplan(rooms, FOREST, GOLD));
const plan = (key) => `media/plans/${key}.svg`;

const interiors = {
  living: photo('interiors/living.jpg'),
  bedroom: photo('interiors/bedroom.jpg'),
  kitchen: photo('interiors/kitchen.jpg'),
  dining: photo('interiors/dining.jpg'),
  bath: photo('interiors/bath.jpg'),
};
const gallery = [
  photo('projects/gallery-lounge.jpg'),
  interiors.kitchen,
  photo('projects/gallery-family.jpg'),
  interiors.bedroom,
  interiors.bath,
];

// ---------- Projects: units floor by floor ----------

const city = {
  riyadh: L('Riyadh', 'الرياض'),
  umluj: L('Umluj', 'أملج'),
  alWajh: L('Al Wajh', 'الوجه'),
  abha: L('Abha', 'أبها'),
  soudah: L('Al Soudah', 'السودة'),
};

/**
 * Units for floors `from`…`to`: each floor holds `perFloor` homes of the given types in turn. Prices rise with the
 * floor; the lowest floors sell first.
 */
function floorUnits(code, { from, to, perFloor, types, seed, soldBelow = 0, reservedShare = 0.12 }) {
  const random = rng(seed);
  const units = [];
  for (let floor = from; floor <= to; floor += 1) {
    for (let i = 0; i < perFloor; i += 1) {
      const type = types[i % types.length];
      const premium = 1 + (floor - from) * type.step;
      const area = type.area + Math.round(random() * type.spread);
      const roll = random();
      units.push({
        id: `${code}-${String(floor).padStart(2, '0')}${String.fromCharCode(65 + i)}`,
        type: type.id,
        floor,
        area_sqm: area,
        price_sar: Math.round((type.price * premium * (area / type.area)) / 5000) * 5000,
        status: floor < soldBelow || roll < 0.18 ? 'sold' : roll < 0.18 + reservedShare ? 'reserved' : 'available',
        floorplan: type.plan,
      });
    }
  }
  return units;
}

const projects = [
  {
    slug: 'c2-residences',
    name: L('C2 Residences', 'مساكن C2'),
    summary: L(
      'Twenty-two floors of two- to four-bedroom homes above a garden podium in Hittin, facing the Tuwaiq escarpment.',
      'اثنان وعشرون طابقاً من المنازل بغرفتين إلى أربع غرف فوق منصة مزروعة في حطين، مطلّة على جبال طويق.',
    ),
    description: L(
      'C2 is our tallest tower in north Riyadh. Every home has a deep balcony on the shaded side and windows from floor to ceiling, so the rooms fill with light without the heat.\n\nThe podium holds a residents’ garden, a pool deck and a prayer room. Penthouses on the top three floors have private terraces with views across the escarpment.',
      'C2 أطول أبراجنا في شمال الرياض. لكل منزل شرفة عميقة على الجانب المظلل ونوافذ من الأرض إلى السقف، فتمتلئ الغرف بالضوء دون الحرارة.\n\nتضم المنصة حديقة للسكان وسطحاً للمسبح ومصلى. وفي الطوابق الثلاثة العليا شقق بنتهاوس بتراسات خاصة تطل على الجبال.',
    ),
    status: 'under-construction',
    city: city.riyadh,
    district: L('Hittin', 'حطين'),
    geo: { lat: 24.7663, lng: 46.6001 },
    handover: '2027-Q4',
    cover: photo('projects/c2.jpg'),
    gallery,
    unitTypes: [
      { id: '2br', label: L('Two-bedroom residence', 'وحدة بغرفتي نوم'), bedrooms: 2, floorplan: plan('2br') },
      { id: '3br', label: L('Three-bedroom residence', 'وحدة بثلاث غرف نوم'), bedrooms: 3, floorplan: plan('3br') },
      { id: 'penthouse', label: L('Penthouse', 'بنتهاوس'), bedrooms: 4, floorplan: plan('villa') },
    ],
    units: [
      ...floorUnits('C2', {
        from: 3,
        to: 19,
        perFloor: 2,
        seed: 21,
        soldBelow: 7,
        types: [
          { id: '2br', area: 142, spread: 14, price: 1450000, step: 0.012, plan: plan('2br') },
          { id: '3br', area: 196, spread: 18, price: 2050000, step: 0.012, plan: plan('3br') },
        ],
      }),
      ...floorUnits('C2', {
        from: 20,
        to: 22,
        perFloor: 1,
        seed: 22,
        types: [{ id: 'penthouse', area: 388, spread: 30, price: 5200000, step: 0.04, plan: plan('villa') }],
      }),
    ],
    paymentPlans: PAYMENT_PLANS,
    progress: [
      {
        date: '2026-03',
        percent: 22,
        caption: L('Basement and podium slabs', 'أسقف القبو والمنصة'),
        media: [photo('insights/cranes.jpg')],
      },
      {
        date: '2026-11',
        percent: 58,
        caption: L('Structure at floor 18', 'الهيكل عند الطابق 18'),
        media: [photo('insights/structure.jpg')],
      },
    ],
    amenities: ['pool', 'gym', 'park', 'mosque', 'security', 'parking'],
  },
  {
    slug: 'c5-tower',
    name: L('C5 Tower', 'برج C5'),
    summary: L(
      'A rounded tower of one- to three-bedroom homes in Al Malqa, wrapped in continuous balconies.',
      'برج دائري من الوحدات بغرفة إلى ثلاث غرف في الملقا، تحيط به شرفات متصلة.',
    ),
    description: L(
      'C5 turns its curved balconies to every direction, so each home gets morning light on one side and evening shade on the other.\n\nLaunching now with a 10 / 50 / 40 payment plan. The lower floors are reserved for registered buyers first.',
      'يوجّه C5 شرفاته المنحنية إلى كل الاتجاهات، فيحصل كل منزل على ضوء الصباح من جهة وظل المساء من جهة أخرى.\n\nيُطلق الآن بخطة سداد 10 / 50 / 40. والأولوية في الطوابق السفلى للمسجلين أولاً.',
    ),
    status: 'launching',
    city: city.riyadh,
    district: L('Al Malqa', 'الملقا'),
    geo: { lat: 24.8105, lng: 46.6109 },
    handover: '2028-Q2',
    cover: photo('projects/c5.jpg'),
    gallery: [interiors.living, interiors.dining, interiors.kitchen],
    unitTypes: [
      { id: '1br', label: L('One-bedroom residence', 'وحدة بغرفة نوم'), bedrooms: 1, floorplan: plan('1br') },
      { id: '2br', label: L('Two-bedroom residence', 'وحدة بغرفتي نوم'), bedrooms: 2, floorplan: plan('2br') },
      { id: '3br', label: L('Three-bedroom residence', 'وحدة بثلاث غرف نوم'), bedrooms: 3, floorplan: plan('3br') },
    ],
    units: floorUnits('C5', {
      from: 2,
      to: 16,
      perFloor: 3,
      seed: 51,
      reservedShare: 0.2,
      types: [
        { id: '1br', area: 84, spread: 8, price: 890000, step: 0.01, plan: plan('1br') },
        { id: '2br', area: 128, spread: 12, price: 1290000, step: 0.01, plan: plan('2br') },
        { id: '3br', area: 172, spread: 16, price: 1760000, step: 0.01, plan: plan('3br') },
      ],
    }),
    paymentPlans: PAYMENT_PLANS,
    amenities: ['gym', 'pool', 'concierge', 'kids', 'parking'],
  },
  {
    slug: 'e4-lagoon-villas',
    name: L('E4 Lagoon Villas', 'فلل E4 على البحيرة'),
    summary: L(
      'Holiday villas on the lagoon at Umluj, a short boat ride from white sand islands.',
      'فلل للعطلات على بحيرة أملج، على بعد رحلة قصيرة بالقارب من جزر الرمال البيضاء.',
    ),
    description: L(
      'E4 is a small community of three- and four-bedroom villas set along the water, each with a shaded terrace and a plunge pool.\n\nThe villas can be let through our holiday-home service when you are away.',
      'E4 مجتمع صغير من الفلل بثلاث وأربع غرف نوم على امتداد الماء، لكل منها تراس مظلل ومسبح صغير.\n\nيمكن تأجير الفلل عبر خدمة بيوت العطلات لدينا في غيابك.',
    ),
    status: 'off-plan',
    city: city.umluj,
    district: L('Lagoon front', 'واجهة البحيرة'),
    geo: { lat: 25.05, lng: 37.27 },
    handover: '2029-Q1',
    cover: photo('projects/e4.jpg'),
    gallery: [photo('destinations/coast.jpg'), photo('destinations/coast-bay.jpg'), interiors.living],
    unitTypes: [
      {
        id: 'villa-3',
        label: L('Three-bedroom villa', 'فيلا بثلاث غرف نوم'),
        bedrooms: 3,
        floorplan: plan('townhouse'),
      },
      { id: 'villa-4', label: L('Four-bedroom villa', 'فيلا بأربع غرف نوم'), bedrooms: 4, floorplan: plan('villa') },
    ],
    units: floorUnits('E4', {
      from: 0,
      to: 1,
      perFloor: 6,
      seed: 41,
      reservedShare: 0.1,
      types: [
        { id: 'villa-3', area: 265, spread: 20, price: 2650000, step: 0.05, plan: plan('townhouse') },
        { id: 'villa-4', area: 340, spread: 24, price: 3450000, step: 0.05, plan: plan('villa') },
      ],
    }),
    paymentPlans: [PAYMENT_PLANS[1]],
    amenities: ['pool', 'park', 'security'],
  },
  {
    slug: 'ea-04-highland-chalets',
    name: L('EA 04 Highland Chalets', 'شاليهات EA 04 الجبلية'),
    summary: L(
      'Stone and timber chalets above the clouds at Al Soudah, among juniper trees.',
      'شاليهات من الحجر والخشب فوق السحاب في السودة، بين أشجار العرعر.',
    ),
    description: L(
      'EA 04 sits on a terraced slope where the summer air stays cool. Two- and three-bedroom chalets look across the valley, with fireplaces for the misty evenings.\n\nRegister now for the launch: the first homes are offered to registered buyers.',
      'يقع EA 04 على منحدر مدرّج يبقى هواؤه بارداً في الصيف. تطل الشاليهات بغرفتين وثلاث غرف على الوادي، مع مدافئ للأمسيات الضبابية.\n\nسجّل الآن للإطلاق: تُعرض المنازل الأولى على المسجلين أولاً.',
    ),
    status: 'launching',
    city: city.soudah,
    district: L('Juniper ridge', 'حافة العرعر'),
    geo: { lat: 18.27, lng: 42.37 },
    handover: '2028-Q4',
    cover: photo('projects/ea04.jpg'),
    gallery: [photo('destinations/mountain.jpg'), photo('destinations/mountain-valley.jpg'), interiors.bedroom],
    unitTypes: [
      { id: 'chalet-2', label: L('Two-bedroom chalet', 'شاليه بغرفتي نوم'), bedrooms: 2, floorplan: plan('2br') },
      { id: 'chalet-3', label: L('Three-bedroom chalet', 'شاليه بثلاث غرف نوم'), bedrooms: 3, floorplan: plan('3br') },
    ],
    units: floorUnits('EA04', {
      from: 1,
      to: 3,
      perFloor: 4,
      seed: 4,
      reservedShare: 0.15,
      types: [
        { id: 'chalet-2', area: 150, spread: 12, price: 1180000, step: 0.03, plan: plan('2br') },
        { id: 'chalet-3', area: 205, spread: 16, price: 1580000, step: 0.03, plan: plan('3br') },
      ],
    }),
    paymentPlans: [PAYMENT_PLANS[0]],
    amenities: ['park', 'parking', 'security'],
  },
];

// ---------- Destinations ----------

const destinations = [
  {
    slug: 'red-sea-coast',
    name: L('Red Sea Coast', 'ساحل البحر الأحمر'),
    category: L('Beach & lake', 'شاطئ وبحيرة'),
    tagline: L('Lagoons, islands and desert dunes that run into the sea', 'بحيرات وجزر وكثبان صحراوية تمتد إلى البحر'),
    summary: L(
      'North of Yanbu, the coast breaks into shallow lagoons and white sand islands. The water is clear all year and the winters are mild, which makes it a second home for families from Riyadh and Jeddah.\n\nOur villas at Umluj stand along the lagoon, with a jetty for the boat to the islands.',
      'شمال ينبع، ينقسم الساحل إلى بحيرات ضحلة وجزر من الرمال البيضاء. المياه صافية طوال العام والشتاء معتدل، ما يجعله بيتاً ثانياً لعائلات من الرياض وجدة.\n\nتقع فللنا في أملج على امتداد البحيرة، مع رصيف للقارب المتجه إلى الجزر.',
    ),
    image: photo('destinations/coast.jpg'),
    gallery: [photo('destinations/coast-bay.jpg'), photo('destinations/coast.jpg')],
    cities: [{ name: city.umluj }, { name: city.alWajh }],
    geo: { lat: 25.05, lng: 37.27 },
  },
  {
    slug: 'asir-highlands',
    name: L('Asir Highlands', 'مرتفعات عسير'),
    category: L('Mountain', 'جبلية'),
    tagline: L('Cool air, juniper forests and terraces above the clouds', 'هواء بارد وغابات عرعر ومدرجات فوق السحاب'),
    summary: L(
      'At more than two thousand metres, the highlands around Abha stay green and cool when the rest of the country is at its hottest. Mist rolls over the terraces in the afternoon and the evenings call for a fire.\n\nOur chalets at Al Soudah are built in local stone and timber, on a slope that looks across the valley.',
      'على ارتفاع يزيد على ألفي متر، تبقى المرتفعات حول أبها خضراء وباردة حين تشتد الحرارة في بقية المملكة. ينساب الضباب فوق المدرجات بعد الظهر وتدعو الأمسيات إلى إشعال النار.\n\nبُنيت شاليهاتنا في السودة من الحجر والخشب المحليين، على منحدر يطل على الوادي.',
    ),
    image: photo('destinations/mountain.jpg'),
    gallery: [photo('destinations/mountain-valley.jpg'), photo('destinations/mountain.jpg')],
    cities: [{ name: city.abha }, { name: city.soudah }],
    geo: { lat: 18.22, lng: 42.5 },
  },
];

// ---------- Insights ----------

const insights = [
  {
    slug: 'e4-lagoon-villas-first-look',
    title: L('E4 Lagoon Villas: a first look', 'فلل E4 على البحيرة: نظرة أولى'),
    category: L('Launches', 'الإطلاقات'),
    date: '2026-12-08',
    excerpt: L(
      'Twelve villas on the Umluj lagoon, each with a plunge pool and a shaded terrace. Registration is open.',
      'اثنتا عشرة فيلا على بحيرة أملج، لكل منها مسبح صغير وتراس مظلل. التسجيل مفتوح.',
    ),
    body: L(
      'E4 is the first of our holiday communities on the Red Sea coast. The plan keeps every villa on the water’s edge, so no home looks into another and every terrace faces the lagoon.\n\nThe villas have three or four bedrooms, a family room that opens fully to the terrace, and a plunge pool shaded by a timber pergola. A shared jetty takes residents to the islands.\n\nRegistered buyers will be offered homes first, in the order they registered.',
      'E4 أول مجتمعاتنا لبيوت العطلات على ساحل البحر الأحمر. يُبقي المخطط كل فيلا على حافة الماء، فلا يطل منزل على آخر ويواجه كل تراس البحيرة.\n\nللفلل ثلاث أو أربع غرف نوم، وغرفة عائلية تنفتح بالكامل على التراس، ومسبح صغير تظلله عريشة خشبية. ويأخذ رصيف مشترك السكان إلى الجزر.\n\nتُعرض المنازل أولاً على المسجلين، بحسب ترتيب تسجيلهم.',
    ),
    image: photo('insights/cranes.jpg'),
    author: L('Sales team', 'فريق المبيعات'),
  },
  {
    slug: 'c2-residences-reaches-floor-18',
    title: L('C2 Residences reaches floor 18', 'مساكن C2 تبلغ الطابق 18'),
    category: L('Construction', 'الإنشاء'),
    date: '2026-11-18',
    excerpt: L(
      'The structure is now more than halfway up, and the facade panels are going on from the podium.',
      'تجاوز الهيكل الآن منتصف الارتفاع، وبدأ تركيب ألواح الواجهة من المنصة.',
    ),
    body: L(
      'The concrete frame of C2 reached its eighteenth floor this month, on schedule. The crews are pouring a floor every nine days.\n\nOn the lower floors, the first facade panels and windows are in place, and the podium garden is being planted.\n\nBuyers can visit the show apartment at the sales centre in Hittin, every day except Friday.',
      'بلغ الهيكل الخرساني لمساكن C2 طابقه الثامن عشر هذا الشهر، في موعده. تصبّ الفرق طابقاً كل تسعة أيام.\n\nفي الطوابق السفلى رُكّبت أولى ألواح الواجهة والنوافذ، وتجري زراعة حديقة المنصة.\n\nيمكن للمشترين زيارة الشقة النموذجية في مركز المبيعات في حطين، كل يوم عدا الجمعة.',
    ),
    image: photo('insights/structure.jpg'),
    author: L('Project team', 'فريق المشروع'),
  },
  {
    slug: 'planning-a-floor-around-daylight',
    title: L('How we plan a floor around daylight', 'كيف نخطط الطابق حول ضوء النهار'),
    category: L('Design', 'التصميم'),
    date: '2026-10-02',
    excerpt: L(
      'Deep balconies, the kitchen on the shaded side, and why the living room comes first.',
      'شرفات عميقة، والمطبخ على الجانب المظلل، ولماذا تأتي غرفة المعيشة أولاً.',
    ),
    body: L(
      'Every plan we draw starts with the sun. We place the living room where the light is softest, and give it a balcony deep enough to shade the glass at midday.\n\nKitchens and bathrooms go on the side that takes the afternoon heat, so the rooms where families spend their evenings stay cool.\n\nThe result is a home that needs its lights later and its air conditioning less.',
      'يبدأ كل مخطط نرسمه بالشمس. نضع غرفة المعيشة حيث يكون الضوء ألطف، ونمنحها شرفة عميقة بما يكفي لتظليل الزجاج وقت الظهيرة.\n\nتذهب المطابخ ودورات المياه إلى الجانب الذي يتلقى حرارة العصر، فتبقى الغرف التي تقضي فيها العائلات أمسياتها باردة.\n\nوالنتيجة منزل يحتاج إلى إضاءته في وقت متأخر وإلى التكييف بقدر أقل.',
    ),
    image: photo('insights/sketch.jpg'),
    author: L('Design studio', 'استوديو التصميم'),
  },
  {
    slug: 'handover-day-what-to-expect',
    title: L('Handover day: what to expect', 'يوم التسليم: ما الذي تتوقعه'),
    category: L('Guides', 'أدلة'),
    date: '2026-08-21',
    excerpt: L(
      'From the snagging walk to the keys and the warranty folder, a guide to the day you move in.',
      'من جولة الملاحظات إلى المفاتيح وملف الضمان، دليل ليوم انتقالك.',
    ),
    body: L(
      'A week before handover we send you the date, the final statement and a checklist. On the day, an engineer walks through the home with you and notes anything to put right.\n\nYou receive the keys, the access cards and a folder with the warranties for the structure, the systems and the appliances.\n\nAnything noted on the walk is fixed within thirty days, and our after-sales team is a call away.',
      'قبل التسليم بأسبوع نرسل إليك الموعد والكشف النهائي وقائمة مراجعة. وفي اليوم نفسه يرافقك مهندس في جولة داخل المنزل ويدوّن أي ملاحظة تحتاج إلى إصلاح.\n\nتستلم المفاتيح وبطاقات الدخول وملفاً بضمانات الهيكل والأنظمة والأجهزة.\n\nيُصلح كل ما دُوّن في الجولة خلال ثلاثين يوماً، وفريق ما بعد البيع على بُعد مكالمة.',
    ),
    image: photo('insights/lobby.jpg'),
  },
];

// ---------- Forms ----------

const NAME = { name: 'name', kind: 'text', required: true, label: L('Full name', 'الاسم الكامل') };
const PHONE = {
  name: 'phone',
  kind: 'phone',
  required: true,
  label: L('Mobile', 'الجوال'),
  placeholder: L('+966 5x xxx xxxx', '‎+966 5x xxx xxxx'),
};
const forms = {
  ...developerForms('Dar Altawabiq', 'دار الطوابق'),
  callback: {
    purpose: 'contact',
    title: L('We will call you back', 'سنعاود الاتصال بك'),
    intro: L('Choose a time and an adviser will call you.', 'اختر الوقت المناسب وسيتصل بك أحد المستشارين.'),
    fields: [
      NAME,
      PHONE,
      { name: 'project', kind: 'select', optionsFrom: 'projects', label: L('Project', 'المشروع') },
      {
        name: 'time',
        kind: 'select',
        required: true,
        label: L('Best time to call', 'أنسب وقت للاتصال'),
        options: [
          { value: 'morning', label: L('Morning (9–12)', 'صباحاً (9–12)') },
          { value: 'afternoon', label: L('Afternoon (12–5)', 'ظهراً (12–5)') },
          { value: 'evening', label: L('Evening (5–9)', 'مساءً (5–9)') },
        ],
      },
    ],
    submitLabel: L('Request a callback', 'اطلب معاودة الاتصال'),
    success: L(
      'Thank you. An adviser will call you at the time you chose.',
      'شكراً لك. سيتصل بك أحد المستشارين في الوقت الذي اخترته.',
    ),
    consent: L(
      'I agree to be contacted about Dar Altawabiq projects.',
      'أوافق على التواصل معي بخصوص مشاريع دار الطوابق.',
    ),
    erp: { category: 'buyer', opportunity_stage: 'new', tag: 'callback' },
  },
  careers: {
    purpose: 'contact',
    title: L('Apply', 'قدّم طلبك'),
    intro: L(
      'Tell us about yourself. We reply to every application within two weeks.',
      'أخبرنا عن نفسك. نرد على كل طلب خلال أسبوعين.',
    ),
    fields: [
      NAME,
      PHONE,
      { name: 'email', kind: 'email', required: true, label: L('Email', 'البريد الإلكتروني') },
      {
        name: 'role',
        kind: 'select',
        required: true,
        label: L('Role', 'الوظيفة'),
        options: [
          { value: 'site-engineer', label: L('Site engineer', 'مهندس موقع') },
          { value: 'sales-adviser', label: L('Sales adviser', 'مستشار مبيعات') },
          { value: 'interior-designer', label: L('Interior designer', 'مصمم داخلي') },
          { value: 'graduate', label: L('Graduate programme', 'برنامج الخريجين') },
          { value: 'other', label: L('Something else', 'وظيفة أخرى') },
        ],
      },
      { name: 'message', kind: 'textarea', label: L('About you', 'نبذة عنك') },
    ],
    submitLabel: L('Send application', 'أرسل الطلب'),
    success: L('Thank you, we have your application.', 'شكراً لك، وصلنا طلبك.'),
    erp: { category: 'employee', tag: 'careers' },
  },
};

// ---------- Pages ----------

const hero = (uid, eyebrow, title, intro, image) => ({
  uid,
  type: 'page-hero',
  data: { eyebrow, title, ...(intro ? { intro } : {}), image },
});

const callback = (uid = 'callback', form = 'callback', extra = {}) => ({
  uid,
  type: 'ef-callback',
  data: {
    eyebrow: L('Speak to us', 'تحدّث إلينا'),
    title: L('Request a Callback', 'اطلب معاودة الاتصال'),
    intro: L(
      'Leave your number and an adviser will call you about prices, floors and payment plans.',
      'اترك رقمك وسيتصل بك مستشار بخصوص الأسعار والطوابق وخطط السداد.',
    ),
    form,
    image: media.lobby,
    imageAlt: L(
      'A double-height lobby with a lit screen wall and lounge chairs',
      'ردهة بارتفاع مزدوج بجدار مضاء ومقاعد استراحة',
    ),
    showContact: true,
    note: L(
      'We use your details only to call you back. We never share them.',
      'نستخدم بياناتك لمعاودة الاتصال بك فقط، ولا نشاركها مع أحد.',
    ),
    ...extra,
  },
});

const residences = (uid, source, extra = {}) => ({
  uid,
  type: 'ef-residences',
  data: {
    eyebrow: L('Residences', 'الوحدات السكنية'),
    title: L('Choose your floor', 'اختر طابقك'),
    intro: L(
      'Pick a project to see its homes, sizes and starting prices. Prices are for the lowest floor available.',
      'اختر مشروعاً لترى منازله ومساحاتها وأسعارها الابتدائية. الأسعار لأدنى طابق متاح.',
    ),
    items: source,
    viewLabel: L('View residence', 'عرض الوحدة'),
    enquire: link('Enquire now', 'استفسر الآن', '/enquire'),
    ...extra,
  },
});

const destinationsSection = (uid = 'destinations', extra = {}) => ({
  uid,
  type: 'ef-destinations',
  data: {
    eyebrow: L('Holiday homes', 'بيوت العطلات'),
    title: L('Escape to Nature', 'اهرب إلى الطبيعة'),
    intro: L(
      'A second home by the sea or in the mountains, built and looked after by the same team.',
      'بيت ثانٍ على البحر أو في الجبال، يبنيه ويعتني به الفريق نفسه.',
    ),
    linkLabel: L('Explore', 'استكشف'),
    ...extra,
  },
});
// Keys set to null are left out (section data has no empty values).
const clean = (section) => ({
  ...section,
  data: Object.fromEntries(Object.entries(section.data).filter(([, value]) => value !== null)),
});

const location = (uid = 'location') => ({
  uid,
  type: 'ef-location',
  data: {
    eyebrow: L('Location & connectivity', 'الموقع وسهولة الوصول'),
    title: L('Close to everything that matters', 'قريب من كل ما يهم'),
    intro: L(
      'Our Riyadh towers sit on the northern ring, between the business districts and the escarpment.',
      'تقع أبراجنا في الرياض على الطريق الدائري الشمالي، بين المراكز المالية وجبال طويق.',
    ),
    image: media.location,
    imageAlt: L('A city tower against a warm orange evening sky', 'برج في المدينة أمام سماء مسائية برتقالية دافئة'),
    pillars: [
      {
        figure: L('12 min', '12 دقيقة'),
        title: L('To the financial district', 'إلى المركز المالي'),
        text: L('By the northern ring road, outside the rush hour.', 'عبر الطريق الدائري الشمالي خارج أوقات الذروة.'),
      },
      {
        figure: L('20 min', '20 دقيقة'),
        title: L('To the airport', 'إلى المطار'),
        text: L('Direct by the airport road, with no city traffic.', 'مباشرة عبر طريق المطار دون زحام المدينة.'),
      },
      {
        figure: L('5 min', '5 دقائق'),
        title: L('To schools and the hospital', 'إلى المدارس والمستشفى'),
        text: L('Three international schools and a hospital nearby.', 'ثلاث مدارس دولية ومستشفى على مقربة.'),
      },
    ],
    cta: link('Plan a visit', 'خطط لزيارتك', '/contact'),
  },
});

const insightsSection = (uid, count, extra = {}) => ({
  uid,
  type: 'ef-insights',
  data: {
    eyebrow: L('Insights', 'المقالات'),
    title: L('Insights & Updates', 'مقالات وأخبار'),
    count,
    ...extra,
  },
});

const pages = {
  home: {
    sections: [
      {
        uid: 'entry',
        type: 'ef-floor-entry',
        data: {
          eyebrow: L('Dar Altawabiq · Riyadh', 'دار الطوابق · الرياض'),
          title: L('Building Spaces That Feel Like Home', 'نبني مساحات تشعر فيها بأنك في بيتك'),
          cue: L('Scroll to step inside', 'مرّر للدخول'),
          facadeTitle: L('Designed With Quality That Lasts', 'مصممة بجودة تدوم'),
          facadeText: L('Creating Value For Years To Come', 'نصنع قيمة للسنوات القادمة'),
          interiorTitle: L('Light on every floor', 'ضوء في كل طابق'),
          interiorText: L(
            'Floor-to-ceiling windows, deep shaded balconies and rooms planned around the sun.',
            'نوافذ من الأرض إلى السقف، وشرفات عميقة مظللة، وغرف مخططة حول الشمس.',
          ),
          cta: link('View our homes', 'شاهد منازلنا', '/projects'),
          exterior: media.exterior,
          exteriorAlt: L(
            'A slender residential tower with curved white balconies against a pale sky',
            'برج سكني نحيل بشرفات بيضاء منحنية أمام سماء صافية',
          ),
          facade: media.facade,
          facadeAlt: L(
            'Rows of tall windows and white balconies on a residential facade',
            'صفوف من النوافذ الطويلة والشرفات البيضاء على واجهة سكنية',
          ),
          interior: media.interior,
          interiorAlt: L(
            'A sunlit living room with pale sofas and tall black-framed windows',
            'غرفة معيشة مشمسة بأرائك فاتحة ونوافذ طويلة بإطارات سوداء',
          ),
          length: 'medium',
          preview: 'play',
        },
      },
      {
        uid: 'luxury',
        type: 'ef-luxury',
        data: {
          eyebrow: L('Interiors', 'التصميم الداخلي'),
          title: L('Luxury Redefined', 'الفخامة بمفهوم جديد'),
          intro: L(
            'Rooms in proportion, natural stone and oak, and light from two sides.',
            'غرف متناسبة، وحجر طبيعي وخشب بلوط، وضوء من جهتين.',
          ),
          cta: link('View our homes', 'شاهد منازلنا', '/projects'),
          items: [
            {
              image: interiors.living,
              alt: L('A double-height living room with a fireplace wall', 'غرفة معيشة بارتفاع مزدوج وجدار مدفأة'),
              title: L('Living', 'المعيشة'),
              caption: L('Double height, garden on two sides', 'ارتفاع مزدوج وحديقة من جهتين'),
            },
            {
              image: interiors.kitchen,
              alt: L('A marble kitchen with a waterfall island', 'مطبخ رخامي بجزيرة متدفقة'),
              title: L('Kitchen', 'المطبخ'),
              caption: L('Calacatta island, hidden pantry', 'جزيرة من رخام كالاكاتا ومخزن مخفي'),
            },
            {
              image: interiors.dining,
              alt: L('A white dining room under a chandelier', 'غرفة طعام بيضاء تحت ثريا'),
              title: L('Dining', 'الطعام'),
              caption: L('Seats twelve, opens to the majlis', 'تتسع لاثني عشر وتنفتح على المجلس'),
            },
            {
              image: interiors.bedroom,
              alt: L('A bedroom with an arched oak headboard', 'غرفة نوم بلوح سرير مقوّس من البلوط'),
              title: L('Bedroom', 'غرفة النوم'),
              caption: L('Oak joinery and soft cove light', 'نجارة من البلوط وإضاءة ناعمة'),
            },
            {
              image: interiors.bath,
              alt: L('A freestanding bathtub beside a tall window', 'حوض استحمام قائم بجانب نافذة طويلة'),
              title: L('Bath', 'الحمّام'),
              caption: L('Freestanding tub, heated floors', 'حوض قائم وأرضيات مدفأة'),
            },
          ],
        },
      },
      {
        uid: 'customize',
        type: 'ef-customize',
        data: {
          eyebrow: L('Finishes', 'التشطيبات'),
          title: L('Customize Your Interior To Perfection', 'خصّص منزلك من الداخل حتى الكمال'),
          intro: L(
            'Choose your stone, wood and colours with our design studio before your floor is finished.',
            'اختر الحجر والخشب والألوان مع استوديو التصميم لدينا قبل اكتمال طابقك.',
          ),
          cta: link('Book a design session', 'احجز جلسة تصميم', '/enquire'),
          upper: [
            {
              image: photo('customize/marble-oak.jpg'),
              alt: L('Samples of veined marble, oak and stone', 'عينات من الرخام المعرّق والبلوط والحجر'),
              label: L('Marble & oak', 'رخام وبلوط'),
            },
            {
              image: photo('customize/swatches.jpg'),
              alt: L('Paint swatches in warm neutral tones', 'عينات ألوان بدرجات محايدة دافئة'),
              label: L('Colours', 'الألوان'),
            },
            {
              image: interiors.kitchen,
              alt: L('A marble kitchen island', 'جزيرة مطبخ رخامية'),
              label: L('Kitchens', 'المطابخ'),
            },
            {
              image: photo('customize/panelling.jpg'),
              alt: L('A wall clad in dark walnut panels', 'جدار مكسو بألواح الجوز الداكن'),
              label: L('Walnut panels', 'ألواح الجوز'),
            },
          ],
          lower: [
            {
              image: photo('customize/samples.jpg'),
              alt: L('Finish samples of metal, marble and stone', 'عينات تشطيب من المعدن والرخام والحجر'),
              label: L('Metals', 'المعادن'),
            },
            {
              image: interiors.bath,
              alt: L('A marble bathroom with a freestanding tub', 'حمّام رخامي بحوض قائم'),
              label: L('Bathrooms', 'الحمّامات'),
            },
            {
              image: interiors.bedroom,
              alt: L('An oak headboard in a calm bedroom', 'لوح سرير من البلوط في غرفة نوم هادئة'),
              label: L('Joinery', 'النجارة'),
            },
            {
              image: photo('customize/marble-oak.jpg'),
              alt: L('Stone samples side by side', 'عينات من الحجر جنباً إلى جنب'),
              label: L('Stone', 'الحجر'),
            },
          ],
        },
      },
      residences('residences', { limit: 4 }),
      destinationsSection(),
      location(),
      insightsSection('insights', 'three', { cta: link('All insights', 'كل المقالات', '/media') }),
      callback(),
    ],
  },
  corporate: {
    sections: [
      hero(
        'corporate-hero',
        L('Corporate', 'الشركة'),
        L('A developer that builds floor by floor', 'مطوّر يبني طابقاً بعد طابق'),
        L(
          'Since 2008 we have designed, built and handed over homes in Riyadh, and now on the coast and in the mountains.',
          'منذ 2008 نصمم ونبني ونسلّم المنازل في الرياض، والآن على الساحل وفي الجبال.',
        ),
        media.corporate,
      ),
      {
        uid: 'approach',
        type: 'about-split',
        data: {
          eyebrow: L('Our approach', 'نهجنا'),
          title: L('We draw every floor ourselves', 'نرسم كل طابق بأنفسنا'),
          body: L(
            'Our architects, engineers and site teams work under one roof. That is how we keep the details that matter, from the depth of a balcony to the height of a window sill, all the way to handover.',
            'يعمل معماريونا ومهندسونا وفرق مواقعنا تحت سقف واحد. وبهذا نحافظ على التفاصيل المهمة، من عمق الشرفة إلى ارتفاع عتبة النافذة، حتى التسليم.',
          ),
          image: media.drafting,
          points: [
            { text: L('In-house design and construction', 'تصميم وتنفيذ داخلي') },
            { text: L('Escrow-protected payments under Wafi', 'دفعات محمية بحساب ضمان وفق وافي') },
            { text: L('Ten-year structural warranty', 'ضمان إنشائي لعشر سنوات') },
          ],
        },
      },
      {
        uid: 'numbers',
        type: 'stats',
        data: {
          eyebrow: L('In numbers', 'بالأرقام'),
          items: [
            stat(18, '', 'Years building', 'عاماً من البناء'),
            stat(2400, '+', 'Homes handed over', 'منزل مُسلَّم'),
            stat(97, '%', 'Delivered on time', 'سُلّمت في موعدها'),
            stat(3, '', 'Regions', 'مناطق'),
          ],
        },
      },
      {
        uid: 'milestones',
        type: 'ef-milestones',
        data: {
          eyebrow: L('Our story', 'قصتنا'),
          title: L('Floor by floor', 'طابقاً بعد طابق'),
          items: [
            {
              year: '2008',
              title: L('Founded in Riyadh', 'التأسيس في الرياض'),
              text: L(
                'Our first building: twelve apartments in Al Nakheel.',
                'مبنانا الأول: اثنتا عشرة شقة في النخيل.',
              ),
            },
            {
              year: '2014',
              title: L('First tower', 'البرج الأول'),
              text: L(
                'Sixteen floors in Al Sahafa, sold out before handover.',
                'ستة عشر طابقاً في الصحافة، بيعت قبل التسليم.',
              ),
            },
            {
              year: '2019',
              title: L('Design studio opens', 'افتتاح استوديو التصميم'),
              text: L('Buyers choose their finishes with our own designers.', 'يختار المشترون تشطيباتهم مع مصممينا.'),
            },
            {
              year: '2024',
              title: L('C2 Residences launches', 'إطلاق مساكن C2'),
              text: L('Our tallest tower, in Hittin.', 'أطول أبراجنا، في حطين.'),
            },
            {
              year: '2026',
              title: L('Holiday homes', 'بيوت العطلات'),
              text: L(
                'E4 on the Red Sea and EA 04 in the Asir highlands.',
                'E4 على البحر الأحمر وEA 04 في مرتفعات عسير.',
              ),
            },
          ],
        },
      },
      location(),
      insightsSection('corporate-news', 'three', {
        title: L('Latest news', 'آخر الأخبار'),
        cta: link('Media centre', 'المركز الإعلامي', '/media'),
      }),
      callback(),
    ],
  },
  projects: {
    sections: [
      hero(
        'projects-hero',
        L('Projects', 'المشاريع'),
        L('Homes in Riyadh, by the sea and in the mountains', 'منازل في الرياض وعلى البحر وفي الجبال'),
        null,
        photo('projects/c2.jpg'),
      ),
      residences('residences', { limit: 8 }, { title: L('All projects', 'كل المشاريع') }),
      {
        uid: 'interiors',
        type: 'ef-luxury',
        data: {
          eyebrow: L('Interiors', 'التصميم الداخلي'),
          title: L('Inside our homes', 'من داخل منازلنا'),
          items: [
            {
              image: interiors.living,
              alt: L('A living room with a fireplace wall', 'غرفة معيشة بجدار مدفأة'),
              title: L('Living', 'المعيشة'),
            },
            { image: interiors.kitchen, alt: L('A marble kitchen', 'مطبخ رخامي'), title: L('Kitchen', 'المطبخ') },
            {
              image: interiors.bedroom,
              alt: L('An oak-panelled bedroom', 'غرفة نوم بألواح البلوط'),
              title: L('Bedroom', 'غرفة النوم'),
            },
            { image: interiors.bath, alt: L('A marble bathroom', 'حمّام رخامي'), title: L('Bath', 'الحمّام') },
          ],
        },
      },
      destinationsSection(),
      location(),
      callback(),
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
        uid: 'homes',
        type: 'unit-types',
        data: {
          eyebrow: L('Residences', 'الوحدات'),
          title: L('Homes and floors', 'المنازل والطوابق'),
          showUnitsTable: true,
        },
      },
      {
        uid: 'payment',
        type: 'payment-plan',
        data: {
          eyebrow: L('Payment plans', 'خطط الدفع'),
          title: L('Pay as it rises', 'ادفع مع ارتفاع البناء'),
          note: L('Escrow-protected under Wafi regulations.', 'محمية بحساب ضمان وفق أنظمة وافي.'),
        },
      },
      {
        uid: 'progress',
        type: 'construction-progress',
        data: { eyebrow: L('Construction', 'الإنشاء'), title: L('Progress on site', 'سير العمل في الموقع') },
      },
      callback('register', 'register-interest', {
        eyebrow: L('Register interest', 'سجّل اهتمامك'),
        title: L('Reserve your floor', 'احجز طابقك'),
      }),
    ],
  },
  upcoming: {
    sections: [
      hero(
        'upcoming-hero',
        L('Upcoming projects', 'المشاريع القادمة'),
        L('Be first in line', 'كن أول من يحجز'),
        L(
          'Projects launching soon and off-plan homes, offered to registered buyers first.',
          'مشاريع تُطلق قريباً ومنازل على المخطط، تُعرض على المسجلين أولاً.',
        ),
        photo('insights/cranes.jpg'),
      ),
      residences(
        'upcoming',
        { filter: { status: 'off-plan|launching' } },
        { title: L('Launching soon', 'تُطلق قريباً') },
      ),
      destinationsSection(),
      callback('register', 'register-interest', {
        eyebrow: L('Register interest', 'سجّل اهتمامك'),
        title: L('Hear about launches first', 'اعرف عن الإطلاقات أولاً'),
      }),
    ],
  },
  destination: {
    sections: [
      {
        uid: 'destination',
        type: 'ef-destination',
        data: {
          eyebrow: L('Holiday homes', 'بيوت العطلات'),
          galleryTitle: L('A closer look', 'نظرة أقرب'),
          projectsTitle: L('Homes here', 'المنازل هنا'),
          cta: link('Ask about holiday homes', 'استفسر عن بيوت العطلات', '/enquire'),
        },
      },
      clean(
        destinationsSection('more-destinations', {
          eyebrow: L('More escapes', 'وجهات أخرى'),
          title: L('Our destinations', 'وجهاتنا'),
          intro: null,
        }),
      ),
      callback(),
    ],
  },
  careers: {
    sections: [
      hero(
        'careers-hero',
        L('Careers', 'الوظائف'),
        L('Build homes that last, with us', 'ابنِ معنا منازل تدوم'),
        L(
          'Engineers, designers and advisers who care about the details.',
          'مهندسون ومصممون ومستشارون يهتمون بالتفاصيل.',
        ),
        media.careers,
      ),
      {
        uid: 'openings',
        type: 'ef-careers',
        data: {
          eyebrow: L('Open positions', 'الوظائف المتاحة'),
          title: L('Join the team', 'انضم إلى الفريق'),
          intro: L(
            'We train our people and promote from within. Saudi graduates join a two-year programme across design, site and sales.',
            'ندرّب فريقنا ونرقّي من داخله. ينضم الخريجون السعوديون إلى برنامج لعامين بين التصميم والموقع والمبيعات.',
          ),
          openings: [
            {
              title: L('Site engineer', 'مهندس موقع'),
              department: L('Construction', 'الإنشاء'),
              location: city.riyadh,
              type: 'full_time',
              summary: L(
                'Supervise structure and finishes on C2 Residences, from the podium to the roof.',
                'الإشراف على الهيكل والتشطيبات في مساكن C2، من المنصة إلى السطح.',
              ),
            },
            {
              title: L('Sales adviser', 'مستشار مبيعات'),
              department: L('Sales', 'المبيعات'),
              location: city.riyadh,
              type: 'full_time',
              summary: L(
                'Guide buyers from the first visit to handover. Arabic and English.',
                'رافق المشترين من الزيارة الأولى حتى التسليم. العربية والإنجليزية.',
              ),
            },
            {
              title: L('Interior designer', 'مصمم داخلي'),
              department: L('Design studio', 'استوديو التصميم'),
              location: city.riyadh,
              type: 'contract',
              summary: L(
                'Help buyers choose finishes and plan their rooms.',
                'ساعد المشترين في اختيار التشطيبات وتخطيط غرفهم.',
              ),
            },
            {
              title: L('Graduate programme', 'برنامج الخريجين'),
              department: L('All departments', 'جميع الأقسام'),
              location: L('Riyadh, Umluj, Abha', 'الرياض، أملج، أبها'),
              type: 'internship',
              summary: L(
                'Two years across design, site and sales, starting each September.',
                'عامان بين التصميم والموقع والمبيعات، يبدأ كل سبتمبر.',
              ),
            },
          ],
          note: L(
            'Don’t see a role for you? Send us your CV anyway; we keep it for the next opening.',
            'لم تجد الوظيفة المناسبة؟ أرسل سيرتك الذاتية على أي حال، وسنحتفظ بها للفرصة القادمة.',
          ),
          applyLabel: L('Apply', 'قدّم الآن'),
          formTitle: L('Apply for a role', 'قدّم على وظيفة'),
          form: 'careers',
        },
      },
    ],
  },
  media: {
    sections: [
      hero(
        'media-hero',
        L('Media centre', 'المركز الإعلامي'),
        L('News, launches and guides', 'أخبار وإطلاقات وأدلة'),
        null,
        media.corporate,
      ),
      insightsSection('all-insights', 'all', {
        eyebrow: L('Latest', 'الأحدث'),
        title: L('Insights & Updates', 'مقالات وأخبار'),
      }),
      {
        uid: 'press',
        type: 'cta-banner',
        data: {
          title: L('Writing about us?', 'تكتب عنا؟'),
          text: L(
            'Our press office sends photographs, figures and interviews on request.',
            'يرسل مكتبنا الإعلامي الصور والأرقام والمقابلات عند الطلب.',
          ),
          cta: link('Contact the press office', 'تواصل مع المكتب الإعلامي', '/contact'),
          image: media.location,
        },
      },
    ],
  },
  insight: {
    sections: [
      {
        uid: 'article',
        type: 'ef-insight',
        data: {
          backLabel: L('All insights', 'كل المقالات'),
          ctaTitle: L('Want to talk about a home?', 'تريد التحدث عن منزل؟'),
          cta: link('Request a callback', 'اطلب معاودة الاتصال', '/enquire'),
        },
      },
      insightsSection('more-insights', 'three', {
        eyebrow: L('Keep reading', 'تابع القراءة'),
        title: L('More insights', 'مقالات أخرى'),
      }),
    ],
  },
  contact: {
    sections: [
      hero(
        'contact-hero',
        L('Contact', 'تواصل معنا'),
        L('Visit our sales centre', 'زر مركز المبيعات'),
        L(
          'See the show apartment and the finishes, every day except Friday.',
          'شاهد الشقة النموذجية والتشطيبات، كل يوم عدا الجمعة.',
        ),
        media.lobby,
      ),
      { uid: 'contact-details', type: 'contact-details', data: {} },
      location(),
      callback('message', 'contact', { eyebrow: L('Write to us', 'راسلنا'), title: L('Send a message', 'أرسل رسالة') }),
    ],
  },
  enquire: {
    sections: [
      hero(
        'enquire-hero',
        L('Enquire', 'استفسر'),
        L('Let us call you', 'دعنا نتصل بك'),
        L('Tell us when suits you and an adviser will call.', 'أخبرنا بالوقت المناسب وسيتصل بك مستشار.'),
        media.interior,
      ),
      callback('callback'),
      {
        uid: 'faq',
        type: 'faq',
        data: {
          eyebrow: L('Questions', 'أسئلة'),
          title: L('Before you buy', 'قبل الشراء'),
          items: [
            {
              question: L('Are my payments protected?', 'هل دفعاتي محمية؟'),
              answer: L(
                'Yes. Every payment goes into an escrow account under the Wafi off-plan sales regulations.',
                'نعم. تذهب كل دفعة إلى حساب ضمان وفق أنظمة وافي للبيع على المخطط.',
              ),
            },
            {
              question: L('Can I choose my floor?', 'هل أستطيع اختيار طابقي؟'),
              answer: L(
                'Yes, from the homes still available. Higher floors cost a little more.',
                'نعم، من المنازل المتاحة. الطوابق الأعلى أغلى قليلاً.',
              ),
            },
            {
              question: L('Do you help with a mortgage?', 'هل تساعدون في التمويل العقاري؟'),
              answer: L(
                'Our advisers work with the main Saudi banks and can arrange a pre-approval.',
                'يعمل مستشارونا مع البنوك السعودية الرئيسية ويمكنهم ترتيب موافقة مبدئية.',
              ),
            },
          ],
        },
      },
    ],
  },
};

const config = siteConfig({
  id: 'dar-altawabiq-demo',
  template: 'dev-emarat-floors',
  category: 'developer',
  brand: L('Dar Altawabiq', 'دار الطوابق'),
  tagline: L('Homes built floor by floor, to last.', 'منازل تُبنى طابقاً بعد طابق، لتدوم.'),
  logo: media.logo,
  logoDark: media.logoDark,
  faviconRef: media.favicon,
  email: 'sales@agency.example',
  address: L('Sales centre, King Abdulaziz Road, Hittin, Riyadh', 'مركز المبيعات، طريق الملك عبدالعزيز، حطين، الرياض'),
  seo: {
    title: L(
      'Dar Altawabiq | Homes in Riyadh, by the sea and in the mountains',
      'دار الطوابق | منازل في الرياض وعلى البحر وفي الجبال',
    ),
    description: L(
      'Residences in Riyadh and holiday homes on the Red Sea coast and in the Asir highlands, designed and built by Dar Altawabiq.',
      'وحدات سكنية في الرياض وبيوت عطلات على ساحل البحر الأحمر وفي مرتفعات عسير، من تصميم وتنفيذ دار الطوابق.',
    ),
  },
  ogImage: media.exterior,
  forms,
  pages,
  fal: '1100000031',
  cr: '1010000031',
});
// The rail shows the site's social links: this demo has Instagram only.
config.brand.contact.social = { instagram: 'https://instagram.com/dar-altawabiq.example' };

out.site({ config, content: { projects, properties: [], destinations, insights } });
console.log('dev-emarat-floors demo written');
