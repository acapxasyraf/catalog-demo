import type { Category, ProductRow, Settings } from '../../lib/types';
import { contactLinks, mediaUrl } from '../../lib/util';
import { words } from '../../lib/wording';
import { IconSearch, contactIcon } from '../icons';
import { ProductCard, ProductGrid } from './components';
import { Layout, Monogram } from './layout';

export function HomePage({ s, featured, latest, categories, total, canonical }: { s: Settings; featured: ProductRow[]; latest: ProductRow[]; categories: Category[]; total: number; canonical: string }) {
  const shelf = featured.slice(0, 3);
  const w = words(s);
  const links = contactLinks(s);
  return (
    <Layout s={s} nav="home" canonical={canonical}>
      <section class="hero">
        <div class="hero-text">
          <h1 class="hero-title">{s.heroTitle || s.storeName}</h1>
          <p class="hero-lede">{s.heroText || s.tagline}</p>
          <form class="bigsearch" action="/products" role="search">
            <IconSearch size={22} />
            <input type="search" name="q" placeholder={total > 1 ? `Search ${w.count(total)}` : `Search ${w.many}`} aria-label={`Search ${w.many}`} autocomplete="off" />
            <button class="btn btn-brand" type="submit">Search</button>
          </form>
          {categories.length > 0 && (
            <ul class="chips" aria-label="Categories">
              {categories.filter((c) => (c.count ?? 0) > 0).map((c) => (
                <li><a class="chip" href={`/products?category=${c.slug}`}>{c.name} <span class="chip-n">{c.count}</span></a></li>
              ))}
            </ul>
          )}
        </div>
        {shelf.length > 0 && (
          <div class={`shelf shelf-n${shelf.length}`} aria-hidden="true">
            {shelf.map((p, i) => (
              <a class={`shelf-item shelf-${i}`} href={`/p/${p.slug}`} tabindex={-1}>
                <img src={mediaUrl(p.image_key)} alt="" width={800} height={800} loading="eager" />
              </a>
            ))}
            <div class="shelf-board"></div>
          </div>
        )}
      </section>

      {featured.length > 0 && (
        <section class="section">
          <div class="section-head">
            <h2>Featured</h2>
            <a class="link" href="/products">See everything</a>
          </div>
          <div class="rail">
            {featured.map((p, i) => (
              <ProductCard p={p} s={s} eager={i < 4} />
            ))}
          </div>
        </section>
      )}

      {latest.length > 0 && (
        <section class="section">
          <div class="section-head">
            <h2>Just added</h2>
            <a class="link" href="/products?sort=newest">Newest first</a>
          </div>
          <ProductGrid items={latest} s={s} eagerCount={0} />
          <div class="center">
            <a class="btn btn-outline btn-lg" href="/products">{total > 1 ? `Browse all ${w.count(total)}` : `Browse all ${w.many}`}</a>
          </div>
        </section>
      )}

      <section class="section seller-strip">
        <Monogram s={s} size={72} />
        <div class="seller-strip-text">
          <h2>Sold by {s.storeName}</h2>
          <p>{(s.about.split(/\n\s*\n/)[0] || s.tagline).slice(0, 260)}</p>
          <a class="link" href="/about">More about the seller</a>
        </div>
        {links.length > 0 && (
          <div class="seller-strip-actions">
            {links.map((l) => (
              <a class={`btn btn-contact c-${l.method}`} href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener" data-track={l.method}>
                {contactIcon(l.method)} {l.label}
              </a>
            ))}
          </div>
        )}
      </section>
    </Layout>
  );
}
