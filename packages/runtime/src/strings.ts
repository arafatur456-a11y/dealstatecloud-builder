/**
 * UI strings the runtime itself shows (form messages, lightbox labels, calculator totals).
 * The renderer writes the chosen language's strings into <script id="dsb-i18n">; a template's
 * i18n.json can override any of them.
 */
export const RUNTIME_STRINGS: Record<'en' | 'ar', Record<string, string>> = {
  en: {
    'form.required': 'Please fill in this field.',
    'form.consent': 'Please tick this box to continue.',
    'form.email': 'Please enter a valid email address.',
    'form.phone': 'Please enter a valid mobile number.',
    'form.invalid': 'Please check this field.',
    'form.sending': 'Sending…',
    'form.success': 'Thank you, we will be in touch shortly.',
    'form.error': 'Sorry, your message could not be sent. Please try again or contact us by phone or WhatsApp.',
    'lightbox.label': 'Image viewer',
    'lightbox.close': 'Close',
    'lightbox.prev': 'Previous image',
    'lightbox.next': 'Next image',
    'plan.total': 'Total: {amount}',
    'listings.count': '{count} properties',
    'listings.one': '1 property',
  },
  ar: {
    'form.required': 'يرجى تعبئة هذا الحقل.',
    'form.consent': 'يرجى تحديد هذا المربع للمتابعة.',
    'form.email': 'يرجى إدخال بريد إلكتروني صحيح.',
    'form.phone': 'يرجى إدخال رقم جوال صحيح.',
    'form.invalid': 'يرجى مراجعة هذا الحقل.',
    'form.sending': 'جارٍ الإرسال…',
    'form.success': 'شكراً لك، سنتواصل معك قريباً.',
    'form.error': 'عذراً، تعذّر إرسال رسالتك. حاول مرة أخرى أو تواصل معنا عبر الهاتف أو واتساب.',
    'lightbox.label': 'عارض الصور',
    'lightbox.close': 'إغلاق',
    'lightbox.prev': 'الصورة السابقة',
    'lightbox.next': 'الصورة التالية',
    'plan.total': 'الإجمالي: {amount}',
    'listings.count': '{count} عقار',
    'listings.one': 'عقار واحد',
  },
};
