# Catalog app

A product catalog with a public storefront and a seller admin, built as **one Cloudflare Worker**:

| Layer | Cloudflare product |
|---|---|
| App server (pages, admin, API) | Workers + [Hono](https://hono.dev) with server-rendered JSX |
| Database (products, settings, admin users) | D1 (SQLite) with FTS5 full-text search |
| Uploaded photos and logo | R2 |
| CSS, JS, fonts, icons | Workers Static Assets (`public/`) |

There is no separate frontend build. `wrangler deploy` ships everything.

## Features

**Public site**
- Home: headline, large search box, categories, featured products, newest products, seller summary
- Product listing: full-text search (prefix matching, ranked), category filter, sorting, pagination (24 per page)
- Product page: swipeable photo gallery, price and stock, specifications, seller card, related products
- Contact buttons, shown according to the admin's preferences: **WhatsApp, Call, SMS, Email**. WhatsApp, SMS and email messages include the product link (message text is editable in admin)
- Share button (native share sheet on phones, otherwise copies the link)
- About-the-seller page: story, owner, address and map link, opening hours, contact, social links
- Installable PWA: dynamic manifest using the store name, theme colour and logo, an install button, an iOS “Add to Home Screen” hint, and a service worker for offline use (visited pages and images keep working; other pages show an offline screen)
- Mobile-first: bottom tab bar, sticky contact bar on product pages, safe-area aware
- Transitions: product photos animate from the grid into the product page (View Transitions API), a hero entrance animation, image fade-in, press feedback. `prefers-reduced-motion` is respected

**Admin (`/admin`)**
- First visit creates the admin account; then email and password login (PBKDF2 password hashing, server-side sessions, same-origin checks on every form)
- Overview with counts and a setup checklist
- Products: search, filter by status and category, paginated list; add, edit and delete; multiple photos (resized in the browser to 1600 px WebP before upload), choose the main photo, specifications, featured and hidden flags, stock status, "was" price
- Categories: add, rename, reorder, delete
- Store settings: logo upload (also generates the app icons), theme colour (presets or any colour, with live preview), store name and tagline, home headline, about text, owner, address, hours, map link, currency and number format, WhatsApp, phone and email, which contact methods to show, the message template, and social links
- Account: change password, log out

## Run locally

```bash
npm install
npm run db:migrate        # create tables in the local D1 database
npm run db:seed           # optional: demo store with 184 products
npm run dev               # http://localhost:8787  (admin: /admin)
```

Screenshots and end-to-end checks (with the dev server running on a freshly seeded database):

```bash
node scripts/screenshots.cjs   # writes screenshots/desktop/*.png and screenshots/mobile/*.png
```

## Deploy to Cloudflare

```bash
npx wrangler login
npx wrangler d1 create catalog-db          # copy the printed database_id into wrangler.jsonc
npx wrangler r2 bucket create catalog-media
npm run db:migrate:remote
npm run deploy
```

Then open `https://<your-worker>.workers.dev/admin` to create the admin account. Do this straight after deploying, because the first visitor to `/admin` becomes the admin. Use **Store settings** to replace the demo details, or skip `db:seed:remote` to start empty.

To use your own domain, add it under the Worker's **Settings → Domains & Routes** in the Cloudflare dashboard.

## Project layout

```
src/index.tsx            routes: public pages, /media (R2), /manifest.webmanifest, /admin/*
src/lib/                 auth, settings, product queries (FTS search + pagination), helpers
src/views/site/          public pages (layout, home, listing, product, about)
src/views/admin/         admin pages
public/                  styles.css, admin.css, app.js, admin.js, sw.js, fonts, icons
migrations/              D1 schema
scripts/seed.mjs         demo data generator
scripts/screenshots.cjs  Playwright walkthrough and screenshots
```

Demo products use generated SVG illustrations (`/ph/...`) until real photos are uploaded.
