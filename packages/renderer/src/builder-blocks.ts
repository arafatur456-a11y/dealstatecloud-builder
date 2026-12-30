import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { sectionDefSchema, type LocalizedText, type PageKey, type SectionDef, type SiteConfig } from '@dsb/schema';
import { compactCss } from './assets';
import { loadTemplate, templatesRoot, type LoadedTemplate } from './template';

/**
 * Widgets the visual builder offers in every design, on top of the design's own sections:
 *
 * - blocks defined here (columns of simple widgets, agent card, prices, photo tiles, ROI calculator, …), drawn
 *   with the design's own colours, fonts and buttons;
 * - the shared sections of _core that the design does not use itself (questions, testimonials, mortgage, …).
 *
 * Only the platform loads designs this way (`loadBuilderTemplate`). The designs' folders, the WordPress theme and
 * the exports of designs know nothing of it, and a site that uses none of these gets none of their CSS.
 */

const t = (en: string, ar: string): LocalizedText => ({ en, ar });
type Input = Record<string, unknown>;
const text = (label: LocalizedText, max = 120, more: Input = {}) => ({ kind: 'text', label, max, ...more });
const link = (label = t('Button', 'الزر')) => ({ kind: 'link', label });
const image = (label = t('Photo', 'الصورة')) => ({ kind: 'image', label });
const number = (label: LocalizedText, min: number, max: number, step = 1, more: Input = {}) => ({
  kind: 'number',
  label,
  min,
  max,
  step,
  ...more,
});
const select = (label: LocalizedText, options: [string, string, string][]) => ({
  kind: 'select',
  label,
  required: true,
  options: options.map(([value, en, ar]) => ({ value, label: t(en, ar) })),
});
const head = {
  eyebrow: text(t('Small heading', 'العنوان الصغير'), 60),
  title: text(t('Title', 'العنوان')),
  intro: text(t('Introduction', 'المقدمة'), 300, { multiline: true }),
};

export const COLUMNS_TYPE = 'dsb-columns';
/** Simple widgets that live in a column. */
export const COLUMN_WIDGETS = ['heading', 'text', 'image', 'button', 'spacer', 'divider', 'icon_box'] as const;
export type ColumnWidget = (typeof COLUMN_WIDGETS)[number];

const ICONS: [string, string, string][] = [
  ['home', 'House', 'منزل'],
  ['building', 'Building', 'مبنى'],
  ['villa', 'Villa', 'فيلا'],
  ['key', 'Key', 'مفتاح'],
  ['pin', 'Map pin', 'موقع'],
  ['search', 'Search', 'بحث'],
  ['shield', 'Shield', 'درع'],
  ['handshake', 'Handshake', 'مصافحة'],
  ['headset', 'Headset', 'دعم'],
  ['chart', 'Chart', 'رسم بياني'],
  ['money', 'Money', 'مال'],
  ['calculator', 'Calculator', 'حاسبة'],
  ['people', 'People', 'أشخاص'],
  ['award', 'Award', 'جائزة'],
  ['calendar', 'Calendar', 'تقويم'],
  ['chat', 'Chat', 'محادثة'],
];

const HEAD = `{{#data.hasHead}}<div class="dsb-b__head">
{{#data.eyebrow}}<p class="eyebrow">{{data.eyebrow}}</p>{{/data.eyebrow}}
{{#data.title}}<h2>{{data.title}}</h2>{{/data.title}}
{{#data.intro}}<p class="lead">{{data.intro}}</p>{{/data.intro}}
</div>{{/data.hasHead}}`;

const CSS = {
  shared: `
.dsb-b{padding-block:clamp(2.5rem,6vw,5rem)}
main>.dsb-b:first-child{padding-block-start:calc(var(--header-h,76px) + clamp(3rem,6vw,5rem))}
.dsb-b__head{max-inline-size:60ch;margin-block-end:2rem}
.dsb-b__card{padding:clamp(1.25rem,2.5vw,2rem);border:1px solid var(--c-line);border-radius:var(--radius);background:var(--c-surface);color:var(--c-text)}
.dsb-b__icon{inline-size:2.5rem;block-size:2.5rem;color:var(--c-primary);margin-block-end:.75rem}`,
  columns: `
.dsb-cols{padding-block:clamp(1.25rem,3vw,2.5rem)}
.dsb-cols__grid{display:grid;gap:clamp(1.25rem,3vw,2.5rem)}
.dsb-cols__col{min-inline-size:0;display:flex;flex-direction:column;gap:1rem}
.dsb-cols__col>*{margin-block:0;max-inline-size:100%}
.dsb-cols__col .prose>:last-child{margin-block-end:0}
.dsb-cols__col>figure{margin-inline:0}
.dsb-cols__col>figure img{inline-size:100%;border-radius:var(--radius);object-fit:cover}
.dsb-cols__rule{inline-size:100%;border:0;border-block-start:1px solid var(--c-line)}
.dsb-cols h3,.dsb-cols p{margin-block-end:.5rem}
@media (min-width:768px){.dsb-cols__grid--2{grid-template-columns:repeat(2,minmax(0,1fr))}.dsb-cols__grid--3{grid-template-columns:repeat(3,minmax(0,1fr))}}`,
  agent: `
.dsb-agent{display:grid;gap:1.5rem;align-items:center;max-inline-size:56rem;margin-inline:auto}
.dsb-agent img{inline-size:100%;aspect-ratio:1;object-fit:cover;border-radius:var(--radius)}
.dsb-agent h2{margin-block-end:.25rem}
@media (min-width:640px){.dsb-agent{grid-template-columns:14rem 1fr}}`,
  tiles: `
.dsb-tiles{display:grid;gap:1rem;list-style:none;margin:0;padding:0;grid-template-columns:repeat(auto-fill,minmax(min(100%,15rem),1fr));grid-auto-rows:12rem;grid-auto-flow:dense}
.dsb-tile{position:relative;overflow:hidden;border-radius:var(--radius);background:var(--c-surface-3)}
.dsb-tile img{position:absolute;inset:0;inline-size:100%;block-size:100%;object-fit:cover}
.dsb-tile__body{position:absolute;inset-inline:0;inset-block-end:0;padding:2.5rem 1rem 1rem;color:#fff;background:linear-gradient(transparent,rgb(0 0 0/.78))}
.dsb-tile__body h3{margin:0;color:#fff;font-size:1.25rem}
.dsb-tile__body p{margin:.25rem 0 0;color:#fff;font-size:.9375rem}
@media (min-width:640px){.dsb-tile:nth-child(3n+1){grid-row:span 2}}`,
  prices: `
.dsb-prices{display:grid;gap:1.25rem;list-style:none;margin:0;padding:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))}
.dsb-price{display:flex;flex-direction:column;gap:.75rem}
.dsb-price>*{margin:0}
.dsb-price--featured{border:2px solid var(--c-primary)}
.dsb-price__amount{font-family:var(--font-heading);font-size:clamp(1.5rem,3vw,2.25rem);font-weight:700}
.dsb-price .btn{margin-block-start:auto;align-self:start}`,
  features: `
.dsb-feats{display:grid;gap:1.25rem;list-style:none;margin:0;padding:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,15rem),1fr))}
.dsb-feats h3{margin-block-end:.5rem}
.dsb-feats p{margin:0}`,
  posts: `
.dsb-posts{display:grid;gap:1.25rem;list-style:none;margin:0;padding:0;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr))}
.dsb-post{overflow:hidden;padding:0}
.dsb-post img{inline-size:100%;aspect-ratio:3/2;object-fit:cover}
.dsb-post div{padding:1.25rem}
.dsb-post h3{margin-block-end:.5rem;font-size:1.25rem}
.dsb-post p{margin:0}`,
  row: `
.dsb-row{display:flex;gap:1.25rem;list-style:none;margin:0;padding:0 0 1rem;overflow-x:auto;scroll-snap-type:x proximity}
.dsb-row>li{flex:0 0 min(85%,21rem);scroll-snap-align:start}
.dsb-row__price{font-weight:700;margin-block-start:.5rem!important}`,
  home: `
.dsb-home{position:relative;display:flex;align-items:end;min-block-size:min(80vh,42rem);overflow:hidden;color:#fff;background:#14171d}
.dsb-home__photo{position:absolute;inset:0;inline-size:100%;block-size:100%;object-fit:cover}
.dsb-home::after{content:"";position:absolute;inset:0;background:linear-gradient(transparent 15%,rgb(0 0 0/.8));pointer-events:none}
.dsb-home__body{position:relative;z-index:1;padding-block:6rem 3rem;inline-size:100%}
.dsb-home__body :is(h2,h2 a,p){color:#fff;margin-block:0 .5rem}
.dsb-home__price{font-size:1.5rem;font-weight:700}`,
  footer: `
.dsb-foot{display:grid;gap:2rem;grid-template-columns:repeat(auto-fit,minmax(min(100%,14rem),1fr))}
.dsb-foot h2{font-size:1.125rem;margin-block-end:.75rem}
.dsb-foot ul{list-style:none;margin:0;padding:0;display:grid;gap:.5rem}
.dsb-foot p{margin:0}`,
  roi: `
.dsb-roi{display:grid;gap:clamp(1.25rem,3vw,2.5rem);align-items:start}
.dsb-roi__form{display:grid;gap:1rem}
.dsb-roi__form label{display:grid;gap:.35rem;font-size:.9375rem}
.dsb-roi__form input{inline-size:100%;min-block-size:46px;padding:.6rem .8rem;border:1px solid var(--c-line);border-radius:var(--radius);background:var(--c-surface);color:var(--c-text)}
.dsb-roi__out{margin:0;display:grid;gap:1rem}
.dsb-roi__out dt{font-size:.9375rem}
.dsb-roi__out dd{margin:0;font-family:var(--font-heading);font-size:clamp(1.5rem,3vw,2.25rem);font-weight:700}
@media (min-width:800px){.dsb-roi{grid-template-columns:1.2fr 1fr}.dsb-roi__form{grid-template-columns:1fr 1fr}}`,
};

/** Works without the site's runtime, so adding it changes nothing in dsb.js. The CSP of exports lists its hash. */
const ROI_SCRIPT = `(function(){document.querySelectorAll('[data-dsb-roi]').forEach(function(box){if(box.dataset.ready)return;box.dataset.ready='1';var ar=document.documentElement.lang==='ar',n=document.documentElement.dataset.digits||'latn',loc=(ar?'ar-SA':'en-GB')+'-u-nu-'+n;function v(k){return parseFloat(box.querySelector('[name='+k+']').value)||0}function set(k,x){box.querySelector('[data-roi='+k+']').textContent=x}function run(){var p=v('price'),r=v('rent'),c=v('costs'),g=v('growth'),y=Math.max(1,v('years'));var net=p>0?(r-c)/p*100:0,total=(r-c)*y+p*(Math.pow(1+g/100,y)-1);set('gross',new Intl.NumberFormat(loc,{maximumFractionDigits:1}).format(p>0?r/p*100:0)+'%');set('net',new Intl.NumberFormat(loc,{maximumFractionDigits:1}).format(net)+'%');set('total',new Intl.NumberFormat(loc,{maximumFractionDigits:0}).format(Math.round(total)))}box.addEventListener('input',run)})})()`;

interface Block {
  def: Input;
  markup: string;
  css: (keyof typeof CSS)[];
}

const BLOCKS: Block[] = [
  {
    def: {
      type: COLUMNS_TYPE,
      label: t('Columns', 'أعمدة'),
      description: t('Headings, texts, photos and buttons, side by side.', 'عناوين ونصوص وصور وأزرار، جنباً إلى جنب.'),
      fields: {
        columns: select(t('Columns', 'الأعمدة'), [
          ['c1', 'One', 'عمود'],
          ['c2', 'Two', 'عمودان'],
          ['c3', 'Three', 'ثلاثة'],
        ]),
        items: {
          kind: 'list',
          label: t('Widgets', 'العناصر'),
          itemLabel: t('Widget', 'عنصر'),
          max: 40,
          item: {
            widget: select(t('Kind', 'النوع'), [
              ['heading', 'Heading', 'عنوان'],
              ['text', 'Text', 'نص'],
              ['image', 'Photo', 'صورة'],
              ['button', 'Button', 'زر'],
              ['spacer', 'Empty space', 'مساحة فارغة'],
              ['divider', 'Line', 'خط فاصل'],
              ['icon_box', 'Icon box', 'مربع أيقونة'],
            ]),
            column: number(t('In column', 'في العمود'), 1, 3),
            title: text(t('Heading', 'العنوان'), 160),
            body: { kind: 'richtext', label: t('Text', 'النص'), max: 5000 },
            image: image(),
            alt: text(t('Photo description (for screen readers)', 'وصف الصورة (لقارئات الشاشة)'), 160),
            link: link(),
            icon: select(t('Icon', 'الأيقونة'), ICONS),
            height: number(t('Height', 'الارتفاع'), 4, 400, 4),
          },
        },
      },
      defaults: { columns: 'c1' },
    },
    markup: `<section class="dsb-b dsb-cols" id="{{uid}}"><div class="container"><div class="dsb-cols__grid dsb-cols__grid--{{data.count}}">
{{#data.cols}}<div class="dsb-cols__col" data-dsb-col="{{column}}">
{{#items}}{{#isHeading}}<h2 data-dsb-item="{{at}}">{{title}}</h2>{{/isHeading}}{{#isText}}<div class="prose" data-dsb-item="{{at}}">{{{body}}}</div>{{/isText}}{{#isImage}}<figure data-dsb-item="{{at}}">{{#image}}<img src="{{image}}" alt="{{alt}}" loading="lazy">{{/image}}</figure>{{/isImage}}{{#isButton}}<div data-dsb-item="{{at}}">{{#link}}<a class="btn" href="{{href}}">{{label}}</a>{{/link}}</div>{{/isButton}}{{#isSpacer}}<div data-dsb-item="{{at}}" style="block-size: {{height}}px" aria-hidden="true"></div>{{/isSpacer}}{{#isDivider}}<hr class="dsb-cols__rule" data-dsb-item="{{at}}">{{/isDivider}}{{#isIconBox}}<div class="dsb-b__card" data-dsb-item="{{at}}"><span class="dsb-b__icon" style="display: block">{{> bk-icon}}</span>{{#title}}<h3>{{title}}</h3>{{/title}}<div class="prose">{{{body}}}</div></div>{{/isIconBox}}
{{/items}}</div>
{{/data.cols}}</div></div></section>`,
    css: ['columns'],
  },
  {
    def: {
      type: 'dsb-agent-card',
      label: t('Agent card', 'بطاقة المستشار'),
      fields: {
        image: image(),
        name: text(t('Name', 'الاسم'), 80),
        role: text(t('Job title', 'المسمى الوظيفي'), 80),
        body: { kind: 'richtext', label: t('About', 'نبذة'), max: 1500 },
        cta: link(),
        secondCta: link(t('Second button', 'الزر الثاني')),
      },
      defaults: {
        name: t('Your name', 'اسمك'),
        role: t('Property consultant', 'مستشار عقاري'),
        body: t(
          'Tell visitors who you are, which areas you know best and how you help them.',
          'عرّف الزوار بنفسك وبالمناطق التي تعرفها جيداً وكيف تساعدهم.',
        ),
        cta: { label: t('Contact me', 'تواصل معي'), href: '/contact/' },
      },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container"><div class="dsb-agent dsb-b__card">
{{#data.image}}<img src="{{data.image}}" alt="{{data.name}}" loading="lazy" width="600" height="600">{{/data.image}}
<div>{{#data.name}}<h2>{{data.name}}</h2>{{/data.name}}{{#data.role}}<p class="lead">{{data.role}}</p>{{/data.role}}<div class="prose">{{{data.body}}}</div>
<div class="btn-row">{{#data.cta}}<a class="btn" href="{{href}}">{{label}}</a>{{/data.cta}}{{#data.secondCta}}<a class="btn btn--ghost" href="{{href}}">{{label}}</a>{{/data.secondCta}}</div></div>
</div></div></section>`,
    css: ['agent'],
  },
  {
    def: {
      type: 'dsb-property-hero',
      label: t('One property', 'عقار واحد'),
      description: t('A large photo of one property, with its price.', 'صورة كبيرة لعقار واحد مع سعره.'),
      fields: {
        eyebrow: head.eyebrow,
        source: {
          kind: 'ref',
          label: t('Property', 'العقار'),
          collection: 'properties',
          maxItems: 1,
        },
        cta: link(),
      },
      defaults: {
        source: {},
        eyebrow: t('Featured', 'مميز'),
        cta: { label: t('Arrange a viewing', 'احجز معاينة'), href: '/contact/' },
      },
    },
    markup: `<section class="dsb-home" id="{{uid}}">{{#data.homes}}{{#image}}<img class="dsb-home__photo" src="{{image}}" alt="" loading="lazy">{{/image}}<div class="container dsb-home__body">{{/data.homes}}
{{#data.homes}}{{#data.eyebrow}}<p class="eyebrow">{{data.eyebrow}}</p>{{/data.eyebrow}}<h2>{{#url}}<a href="{{url}}">{{title}}</a>{{/url}}{{^url}}{{title}}{{/url}}</h2><p class="dsb-home__price"><bdi>{{price}}</bdi> {{priceSuffix}}</p><p>{{place}}{{#meta}} · {{meta}}{{/meta}}</p>{{/data.homes}}
{{#data.homes}}{{#data.cta}}<a class="btn" href="{{href}}">{{label}}</a>{{/data.cta}}</div>{{/data.homes}}</section>`,
    css: ['home'],
  },
  {
    def: {
      type: 'dsb-listings-row',
      label: t('Properties, side by side', 'عقارات جنباً إلى جنب'),
      description: t('Your properties in a row visitors can swipe.', 'عقاراتك في صف يمكن للزوار تمريره.'),
      fields: {
        ...head,
        source: { kind: 'ref', label: t('Properties', 'العقارات'), collection: 'properties', maxItems: 24 },
      },
      defaults: { source: {}, title: t('Featured properties', 'عقارات مميزة') },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container">
${HEAD}
<ul class="dsb-row" role="list" tabindex="0">{{#data.homes}}<li class="dsb-b__card dsb-post">{{#image}}<img src="{{image}}" alt="" loading="lazy" width="900" height="600">{{/image}}<div><h3>{{#url}}<a href="{{url}}">{{title}}</a>{{/url}}{{^url}}{{title}}{{/url}}</h3><p>{{place}}</p>{{#meta}}<p>{{meta}}</p>{{/meta}}<p class="dsb-row__price"><bdi>{{price}}</bdi> {{priceSuffix}}</p></div></li>{{/data.homes}}</ul>
</div></section>`,
    css: ['posts', 'row'],
  },
  {
    def: {
      type: 'dsb-tiles',
      label: t('Neighbourhood photos', 'صور الأحياء'),
      fields: {
        ...head,
        items: {
          kind: 'list',
          label: t('Areas', 'المناطق'),
          itemLabel: t('Area', 'منطقة'),
          max: 24,
          item: {
            title: text(t('Name', 'الاسم'), 80),
            text: text(t('Text', 'النص'), 160),
            image: image(),
            link: link(),
          },
        },
      },
      defaults: { title: t('Neighbourhoods we know', 'أحياء نعرفها جيداً') },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container">
${HEAD}
<ul class="dsb-tiles" role="list">{{#data.items}}<li class="dsb-tile">{{#image}}<img src="{{image}}" alt="" loading="lazy">{{/image}}<div class="dsb-tile__body">{{#title}}<h3>{{title}}</h3>{{/title}}{{#text}}<p>{{text}}</p>{{/text}}{{#link}}<a href="{{href}}">{{label}}</a>{{/link}}</div></li>{{/data.items}}</ul>
</div></section>`,
    css: ['tiles'],
  },
  {
    def: {
      type: 'dsb-features',
      label: t('Services with icons', 'خدمات مع أيقونات'),
      fields: {
        ...head,
        items: {
          kind: 'list',
          label: t('Services', 'الخدمات'),
          itemLabel: t('Service', 'خدمة'),
          max: 12,
          item: {
            icon: select(t('Icon', 'الأيقونة'), ICONS),
            title: text(t('Title', 'العنوان'), 80),
            text: text(t('Text', 'النص'), 300, { multiline: true }),
          },
        },
      },
      defaults: {
        title: t('How we help', 'كيف نساعدك'),
        items: [
          {
            icon: 'search',
            title: t('Find a home', 'البحث عن منزل'),
            text: t('Homes chosen to fit your needs and budget.', 'منازل مختارة تناسب احتياجك وميزانيتك.'),
          },
          {
            icon: 'handshake',
            title: t('Sell with confidence', 'بع بثقة'),
            text: t('A clear plan, honest advice and regular updates.', 'خطة واضحة ونصيحة صادقة وتحديثات منتظمة.'),
          },
          {
            icon: 'key',
            title: t('Rent and manage', 'التأجير والإدارة'),
            text: t('We look after your property and your tenants.', 'نعتني بعقارك ومستأجريك.'),
          },
        ],
      },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container">
${HEAD}
<ul class="dsb-feats" role="list">{{#data.items}}<li class="dsb-b__card"><span class="dsb-b__icon" style="display: block">{{> bk-icon}}</span>{{#title}}<h3>{{title}}</h3>{{/title}}{{#text}}<p>{{text}}</p>{{/text}}</li>{{/data.items}}</ul>
</div></section>`,
    css: ['features'],
  },
  {
    def: {
      type: 'dsb-prices',
      label: t('Services and prices', 'الخدمات والأسعار'),
      fields: {
        ...head,
        items: {
          kind: 'list',
          label: t('Packages', 'الباقات'),
          itemLabel: t('Package', 'باقة'),
          max: 6,
          item: {
            title: text(t('Name', 'الاسم'), 60),
            price: text(t('Price', 'السعر'), 40),
            body: { kind: 'richtext', label: t('What is included', 'ما تشمله الباقة'), max: 800 },
            cta: link(),
            featured: { kind: 'toggle', label: t('Highlight this one', 'تمييز هذه الباقة') },
          },
        },
      },
      defaults: {
        title: t('Services and prices', 'الخدمات والأسعار'),
        items: [
          {
            title: t('Listing', 'عرض العقار'),
            price: t('Your price', 'السعر هنا'),
            body: t('Photos\nOnline advert\nViewings', 'صور\nإعلان إلكتروني\nمعاينات'),
            cta: { label: t('Ask us', 'اسألنا'), href: '/contact/' },
          },
          {
            title: t('Full service', 'خدمة كاملة'),
            price: t('Your price', 'السعر هنا'),
            body: t('Everything in Listing\nValuation\nNegotiation', 'كل ما في عرض العقار\nالتقييم\nالتفاوض'),
            cta: { label: t('Ask us', 'اسألنا'), href: '/contact/' },
            featured: true,
          },
          {
            title: t('Management', 'الإدارة'),
            price: t('Your price', 'السعر هنا'),
            body: t('Tenant search\nRent collection\nMaintenance', 'البحث عن مستأجر\nتحصيل الإيجار\nالصيانة'),
            cta: { label: t('Ask us', 'اسألنا'), href: '/contact/' },
          },
        ],
      },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container">
${HEAD}
<ul class="dsb-prices" role="list">{{#data.items}}<li class="dsb-b__card dsb-price{{#featured}} dsb-price--featured{{/featured}}">{{#title}}<h3>{{title}}</h3>{{/title}}{{#price}}<p class="dsb-price__amount">{{price}}</p>{{/price}}<div class="prose">{{{body}}}</div>{{#cta}}<a class="btn" href="{{href}}">{{label}}</a>{{/cta}}</li>{{/data.items}}</ul>
</div></section>`,
    css: ['prices'],
  },
  {
    def: {
      type: 'dsb-posts',
      label: t('Latest articles', 'أحدث المقالات'),
      description: t(
        'Shows your newest articles. Appears on the site once there is one.',
        'تعرض أحدث مقالاتك. يظهر في الموقع عند وجود مقال.',
      ),
      fields: { ...head },
      defaults: { title: t('From the blog', 'من المدونة') },
    },
    markup: `{{#data.hasPosts}}<section class="dsb-b" id="{{uid}}"><div class="container">
${HEAD}
<ul class="dsb-posts" role="list">{{#data.posts}}<li class="dsb-b__card dsb-post">{{#image}}<img src="{{image}}" alt="" loading="lazy" width="900" height="600">{{/image}}<div><h3>{{#url}}<a href="{{url}}">{{title}}</a>{{/url}}{{^url}}{{title}}{{/url}}</h3>{{#excerpt}}<p>{{excerpt}}</p>{{/excerpt}}</div></li>{{/data.posts}}</ul>
</div></section>{{/data.hasPosts}}`,
    css: ['posts'],
  },
  {
    def: {
      type: 'dsb-roi',
      label: t('Investment (ROI) calculator', 'حاسبة العائد على الاستثمار'),
      fields: {
        ...head,
        price: number(t('Property price (SAR)', 'سعر العقار (ريال)'), 1, 1_000_000_000, 1000, { required: true }),
        rent: number(t('Rent per year (SAR)', 'الإيجار السنوي (ريال)'), 0, 100_000_000, 1000, { required: true }),
        costs: number(t('Costs per year (SAR)', 'التكاليف السنوية (ريال)'), 0, 100_000_000, 500, { required: true }),
        growth: number(t('Yearly price growth (%)', 'نمو السعر السنوي (%)'), -20, 30, 0.5, { required: true }),
        years: number(t('Years', 'السنوات'), 1, 40, 1, { required: true }),
      },
      defaults: {
        title: t('What could it earn?', 'كم يمكن أن يحقق؟'),
        intro: t(
          'Change the figures to estimate the return. An estimate, not advice.',
          'غيّر الأرقام لتقدير العائد. تقدير فقط وليس نصيحة مالية.',
        ),
        price: 1_500_000,
        rent: 105_000,
        costs: 12_000,
        growth: 3,
        years: 5,
      },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container">
${HEAD}
<div class="dsb-roi dsb-b__card" data-dsb-roi><div class="dsb-roi__form">{{#data.inputs}}<label>{{label}}<input type="number" name="{{name}}" value="{{value}}" min="{{min}}" step="any" inputmode="decimal"></label>{{/data.inputs}}</div>
<dl class="dsb-roi__out" aria-live="polite">{{#data.results}}<div><dt>{{label}}</dt><dd><bdi data-roi="{{name}}">{{value}}</bdi></dd></div>{{/data.results}}</dl></div>
</div><script>${ROI_SCRIPT}</script></section>`,
    css: ['roi'],
  },
  {
    def: {
      type: 'dsb-footer',
      label: t('Footer columns', 'أعمدة التذييل'),
      description: t('Extra columns above the site footer.', 'أعمدة إضافية فوق تذييل الموقع.'),
      fields: {
        title: text(t('First heading', 'العنوان الأول'), 60),
        body: { kind: 'richtext', label: t('Text', 'النص'), max: 600 },
        linksTitle: text(t('Links heading', 'عنوان الروابط'), 60),
        links: {
          kind: 'list',
          label: t('Links', 'الروابط'),
          itemLabel: t('Link', 'رابط'),
          max: 10,
          item: { link: link(t('Link', 'الرابط')) },
        },
        contactTitle: text(t('Contact heading', 'عنوان التواصل'), 60),
      },
      defaults: {
        title: t('About us', 'من نحن'),
        body: t('One or two sentences about your business.', 'جملة أو جملتان عن نشاطك.'),
        linksTitle: t('Quick links', 'روابط سريعة'),
        links: [
          { link: { label: t('Home', 'الرئيسية'), href: '/' } },
          { link: { label: t('Contact', 'تواصل معنا'), href: '/contact/' } },
        ],
        contactTitle: t('Contact', 'تواصل معنا'),
      },
    },
    markup: `<section class="dsb-b" id="{{uid}}"><div class="container dsb-foot">
<div>{{#data.title}}<h2>{{data.title}}</h2>{{/data.title}}<div class="prose">{{{data.body}}}</div></div>
<div>{{#data.linksTitle}}<h2>{{data.linksTitle}}</h2>{{/data.linksTitle}}<ul>{{#data.links}}{{#link}}<li><a href="{{href}}">{{label}}</a></li>{{/link}}{{/data.links}}</ul></div>
<div>{{#data.contactTitle}}<h2>{{data.contactTitle}}</h2>{{/data.contactTitle}}<ul>{{#site.contact}}<li><a href="{{phoneHref}}"><bdi class="num">{{phoneDisplay}}</bdi></a></li><li><a href="mailto:{{email}}"><bdi class="num">{{email}}</bdi></a></li>{{#address}}<li>{{address}}</li>{{/address}}{{/site.contact}}</ul></div>
</div></section>`,
    css: ['footer'],
  },
];

/** Shared sections offered in every design; their look needs nothing but _shared.css and their own file. */
const BORROWED = [
  'hero',
  'about-split',
  'cta-banner',
  'faq',
  'lead-form',
  'listings-grid',
  'mortgage',
  'property-search',
  'rich-text',
  'stats',
  'testimonials',
];

/** Pages about one item (a listing, a project …): what draws that item is tied to them. */
const ITEM_PAGES = new Set<PageKey>(['project', 'property', 'agent', 'country', 'destination', 'insight', 'account']);

const PAGE_WIDE = new Set([
  ...BORROWED,
  'agents-grid',
  'feature-cards',
  'form-band',
  'listings-slider',
  'partners',
  'photo-tiles',
  'review-cards',
  'projects-grid',
]);

/** What the renderer needs to draw the builder's extra sections of a page. */
export interface BuilderBlocks {
  /** Section type → CSS, added to the site's stylesheet when the site uses the type. */
  css: Record<string, string>;
  /** Shared sections in a design built without the shared look: drawn inside a <div class="dsb-borrowed">. */
  wrap: Set<string>;
}

const coreFile = (name: string) => join(/*turbopackIgnore: true*/ templatesRoot(), '_core', 'sections', name);

/**
 * The shared look, limited to the inside of .dsb-borrowed, so it cannot change a design that was built without
 * it. (CSS nesting; ":root" and the direction become the wrapper's own.)
 */
function scoped(css: string): string {
  const inner = css.replace(/:root/g, '&').replace(/\[dir=['"]rtl['"]\]/g, '&:dir(rtl)');
  return `.dsb-borrowed{${compactCss(inner)}}`;
}

/** A design as the platform sees it: its own sections plus the builder's widgets. */
export function loadBuilderTemplate(id: string): LoadedTemplate {
  const template = loadTemplate(id);
  const { manifest } = template;
  const own = new Map(manifest.sections.map((s) => [s.type, s]));
  const usesShared = Boolean(manifest.use?.length);
  const blocks: BuilderBlocks = { css: {}, wrap: new Set() };
  const sections = { ...template.sections };
  const defs: SectionDef[] = manifest.sections.map((def) => {
    const pinned =
      def.pages.every((page) => ITEM_PAGES.has(page)) || /\sid="[a-z]/.test(template.sections[def.type] ?? '');
    return {
      ...def,
      repeatable: def.repeatable || !pinned,
      pages: PAGE_WIDE.has(def.type) ? manifest.pages : def.pages,
    };
  });

  for (const block of BLOCKS) {
    const def = sectionDefSchema.parse({ ...block.def, repeatable: true, pages: manifest.pages });
    // Developers' designs without property pages show projects instead.
    if (def.fields.source?.kind === 'ref' && !manifest.pages.includes('property'))
      def.fields.source = { ...def.fields.source, collection: 'projects', label: t('Projects', 'المشاريع') };
    defs.push(def);
    sections[def.type] = block.markup;
    blocks.css[def.type] = compactCss([CSS.shared, ...block.css.map((key) => CSS[key])].join('\n'));
  }
  for (const type of BORROWED) {
    if (own.has(type)) continue;
    const def = JSON.parse(readFileSync(coreFile(`${type}.json`), 'utf8')) as Input;
    defs.push(sectionDefSchema.parse({ ...def, repeatable: true, pages: manifest.pages }));
    sections[type] = readFileSync(coreFile(`${type}.mustache`), 'utf8');
    const file = coreFile(`${type}.css`);
    const css = existsSync(file) ? readFileSync(file, 'utf8') : '';
    if (usesShared) blocks.css[type] = compactCss(css);
    else {
      blocks.css[type] = scoped(`${readFileSync(coreFile('_shared.css'), 'utf8')}\n${css}`);
      blocks.wrap.add(type);
    }
  }
  return { ...template, sections, manifest: { ...manifest, sections: defs }, blocks };
}

/** CSS of the builder's widgets a site uses; empty for a site that uses none. */
export function blocksCss(template: LoadedTemplate, config: SiteConfig): string {
  if (!template.blocks) return '';
  const used = new Set(Object.values(config.pages).flatMap((page) => page?.sections.map((s) => s.type) ?? []));
  return [...new Set([...used].sort().map((type) => template.blocks!.css[type] ?? ''))].filter(Boolean).join('\n');
}

export interface BlockContext {
  lang: 'en' | 'ar';
  number: (value: number, digits?: number) => string;
  insights: readonly object[];
  /** Pages the design has: links to others are left out. */
  pages: readonly PageKey[];
}

/** Extra values some of the blocks above need in their markup. */
export function blockData(
  def: Pick<SectionDef, 'type'>,
  raw: Record<string, unknown>,
  data: Record<string, unknown>,
  ctx: BlockContext,
): Record<string, unknown> {
  if (!def.type.startsWith('dsb-')) return data;
  const out: Record<string, unknown> = { ...data, hasHead: Boolean(data.eyebrow || data.title || data.intro) };
  const word = (en: string, ar: string) => (ctx.lang === 'ar' ? ar : en);
  if (def.type === COLUMNS_TYPE) {
    const count = Number(String(raw.columns ?? 'c1').slice(1)) || 1;
    out.count = count;
    out.cols = Array.from({ length: count }, (_, index) => ({
      column: index + 1,
      items: ((data.items as Record<string, unknown>[] | undefined) ?? [])
        .map((item, at): Record<string, unknown> => {
          const is = (item.widgetIs ?? {}) as Record<string, boolean>;
          return {
            ...item,
            at,
            isHeading: is.heading && item.title,
            isText: is.text,
            isImage: is.image,
            isButton: is.button,
            isSpacer: is.spacer,
            isDivider: is.divider,
            isIconBox: is.icon_box,
            height: Number(item.height ?? 40),
          };
        })
        .filter((item) => Math.min(count, Math.max(1, Number(item.column ?? 1))) === index + 1),
    }));
  }
  if (def.type === 'dsb-posts') {
    out.posts = ctx.insights.slice(0, 3).map((post) => (ctx.pages.includes('insight') ? post : { ...post, url: '' }));
    out.hasPosts = ctx.insights.length > 0;
  }
  if (def.type === 'dsb-property-hero' || def.type === 'dsb-listings-row')
    out.homes = ((data.source as Record<string, unknown>[] | undefined) ?? []).map((home) => {
      const isProject = 'unitTypes' in home;
      return {
        title: isProject ? home.name : home.title,
        place: home.location,
        image: home.cover,
        price: isProject ? home.startingPriceLabel : home.price,
        priceSuffix: isProject ? '' : home.priceSuffix,
        meta: isProject ? '' : [home.hasRooms ? home.bedroomsLabel : '', home.area].filter(Boolean).join(' · '),
        url: ctx.pages.includes(isProject ? 'project' : 'property') ? home.url : '',
      };
    });
  if (def.type === 'dsb-roi') {
    const n = (key: string) => Number(raw[key] ?? 0);
    const [price, rent, costs, growth, years] = [
      n('price'),
      n('rent'),
      n('costs'),
      n('growth'),
      Math.max(1, n('years')),
    ];
    out.inputs = [
      { name: 'price', label: word('Property price (SAR)', 'سعر العقار (ريال)'), value: price, min: 0 },
      { name: 'rent', label: word('Rent per year (SAR)', 'الإيجار السنوي (ريال)'), value: rent, min: 0 },
      { name: 'costs', label: word('Costs per year (SAR)', 'التكاليف السنوية (ريال)'), value: costs, min: 0 },
      { name: 'growth', label: word('Yearly price growth (%)', 'نمو السعر السنوي (%)'), value: growth, min: -20 },
      { name: 'years', label: word('Years', 'السنوات'), value: years, min: 1 },
    ];
    const total = (rent - costs) * years + price * (Math.pow(1 + growth / 100, years) - 1);
    out.results = [
      {
        name: 'gross',
        label: word('Gross yield per year', 'العائد الإجمالي السنوي'),
        value: `${ctx.number(price > 0 ? (rent / price) * 100 : 0, 1)}%`,
      },
      {
        name: 'net',
        label: word('Net yield per year', 'العائد الصافي السنوي'),
        value: `${ctx.number(price > 0 ? ((rent - costs) / price) * 100 : 0, 1)}%`,
      },
      {
        name: 'total',
        label: word('Total return (SAR)', 'إجمالي العائد (ريال)'),
        value: ctx.number(Math.round(total)),
      },
    ];
  }
  return out;
}
