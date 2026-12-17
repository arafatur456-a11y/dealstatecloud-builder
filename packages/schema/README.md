# @dsb/schema

The bilingual contracts shared by the builder, renderer, PHP bridge and WordPress theme
(`docs/ARCHITECTURE.md` §3).

| File                         | What                                                                                         |
| ---------------------------- | -------------------------------------------------------------------------------------------- |
| `src/primitives.ts`          | `LocalizedText` (`{ en, ar }`), ERP site id, slugs, colours, media paths, phone, links       |
| `src/template-manifest.ts`   | A design's manifest: tokens, pages, sections and their typed fields                          |
| `src/section-data.ts`        | Builds the validator for a section's `data` from its field definitions                       |
| `src/site-config.ts`         | A customer's site: languages, brand, SEO, pages and sections, lead forms (ERP mapping)        |
| `src/content.ts`             | Properties (ERP property-store field names) and projects (units, masterplan, payment plans)  |
| `src/validate.ts`            | `validateSite(bundle, manifest, 'draft' \| 'publish')`: everything, including cross-links     |
| `src/publish.ts`             | `checkPublishReadiness()`: domain set, no half-translated text                               |
| `src/messages.ts`            | Every problem as `{ path, code, message: { en, ar } }`                                        |
| `json-schema/`               | Generated JSON Schema (draft 2020-12): `npm run generate -w @dsb/schema`; a test keeps it current |
| `samples/`                   | A complete developer site and agent site (config + content)                                  |

## Rules worth knowing

- **Drafts vs publishing.** In `draft` mode text may be empty, so the builder can autosave anything. In `publish`
  mode, required fields must be filled in every enabled language. A disabled section never blocks publishing.
- **Direction is never stored.** `directionOf(lang)` is the only source of `ltr`/`rtl`.
- **Lead forms** must collect a required `name` and a required phone or email, because the ERP needs both.
  `erp.category` and `erp.opportunity_stage` only accept the ERP's own values.
- **No secrets.** The config has no field for the ERP secret; adding one is rejected as an unknown field.
- **JSON Schema covers structure only.** Cross-field rules (payment plans add up to 100%, links point at things
  that exist, rent period only for rentals) need `validateSite()`.
