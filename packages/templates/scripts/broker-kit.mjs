// Helpers shared by the four brokerage demos (agent-houzez-*): photos with their descriptions, listings, agents,
// projects, forms and the pages all four have. Each demo passes its own words, photos and people.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { L, PAYMENT_PLANS, PLANS, agentFaq, demoWriter, floorplan, link, rng, siteConfig } from './demo-kit.mjs';

const consent = L('I agree to be contacted about my request.', 'أوافق على التواصل معي بخصوص طلبي.');
const NAME = { name: 'name', kind: 'text', required: true, label: L('Full name', 'الاسم الكامل') };
const PHONE = { name: 'phone', kind: 'phone', required: true, label: L('Mobile number', 'رقم الجوال') };
const EMAIL = { name: 'email', kind: 'email', label: L('Email', 'البريد الإلكتروني') };
const MESSAGE = { name: 'message', kind: 'textarea', label: L('Message', 'الرسالة') };
const TYPE = { name: 'type', kind: 'select', optionsFrom: 'properties.types', label: L('Property type', 'نوع العقار') };
const CITY = { name: 'city', kind: 'select', optionsFrom: 'properties.cities', label: L('City', 'المدينة') };
const option = (value, en, ar) => ({ value, label: L(en, ar) });

/** The forms every design has: enquiry, home estimate, viewing, contact, newsletter and project interest. */
export function brokerForms({ enquiryTitle, enquiryIntro }) {
  return {
    enquiry: {
      purpose: 'contact',
      title: enquiryTitle,
      ...(enquiryIntro ? { intro: enquiryIntro } : {}),
      fields: [NAME, PHONE, EMAIL, MESSAGE],
      submitLabel: L('Send enquiry', 'أرسل الاستفسار'),
      success: L('Thank you. An agent will call you today.', 'شكراً لك. سيتصل بك أحد وكلائنا اليوم.'),
      consent,
      erp: { category: 'buyer', opportunity_stage: 'new', tag: 'contact' },
    },
    valuation: {
      purpose: 'valuation',
      title: L('Request a home estimate', 'اطلب تقديراً لمنزلك'),
      intro: L(
        'A written estimate based on recent sales nearby, within two working days.',
        'تقدير مكتوب يستند إلى الصفقات الحديثة القريبة، خلال يومي عمل.',
      ),
      fields: [
        NAME,
        PHONE,
        TYPE,
        CITY,
        { name: 'district', kind: 'text', label: L('District', 'الحي') },
        {
          name: 'goal',
          kind: 'select',
          label: L('I would like to', 'أرغب في'),
          options: [
            option('sell', 'Sell', 'البيع'),
            option('let', 'Let', 'التأجير'),
            option('know', 'Just know the value', 'معرفة القيمة فقط'),
          ],
        },
      ],
      submitLabel: L('Get my estimate', 'احصل على التقدير'),
      success: L('Thank you. We will call you about your home.', 'شكراً لك. سنتصل بك بخصوص منزلك.'),
      erp: { category: 'owner', opportunity_stage: 'new', tag: 'valuation' },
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
    contact: {
      purpose: 'contact',
      title: L('Send us a message', 'أرسل لنا رسالة'),
      fields: [
        NAME,
        PHONE,
        EMAIL,
        {
          name: 'topic',
          kind: 'select',
          label: L('What is it about?', 'ما موضوع رسالتك؟'),
          options: [
            option('buy', 'Buying a home', 'شراء منزل'),
            option('rent', 'Renting a home', 'استئجار منزل'),
            option('sell', 'Selling or letting', 'البيع أو التأجير'),
            option('other', 'Something else', 'موضوع آخر'),
          ],
        },
        MESSAGE,
      ],
      submitLabel: L('Send message', 'أرسل الرسالة'),
      success: L('Thank you. We will reply within one working day.', 'شكراً لك. سنرد عليك خلال يوم عمل.'),
      consent,
      erp: { category: 'buyer', opportunity_stage: 'new', tag: 'contact' },
    },
    newsletter: {
      purpose: 'contact',
      title: L('Newsletter', 'النشرة البريدية'),
      fields: [
        { ...NAME, label: L('Name', 'الاسم') },
        { ...EMAIL, required: true },
      ],
      submitLabel: L('Subscribe', 'اشترك'),
      success: L('Thank you. You are on the list.', 'شكراً لك. تم اشتراكك.'),
      erp: { category: 'buyer', tag: 'newsletter' },
    },
    'register-interest': {
      purpose: 'register-interest',
      title: L('Register your interest', 'سجّل اهتمامك'),
      fields: [
        NAME,
        PHONE,
        { name: 'unit_type', kind: 'select', optionsFrom: 'units.types', label: L('Home type', 'نوع الوحدة') },
      ],
      submitLabel: L('Register interest', 'سجّل اهتمامك'),
      success: L('Thank you. We will send you prices and plans.', 'شكراً لك. سنرسل لك الأسعار والمخططات.'),
      erp: { category: 'buyer', opportunity_stage: 'new', tag: 'project' },
    },
  };
}

const UNIT_TYPES = {
  '1br': [L('One-bedroom apartment', 'شقة بغرفة نوم'), 1, '1br', 82],
  '2br': [L('Two-bedroom apartment', 'شقة بغرفتي نوم'), 2, '2br', 126],
  '3br': [L('Three-bedroom apartment', 'شقة بثلاث غرف نوم'), 3, '3br', 178],
  townhouse: [L('Townhouse', 'تاون هاوس'), 4, 'townhouse', 274],
  villa: [L('Villa', 'فيلا'), 5, 'villa', 418],
};

/** Everything a demo script needs, bound to its folder. `ink`/`tint` colour the floor plans. */
export function brokerDemo(dir, { ink, tint }) {
  const out = demoWriter(dir);
  const slots = JSON.parse(readFileSync(join(dir, 'unsplash.json'), 'utf8')).slots;
  const photo = (name) => {
    if (!slots[`${name}.jpg`]) throw new Error(`no photo slot "${name}" in ${dir}/unsplash.json`);
    return `media/${name}.jpg`;
  };
  const alt = (name) => slots[`${name}.jpg`].alt;
  for (const [key, rooms] of Object.entries(PLANS)) out.save(`plans/${key}.svg`, floorplan(rooms, ink, tint));
  const plan = (key) => `media/plans/${key}.svg`;

  /** Listings: `gallery` holds photo names, `plan` a floor plan key; the rest are the property's own fields. */
  const listings = (items) =>
    items.map(({ gallery, plan: key, ...item }, i) => ({
      property_id: i + 1,
      purpose: 'sale',
      rent_period: item.purpose === 'rent' ? 'yearly' : null,
      status: 'available',
      featured: true,
      ...item,
      gallery: gallery.map(photo),
      floorplans: key ? [plan(key)] : [],
    }));

  const agents = (items) =>
    items.map((agent, i) => ({
      ...agent,
      photo: photo(`team-${i + 1}`),
      phone: `+96650000001${i}`,
      whatsapp: `+96650000001${i}`,
    }));

  /** Two or three floors of units per type list; about half are still for sale. */
  const units = (code, { floors, types, sqm, seed }) => {
    const random = rng(seed);
    return Array.from({ length: floors }, (_, f) =>
      types.map((type, i) => {
        const area = UNIT_TYPES[type][3] + Math.round(random() * 12);
        const roll = random();
        return {
          id: `${code}-${f + 1}${String(i + 1).padStart(2, '0')}`,
          type,
          floor: f + 1,
          area_sqm: area,
          price_sar: Math.round((area * sqm * (1 + f * 0.015)) / 5000) * 5000,
          status: roll < 0.55 ? 'available' : roll < 0.75 ? 'reserved' : 'sold',
          floorplan: plan(UNIT_TYPES[type][2]),
        };
      }),
    ).flat();
  };
  const project = ({ cover, gallery, types, units: spec, code, ...rest }) => ({
    ...rest,
    cover: photo(cover),
    gallery: gallery.map(photo),
    unitTypes: types.map((id) => ({
      id,
      label: UNIT_TYPES[id][0],
      bedrooms: UNIT_TYPES[id][1],
      floorplan: plan(UNIT_TYPES[id][2]),
    })),
    units: units(code, { types, ...spec }),
    paymentPlans: PAYMENT_PLANS,
    progress: [],
  });
  return { out, photo, alt, plan, listings, agents, project };
}

export const section = (uid, type, data = {}) => ({ uid, type, data });
export const feature = (icon, title, text, href) => ({ icon, title, text, ...(href ? { link: href } : {}) });
export const to = {
  city: (en) => `/properties?city=${encodeURIComponent(en)}`,
  type: (type) => `/properties?type=${type}`,
};

/** The agents as editable cards (the section holds its own copy, so each can be changed on the page). */
export const peopleOf = (agents, count = agents.length) =>
  agents.slice(0, count).map((agent) => ({
    photo: agent.photo,
    name: agent.name,
    role: agent.role,
    verified: true,
    phone: { label: L('Call', 'اتصال'), href: `tel:${agent.phone}` },
    whatsapp: { label: L('WhatsApp', 'واتساب'), href: `https://wa.me/${agent.whatsapp.slice(1)}` },
    email: { label: L('Email', 'بريد'), href: `mailto:${agent.email}` },
    profile: link('View profile', 'عرض الملف', `/agents/${agent.slug}`),
  }));

/** Pages with the same structure in all four designs, in each brand's own words and photos. */
export function commonPages({ copy, image, footer }) {
  const hero = (uid, { eyebrow, title, intro }, picture) =>
    section(uid, 'page-hero', { eyebrow, title, ...(intro ? { intro } : {}), image: picture });
  const mortgage = (title) =>
    section('mortgage', 'mortgage', { title, price: copy.mortgage, down: 20, rate: 5.25, years: 25 });
  const page = (...sections) => ({ sections: [...sections, footer()] });
  return {
    hero,
    page,
    listings: page(
      hero('listings-hero', copy.listings, image.listings),
      section('results', 'listings-grid', {
        title: L('Search and filter', 'ابحث وصفِّ النتائج'),
        source: {},
        filters: true,
        layout: 'grid',
      }),
    ),
    property: page(
      section('property-hero', 'property-hero', {}),
      section('details', 'property-details', { form: 'viewing', showMap: true }),
      mortgage(L('Estimate the monthly payment', 'احسب القسط الشهري')),
      section('similar', 'listings-grid', {
        title: L('Similar homes', 'منازل مشابهة'),
        source: { filter: { status: 'available' }, sort: 'featured', limit: 3 },
        layout: 'grid',
      }),
    ),
    projects: page(
      hero('projects-hero', copy.projects, image.projects),
      section('projects', 'projects-grid', {
        title: L('Now selling', 'معروضة للبيع الآن'),
        source: {},
        layout: 'grid',
      }),
      agentFaq('projects-faq'),
    ),
    project: page(
      section('project-hero', 'project-hero', { cta: link('Register interest', 'سجّل اهتمامك', '#register') }),
      section('overview', 'project-overview', {
        title: L('About the project', 'عن المشروع'),
        showAmenities: true,
      }),
      section('gallery', 'project-gallery', { title: L('Inside and around', 'من الداخل والمحيط') }),
      section('homes', 'unit-types', { title: L('Homes and availability', 'الوحدات والتوفر'), showUnitsTable: true }),
      section('payment', 'payment-plan', { title: L('Payment plans', 'خطط الدفع') }),
      section('register', 'lead-form', {
        title: L('Prices and plans, sent to you', 'الأسعار والمخططات تصلك'),
        form: 'register-interest',
        showContact: true,
      }),
    ),
    agent: page(
      section('profile', 'agent-profile', {
        form: 'enquiry',
        listingsTitle: L('Homes on the market now', 'منازل معروضة الآن'),
      }),
    ),
    contact: page(
      hero('contact-hero', copy.contact, image.contact),
      section('contact-details', 'contact-details', { title: L('Reach the team', 'تواصل مع الفريق') }),
      section('message', 'lead-form', {
        eyebrow: L('Write to us', 'راسلنا'),
        title: copy.contactForm,
        form: 'contact',
        showContact: true,
      }),
      agentFaq('contact-faq'),
    ),
  };
}

export { L, link, siteConfig };
