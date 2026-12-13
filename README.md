# Catalog app

A catalog with a public storefront and a seller admin, built as **one Cloudflare Worker**. It suits
anything a customer asks about before buying: products, cars, properties, services. Each store picks
what it calls its items (see *What you sell*).

| Layer | Cloudflare product |
|---|---|
| App server (pages, admin, API) | Workers + [Hono](https://hono.dev) with server-rendered JSX |
| Database (products, options, enquiries, settings, admin users) | D1 (SQLite) with FTS5 full-text search |
| Uploaded photos, logo, CSV files waiting to be imported | R2 |
| CSS, JS, fonts, icons | Workers Static Assets (`public/`) |

There is no separate frontend build. `wrangler deploy` ships everything.

## Features

**Public site**
- Home: headline, large search box, categories, featured products, newest products, seller summary
- Product listing: full-text search with stemming, so “vases” finds “vase” and “lighting” finds “lamp” products in the Lighting category; titles, summaries, codes, categories and option values are searched. A misspelt search with no results is corrected (“vaze” shows results for “vase”, with a link back). Price range and “hide out-of-stock” filters, category chips whose counts follow the search, sorting, pagination (24 per page)
- Product page: swipeable photo gallery, price and stock, specifications, seller card, related products
- Product options (for example Size and Colour): each option has its own price, stock, product code and photo. Picking an option updates the price, stock, photo and contact links without reloading, and the address becomes `?v=<id>` so the link opens that option. Cards show “From $X” when options differ in price
- Contact buttons, shown according to the admin's preferences: **WhatsApp, Call, SMS, Email**. WhatsApp, SMS and email messages include the product link and the chosen option (message text is editable in admin). Taps are counted for the admin dashboard: no cookies, no stored IP address (a daily-rotating hashed visitor id), bots ignored, repeats within 30 minutes ignored
- Share button (native share sheet on phones, otherwise copies the link)
- About-the-seller page: story, owner, address and map link, opening hours, contact, social links
- Installable PWA: dynamic manifest using the store name, theme colour and logo, an install button, an iOS “Add to Home Screen” hint, and a service worker for offline use (visited pages and images keep working; other pages show an offline screen)
- Sharing and search engines: link previews (Open Graph and Twitter tags with a PNG or JPEG image, never SVG), product structured data (price or price range), canonical links that keep the category and page, `noindex` on search and filter results, `/robots.txt`, and a sitemap index at `/sitemap.xml` with product sitemaps of 5,000 links each, including photos
- Mobile-first: bottom tab bar, sticky contact bar on product pages, safe-area aware
- Transitions: product photos animate from the grid into the product page (View Transitions API), a hero entrance animation, image fade-in, press feedback. `prefers-reduced-motion` is respected

**Admin (`/admin`)**
- First visit creates the admin account, which needs the `SETUP_TOKEN` secret (see Deploy), so nobody else can claim a freshly deployed store; then email and password login (PBKDF2 password hashing, server-side sessions, same-origin checks on every form)
- Overview: enquiries over the last 30 days (daily chart, split by WhatsApp, call, SMS and email, compared with the 30 days before) and the most-asked-about products; a “needs attention” list (out of stock, hidden, no photo, missing store details); recently updated products
- Products: search, filter by status and category, sort (including by enquiries), paginated list; add, edit and delete; multiple photos (resized in the browser to 1600 px JPEG before upload, so they work in WhatsApp previews), choose the main photo, specifications, featured and hidden flags, stock status, "was" price; options with a generator that creates every combination (for example 3 sizes × 2 colours)
- Bulk edits: tick products (or every product matching the current filter) to show, hide, feature, change stock, move category or delete
- CSV export and import: download all products, edit them in Excel or Google Sheets, and upload again. The import shows a preview (new, updated, rows with problems) before saving anything, then saves in small steps with a progress bar. See *CSV format* below
- Categories: add, rename, reorder, delete
- Store settings: what the store sells (the word for its items and its availability labels), logo upload (also generates the app icons), theme colour (presets or any colour, with live preview), store name and tagline, home headline, about text, owner, address, hours, map link, currency and number format, WhatsApp, phone and email, which contact methods to show, the message template, and social links
- Account: change password, log out

## Run locally

```bash
npm install
cp .dev.vars.example .dev.vars   # sets SETUP_TOKEN for the local admin setup
npm run db:migrate        # create tables in the local D1 database
npm run db:seed           # optional: demo store with 184 products
npm run dev               # http://localhost:8787  (admin: /admin)
```

Screenshots and end-to-end checks (with the dev server running on a freshly seeded database):

```bash
node scripts/screenshots.cjs   # writes screenshots/desktop/*.png and screenshots/mobile/*.png
```

## Deploy to Cloudflare

To run several stores from this template and give each one template updates, follow
[docs/TEMPLATE.md](docs/TEMPLATE.md). It covers automatic deploys from GitHub and a weekly pull
request with template changes. To deploy one store from your computer:

```bash
npx wrangler login
npx wrangler d1 create my-store-db
npx wrangler r2 bucket create my-store-media
cp store.config.example.json store.config.json   # fill in the names and the database id
npm run deploy                                   # applies migrations, then deploys
npx wrangler secret put SETUP_TOKEN --name my-store   # a long random value; keep it
```

`wrangler.jsonc` keeps template placeholders; `npm run deploy` writes `wrangler.deploy.json` with
the store's own names (git-ignored). Then open `https://my-store.<subdomain>.workers.dev/admin` and
create the admin account; the form asks for the setup token. Without the secret, setup is locked on
any address other than localhost. Once the account exists the token is no longer used. Use
**Store settings** to fill in the store's details, or run `npm run db:seed:remote` first to try the
demo data.

To use your own domain, set `CUSTOM_DOMAIN` (for example `shop.example.my`) in `store.config.json` or as a GitHub variable. The domain must be on Cloudflare in the same account. Deploys attach it, and the workers.dev address redirects to it.

## What you sell

Every text that names the store's items uses words from **Store settings → What you sell**, on the
site and in the admin: “All cars”, “Ask about this property”, “Add service”. Presets fill in the words
and the four availability labels, and every field can be changed:

| Preset | Items | Available now | Almost gone | No longer available | Can be ordered or booked |
|---|---|---|---|---|---|
| Listings (general, the default) | listing / listings | Available | Only a few left | Unavailable | Available to order |
| Products | product / products | In stock | Only a few left | Out of stock | Available to order |
| Cars | car / cars | Ready stock | Few units left | Sold | Open for booking |
| Properties | property / properties | Available | Few units left | Sold or rented | Coming soon |
| Services | service / services | Available | Limited slots | Fully booked | Taking bookings |

Web addresses stay the same whatever the words (`/products`, `/p/<slug>`), so links keep working
after a change. Stores saved with template 1.1 or older keep “products” until the owner picks
something else. CSV imports accept the state names (`in_stock`…) or any preset's label.

## Currency and phone numbers

New stores use Malaysian ringgit (MYR, shown as `RM 1,234.50`) and the Malaysian number format.
Change both in **Store settings → Store details**. Phone and WhatsApp numbers can be typed the local
way (`012-345 6789`): numbers starting with 0 get the **country calling code** (default `60`) in
WhatsApp, call and SMS links.

## CSV format

Download **Products → Export** for a full example, or **Import → template** for an empty sheet. Only `title` is required for new products. A row with an `id`, or a `slug` that already exists, updates that product. **A column left out of the sheet keeps each product's current value**, so a sheet with just `slug` and `price` changes prices only. An empty cell in a column that is present clears that value.

| Column | Format |
|---|---|
| `category` | Category name; a new name creates the category |
| `price`, `compare_price` | `45` or `45.50`; empty price means “Price on request” |
| `availability` | `in_stock`, `low_stock`, `out_of_stock` or `preorder` |
| `featured`, `published` | `yes` or `no` |
| `specs` | `Material: Stoneware \| Size: 18 cm` |
| `images` | Photo addresses separated by `\|`; web addresses are downloaded into R2 (JPEG, PNG, WebP, GIF or AVIF, up to 10 MB) |
| `option1_name`, `option2_name` | For example `Size` and `Colour` |
| `variants` | Entries separated by `\|`, each `values; price; availability; SKU`, for example `Small / Blue; 45.00; in_stock; VAS-S-B \| Large / Blue; 65.00; low_stock; VAS-L-B`. An empty price uses the product price. Options that already exist (same values) keep their id and photo, so shared `?v=` links keep working |

Files can have up to 2,000 rows (5 MB). Cells starting with `=`, `+`, `-` or `@` are exported with a leading apostrophe so spreadsheet apps do not run them as formulas.

## Limits worth knowing

- The Workers Free plan allows 50 database or storage calls per request. CSV imports and bulk edits are split into steps that stay under that, and enquiry counting uses 3 to 4 calls per tap.
- Password hashing uses PBKDF2 with 100,000 iterations. That has not been measured on a deployed Worker. The Free plan's 10 ms CPU limit per request may be too tight for a login; if logins fail with a CPU-limit error, use the Paid plan or lower the iteration count in `src/lib/auth.ts`.

## Project layout

```
src/index.tsx            app entry: settings middleware, security headers, error pages
src/routes/              site.tsx (public pages, sitemaps, media), admin.tsx, api.ts (enquiry counter)
src/lib/                 auth, settings, product queries and search, saving products, CSV, enquiries, media uploads
src/views/site/          public pages (layout, home, listing, product, about)
src/views/admin/         admin pages
public/                  styles.css, admin.css, app.js, admin.js, sw.js, fonts, icons
migrations/              D1 schema
scripts/seed.mjs         demo data generator
scripts/deploy.mjs       deploy with the store's own names and ids (migrations first)
scripts/template-sync.sh merge template updates into a branch
.github/workflows/       deploy on push to main; weekly template update pull request
docs/TEMPLATE.md         running many stores from the template
scripts/screenshots.cjs  Playwright walkthrough and screenshots
```

Demo products use generated SVG illustrations (`/ph/...`) until real photos are uploaded.
