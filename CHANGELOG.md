# Changelog

Template releases. Stores see their version on the admin Account page.

## 1.2.0

- “What you sell”: each store chooses what it calls its items (listings, products, cars,
  properties, services or its own words) and its availability labels (“Ready stock”, “Sold”,
  “Open for booking”…). The site and admin use them everywhere. New stores start with the general
  “listings”; stores saved by older versions keep “products”.
- Contact button hints and a few messages no longer say “product” when the store sells something
  else. The search hint no longer mentions materials.

## 1.1.2

- Fix: on phones, a product with many photos (around ten or more) made the whole page wider
  than the screen. The thumbnail strip now scrolls on its own.

## 1.1.1

- Whole prices drop the decimals: RM 235,000 instead of RM 235,000.00. Prices with sen keep
  them (RM 48.90).
- Small catalogs look right: with one or two featured products the home page shows one wide
  photo or two side by side, and counts read “1 product” instead of “1 products”.

## 1.1.0

- Ringgit by default: new stores use MYR (shown as RM) and Malaysian number format. A new
  “Country calling code” setting (default 60) turns local numbers such as 012-345 6789 into
  +60 12-345 6789 for WhatsApp, call and SMS links.
- Product options (size, colour…) with their own price, stock, code and photo.
- CSV export, template and import with preview; bulk edits on the product list.
- Contact-button tap counts and a 30-day enquiries chart on the dashboard.
- Search: plurals and word stems, spelling correction, price and stock filters.
- robots.txt, sitemaps, link-preview images, canonical links.
- First admin account needs the SETUP_TOKEN secret.
- Template updates: deploy script with per-store settings outside `wrangler.jsonc`, a deploy
  workflow, and a weekly workflow that opens a pull request with template changes.
- Optional `CUSTOM_DOMAIN` per store: deploys attach the domain, and the workers.dev address
  redirects to it.
- Migration: `0002_variants_enquiries_search.sql`.

## 1.0.0

- First release: catalog, search, product pages with contact buttons, seller page, admin, PWA.
