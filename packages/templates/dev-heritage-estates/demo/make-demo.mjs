// dev-heritage-estates demo: Heritage Estates / تراث العقارية, a fictional developer and brokerage with homes in
// Riyadh, Diriyah, Jeddah, Al Khobar and Mauritius. Ten properties and five projects. Photographs are from Unsplash
// (./unsplash.json, credits in ../MEDIA-CREDITS.md); this script draws the logo, favicon and floor plans and links
// the rest. Prices are in Saudi riyals and, like every name and figure here, illustrative. Deterministic.
// Run: node packages/templates/dev-heritage-estates/demo/make-demo.mjs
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
const photo = (name) => `media/${name}.jpg`;

const INK = '#141a22';
const WHITE = '#fafaf8';
const BRASS = '#c29b47';

// ---------- Brand mark: nested arches, an old doorway in line ----------

const arches = (color, x = 0, y = 0, s = 1) =>
  `<g transform="translate(${x} ${y}) scale(${s})" fill="none" stroke="${color}" stroke-width="2.6"><path d="M2 54V26a24 24 0 0 1 48 0v28"/><path d="M11 54V26a15 15 0 0 1 30 0v28"/><path d="M20 54V26a6 6 0 0 1 12 0v28"/></g>`;
const logo = (color, accent) =>
  svg(
    262,
    64,
    `${arches(accent, 0, 4)}<text x="68" y="35" font-family="Georgia, serif" font-size="25" fill="${color}">Heritage Estates</text><text x="68" y="57" font-family="Georgia, serif" font-size="16" fill="${accent}">تراث العقارية</text>`,
  );
const logoLight = out.save('logo-light.svg', logo(INK, '#8a6a26'));
const logoDark = out.save('logo-dark.svg', logo(WHITE, BRASS));
const favicon = out.save(
  'favicon.svg',
  svg(64, 64, `<rect width="64" height="64" rx="6" fill="${INK}"/>${arches(BRASS, 11, 8, 0.81)}`),
);
for (const [key, rooms] of Object.entries(PLANS)) out.save(`plans/${key}.svg`, floorplan(rooms, INK, BRASS));
const plan = (key) => `media/plans/${key}.svg`;
const room = (...names) => names.map((name) => photo(`interiors/${name}`));

const city = {
  riyadh: L('Riyadh', 'الرياض'),
  diriyah: L('Diriyah', 'الدرعية'),
  jeddah: L('Jeddah', 'جدة'),
  khobar: L('Al Khobar', 'الخبر'),
  mauritius: L('Mauritius', 'موريشيوس'),
};

// ---------- Ten properties ----------

const properties = [
  {
    slug: 'palm-court-villa',
    title: L('Palm Court Villa', 'فيلا فناء النخيل'),
    description: L(
      'A long, low villa behind mature palms in Hittin. Timber screens shade the west side, and every reception room opens to the garden.\n\nThe guest majlis has its own entrance and dining room. Upstairs are five en-suite bedrooms, the main one with a dressing room and a terrace over the pool.',
      'فيلا أفقية ممتدة خلف نخيل معمّر في حطين. تظلّل المشربيات الخشبية واجهتها الغربية، وتنفتح جميع صالاتها على الحديقة.\n\nلمجلس الضيوف مدخل وغرفة طعام مستقلان. وفي الدور العلوي خمس غرف نوم بحمامات خاصة، وللجناح الرئيسي غرفة ملابس وشرفة تطل على المسبح.',
    ),
    price_sar: 9800000,
    type: 'villa',
    status: 'available',
    city: city.riyadh,
    district: L('Hittin', 'حطين'),
    bedrooms: 6,
    bathrooms: 7,
    garage: 3,
    area_sqm: 720,
    land_area_sqm: 900,
    features: ['pool', 'majlis', 'garden', 'maid_room', 'driver_room', 'smart_home', 'elevator'],
    geo: { lat: 24.7668, lng: 46.6012 },
    gallery: [photo('listings/palm-court'), photo('listings/courtyard'), ...room('salon', 'living', 'bedroom')],
    floorplans: [plan('villa')],
    featured: true,
  },
  {
    slug: 'obhur-shore-villa',
    title: L('Obhur Shore Villa', 'فيلا شاطئ أبحر'),
    description: L(
      'Set directly on the water at Obhur Al Shamaliyah, with a private beach and a pool that catches the last light.\n\nLiving, dining and kitchen share one 14-metre room facing the sea. A separate annex holds a guest suite and staff rooms.',
      'على الماء مباشرة في أبحر الشمالية، بشاطئ خاص ومسبح يستقبل آخر ضوء النهار.\n\nتجتمع المعيشة والطعام والمطبخ في قاعة واحدة بطول 14 متراً تواجه البحر. ويضم ملحق مستقل جناحاً للضيوف وغرفاً للعاملين.',
    ),
    price_sar: 14500000,
    type: 'villa',
    status: 'available',
    city: city.jeddah,
    district: L('Obhur Al Shamaliyah', 'أبحر الشمالية'),
    bedrooms: 5,
    bathrooms: 6,
    garage: 4,
    area_sqm: 680,
    land_area_sqm: 1200,
    features: ['sea_view', 'pool', 'garden', 'annex', 'majlis', 'security'],
    geo: { lat: 21.7612, lng: 39.0987 },
    gallery: [photo('listings/obhur-shore'), ...room('terrace', 'lounge', 'family', 'bedroom')],
    floorplans: [plan('villa')],
    featured: true,
  },
  {
    slug: 'corniche-sky-penthouse',
    title: L('Corniche Sky Penthouse', 'بنتهاوس سماء الكورنيش'),
    description: L(
      'The whole 31st floor of a tower on the north Corniche. Glass on three sides frames the Red Sea to the west and the city to the east.\n\nFour en-suite bedrooms, a family room and a show kitchen with a service kitchen behind it. Two private lifts open into the hall.',
      'الدور الحادي والثلاثون كاملاً في برج على الكورنيش الشمالي. زجاج من ثلاث جهات يطل على البحر الأحمر غرباً وعلى المدينة شرقاً.\n\nأربع غرف نوم بحمامات خاصة وغرفة عائلية ومطبخ رئيسي خلفه مطبخ خدمة. ويصل مصعدان خاصان إلى بهو الشقة.',
    ),
    price_sar: 8250000,
    type: 'penthouse',
    status: 'reserved',
    city: city.jeddah,
    district: L('Ash Shati', 'الشاطئ'),
    bedrooms: 4,
    bathrooms: 5,
    garage: 3,
    area_sqm: 465,
    features: ['sea_view', 'elevator', 'city_view', 'gym', 'security', 'maid_room'],
    geo: { lat: 21.6031, lng: 39.1086 },
    gallery: [photo('listings/corniche-penthouse'), ...room('salon', 'sitting', 'bedroom')],
    floorplans: [plan('3br')],
    featured: true,
  },
  {
    slug: 'malqa-garden-townhouse',
    title: L('Malqa Garden Townhouse', 'تاون هاوس حديقة الملقا'),
    description: L(
      'A corner townhouse on a quiet street in Al Malqa, with a lawn at the front and a paved court behind.\n\nFour bedrooms over two floors and a study that works as a fifth. Schools, a mosque and the neighbourhood park are within a ten-minute walk.',
      'تاون هاوس على زاوية في شارع هادئ بالملقا، بمسطح أخضر أمامه وفناء مرصوف خلفه.\n\nأربع غرف نوم على دورين، ومكتب يصلح غرفةً خامسة. المدارس والمسجد وحديقة الحي على بعد عشر دقائق سيراً.',
    ),
    price_sar: 3450000,
    type: 'townhouse',
    status: 'available',
    city: city.riyadh,
    district: L('Al Malqa', 'الملقا'),
    bedrooms: 4,
    bathrooms: 5,
    garage: 2,
    area_sqm: 335,
    land_area_sqm: 300,
    features: ['garden', 'maid_room', 'central_ac', 'kitchen', 'parking'],
    geo: { lat: 24.8093, lng: 46.6117 },
    gallery: [photo('listings/malqa-townhouse'), ...room('family', 'warm', 'bedroom')],
    floorplans: [plan('townhouse')],
    featured: false,
  },
  {
    slug: 'diriyah-brick-duplex',
    title: L('Diriyah Brick Duplex', 'دوبلكس الدرعية'),
    description: L(
      'White render over warm brick, five minutes from At-Turaif. A pergola joins the living room to a walled terrace.\n\nThree bedrooms upstairs, a majlis and a guest bedroom below, and a roof terrace that looks across the wadi.',
      'بياض فوق طوب دافئ على بعد خمس دقائق من حي الطريف. تصل المظلة الخشبية غرفة المعيشة بشرفة مسوّرة.\n\nثلاث غرف نوم في الأعلى، ومجلس وغرفة ضيوف في الأسفل، وسطح يطل على الوادي.',
    ),
    price_sar: 4200000,
    type: 'duplex',
    status: 'available',
    city: city.diriyah,
    district: L('Al Bujairi', 'البجيري'),
    bedrooms: 4,
    bathrooms: 4,
    garage: 2,
    area_sqm: 360,
    land_area_sqm: 380,
    features: ['roof', 'majlis', 'garden', 'central_ac', 'smart_home'],
    geo: { lat: 24.7371, lng: 46.5751 },
    gallery: [photo('listings/diriyah-duplex'), ...room('warm', 'gallery', 'sitting')],
    floorplans: [plan('3br')],
    featured: false,
  },
  {
    slug: 'grand-baie-villa',
    title: L('Grand Baie Villa', 'فيلا غراند باي'),
    description: L(
      'A white villa two streets back from the lagoon in Grand Baie, arranged around a lap pool and an outdoor lounge.\n\nSold freehold under the island’s scheme for overseas buyers, with a residence permit for the owner’s family. Fully furnished.',
      'فيلا بيضاء على بعد شارعين من البحيرة الشاطئية في غراند باي، تتوزع حول مسبح طولي وجلسة خارجية.\n\nتُباع بتملك حر ضمن برنامج الجزيرة للمشترين من الخارج، مع إقامة لعائلة المالك. مفروشة بالكامل.',
    ),
    price_sar: 6900000,
    type: 'villa',
    status: 'available',
    city: city.mauritius,
    district: L('Grand Baie', 'غراند باي'),
    bedrooms: 4,
    bathrooms: 4,
    garage: 2,
    area_sqm: 390,
    land_area_sqm: 850,
    features: ['pool', 'garden', 'furnished', 'security', 'parking'],
    geo: { lat: -20.0089, lng: 57.5812 },
    gallery: [photo('listings/grand-baie'), ...room('lounge', 'living', 'terrace')],
    floorplans: [plan('townhouse')],
    featured: true,
  },
  {
    slug: 'tamarin-infinity-villa',
    title: L('Tamarin Infinity Villa', 'فيلا أفق تامارين'),
    description: L(
      'On the hillside above Tamarin Bay, with an infinity pool that runs the full width of the terrace.\n\nThree bedrooms face the water, each with its own shaded deck. The surf beach is six minutes away by car.',
      'على سفح يطل على خليج تامارين، بمسبح لا متناهٍ يمتد على عرض الشرفة كاملاً.\n\nثلاث غرف نوم تواجه الماء، ولكل منها جلسة مظللة خاصة. ويبعد شاطئ ركوب الأمواج ست دقائق بالسيارة.',
    ),
    price_sar: 5600000,
    type: 'villa',
    status: 'available',
    city: city.mauritius,
    district: L('Tamarin', 'تامارين'),
    bedrooms: 3,
    bathrooms: 4,
    garage: 2,
    area_sqm: 310,
    land_area_sqm: 720,
    features: ['sea_view', 'pool', 'balcony', 'furnished', 'smart_home'],
    geo: { lat: -20.3256, lng: 57.3778 },
    gallery: [photo('listings/tamarin-infinity'), ...room('terrace', 'lounge', 'bedroom')],
    floorplans: [plan('3br')],
    featured: true,
  },
  {
    slug: 'dusk-estate',
    title: L('Dusk Estate', 'منزل الغسق'),
    description: L(
      'A single-storey estate on the edge of Wadi Hanifah, planned so that every room looks on to water or palms.\n\nThe main house has five bedrooms. A pool pavilion with its own kitchen serves as a second majlis on winter evenings.',
      'منزل واسع من دور واحد على طرف وادي حنيفة، صُمم لتطل كل غرفة فيه على الماء أو النخيل.\n\nيضم المنزل الرئيسي خمس غرف نوم. وتصلح استراحة المسبح بمطبخها المستقل مجلساً ثانياً في أمسيات الشتاء.',
    ),
    price_sar: 18750000,
    type: 'villa',
    status: 'available',
    city: city.diriyah,
    district: L('Wadi Hanifah', 'وادي حنيفة'),
    bedrooms: 5,
    bathrooms: 7,
    garage: 5,
    area_sqm: 940,
    land_area_sqm: 2400,
    features: ['pool', 'majlis', 'garden', 'annex', 'gym', 'smart_home', 'driver_room', 'maid_room'],
    geo: { lat: 24.7295, lng: 46.5688 },
    gallery: [photo('listings/dusk-estate'), photo('pages/listings'), ...room('gallery', 'salon', 'bedroom')],
    floorplans: [plan('villa')],
    featured: true,
  },
  {
    slug: 'khobar-corniche-apartment',
    title: L('Khobar Corniche Apartment', 'شقة كورنيش الخبر'),
    description: L(
      'Two bright bedrooms and an open living room with oak floors, one street from the Khobar corniche.\n\nLet furnished on a yearly contract. Rent includes the gym, one parking space and maintenance.',
      'غرفتا نوم مضيئتان ومعيشة مفتوحة بأرضية من البلوط، على بعد شارع واحد من كورنيش الخبر.\n\nتؤجر مفروشة بعقد سنوي. ويشمل الإيجار النادي الرياضي وموقف سيارة والصيانة.',
    ),
    purpose: 'rent',
    rent_period: 'yearly',
    price_sar: 98000,
    type: 'apartment',
    status: 'available',
    city: city.khobar,
    district: L('Al Corniche', 'الكورنيش'),
    bedrooms: 2,
    bathrooms: 3,
    garage: 1,
    area_sqm: 148,
    features: ['furnished', 'elevator', 'gym', 'balcony', 'security'],
    geo: { lat: 26.2946, lng: 50.2222 },
    gallery: [photo('listings/khobar-apartment'), ...room('sitting', 'warm', 'bedroom')],
    floorplans: [plan('2br')],
    featured: false,
  },
  {
    slug: 'blue-bay-estate',
    title: L('Blue Bay Estate', 'منزل بلو باي'),
    description: L(
      'A white estate on its own point of land in the south-east of Mauritius, beside the Blue Bay marine park.\n\nSix suites in three pavilions, a jetty and a kitchen garden. Sold in October to a family from Jeddah.',
      'منزل أبيض على لسان خاص من اليابسة في جنوب شرق موريشيوس، بجوار محمية بلو باي البحرية.\n\nستة أجنحة موزعة على ثلاثة مبانٍ، ومرسى وحديقة للمطبخ. بيع في أكتوبر لعائلة من جدة.',
    ),
    price_sar: 21000000,
    type: 'villa',
    status: 'sold',
    city: city.mauritius,
    district: L('Blue Bay', 'بلو باي'),
    bedrooms: 6,
    bathrooms: 8,
    garage: 4,
    area_sqm: 860,
    land_area_sqm: 3100,
    features: ['sea_view', 'pool', 'garden', 'annex', 'furnished', 'security'],
    geo: { lat: -20.4447, lng: 57.7093 },
    gallery: [photo('listings/blue-bay'), ...room('terrace', 'family', 'lounge')],
    floorplans: [plan('villa')],
    featured: false,
  },
].map((property, i) => ({ property_id: i + 1, purpose: 'sale', rent_period: null, ...property }));

// ---------- Five projects ----------

const TYPES = {
  '1br': [L('One-bedroom residence', 'وحدة بغرفة نوم'), 1, '1br', 84],
  '2br': [L('Two-bedroom residence', 'وحدة بغرفتي نوم'), 2, '2br', 138],
  '3br': [L('Three-bedroom residence', 'وحدة بثلاث غرف نوم'), 3, '3br', 196],
  townhouse: [L('Garden townhouse', 'تاون هاوس بحديقة'), 4, 'townhouse', 288],
  penthouse: [L('Penthouse', 'بنتهاوس'), 4, 'villa', 372],
};
const unitTypes = (...ids) =>
  ids.map((id) => ({ id, label: TYPES[id][0], bedrooms: TYPES[id][1], floorplan: plan(TYPES[id][2]) }));

/** `floors` × `types` homes; prices per square metre rise 1.2% a floor. `free` is the share still for sale. */
function units(code, { floors, start = 1, types, sqm, free, seed }) {
  const random = rng(seed);
  return Array.from({ length: floors }, (_, f) =>
    types.map((type, i) => {
      const area = TYPES[type][3] + Math.round(random() * 14);
      const roll = random();
      return {
        id: `${code}-${f + start}${String(i + 1).padStart(2, '0')}`,
        type,
        floor: f + start,
        area_sqm: area,
        price_sar: Math.round((area * sqm * (1 + f * 0.012)) / 5000) * 5000,
        status: roll < free ? 'available' : roll < free + 0.18 ? 'reserved' : 'sold',
        floorplan: plan(TYPES[type][2]),
      };
    }),
  ).flat();
}

const step = (date, percent, en, ar, image) => ({ date, percent, caption: L(en, ar), media: [photo(image)] });

const projects = [
  {
    slug: 'the-vantage',
    name: L('The Vantage', 'ذا فانتج'),
    summary: L(
      'A dark-glass tower of one- to three-bedroom homes above the trees of north Riyadh, with penthouses at the top.',
      'برج زجاجي داكن من الوحدات بغرفة إلى ثلاث غرف فوق أشجار شمال الرياض، وفي أعلاه شقق بنتهاوس.',
    ),
    description: L(
      'The Vantage stands on the last plot before the escarpment in Hittin, so the view west will stay open. Homes are planned around one long living room, with bedrooms on the quiet side.\n\nResidents share a 25-metre pool, a gym and a lobby with a café. Two basement levels hold parking for every home.',
      'يقع ذا فانتج على آخر قطعة قبل حافة الجبل في حطين، فتبقى الإطلالة الغربية مفتوحة. وُزعت الوحدات حول صالة معيشة طويلة، وغرف النوم في الجهة الهادئة.\n\nيتشارك السكان مسبحاً بطول 25 متراً ونادياً رياضياً وبهواً فيه مقهى. ويوفر طابقا القبو موقفاً لكل وحدة.',
    ),
    status: 'under-construction',
    city: city.riyadh,
    district: L('Hittin', 'حطين'),
    geo: { lat: 24.7689, lng: 46.5968 },
    handover: '2027-Q4',
    cover: photo('projects/vantage'),
    gallery: [photo('projects/lobby'), ...room('salon', 'living', 'bedroom', 'sitting')],
    unitTypes: unitTypes('1br', '2br', '3br', 'penthouse'),
    units: [
      ...units('V', { floors: 7, start: 4, types: ['1br', '2br', '3br', '2br'], sqm: 10800, free: 0.36, seed: 11 }),
      ...units('VP', { floors: 1, start: 22, types: ['penthouse', 'penthouse'], sqm: 15500, free: 0.7, seed: 5 }),
    ],
    paymentPlans: PAYMENT_PLANS,
    progress: [
      step('2026-02', 12, 'Ground works and basement', 'أعمال الأرض والقبو', 'progress/cranes'),
      step('2026-07', 34, 'Frame at floor nine', 'الهيكل عند الطابق التاسع', 'progress/structure'),
      step('2026-11', 56, 'First façade panels fixed', 'تركيب أول ألواح الواجهة', 'projects/facade'),
    ],
    amenities: ['pool', 'gym', 'concierge', 'parking', 'security', 'mosque', 'smart'],
  },
  {
    slug: 'the-peninsula',
    name: L('The Peninsula', 'ذا بنينسولا'),
    summary: L(
      'A curved tower on the Jeddah waterfront where every home has a wraparound balcony facing the sea.',
      'برج منحنٍ على واجهة جدة البحرية، ولكل وحدة فيه شرفة ملتفة تواجه البحر.',
    ),
    description: L(
      'The curve of The Peninsula turns each living room towards the water and keeps neighbours out of sight. Balconies are three metres deep, enough for a dining table in the shade.\n\nThe ground floor opens to the public promenade, with a separate residents’ entrance on the garden side.',
      'يوجّه انحناء ذا بنينسولا كل صالة نحو الماء ويحفظ خصوصية الجيران. عمق الشرفات ثلاثة أمتار، يتسع لطاولة طعام في الظل.\n\nينفتح الدور الأرضي على الممشى البحري، وللسكان مدخل مستقل من جهة الحديقة.',
    ),
    status: 'launching',
    city: city.jeddah,
    district: L('Ash Shati', 'الشاطئ'),
    geo: { lat: 21.5964, lng: 39.1107 },
    handover: '2028-Q3',
    cover: photo('projects/peninsula'),
    gallery: [photo('projects/facade'), ...room('lounge', 'terrace', 'family', 'bedroom')],
    unitTypes: unitTypes('2br', '3br', 'penthouse'),
    units: [
      ...units('P', { floors: 6, start: 3, types: ['2br', '3br', '2br'], sqm: 13200, free: 0.62, seed: 23 }),
      ...units('PP', { floors: 1, start: 28, types: ['penthouse', 'penthouse'], sqm: 18200, free: 0.8, seed: 8 }),
    ],
    paymentPlans: PAYMENT_PLANS,
    progress: [step('2026-10', 6, 'Site cleared and piling begun', 'تجهيز الموقع وبدء الأساسات', 'progress/cranes')],
    amenities: ['pool', 'spa', 'gym', 'concierge', 'retail', 'parking'],
  },
  {
    slug: 'west-bay-residences',
    name: L('West Bay Residences', 'وست باي ريزيدنسز'),
    summary: L(
      'A round white tower in Al Khobar, two minutes from the corniche, with homes of one to three bedrooms.',
      'برج أبيض دائري في الخبر على بعد دقيقتين من الكورنيش، بوحدات من غرفة إلى ثلاث غرف.',
    ),
    description: L(
      'West Bay is a round building with four homes to a floor, so each one is a corner. Continuous balconies shade the glass below them and cut cooling bills.\n\nThe finishes are done and the first owners collect their keys in spring.',
      'وست باي مبنى دائري بأربع وحدات في كل طابق، فكل وحدة فيه زاوية. وتظلّل الشرفات المتصلة الزجاج أسفلها وتخفض تكلفة التبريد.\n\nاكتملت التشطيبات، ويستلم أوائل الملاك مفاتيحهم في الربيع.',
    ),
    status: 'under-construction',
    city: city.khobar,
    district: L('Al Corniche', 'الكورنيش'),
    geo: { lat: 26.2989, lng: 50.2201 },
    handover: '2027-Q1',
    cover: photo('projects/west-bay'),
    gallery: [photo('projects/lobby'), ...room('warm', 'sitting', 'bedroom')],
    unitTypes: unitTypes('1br', '2br', '3br'),
    units: units('W', { floors: 7, start: 2, types: ['1br', '2br', '2br', '3br'], sqm: 8600, free: 0.24, seed: 37 }),
    paymentPlans: [PAYMENT_PLANS[1]],
    progress: [
      step('2025-09', 40, 'Frame topped out', 'اكتمال الهيكل', 'progress/structure'),
      step('2026-04', 71, 'Balconies and glazing complete', 'اكتمال الشرفات والزجاج', 'projects/facade'),
      step('2026-12', 94, 'Lobby and homes finished', 'اكتمال البهو والوحدات', 'projects/lobby'),
    ],
    amenities: ['pool', 'gym', 'parking', 'security', 'kids'],
  },
  {
    slug: 'wadi-edge',
    name: L('Wadi Edge', 'حافة الوادي'),
    summary: L(
      'Stone apartments and garden townhouses among palms in Diriyah, a short walk from At-Turaif.',
      'شقق حجرية وبيوت بحدائق بين النخيل في الدرعية، على مسافة قصيرة من حي الطريف.',
    ),
    description: L(
      'Wadi Edge is built low, four floors at most, in the same warm stone as the old town. The townhouses have walled gardens; the apartments share a palm court.\n\nCars stay underground, so children can walk from the front door to the park.',
      'بُني حافة الوادي منخفضاً بأربعة أدوار على الأكثر، وبالحجر الدافئ نفسه الذي بُنيت به البلدة القديمة. لبيوت التاون هاوس حدائق مسوّرة، وتتشارك الشقق فناءً من النخيل.\n\nتبقى السيارات تحت الأرض، فيمشي الأطفال من باب المنزل إلى الحديقة.',
    ),
    status: 'off-plan',
    city: city.diriyah,
    district: L('Al Bujairi', 'البجيري'),
    geo: { lat: 24.7344, lng: 46.5779 },
    handover: '2028-Q4',
    cover: photo('projects/wadi-edge'),
    gallery: [photo('listings/diriyah-duplex'), ...room('gallery', 'warm', 'family')],
    unitTypes: unitTypes('2br', '3br', 'townhouse'),
    units: units('E', { floors: 4, types: ['2br', '3br', '2br', 'townhouse'], sqm: 11600, free: 0.7, seed: 41 }).map(
      (unit) => {
        const { floor, ...home } = unit;
        return home.type === 'townhouse' ? home : { ...home, floor };
      },
    ),
    paymentPlans: PAYMENT_PLANS,
    progress: [step('2026-12', 3, 'Site survey and permits', 'مسح الموقع والتصاريح', 'projects/wadi-edge')],
    amenities: ['park', 'mosque', 'kids', 'clubhouse', 'parking', 'security'],
  },
  {
    slug: 'tamarin-bay-towers',
    name: L('Tamarin Bay', 'تامارين باي'),
    summary: L(
      'Two white towers above Tamarin Bay in Mauritius, delivered and lived in, with a few ready homes left.',
      'برجان أبيضان فوق خليج تامارين في موريشيوس، سُلّما ويسكنهما ملاكهما، وبقيت فيهما وحدات قليلة جاهزة.',
    ),
    description: L(
      'The woven façade of Tamarin Bay lets the trade wind through and keeps the afternoon sun off the rooms. Every home has a view of the bay or the mountain behind it.\n\nOverseas buyers can own freehold here. Our Mauritius office handles the permit, the bank and the rental programme.',
      'تسمح الواجهة المنسوجة في تامارين باي بمرور الرياح التجارية وتحجب شمس العصر عن الغرف. ولكل وحدة إطلالة على الخليج أو الجبل خلفه.\n\nيمكن للمشترين من الخارج التملك الحر هنا. ويتولى مكتبنا في موريشيوس التصريح والبنك وبرنامج التأجير.',
    ),
    status: 'delivered',
    city: city.mauritius,
    district: L('Tamarin', 'تامارين'),
    geo: { lat: -20.3275, lng: 57.3741 },
    handover: '2026-Q2',
    cover: photo('projects/tamarin'),
    gallery: [...room('terrace', 'lounge', 'living', 'bedroom')],
    unitTypes: unitTypes('1br', '2br', '3br'),
    units: units('T', { floors: 6, start: 2, types: ['1br', '2br', '3br', '2br'], sqm: 9400, free: 0.17, seed: 59 }),
    paymentPlans: [],
    progress: [
      step('2024-11', 30, 'Frame of the first tower', 'هيكل البرج الأول', 'progress/structure'),
      step('2025-10', 75, 'Façade complete on both towers', 'اكتمال واجهة البرجين', 'projects/facade'),
      step('2026-05', 100, 'Keys handed over', 'تسليم المفاتيح', 'projects/tamarin'),
    ],
    amenities: ['pool', 'gym', 'park', 'security', 'parking'],
  },
];

// ---------- People ----------

const tel = (number, shown) => ({ label: shown, href: `tel:${number}` });
const mail = (address) => ({ label: address, href: `mailto:${address}` });
const people = [
  {
    photo: photo('team/1'),
    name: L('Abdulrahman Al Faris', 'عبدالرحمن الفارس'),
    role: L('Founder and chairman', 'المؤسس ورئيس مجلس الإدارة'),
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    phone: tel('+966500000001', '+966 50 000 0001'),
    email: mail('faris@heritage.example'),
  },
  {
    photo: photo('team/2'),
    name: L('Leen Haddad', 'لين حداد'),
    role: L('Private homes, Riyadh and Diriyah', 'المنازل الخاصة، الرياض والدرعية'),
    languages: L('Arabic, English, French', 'العربية والإنجليزية والفرنسية'),
    phone: tel('+966500000002', '+966 50 000 0002'),
    email: mail('leen@heritage.example'),
  },
  {
    photo: photo('team/3'),
    name: L('Yousef Karam', 'يوسف كرم'),
    role: L('Coastal homes, Jeddah and Al Khobar', 'المنازل الساحلية، جدة والخبر'),
    languages: L('Arabic, English', 'العربية والإنجليزية'),
    phone: tel('+966500000003', '+966 50 000 0003'),
    email: mail('yousef@heritage.example'),
  },
  {
    photo: photo('team/4'),
    name: L('Maya Ramgoolam', 'مايا رامغولام'),
    role: L('Mauritius and overseas buyers', 'موريشيوس والمشترون من الخارج'),
    languages: L('English, French, Creole', 'الإنجليزية والفرنسية والكريولية'),
    phone: tel('+23050000004', '+230 5000 0004'),
    email: mail('maya@heritage.example'),
  },
];

// ---------- Forms ----------

const base = developerForms('Heritage Estates', 'تراث العقارية');
const option = (value, en, ar) => ({ value, label: L(en, ar) });
const NAME = { name: 'name', kind: 'text', required: true, label: L('Full name', 'الاسم الكامل') };
const PHONE = {
  name: 'phone',
  kind: 'phone',
  required: true,
  label: L('Mobile', 'الجوال'),
  placeholder: L('+966 5x xxx xxxx', '‎+966 5x xxx xxxx'),
};
const EMAIL = { name: 'email', kind: 'email', label: L('Email', 'البريد الإلكتروني') };
const consent = L('I agree to be contacted about my enquiry.', 'أوافق على التواصل معي بخصوص استفساري.');
const forms = {
  enquiry: {
    purpose: 'contact',
    title: L('Send an enquiry', 'أرسل استفساراً'),
    fields: [
      NAME,
      PHONE,
      EMAIL,
      { name: 'type', kind: 'select', optionsFrom: 'properties.types', label: L('Property type', 'نوع العقار') },
      {
        name: 'budget',
        kind: 'select',
        label: L('Budget', 'الميزانية'),
        options: [
          option('under-1m', 'Under 1 million', 'أقل من مليون'),
          option('1m-3m', '1 to 3 million', 'من 1 إلى 3 ملايين'),
          option('3m-7m', '3 to 7 million', 'من 3 إلى 7 ملايين'),
          option('7m-15m', '7 to 15 million', 'من 7 إلى 15 مليوناً'),
          option('over-15m', 'Over 15 million', 'أكثر من 15 مليوناً'),
        ],
      },
      {
        name: 'currency',
        kind: 'select',
        label: L('Currency', 'العملة'),
        options: [
          option('SAR', 'SAR, Saudi riyal', 'ريال سعودي'),
          option('USD', 'USD, US dollar', 'دولار أمريكي'),
          option('EUR', 'EUR, euro', 'يورو'),
          option('MUR', 'MUR, Mauritian rupee', 'روبية موريشية'),
        ],
      },
      { name: 'message', kind: 'textarea', label: L('What are you looking for?', 'ما الذي تبحث عنه؟') },
    ],
    submitLabel: L('Send enquiry', 'أرسل الاستفسار'),
    success: L(
      'Thank you. An adviser will reply within one working day.',
      'شكراً لك. سيرد عليك أحد المستشارين خلال يوم عمل.',
    ),
    consent,
    erp: { category: 'buyer', opportunity_stage: 'new', tag: 'contact' },
  },
  'register-interest': {
    ...base['register-interest'],
    fields: [
      NAME,
      PHONE,
      EMAIL,
      { name: 'unit_type', kind: 'select', optionsFrom: 'units.types', label: L('Home type', 'نوع الوحدة') },
      { name: 'unit', kind: 'text', label: L('Unit number (optional)', 'رقم الوحدة (اختياري)') },
    ],
    submitLabel: L('Register interest', 'سجّل اهتمامك'),
  },
  viewing: {
    purpose: 'viewing',
    title: L('Book a viewing', 'احجز معاينة'),
    intro: L('Choose a day and we will call to agree the time.', 'اختر اليوم وسنتصل بك للاتفاق على الوقت.'),
    fields: [NAME, PHONE, { name: 'date', kind: 'date', label: L('Preferred day', 'اليوم المفضل') }],
    submitLabel: L('Request viewing', 'اطلب المعاينة'),
    success: L('Thank you. We will call you to confirm the viewing.', 'شكراً لك. سنتصل بك لتأكيد موعد المعاينة.'),
    erp: { category: 'buyer', opportunity_stage: 'hot', tag: 'viewing' },
  },
  newsletter: {
    purpose: 'contact',
    title: L('Newsletter', 'النشرة البريدية'),
    fields: [
      { ...NAME, label: L('Name', 'الاسم') },
      { ...EMAIL, required: true },
    ],
    submitLabel: L('Subscribe', 'اشترك'),
    success: L('Thank you. The next letter is on its way to you.', 'شكراً لك. ستصلك النشرة القادمة.'),
    erp: { category: 'buyer', tag: 'newsletter' },
  },
};

// ---------- Pages ----------

const one = (slug) => ({ ids: [slug] });
const section = (uid, type, data = {}) => ({ uid, type, data });
const region = (en, ar) => ({ link: link(en, ar, `/properties?city=${encodeURIComponent(en)}`) });

const footer = () =>
  section('footer', 'he-footer', {
    newsletterTitle: L('New homes, once a month', 'منازل جديدة، مرة كل شهر'),
    newsletterText: L(
      'A short letter with the month’s new listings and project launches.',
      'رسالة قصيرة بأحدث العقارات وإطلاقات المشاريع خلال الشهر.',
    ),
    form: 'newsletter',
    peopleTitle: L('Speak to our team', 'تحدث إلى فريقنا'),
    people: people.slice(1).map(({ name, role, phone }) => ({ name, role, phone })),
    regionsTitle: L('Homes by region', 'المنازل حسب المنطقة'),
    regions: [
      region('Riyadh', 'الرياض'),
      region('Diriyah', 'الدرعية'),
      region('Jeddah', 'جدة'),
      region('Al Khobar', 'الخبر'),
      region('Mauritius', 'موريشيوس'),
    ],
  });
const agents = (layout, title, intro, list = people) =>
  section('agents', 'he-agents', {
    eyebrow: L('Our people', 'فريقنا'),
    title,
    ...(intro ? { intro } : {}),
    layout,
    people: list,
  });
const cta = (image) =>
  section('cta', 'cta-banner', {
    title: L('Ready to Find Your Dream Property?', 'هل أنت مستعد للعثور على عقار أحلامك؟'),
    text: L(
      'Tell us how you want to live and an adviser will send a shortlist within two days.',
      'أخبرنا كيف تريد أن تعيش، وسيرسل لك أحد المستشارين قائمة مختارة خلال يومين.',
    ),
    cta: link('Talk to an adviser', 'تحدث إلى مستشار', '/contact'),
    secondaryCta: link('Browse properties', 'تصفّح العقارات', '/properties'),
    ...(image ? { image } : {}),
  });

const pages = {
  home: {
    sections: [
      section('hero', 'he-hero', {
        slides: [
          {
            image: photo('hero/dusk'),
            alt: L(
              'A low white villa with a lit pool under a violet evening sky',
              'فيلا بيضاء منخفضة بمسبح مضاء تحت سماء مسائية بنفسجية',
            ),
            eyebrow: L('Riyadh and Diriyah', 'الرياض والدرعية'),
            title: L('Homes worth passing on', 'منازل تستحق أن تُورَّث'),
            text: L(
              'We build, sell and look after fine homes in Saudi Arabia and Mauritius.',
              'نبني المنازل الراقية ونبيعها ونعتني بها في السعودية وموريشيوس.',
            ),
            cta: link('Browse properties', 'تصفّح العقارات', '/properties'),
            property: one('dusk-estate'),
          },
          {
            image: photo('hero/palms'),
            alt: L('A white residence with timber screens behind tall palms', 'منزل أبيض بمشربيات خشبية خلف نخيل طويل'),
            eyebrow: L('New to the market', 'جديد في السوق'),
            title: L('Shade, water and room for family', 'ظل وماء ومتسع للعائلة'),
            text: L(
              'Villas in north Riyadh planned around the garden and the majlis.',
              'فلل في شمال الرياض صُممت حول الحديقة والمجلس.',
            ),
            cta: link('See villas', 'شاهد الفلل', '/properties?type=villa'),
            property: one('palm-court-villa'),
          },
          {
            image: photo('hero/lagoon'),
            alt: L('An infinity pool above a blue bay', 'مسبح لا متناهٍ فوق خليج أزرق'),
            eyebrow: L('Mauritius', 'موريشيوس'),
            title: L('A second home on the lagoon', 'منزلك الثاني على البحيرة'),
            text: L(
              'Freehold villas for overseas buyers, with the permit handled for you.',
              'فلل بتملك حر للمشترين من الخارج، ونتولى عنك التصريح.',
            ),
            cta: link('Homes in Mauritius', 'منازل في موريشيوس', '/properties?city=Mauritius'),
            property: one('tamarin-infinity-villa'),
          },
        ],
        rating: 4.9,
        ratingText: L('from 320 client reviews', 'من 320 تقييماً من عملائنا'),
        autoplay: 7,
        showSearch: true,
      }),
      section('services', 'he-services', {
        eyebrow: L('Services', 'خدماتنا'),
        title: L('What We Offer?', 'ماذا نقدّم؟'),
        intro: L(
          'One firm for the search, the purchase and the years after it.',
          'شركة واحدة للبحث والشراء والسنوات التي تليه.',
        ),
        image: photo('about/home'),
        alt: L('A timber pool deck with lanterns at sunset', 'منصة مسبح خشبية بفوانيس عند الغروب'),
        items: [
          {
            title: L('Buying and selling homes', 'شراء المنازل وبيعها'),
            text: L(
              'We visit every home before we list it, agree a fair price from recent sales and stay with you until the deed is signed.',
              'نزور كل منزل قبل عرضه، ونتفق على سعر عادل بناءً على الصفقات الأخيرة، ونبقى معك حتى إفراغ الصك.',
            ),
            cta: link('Browse properties', 'تصفّح العقارات', '/properties'),
          },
          {
            title: L('Our own developments', 'مشاريعنا'),
            text: L(
              'Five projects from Riyadh to Tamarin Bay, each with payment plans held in escrow and monthly progress updates.',
              'خمسة مشاريع من الرياض إلى خليج تامارين، بخطط سداد في حساب ضمان وتحديثات شهرية للتقدم.',
            ),
            cta: link('See projects', 'شاهد المشاريع', '/projects'),
          },
          {
            title: L('Letting and management', 'التأجير وإدارة الأملاك'),
            text: L(
              'We find the tenant, register the contract on Ejar and take care of repairs. You get one statement a month.',
              'نجد المستأجر ونوثق العقد في إيجار ونتولى الصيانة. وتصلك كشوفات شهرية واضحة.',
            ),
            cta: link('Ask about letting', 'اسأل عن التأجير', '/contact'),
          },
          {
            title: L('Buying in Mauritius', 'الشراء في موريشيوس'),
            text: L(
              'Our office in Tamarin handles the residence permit, the notary and the bank, in Arabic, English or French.',
              'يتولى مكتبنا في تامارين تصريح الإقامة والتوثيق والبنك، بالعربية أو الإنجليزية أو الفرنسية.',
            ),
            cta: link('Meet the team', 'تعرّف على الفريق', '/about'),
          },
        ],
      }),
      section('featured', 'he-featured', {
        eyebrow: L('Chosen this month', 'مختارات الشهر'),
        title: L('Featured Properties', 'عقارات مميزة'),
        source: { filter: { featured: true }, limit: 6 },
        cta: link('View all properties', 'عرض جميع العقارات', '/properties'),
      }),
      agents(
        'cards',
        L('Meet Our Expert Agents', 'تعرّف على مستشارينا'),
        L('Each adviser knows a few districts well.', 'كل مستشار يعرف أحياءه معرفة وثيقة.'),
      ),
      cta(),
      footer(),
    ],
  },
  listings: {
    seo: {
      title: L('Properties for sale and rent', 'عقارات للبيع والإيجار'),
      description: L(
        'Villas, penthouses and apartments in Riyadh, Diriyah, Jeddah, Al Khobar and Mauritius.',
        'فلل وبنتهاوس وشقق في الرياض والدرعية وجدة والخبر وموريشيوس.',
      ),
    },
    sections: [
      section('listings-hero', 'page-hero', {
        title: L('Properties', 'العقارات'),
        intro: L(
          'Homes we have visited ourselves, in five places we know well.',
          'منازل زرناها بأنفسنا، في خمسة أماكن نعرفها جيداً.',
        ),
        image: photo('pages/listings'),
      }),
      section('results', 'listings-grid', {
        title: L('Find your home', 'ابحث عن منزلك'),
        source: {},
        filters: true,
        layout: 'grid',
      }),
      cta(photo('listings/courtyard')),
      footer(),
    ],
  },
  property: {
    sections: [
      section('property-hero', 'property-hero', { cta: link('Book a viewing', 'احجز معاينة', '#viewing') }),
      section('details', 'property-details', { form: 'viewing', showMap: true }),
      section('similar', 'he-featured', {
        title: L('More homes to see', 'منازل أخرى'),
        source: { filter: { status: 'available' }, sort: 'featured', limit: 6 },
        cta: link('View all properties', 'عرض جميع العقارات', '/properties'),
      }),
      footer(),
    ],
  },
  projects: {
    seo: {
      title: L('Projects', 'المشاريع'),
      description: L(
        'Five Heritage Estates developments in Saudi Arabia and Mauritius, with live unit availability.',
        'خمسة مشاريع من تراث العقارية في السعودية وموريشيوس، مع الوحدات المتاحة أولاً بأول.',
      ),
    },
    sections: [
      section('projects-hero', 'page-hero', {
        title: L('Projects', 'المشاريع'),
        intro: L(
          'Buildings we plan, build and still answer for years later.',
          'مبانٍ نخططها ونبنيها ونبقى مسؤولين عنها بعد سنوات.',
        ),
        image: photo('pages/projects'),
      }),
      section('projects', 'projects-grid', { source: {}, layout: 'grid' }),
      section('numbers', 'stats', {
        items: [
          stat(5, '', 'Projects', 'مشاريع'),
          stat(1240, '', 'Homes delivered', 'منزل تم تسليمه'),
          stat(98, '%', 'Handed over on time', 'سُلّمت في موعدها'),
          stat(10, '', 'Years of structural warranty', 'سنوات ضمان على الهيكل'),
        ],
      }),
      cta(photo('interiors/gallery')),
      footer(),
    ],
  },
  project: {
    sections: [
      section('project-hero', 'he-project-hero', {
        cta: link('Register interest', 'سجّل اهتمامك', '#register'),
        cta2: link('See available units', 'اعرض الوحدات المتاحة', '#availability'),
      }),
      section('about', 'he-project-about', {
        title: L('About This Development', 'عن هذا المشروع'),
        cardTitle: L('Development details', 'تفاصيل المشروع'),
        facts: [
          { label: L('Ownership', 'الملكية'), value: L('Freehold', 'تملك حر') },
          { label: L('Payments', 'الدفعات'), value: L('Held in escrow', 'في حساب ضمان') },
        ],
      }),
      section('availability', 'he-availability', {
        title: L('Unit Availability', 'توفّر الوحدات'),
        unitsTitle: L('Available Units', 'الوحدات المتاحة'),
        unitsText: L(
          'Choose a home and we will hold it for 48 hours while you decide.',
          'اختر وحدة وسنحجزها لك 48 ساعة حتى تقرر.',
        ),
        buttonLabel: L('Register interest', 'سجّل اهتمامك'),
      }),
      section('gallery', 'project-gallery', { title: L('Gallery', 'معرض الصور') }),
      section('timeline', 'he-timeline', { title: L('Construction timeline', 'الجدول الزمني للبناء') }),
      section('location', 'he-location', { title: L('Location', 'الموقع') }),
      section('register', 'lead-form', {
        title: L('Register Interest', 'سجّل اهتمامك'),
        intro: L(
          'We will call to answer questions, send the price list and arrange a visit to the show home.',
          'سنتصل بك للإجابة عن أسئلتك وإرسال قائمة الأسعار وترتيب زيارة للوحدة النموذجية.',
        ),
        form: 'register-interest',
        showContact: true,
      }),
      agents('strip', L('Your advisers for this project', 'مستشاروك لهذا المشروع'), null, people.slice(1)),
      footer(),
    ],
  },
  about: {
    seo: {
      title: L('About us', 'من نحن'),
      description: L(
        'A family firm building and selling fine homes since 1998, from Riyadh to Mauritius.',
        'شركة عائلية تبني المنازل الراقية وتبيعها منذ 1998، من الرياض إلى موريشيوس.',
      ),
    },
    sections: [
      section('about-hero', 'page-hero', {
        title: L('About Heritage Estates', 'عن تراث العقارية'),
        intro: L(
          'A family firm that has built and sold homes since 1998.',
          'شركة عائلية تبني المنازل وتبيعها منذ 1998.',
        ),
        image: photo('pages/about'),
      }),
      section('story', 'about-split', {
        title: L('We began with one street in Riyadh', 'بدأنا بشارع واحد في الرياض'),
        body: L(
          'Our first eleven houses stand on a single street in Al Malqa. Nine are still owned by the families who bought them.\n\nThat is how we judge the work: whether people keep a home, and whether their children want it.',
          'منازلنا الأولى أحد عشر منزلاً في شارع واحد بالملقا. وما زالت تسعة منها ملكاً للعائلات التي اشترتها.\n\nبهذا نقيس عملنا: أن يتمسك الناس بمنازلهم، وأن يرغب فيها أبناؤهم.',
        ),
        image: photo('interiors/warm'),
        imageSide: 'end',
        cta: link('See our projects', 'شاهد مشاريعنا', '/projects'),
      }),
      section('leadership', 'he-leader', {
        title: L('Leadership', 'القيادة'),
        photo: people[0].photo,
        name: people[0].name,
        role: people[0].role,
        quote: L(
          'I ask one question of every plan: would I give this house to my daughter?',
          'أسأل عن كل مخطط سؤالاً واحداً: هل أعطي هذا المنزل لابنتي؟',
        ),
        bio: L(
          'Abdulrahman trained as a civil engineer and spent twelve years on building sites before he founded the firm. He still walks every project once a week.',
          'درس عبدالرحمن الهندسة المدنية وأمضى اثني عشر عاماً في مواقع البناء قبل أن يؤسس الشركة. وما زال يتفقد كل مشروع مرة في الأسبوع.',
        ),
      }),
      section('apart', 'he-pillars', {
        title: L('What Sets Us Apart', 'ما يميّزنا'),
        items: [
          {
            icon: 'key',
            title: L('We build what we sell', 'نبني ما نبيع'),
            text: L(
              'Our advisers can ask the engineer, because the engineer works down the corridor.',
              'يستطيع مستشارونا سؤال المهندس مباشرة، فمكتبه في الممر نفسه.',
            ),
          },
          {
            icon: 'chart',
            title: L('Prices you can check', 'أسعار يمكنك التحقق منها'),
            text: L(
              'Every valuation lists the recent sales it is based on, with dates and areas.',
              'يذكر كل تقييم الصفقات الأخيرة التي بُني عليها، بتواريخها ومساحاتها.',
            ),
          },
          {
            icon: 'building',
            title: L('Ten years of cover', 'ضمان لعشر سنوات'),
            text: L(
              'The structure of every home we build is covered for ten years after handover.',
              'هيكل كل منزل نبنيه مضمون عشر سنوات بعد التسليم.',
            ),
          },
          {
            icon: 'map',
            title: L('At home in two countries', 'حضور في بلدين'),
            text: L(
              'Offices in Riyadh, Jeddah and Tamarin, and advisers in four languages.',
              'مكاتب في الرياض وجدة وتامارين، ومستشارون بأربع لغات.',
            ),
          },
        ],
      }),
      section('numbers', 'stats', {
        items: [
          stat(28, '', 'Years in business', 'عاماً من العمل'),
          stat(1240, '', 'Homes delivered', 'منزل تم تسليمه'),
          stat(3, '', 'Offices', 'مكاتب'),
          stat(64, '%', 'Clients who come back or refer', 'من العملاء يعودون أو يرشحوننا'),
        ],
      }),
      section('places', 'he-locations', {
        title: L('Where we work', 'أين نعمل'),
        items: [
          [
            'riyadh',
            'Riyadh',
            'الرياض',
            'Hittin, Al Malqa and Diriyah',
            'حطين والملقا والدرعية',
            'A Riyadh tower framed by palms',
            'برج في الرياض يحيط به النخيل',
          ],
          [
            'jeddah',
            'Jeddah',
            'جدة',
            'The Corniche and Obhur',
            'الكورنيش وأبحر',
            'A white mosque on the Jeddah corniche',
            'مسجد أبيض على كورنيش جدة',
          ],
          [
            'khobar',
            'Al Khobar',
            'الخبر',
            'The corniche and Al Yarmouk',
            'الكورنيش واليرموك',
            'White arches by the sea',
            'أقواس بيضاء على البحر',
          ],
          [
            'mauritius',
            'Mauritius',
            'موريشيوس',
            'Grand Baie, Tamarin and Blue Bay',
            'غراند باي وتامارين وبلو باي',
            'A sand spit in turquoise water',
            'لسان رملي في ماء فيروزي',
          ],
        ].map(([key, en, ar, textEn, textAr, altEn, altAr]) => ({
          image: photo(`locations/${key}`),
          alt: L(altEn, altAr),
          name: L(en, ar),
          text: L(textEn, textAr),
          cta: link('See homes', 'شاهد المنازل', `/properties?city=${encodeURIComponent(en)}`),
        })),
      }),
      agents('cards', L('Meet the advisers', 'تعرّف على المستشارين')),
      cta(photo('listings/obhur-shore')),
      footer(),
    ],
  },
  contact: {
    seo: {
      title: L('Contact us', 'تواصل معنا'),
      description: L(
        'Visit our Riyadh office, call an adviser or send an enquiry with your budget.',
        'زر مكتبنا في الرياض أو اتصل بأحد المستشارين أو أرسل استفساراً بميزانيتك.',
      ),
    },
    sections: [
      section('contact-hero', 'he-contact-hero', {
        title: L('Come and see us', 'تفضل بزيارتنا'),
        text: L('Coffee is ready, and there is parking at the door.', 'القهوة جاهزة، والمواقف أمام الباب.'),
        pinTitle: L('Riyadh office', 'مكتب الرياض'),
        mapEmbed:
          'https://www.openstreetmap.org/export/embed.html?bbox=46.58200%2C24.75700%2C46.62200%2C24.78100&layer=mapnik&marker=24.76900%2C46.60200',
        directions: link(
          'Get directions',
          'احصل على الاتجاهات',
          'https://www.google.com/maps/search/?api=1&query=24.769,46.602',
        ),
      }),
      section('enquiry', 'he-contact', {
        title: L('Send an enquiry', 'أرسل استفساراً'),
        intro: L(
          'The more you tell us, the shorter the list we send back.',
          'كلما أخبرتنا أكثر، كانت القائمة التي نرسلها أدق.',
        ),
        form: 'enquiry',
        detailsTitle: L('Contact details', 'بيانات التواصل'),
        hoursTitle: L('Office hours', 'ساعات العمل'),
        hours: [
          { days: L('Sunday to Thursday', 'الأحد إلى الخميس'), time: L('9:00–18:00', '9:00–18:00') },
          { days: L('Saturday', 'السبت'), time: L('10:00–16:00', '10:00–16:00') },
          { days: L('Friday', 'الجمعة'), time: L('Closed', 'مغلق') },
        ],
      }),
      agents('cards', L('Or call someone directly', 'أو اتصل بأحدنا مباشرة')),
      footer(),
    ],
  },
};

const config = siteConfig({
  id: 'heritage-estates-demo',
  template: 'dev-heritage-estates',
  category: 'developer',
  brand: L('Heritage Estates', 'تراث العقارية'),
  tagline: L('Fine homes in Saudi Arabia and Mauritius', 'منازل راقية في السعودية وموريشيوس'),
  logo: logoLight,
  logoDark,
  faviconRef: favicon,
  email: 'hello@heritage.example',
  address: L('Prince Turki Road, Hittin, Riyadh', 'طريق الأمير تركي، حطين، الرياض'),
  seo: {
    title: L(
      'Heritage Estates | Homes in Riyadh, Jeddah and Mauritius',
      'تراث العقارية | منازل في الرياض وجدة وموريشيوس',
    ),
    description: L(
      'Villas, penthouses and new developments in Saudi Arabia and Mauritius, from a family developer and brokerage.',
      'فلل وبنتهاوس ومشاريع جديدة في السعودية وموريشيوس من مطوّر ووسيط عقاري عائلي.',
    ),
  },
  ogImage: photo('og'),
  forms,
  pages,
  fal: '1100000041',
  cr: '1010000041',
});
config.brand.contact.hours = L('Sun–Thu 9:00–18:00, Sat 10:00–16:00', 'الأحد–الخميس 9:00–18:00، السبت 10:00–16:00');

out.site({ config, content: { projects, properties } });
console.log(`dev-heritage-estates demo written: ${properties.length} properties, ${projects.length} projects`);
