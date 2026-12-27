<?php
/**
 * Lead intake: checks a form submission against the site's form definitions (forms.json, written at
 * export), and turns a stored lead into the ERP's push events.
 *
 * The ERP keeps a fixed set of contact fields (lib/erp-wordpress-sync.ts importedContact), so everything
 * else the visitor sent (project, unit, page, campaign, other answers) goes into internal_notes, readable
 * in the ERP, and into tags. A form with an opportunity stage also creates a deal, so the lead shows in
 * the ERP pipeline.
 */
if (!defined('DSB_BRIDGE')) {
    http_response_code(404);
    exit;
}

/** Hidden or link-filled values a form may carry besides its own fields. */
const DSB_CONTEXT_FIELDS = ['project', 'unit', 'unit_type', 'brochure', 'property', 'agent'];
const DSB_UTM_FIELDS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content'];

function dsb_len(string $value): int
{
    return function_exists('mb_strlen') ? mb_strlen($value, 'UTF-8') : strlen($value);
}

function dsb_cut(string $value, int $max): string
{
    return function_exists('mb_substr') ? mb_substr($value, 0, $max, 'UTF-8') : substr($value, 0, $max);
}

/** Plain text: valid UTF-8, no control characters (line breaks kept only when $multiline). */
function dsb_clean($value, bool $multiline = false): ?string
{
    if (is_bool($value) || is_array($value) || is_object($value) || $value === null) {
        return null;
    }
    $text = (string) $value;
    if (!preg_match('//u', $text)) {
        return null;
    }
    $text = str_replace("\r\n", "\n", $text);
    $text = (string) preg_replace($multiline ? '/[\x00-\x09\x0B-\x1F\x7F]/u' : '/[\x00-\x1F\x7F]/u', $multiline ? '' : ' ', $text);
    return trim($text);
}

/** Saudi and international numbers → E.164 (+9665XXXXXXXX); null when it is not a phone number. */
function dsb_phone(string $value): ?string
{
    $value = strtr($value, [
        '٠' => '0', '١' => '1', '٢' => '2', '٣' => '3', '٤' => '4', '٥' => '5', '٦' => '6', '٧' => '7', '٨' => '8', '٩' => '9',
        '۰' => '0', '۱' => '1', '۲' => '2', '۳' => '3', '۴' => '4', '۵' => '5', '۶' => '6', '۷' => '7', '۸' => '8', '۹' => '9',
    ]);
    $value = (string) preg_replace('/[\s().\-]/', '', $value);
    if (strpos($value, '00') === 0) {
        $value = '+' . substr($value, 2);
    }
    if (preg_match('/^05\d{8}$/', $value)) {
        $value = '+966' . substr($value, 1);
    } elseif (preg_match('/^5\d{8}$/', $value)) {
        $value = '+966' . $value;
    } elseif (preg_match('/^9665\d{8}$/', $value)) {
        $value = '+' . $value;
    }
    if (!preg_match('/^\+[1-9]\d{7,14}$/', $value)) {
        return null;
    }
    if (strpos($value, '+966') === 0 && !preg_match('/^\+966(5\d{8}|1\d{8}|[2-8]\d{7,8}|9200\d{5}|800\d{7})$/', $value)) {
        return null;
    }
    return $value;
}

/**
 * Validates a submission. Returns ['errors' => [field => code]] or ['lead' => [...]] ready to queue.
 * Error codes match the site's runtime messages: required, phone, email, invalid, consent.
 */
function dsb_validate_lead(array $input, array $spec, array $config, int $now): array
{
    $key = is_string($input['form'] ?? null) ? $input['form'] : '';
    $form = $spec['forms'][$key] ?? null;
    if (!is_array($form)) {
        return ['errors' => ['form' => 'invalid']];
    }
    $raw = is_array($input['fields'] ?? null) ? $input['fields'] : [];
    $errors = [];
    $answers = [];
    $contact = ['name' => '', 'phone' => '', 'email' => ''];

    foreach ($form['fields'] as $field) {
        $name = (string) $field['name'];
        $kind = (string) $field['kind'];
        $required = !empty($field['required']);
        $value = $raw[$name] ?? null;

        if ($kind === 'checkbox') {
            $checked = $value === true || $value === 'true' || $value === '1' || $value === 'on';
            if ($required && !$checked) {
                $errors[$name] = 'required';
            }
            $answers[] = ['name' => $name, 'kind' => $kind, 'label' => $field['label'], 'value' => $checked];
            continue;
        }

        $text = $value === null ? '' : dsb_clean($value, $kind === 'textarea');
        if ($text === null) {
            $errors[$name] = 'invalid';
            continue;
        }
        if ($text === '') {
            if ($required) {
                $errors[$name] = 'required';
            }
            continue;
        }
        switch ($kind) {
            case 'email':
                $text = strtolower($text);
                if (strlen($text) > 254 || !filter_var($text, FILTER_VALIDATE_EMAIL)) {
                    $errors[$name] = 'email';
                    continue 2;
                }
                if ($contact['email'] === '') {
                    $contact['email'] = $text;
                }
                break;
            case 'phone':
                $phone = dsb_phone($text);
                if ($phone === null) {
                    $errors[$name] = 'phone';
                    continue 2;
                }
                $text = $phone;
                if ($contact['phone'] === '') {
                    $contact['phone'] = $phone;
                }
                break;
            case 'select':
                $options = $field['options'] ?? null;
                if ((is_array($options) && !in_array($text, $options, true)) || dsb_len($text) > 120) {
                    $errors[$name] = 'invalid';
                    continue 2;
                }
                break;
            case 'date':
                $date = DateTime::createFromFormat('!Y-m-d', $text);
                if (!$date || $date->format('Y-m-d') !== $text) {
                    $errors[$name] = 'invalid';
                    continue 2;
                }
                break;
            case 'textarea':
                if (dsb_len($text) > 3000) {
                    $errors[$name] = 'invalid';
                    continue 2;
                }
                break;
            default:
                if (dsb_len($text) > ($name === 'name' ? 120 : 200)) {
                    $errors[$name] = 'invalid';
                    continue 2;
                }
        }
        if ($name === 'name') {
            $contact['name'] = $text;
        }
        $answers[] = ['name' => $name, 'kind' => $kind, 'label' => $field['label'], 'value' => $text];
    }

    if (!empty($form['consent'])) {
        $consent = $raw['consent'] ?? null;
        if (!($consent === true || $consent === 'true' || $consent === '1' || $consent === 'on')) {
            $errors['consent'] = 'consent';
        }
    }
    if ($errors) {
        return ['errors' => $errors];
    }

    $context = [];
    foreach (DSB_CONTEXT_FIELDS as $name) {
        $text = isset($raw[$name]) ? dsb_clean($raw[$name]) : null;
        if ($text !== null && $text !== '' && dsb_len($text) <= 120) {
            $context[$name] = $text;
        }
    }
    $utm = [];
    $rawUtm = is_array($input['utm'] ?? null) ? $input['utm'] : [];
    foreach (DSB_UTM_FIELDS as $name) {
        $text = isset($rawUtm[$name]) ? dsb_clean($rawUtm[$name]) : null;
        if ($text !== null && $text !== '') {
            $utm[$name] = dsb_cut($text, 100);
        }
    }
    $lang = ($input['lang'] ?? '') === 'ar' ? 'ar' : 'en';
    $page = is_string($input['page'] ?? null) && preg_match('#^/[^\s]{0,300}$#', $input['page']) ? $input['page'] : '/';

    return ['lead' => [
        'form' => $key,
        'purpose' => (string) $form['purpose'],
        'title' => $form['title'],
        'erp' => $form['erp'],
        'lang' => $lang,
        'page' => rtrim((string) ($config['url'] ?? ''), '/') . $page,
        'at' => $now,
        'contact' => $contact,
        'answers' => $answers,
        'context' => $context,
        'utm' => $utm,
    ]];
}

const DSB_NOTE_LABELS = [
    'ar' => [
        'form' => 'النموذج', 'page' => 'الصفحة', 'language' => 'لغة الزائر', 'project' => 'المشروع', 'unit' => 'الوحدة',
        'unit_type' => 'نوع الوحدة', 'brochure' => 'الكتيّب', 'property' => 'العقار', 'agent' => 'المستشار', 'campaign' => 'الحملة',
        'yes' => 'نعم', 'no' => 'لا', 'en' => 'الإنجليزية', 'ar' => 'العربية', 'actor' => 'نموذج الموقع',
    ],
    'en' => [
        'form' => 'Form', 'page' => 'Page', 'language' => 'Visitor language', 'project' => 'Project', 'unit' => 'Unit',
        'unit_type' => 'Unit type', 'brochure' => 'Brochure', 'property' => 'Property', 'agent' => 'Agent', 'campaign' => 'Campaign',
        'yes' => 'Yes', 'no' => 'No', 'en' => 'English', 'ar' => 'Arabic', 'actor' => 'Website form',
    ],
];

/** A catalog name (project, unit type or agent) in $lang, else the stored value. */
function dsb_catalog_name(array $spec, string $group, string $value, string $lang): string
{
    $names = $spec['catalog'][$group][$value] ?? null;
    return is_array($names) ? (string) ($names[$lang] ?? $names['en'] ?? $value) : $value;
}

/** Readable summary of a lead for the ERP (internal_notes / request_brief). */
function dsb_lead_notes(array $lead, array $spec): string
{
    $lang = ($spec['notes_lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
    $l = DSB_NOTE_LABELS[$lang];
    $lines = [
        $l['form'] . ': ' . (string) ($lead['title'][$lang] ?? $lead['form']),
        $l['page'] . ': ' . $lead['page'],
        $l['language'] . ': ' . $l[$lead['lang']],
    ];
    foreach ($lead['context'] as $name => $value) {
        $shown = $name === 'project' ? dsb_catalog_name($spec, 'projects', $value, $lang)
            : ($name === 'unit_type' ? dsb_catalog_name($spec, 'unitTypes', $value, $lang)
                : ($name === 'agent' ? dsb_catalog_name($spec, 'agents', $value, $lang) : $value));
        $lines[] = $l[$name] . ': ' . $shown;
    }
    foreach ($lead['answers'] as $answer) {
        if (in_array($answer['name'], ['name', 'phone', 'email'], true)) {
            continue;
        }
        $value = $answer['value'];
        if (is_bool($value)) {
            $value = $value ? $l['yes'] : $l['no'];
        } elseif ($answer['name'] === 'unit_type') {
            $value = dsb_catalog_name($spec, 'unitTypes', $value, $lang);
        } elseif ($answer['name'] === 'project') {
            $value = dsb_catalog_name($spec, 'projects', $value, $lang);
        }
        $label = (string) ($answer['label'][$lang] ?? $answer['name']);
        $lines[] = $label . ': ' . $value;
    }
    if ($lead['utm']) {
        $pairs = [];
        foreach ($lead['utm'] as $name => $value) {
            $pairs[] = substr($name, 4) . '=' . $value;
        }
        $lines[] = $l['campaign'] . ': ' . implode(', ', $pairs);
    }
    return dsb_cut(implode("\n", $lines), 4000);
}

/** The ERP push events of one stored lead: a contact, and a deal when the form names a pipeline stage. */
function dsb_lead_events(int $id, array $lead, array $spec): array
{
    $lang = ($spec['notes_lang'] ?? 'ar') === 'en' ? 'en' : 'ar';
    $created = dsb_iso((int) $lead['at']);
    $notes = dsb_lead_notes($lead, $spec);
    $erp = is_array($lead['erp'] ?? null) ? $lead['erp'] : [];
    $tags = array_values(array_unique(array_filter([
        'website', (string) $lead['purpose'], (string) $lead['form'], (string) ($erp['tag'] ?? ''), (string) ($lead['context']['project'] ?? ''),
    ])));
    $actor = DSB_NOTE_LABELS[$lang]['actor'];

    $events = [[
        'type' => 'contact',
        'id' => $id,
        'action' => 'upsert',
        'change' => 'create',
        'actor' => $actor,
        'record' => [
            'id' => $id,
            'name' => $lead['contact']['name'],
            'contact_type' => 'individual',
            'categories' => [(string) ($erp['category'] ?? 'buyer')],
            'email' => $lead['contact']['email'],
            'phone' => $lead['contact']['phone'],
            'source' => 'website',
            'tags' => implode(',', $tags),
            'internal_notes' => $notes,
            'created_at' => $created,
            'updated_at' => $created,
        ],
    ]];

    $stage = (string) ($erp['stage'] ?? '');
    if ($stage !== '') {
        $project = isset($lead['context']['project']) ? dsb_catalog_name($spec, 'projects', $lead['context']['project'], $lang) : '';
        $subject = trim($project . (isset($lead['context']['unit']) ? ' · ' . $lead['context']['unit'] : ''), ' ·');
        $events[] = [
            'type' => 'deal',
            'id' => $id,
            'action' => 'upsert',
            'change' => 'create',
            'actor' => $actor,
            'record' => [
                'id' => $id,
                'title' => dsb_cut(implode(' · ', array_filter([(string) ($lead['title'][$lang] ?? ''), $subject !== '' ? $subject : $lead['contact']['name']])), 200),
                'stage' => $stage,
                'contact_id' => $id,
                'client_name' => $lead['contact']['name'],
                'client_phone' => $lead['contact']['phone'],
                'property_title' => $subject,
                'request_brief' => $notes,
                'created_at' => $created,
                'updated_at' => $created,
            ],
        ];
    }
    return $events;
}
