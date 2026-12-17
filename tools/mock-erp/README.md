# @dsb/mock-erp

A local stand-in for the two ERP endpoints a published site talks to, written from the ERP's own code
(`lib/site-registry.ts`, `lib/wordpress-push.ts`, `app/api/sync/wordpress`):

- `POST /api/sites/connect` `{id, name, url, secret}`: calls the site's `site/handshake` back (no redirects, 10 s
  timeout) and checks the answer, as the ERP does. No ERP sign-in is needed, and `http://` and localhost sites are
  allowed.
- `POST /api/sync/wordpress`: checks the signature, the 5-minute timestamp window, single use of each signature
  (409 on a replay), at most 200 events, and the ERP's record rules (ids below 10,000,000, `record.id` equal to the
  event id). Accepted contacts and deals are kept in memory with the fields the ERP keeps; `property` events go to
  a property store per site, upserts kept with the fields `lib/property-store.ts` keeps and deletes applied.

Test controls: `GET /__mock/state`, `POST /__mock/fail {status, times, code}` (the next pushes fail),
`POST /__mock/sites {id, secret, name?}` (the ERP knows a site without the handshake, as after a connection),
`POST /__mock/reset`.

```bash
npm run start -w @dsb/mock-erp -- --port 4180
```

It is used by the bridge and platform tests, `npm run qa:content` and `npm run preview -- <design> --bridge`. It is not a substitute for testing
against the real ERP before a release.
