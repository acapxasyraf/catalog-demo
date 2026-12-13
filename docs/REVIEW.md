# Catalog template: flaw review and feature roadmap

Scope: everything in this repo as of the first commit, reviewed for (a) "AI slop": generic, templated design and copy; (b) engineering defects; (c) gaps that matter if this becomes a reusable template.

Each item is marked **Verified** (reproduced against the running app or measured) or **Inspected** (read in the code, not exercised). Severity: **Critical** = security or data loss; **High** = breaks a core promise of the brief; **Medium** = noticeable quality problem; **Low** = polish.

---

## 1. Critical

| # | Flaw | Evidence | Fix |
|---|---|---|---|
| C1 | **Whoever opens `/admin` first after deploy becomes the admin.** There's a window between `wrangler deploy` and the owner visiting where anyone who finds the URL can take over. | Inspected: `admin.post('/setup')` in `src/index.tsx` only checks "no users yet". | Require a one-time `SETUP_TOKEN` secret (`wrangler secret put`) on the setup form, or create the first admin from the CLI. |
| C2 | **`npm run db:seed:remote` wipes production.** `seed.sql` starts with `DELETE FROM products; DELETE FROM categories; DELETE FROM settings`. One mistyped script on a live store erases the catalog and settings. Uploaded R2 photos become orphans. | Verified: first line of `seed.sql`. | Remove the remote seed script, or make it refuse when `products` is non-empty unless `--force` is passed. |
| C3 | **No login throttling.** Unlimited password guesses; five wrong attempts in a row all return 401 at the same speed. | Verified: 5 × `401` in ~16 ms each. | Count failures per IP and email in D1 or KV and lock out for 15 minutes after 5–10 failures, or put Cloudflare Turnstile on the login form. Also run a dummy hash when the email doesn't exist, so response time doesn't reveal which emails are accounts. |
| C4 | **Uploaded SVGs run script on the site's origin.** The logo and product photo uploads accept `image/svg+xml`, and `/media/*` serves them inline. An SVG containing `<script>`, opened directly, runs with the admin's same-origin credentials. Only an admin can upload, so the risk is limited, but this becomes a real hole once there are several admins or staff accounts. | Inspected: `EXT` map in `src/index.tsx`, `/media/*` handler. | Drop SVG from accepted types, or serve `/media/*` with `Content-Security-Policy: sandbox` and `Content-Disposition: attachment` for SVG. Also check magic bytes instead of trusting the browser's `file.type`. |
| C5 | **Changing a product's name or web address breaks every link already shared.** The product's web address (slug) changes with it. The core feature sends product links over WhatsApp, SMS and email, so a renamed product turns old customer chats into 404s. Renaming a category does the same to category links. | Inspected: `uniqueSlug(db, slugify(str('slug') \|\| title))`; `categorySlug` on rename. | Use `/p/<id>-<slug>` and look up by id (redirect when the slug differs), or keep a `slug_history` table and 301 old slugs. |

## 2. High

| # | Flaw | Evidence | Fix |
|---|---|---|---|
| H1 | **Search misses plurals and near-misses.** "vases" → 0 results, "vaze" → 0, "ceramic" → 0, "lighting" → 0. (By contrast, "lamps" only works because a workshop is called "Oakhand Lamps".) For a catalog "with a lot of products", search is the main way people find things. | Verified with live queries. | Use FTS5 `tokenize='porter unicode61'` (stemming). Index the category name into `products_fts`. Fall back to a trigram table or LIKE when FTS returns nothing ("Did you mean…"). |
| H2 | **Mobile home page shows no products on the first screen.** It's headline, paragraph, search box and six chips. The shelf of product images starts below the fold, behind the tab bar. A catalog's first screen should show product. | Verified: `screenshots/mobile/01b-home-screen.png`. | On small screens, shorten the intro, put a horizontal product rail (or the shelf) directly under the search box, and collapse the chips into one scrolling row. |
| H3 | **Mobile product page hides the price.** The first screen is breadcrumb, full-width photo and title; the price and stock status sit under the sticky contact bar. Customers decide whether to message based on price. | Verified: `screenshots/mobile/05b-product-detail-screen.png`. | Use a shorter image on mobile (4:3 or `max-height: 60vh`), or move the price into the contact bar. |
| H4 | **Full-size photos are sent to thumbnails.** Grid cards (~180 px wide on phones) load the same 1600 px image as the product page. There's no `srcset` and no resized variant. The demo hides this because the placeholder art is a ~10 KB SVG; with real photos (~150–400 KB each) a 24-card page is several MB on mobile data. If JavaScript is off, the browser-side resize never runs and raw camera files (5–10 MB) are stored and served as-is. | Verified: same URL in card and gallery. Inspected: no `srcset`. Photo sizes are typical figures, not measured. | Turn on Cloudflare Images transformations (`/cdn-cgi/image/width=400,format=auto/...`) and add `srcset`/`sizes`; or have the admin upload a 400 px thumbnail alongside the main photo. |
| H5 | **No caching on public pages.** Every page view runs 3–5 D1 queries, including a `COUNT(*)` over the catalog. The settings query also runs for *every image request* (`app.use('*')` loads settings before `/media/*` and `/ph/*`). That's wasted D1 reads and slower pages under traffic. | Verified: no `Cache-Control` on HTML. Inspected: middleware order. | Skip the settings load for `/media` and `/ph`. Cache public HTML at the edge for 30–60 s (Cache API) and bump a cache version key whenever admin saves. Cache settings in memory per isolate for a short time. |
| H6 | **Category counts ignore the search.** Searching "lamp" still shows "Ceramics 30", even though only 3 ceramics items match. Tapping it gives a count that contradicts the chip. | Verified. | When `q` is set, compute counts with `GROUP BY category_id` over the FTS match. |
| H7 | **Password hashing may exceed the Workers Free CPU limit.** PBKDF2 at 100,000 iterations took about 16 ms per login locally. Workers Free allows 10 ms of CPU per request, so logins could fail on the free plan. | **Not verified on Cloudflare.** Local wall-clock time only. | Test on a deployed free-plan Worker. If it fails, either document the paid plan as a requirement or lower the iteration count and add rate limiting (C3). |
| H8 | **No password reset.** A forgotten password locks the owner out; the only fix is running SQL against D1. | Inspected. | Add a reset flow by email (Cloudflare Email Service or a provider such as Resend), or document a `wrangler d1 execute` command that resets it. |

## 3. Medium: engineering

| # | Flaw | Evidence |
|---|---|---|
| M1 | A form post with `Origin: null` (sent by some privacy tools and sandboxed frames) crashes the cross-site check: `new URL('null')` throws → **500** instead of 403. | Verified: `curl -H "Origin: null"` → 500. |
| M2 | The asset version (`'7'`) is hard-coded in three places (`layout.tsx`, and twice in `sw.js`). Forget to bump one and phones keep stale CSS/JS until the service worker updates. | Verified via grep. Generate it at build time, or have the Worker serve `sw.js` with the version injected. |
| M3 | The service worker pre-caches `/offline` with the branding at install time. After a rebrand, the offline page shows the old logo and colour until the asset version is bumped (M2). | Inspected. |
| M4 | Pages served from the offline cache show old prices with no indication they may be out of date. | Inspected. Add a small "You're offline: prices may have changed" banner when `navigator.onLine` is false. |
| M5 | Social previews won't show a picture. `og:image` points at an SVG (`/ph/...svg`), and WhatsApp, Facebook and X don't render SVG previews. That matters here, because product links are shared on WhatsApp. Real uploads (WebP) are fine on most platforms; JPEG is safest. | Verified. |
| M6 | Category pages declare `/products` as their canonical URL, so search engines treat every category as a duplicate of "All products". | Verified. |
| M7 | No `sitemap.xml` or `robots.txt`, so a 1,000-product catalog is hard for search engines to discover. | Verified: both 404. |
| M8 | "Related products" uses `ORDER BY RANDOM()`, which scans the whole category on every product view and makes the page impossible to cache. | Inspected. |
| M9 | The only security header is `nosniff`. No CSP, `frame-ancestors`, or HSTS. | Inspected. |
| M10 | The theme colour can be any colour, but contrast is only checked for the filled button. The hover state forces white text, so a light theme like `#F2C14E` gives a **1.68:1** hover contrast. Brand-tinted text such as chips and links isn't checked at all. | Verified (calculated). Warn in the settings preview when contrast is below 4.5:1. |
| M11 | `--ink-3` grey (category labels on cards, chip counts, breadcrumbs, pager gaps) is **3.69:1** on the page background, which fails WCAG AA for small text. White on WhatsApp green is **3.47:1** (fine for the large button text, not for small text). | Verified (calculated). Darken `--ink-3` to about `#66716D`. |
| M12 | The photo thumbnails use `role="tab"` with no matching `tabpanel`, so screen readers announce a broken tab widget. | Inspected. Use plain buttons with `aria-current`. |
| M13 | iPhone HEIC photos are rejected by the server's type list if the browser doesn't convert them. The error is clear, but the most common phone format fails. | Inspected. |
| M14 | The end-to-end script only works on a freshly seeded database (it expects the setup screen). Running it twice fails. There are no unit tests for search, pagination, slugs or contact-link building. | Verified while building. |
| M15 | Draft (hidden) products can't be previewed; "View in store" only appears once a product is published. | Inspected. |
| M16 | The 500 error page is plain text, so it doesn't match the store. | Inspected. |
| M17 | Manifest `orientation: "portrait"` locks the installed app to portrait on tablets. | Inspected. Remove it. |
| M18 | Fonts are Latin-only subsets. Store names or products in Chinese, Arabic, Thai and similar scripts fall back to system fonts, and even Latin Extended characters (ł, ő, ș) are missing. | Inspected. |

## 4. Design: the "slop" audit

Measured against the usual tells of generated design: identical cards, big-number tiles, decorative labels, one radius everywhere, gimmicks that don't belong to the brand.

| # | Tell | Where | Suggested direction |
|---|---|---|---|
| D1 | **Big-number stat tiles.** Five identical rounded boxes with a large number and a small label, the most common generated-dashboard pattern. "6 Categories" isn't something an owner checks daily. | Admin overview | Replace them with one line of plain counts and a "Needs attention" list (out of stock, hidden drafts, products without photos). |
| D2 | **One box style for everything.** Ask box, seller strip, seller card, about-page panels and every admin panel share the same white fill, 1 px border and 18 px radius, so nothing reads as more important. | Site-wide | Keep boxes for interactive groups only (the "Ask about this product" box). Show the seller card and the about-page details as plain text on the page background. |
| D3 | **A neo-brutalist hard shadow on one element.** The big search box's offset brand-colour shadow is the only hard-edged thing in an otherwise soft design. It reads as an added effect, not part of the brand. | Home search box | Pick one direction: either commit to hard edges across the brand, or use a soft focus ring. |
| D4 | **Small labels above every title.** Each product card shows its category in small grey text above the name, even on a category page where every card has the same label. | Product cards | Hide the category label when filtered by category; consider dropping it entirely, since the image already tells you. |
| D5 | **Two identical product walls on the home page.** "Featured" and "Just added" are both 8-card grids with the same layout and a right-aligned link. The hero shelf also repeats the first three featured items just above. | Home | Make Featured look different (one large item plus a few small ones, or the shelf itself), and remove the duplicates between sections. |
| D6 | **Placeholder monogram.** A "T" in a rounded square is the stock "no logo yet" look, and it appears four times on the about page. | Header, about, footer, seller card | Without a logo, set the store name in the display face instead of drawing a letter tile. |
| D7 | **Every product shot looks the same.** Same centred object, same floor line, same pastel background; lamps differ only in colour. Fine as a placeholder, but screenshots made from it look obviously generated. | Seed art | Ship the template with a small set of real, licence-free photos, or vary camera angle, crop and grouping in the generator. |
| D8 | **Desktop product page leaves a large empty area** under "Details", because the right column (specs plus seller card) is much taller. | `05-product-detail.png` | Put the seller card in the left column after the description, or span the specs across full width. |
| D9 | **Footer repeats the page.** On the about and product pages the same four contact links appear twice; the footer's "SMS" link has no number next to it; "Use it like an app" shows instructions but no button in browsers that don't offer an install prompt (Safari, Firefox). | Footer | Show the footer contact links only on pages without contact buttons. Hide the app section unless an install path exists. |
| D10 | **Two filled buttons compete in the contact bar.** WhatsApp (green) and Call (brand colour) are both filled. | Product page | Let the admin choose one "primary" contact method; outline the rest. |
| D11 | **"Seller login" in the public footer** advertises the admin URL to every visitor. | Footer | Remove it; the owner can bookmark `/admin`. |

## 5. Content: the "slop" audit

| # | Tell | Example |
|---|---|---|
| T1 | **All 184 descriptions are one template.** Each says "Each X is made in a small batch by Y, so no two are exactly alike… that is part of the charm." Each summary ends "finished by hand." Anyone browsing more than two products will notice. | `scripts/seed.mjs` |
| T2 | **Names that don't make sense.** "Ash-glazed floor cushion" (fabric isn't glazed), "Hand-thrown floor lamp" (lamps aren't thrown on a wheel), "Copper planter" in Ceramics, "Moss jar candle". These come from random adjective + noun combinations. | Seed generator |
| T3 | **Stock phrases** such as "that is part of the charm", "made slowly, by hand", "small workshops" appear across hero, about and every product. | Seed copy |
| T4 | **Specs are always the same four rows** (Material, Size, Made by, Care). Real catalogs vary: weight, capacity, wattage, dimensions, colourways. | Seed specs |

Fix for all four: write 20–30 real-sounding products by hand and generate variants only for colour and size, or give each category its own adjectives and description templates.

---

## 6. Features to add, ranked for a reusable template

### Tier 1: needed for most stores using this template
1. **Safer setup and recovery:** setup token (C1), login rate limiting (C3), password reset (H8), stable product links (C5).
2. **Several admin users with roles** (owner / editor), and an activity log ("Nadia changed the price of X").
3. **Product variants:** size and colour options, each with its own price, stock and photo, plus a variant picker on the product page. Most real catalogs need this.
4. **Bulk import and export (CSV):** the only practical way to load "a lot of products". Include photo URLs in the import.
5. **Bulk actions in the admin list:** hide or show, feature, move category, delete, change stock.
6. **Enquiry tracking:** count which contact button was tapped, for which product. Show "most asked-about products" on the dashboard; that's the main sales signal for a catalog with no checkout. Optionally add a contact form saved to D1.
7. **Proper search:** stemming and typo tolerance (H1), search suggestions while typing, price-range and in-stock filters, counts that match the search (H6).
8. **SEO basics:** sitemap, robots.txt, correct canonical URLs, JPEG preview images (M5–M7), editable meta title and description per product.
9. **Responsive images** via Cloudflare Images (H4).
10. **Multiple languages:** move UI strings into a dictionary; let the admin choose the store language, with at least English and Malay. Optionally translate product text.

### Tier 2: makes the template stand out
11. **Enquiry list (wishlist):** customers add several products, then send one WhatsApp message listing them all with links.
12. **Product collections:** hand-picked groups ("Gifts under $50", "New this month") with their own page and banner.
13. **Home page builder:** let the admin reorder or hide sections (shelf, featured, new, categories, seller) and add banners.
14. **Theme presets beyond colour:** font pairing, corner style, light or dark, with a contrast check on save (M10).
15. **Dark mode** that follows the device setting.
16. **Share images:** generate a square product card (photo, name, price, store logo) for posting on Instagram or WhatsApp status.
17. **QR codes:** per product and per store, printable for market stalls and shop shelves.
18. **Price display options:** "from" prices for products with variants, sale dates, hide all prices (B2B catalogs), tax notes.
19. **Draft preview links** (M15) and scheduled publishing.
20. **Version history** for products, with undo.

### Tier 3: larger extensions
21. **Multi-vendor mode:** several sellers in one catalog, each with their own profile page and contact details. (The original brief's "detail about the seller" can be read this way; the current build assumes one seller.)
22. **Simple ordering:** cart, then an order summary sent over WhatsApp or email with an order number stored in D1. Online payment is a later step.
23. **Several branches:** branch addresses, stock per branch, "nearest branch" contact.
24. **Push notifications:** "back in stock" alerts for customers who installed the app.
25. **AI-assisted listing:** draft a title, description and specs from an uploaded photo using Workers AI.
26. **A setup wizard and an "Deploy to Cloudflare" button** so a new store goes live without using the command line.

---

## 7. Suggested order of work

1. C1–C5 and M1 (security, data loss, link stability): about a day.
2. H1–H6 (search quality, first-screen product visibility, images, caching): the biggest gains for customers.
3. D1–D11 and T1–T4 (remove the generated look): this is what will make the template sellable.
4. Tier 1 features, in the listed order.
