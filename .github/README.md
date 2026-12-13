# Catalog demo store

A demo store made from the private **catalog template**: a product catalog web app (installable
PWA) on Cloudflare Workers, D1 and R2, with a storefront and a seller admin. The demo data is a
homeware shop, “Teak & Tide”, priced in ringgit. Its products, people, phone number and email are
made up.

- **Live demo: https://demo.zeroliam.my**
- Screenshots of every page: [desktop](../screenshots/desktop) and [mobile](../screenshots/mobile)
- Features, running it locally and deploying: [the template README](../README.md)
- Running stores from the template and receiving its updates: [docs/TEMPLATE.md](../docs/TEMPLATE.md)

## How this demo gets template updates

This repository was copied from the template with its history, so template changes merge into
it. Every Monday the **Template updates** workflow opens a pull request with anything new in the
template, and merging it deploys the update. This page lives in `.github/README.md`, so it never
clashes with changes to the template's own README.

Settings this repository needs (Settings → Secrets and variables → Actions):

| Kind | Name | Why |
|---|---|---|
| Variable | `TEMPLATE_REPO` | the template's owner/name, which turns on the weekly check |
| Secret | `TEMPLATE_SYNC_TOKEN` | the template is private, so reading it needs a token |
| Variable | `CUSTOM_DOMAIN` | `demo.zeroliam.my`, so deploys keep the domain attached |
| Secrets and variables | `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `WORKER_NAME`, `D1_DATABASE_NAME`, `D1_DATABASE_ID`, `R2_BUCKET` | only needed to deploy the demo to Cloudflare; without them the deploy workflow skips itself |

This repository is public, so every template change merged here becomes public too.
