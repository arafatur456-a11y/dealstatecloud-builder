import type { z } from 'zod';
import type { Language, LocalizedText } from './primitives';

/**
 * Bilingual validation messages. Schemas raise catalog keys ("dsb.*"); zod's own issue codes are
 * translated here too, so every problem the builder shows has an English and an Arabic text.
 */

type Params = Record<string, unknown>;
const t = (en: string, ar: string): LocalizedText => ({ en, ar });

const catalog: Record<string, (p: Params) => LocalizedText> = {
  'dsb.siteId': () =>
    t(
      'Site ID: lowercase English letters, digits and "-" only, up to 32 characters.',
      'معرّف الموقع: أحرف إنجليزية صغيرة وأرقام و"-" فقط، حتى 32 حرفاً.',
    ),
  'dsb.slug': () =>
    t(
      'Use lowercase English letters and digits separated by "-".',
      'استخدم أحرفاً إنجليزية صغيرة وأرقاماً يفصل بينها "-".',
    ),
  'dsb.key': () =>
    t(
      'Use a lowercase English letter followed by letters, digits or "_".',
      'ابدأ بحرف إنجليزي صغير ثم أحرف أو أرقام أو "_".',
    ),
  'dsb.fieldKey': () =>
    t(
      'Field names start with a lowercase English letter, then letters, digits or "_".',
      'اسم الحقل يبدأ بحرف إنجليزي صغير ثم أحرف أو أرقام أو "_".',
    ),
  'dsb.fontName': () =>
    t(
      'Use a font name of letters, digits, spaces and hyphens, such as Noto Kufi Arabic.',
      'استخدم اسم خط من أحرف إنجليزية وأرقام ومسافات وشرطات، مثل Noto Kufi Arabic.',
    ),
  'dsb.hexColor': () => t('Enter a colour such as #0F5C4D.', 'أدخل لوناً مثل ‎#0F5C4D.'),
  'dsb.httpsUrl': () => t('Enter a full https:// address.', 'أدخل رابطاً كاملاً يبدأ بـ https://‎.'),
  'dsb.origin': () =>
    t('Enter the site address only, such as https://example.sa.', 'أدخل عنوان الموقع فقط، مثل https://example.sa‎.'),
  'dsb.mediaRef': () =>
    t(
      'Choose a file from the media library or enter an https:// address.',
      'اختر ملفاً من مكتبة الوسائط أو أدخل رابط https://‎.',
    ),
  'dsb.phone': () =>
    t(
      'Enter the number in international format, such as +966500000000.',
      'أدخل الرقم بالصيغة الدولية، مثل ‎+966500000000.',
    ),
  'dsb.email': () => t('Enter a valid email address.', 'أدخل بريداً إلكترونياً صحيحاً.'),
  'dsb.href': () =>
    t(
      'Enter a section anchor (#…), a page path (/…), an https:// address, tel: or mailto:.',
      'أدخل رابط قسم (#…) أو مسار صفحة (/…) أو رابط https://‎ أو tel:‎ أو mailto:‎.',
    ),
  'dsb.semver': () => t('Use a version such as 1.0.0.', 'استخدم رقم إصدار مثل 1.0.0.'),
  'dsb.dateTime': () => t('Enter a date and time.', 'أدخل تاريخاً ووقتاً.'),
  'dsb.date': () => t('Enter a date (2026-11-04).', 'أدخل تاريخاً (2026-11-04).'),
  'dsb.period': () => t('Use a month (2026-09) or a quarter (2028-Q4).', 'استخدم شهراً (2026-09) أو ربعاً (2028-Q4).'),
  'dsb.polygon': () =>
    t('Draw the area again (it needs at least 3 points).', 'ارسم المنطقة مرة أخرى (تحتاج 3 نقاط على الأقل).'),
  'dsb.falLicense': () => t('The FAL licence must be 10 digits.', 'رخصة فال يجب أن تتكون من 10 أرقام.'),
  'dsb.crNumber': () =>
    t('The commercial registration number must be 10 digits.', 'رقم السجل التجاري يجب أن يتكون من 10 أرقام.'),
  'dsb.uid': () =>
    t(
      'Use a lowercase English letter followed by letters, digits or "-".',
      'ابدأ بحرف إنجليزي صغير ثم أحرف أو أرقام أو "-".',
    ),
  'dsb.className': () =>
    t(
      'Use English letters, digits, "-" and "_", with one space between classes.',
      'استخدم أحرفاً إنجليزية وأرقاماً و"-" و"_"، مع مسافة واحدة بين الأسماء.',
    ),
  'dsb.duplicate': (p) => t(`"${p.value}" is used more than once.`, `القيمة "${p.value}" مكررة.`),
  'dsb.defaultLanguageNotEnabled': () =>
    t('The default language must be one of the enabled languages.', 'يجب أن تكون اللغة الافتراضية من اللغات المفعّلة.'),
  'dsb.templateIdCategory': () =>
    t(
      'A developer template id starts with "dev-" and an agent template id with "agent-".',
      'معرّف قالب المطوّر يبدأ بـ "dev-" ومعرّف قالب الوسيط يبدأ بـ "agent-".',
    ),
  'dsb.pageNotInTemplate': (p) =>
    t(`This template has no "${p.page}" page.`, `لا يحتوي هذا القالب على الصفحة "${p.page}".`),
  'dsb.unknownSection': (p) =>
    t(`This template has no "${p.type}" section.`, `لا يحتوي هذا القالب على القسم "${p.type}".`),
  'dsb.sectionNotOnPage': (p) =>
    t(
      `The "${p.type}" section can't be placed on the "${p.page}" page.`,
      `لا يمكن وضع القسم "${p.type}" في الصفحة "${p.page}".`,
    ),
  'dsb.templateMismatch': (p) =>
    t(
      `This site uses template "${p.expected}", not "${p.actual}".`,
      `هذا الموقع يستخدم القالب "${p.expected}" وليس "${p.actual}".`,
    ),
  'dsb.categoryMismatch': () => t("The template doesn't match the site's category.", 'القالب لا يناسب فئة الموقع.'),
  'dsb.unknownForm': (p) => t(`There is no form called "${p.form}".`, `لا يوجد نموذج باسم "${p.form}".`),
  'dsb.unknownRef': (p) =>
    t(`"${p.id}" doesn't exist in ${p.collection}.`, `العنصر "${p.id}" غير موجود في ${p.collection}.`),
  'dsb.unknownUnit': (p) =>
    t(`There is no unit "${p.unit}" in this project.`, `لا توجد وحدة "${p.unit}" في هذا المشروع.`),
  'dsb.selectNeedsOptions': () =>
    t('A list field needs options or an options source.', 'حقل القائمة يحتاج إلى خيارات أو مصدر للخيارات.'),
  'dsb.formNeedsName': () =>
    t(
      'Every lead form needs a required "name" field (the ERP requires a name).',
      'كل نموذج يحتاج حقل "name" إلزامياً (نظام ERP يتطلب الاسم).',
    ),
  'dsb.formNeedsContact': () =>
    t('Every lead form needs a required phone or email field.', 'كل نموذج يحتاج حقل جوال أو بريد إلكتروني إلزامياً.'),
  'dsb.paymentPlanTotal': (p) =>
    t(`The payment plan adds up to ${p.total}%, not 100%.`, `مجموع خطة الدفع ${p.total}٪ وليس 100٪.`),
  'dsb.rentPeriod': () =>
    t(
      'A property for rent needs a rent period; a property for sale must not have one.',
      'العقار للإيجار يحتاج مدة إيجار، والعقار للبيع لا يحتاجها.',
    ),
  'dsb.statusPurpose': () =>
    t(
      '"Sold" is only for properties for sale, and "rented" only for properties for rent.',
      '"مُباع" للعقارات المعروضة للبيع فقط، و"مؤجَّر" للعقارات المعروضة للإيجار فقط.',
    ),
  'dsb.minMax': () => t('The minimum is larger than the maximum.', 'الحد الأدنى أكبر من الحد الأقصى.'),
  'dsb.missingTranslation': (p) =>
    t(
      `Missing ${p.language === 'ar' ? 'Arabic' : 'English'} text.`,
      `النص ${p.language === 'ar' ? 'العربي' : 'الإنجليزي'} مفقود.`,
    ),
  // A problem found inside a nested validation; carries its own bilingual message.
  'dsb.nested': (p) => p.message as LocalizedText,
  'dsb.domainRequired': () => t('Set the site address before publishing.', 'حدّد عنوان الموقع قبل النشر.'),
};

function fromZod(issue: z.core.$ZodIssue): LocalizedText {
  switch (issue.code) {
    case 'invalid_type':
      return issue.input === undefined
        ? t('This field is required.', 'هذا الحقل إلزامي.')
        : t('This value has the wrong type.', 'نوع القيمة غير صحيح.');
    case 'too_small':
      if (issue.origin === 'string') {
        return Number(issue.minimum) <= 1
          ? t('This field is required.', 'هذا الحقل إلزامي.')
          : t(`Enter at least ${issue.minimum} characters.`, `أدخل ${issue.minimum} أحرف على الأقل.`);
      }
      if (issue.origin === 'array')
        return t(`Add at least ${issue.minimum} items.`, `أضف ${issue.minimum} عناصر على الأقل.`);
      return t(`The minimum is ${issue.minimum}.`, `الحد الأدنى ${issue.minimum}.`);
    case 'too_big':
      if (issue.origin === 'string')
        return t(`Use at most ${issue.maximum} characters.`, `استخدم ${issue.maximum} حرفاً كحد أقصى.`);
      if (issue.origin === 'array')
        return t(`Use at most ${issue.maximum} items.`, `استخدم ${issue.maximum} عناصر كحد أقصى.`);
      return t(`The maximum is ${issue.maximum}.`, `الحد الأقصى ${issue.maximum}.`);
    case 'invalid_value':
      return t(`Choose one of: ${issue.values.join(', ')}.`, `اختر واحداً من: ${issue.values.join('، ')}.`);
    case 'unrecognized_keys':
      return t(`Unknown fields: ${issue.keys.join(', ')}.`, `حقول غير معروفة: ${issue.keys.join('، ')}.`);
    case 'invalid_union':
      return t('This value is not valid here.', 'هذه القيمة غير صالحة هنا.');
    case 'not_multiple_of':
      return t(`Use a multiple of ${issue.divisor}.`, `استخدم مضاعفاً لـ ${issue.divisor}.`);
    default:
      return t('This value is not valid.', 'هذه القيمة غير صالحة.');
  }
}

export interface Problem {
  /** Dotted path to the value, e.g. "pages.home.sections.0.data.headline.ar" */
  path: string;
  /** Catalog key ("dsb.*") or zod issue code */
  code: string;
  message: LocalizedText;
}

export function pathToString(path: readonly PropertyKey[]): string {
  return path.map(String).join('.');
}

/** Turns any zod issue (ours or zod's own) into a bilingual problem. */
export function describeIssue(issue: z.core.$ZodIssue, basePath: readonly PropertyKey[] = []): Problem {
  const path = pathToString([...basePath, ...issue.path]);
  // A bad record key or map element: report the inner problem (e.g. dsb.fieldKey) at the key's path.
  if ((issue.code === 'invalid_key' || issue.code === 'invalid_element') && issue.issues[0]) {
    const inner = describeIssue(issue.issues[0]);
    return { path, code: inner.code, message: inner.message };
  }
  const key = issue.message;
  const entry = key.startsWith('dsb.') ? catalog[key] : undefined;
  if (entry) {
    const params = issue.code === 'custom' ? (issue.params ?? {}) : {};
    return { path, code: key, message: entry(params) };
  }
  return { path, code: issue.code, message: fromZod(issue) };
}

/** Every catalog key (for tests and for tools that list messages). */
export function messageKeys(): string[] {
  return Object.keys(catalog);
}

/** Builds a problem for a catalog key directly (used by checks outside zod). */
export function problem(
  key: keyof typeof catalog & string,
  path: readonly PropertyKey[],
  params: Params = {},
): Problem {
  const entry = catalog[key];
  if (!entry) throw new Error(`Unknown message key ${key}`);
  return { path: pathToString(path), code: key, message: entry(params) };
}

/** One line per problem in the chosen language, for logs and CLI output. */
export function formatProblems(problems: readonly Problem[], lang: Language): string[] {
  return problems.map((p) => (p.path ? `${p.path}: ${p.message[lang]}` : p.message[lang]));
}
