import type { Category, ProductRow, Settings } from '../../lib/types';
import { contactLinks, mediaUrl } from '../../lib/util';
import { href, storeText, tr } from '../../lib/i18n';
import { words } from '../../lib/wording';
import { IconSearch, contactIcon } from '../icons';
import { ProductCard, ProductGrid } from './components';
import { Layout, Monogram } from './layout';

export function HomePage({ s, featured, latest, categories, total, canonical }: { s: Settings; featured: ProductRow[]; latest: ProductRow[]; categories: Category[]; total: number; canonical: string }) {
  const shelf = featured.slice(0, 3);
  const w = words(s);
  const links = contactLinks(s);
  const t = tr(s);
  const h = (path: string) => href(s, path);
  return (
    <Layout s={s} nav="home" canonical={canonical}>
      <section class="hero">
        <div class="hero-text">
          <h1 class="hero-title">{storeText(s, 'heroTitle') || s.storeName}</h1>
          <p class="hero-lede">{storeText(s, 'heroText') || storeText(s, 'tagline')}</p>
          <form class="bigsearch" action={h('/products')} role="search">
            <IconSearch size={22} />
            <input type="search" name="q" placeholder={total > 1 ? t('Search {count}', { count: w.count(total) }) : t('Search {many}', w)} aria-label={t('Search {many}', w)} autocomplete="off" />
            <button class="btn btn-brand" type="submit">{t('Search')}</button>
          </form>
          {categories.length > 0 && (
            <ul class="chips" aria-label={t('Categories')}>
              {categories.filter((c) => (c.count ?? 0) > 0).map((c) => (
                <li><a class="chip" href={h(`/products?category=${c.slug}`)}>{c.name} <span class="chip-n">{c.count}</span></a></li>
              ))}
            </ul>
          )}
        </div>
        {shelf.length > 0 && (
          <div class={`shelf shelf-n${shelf.length}`} aria-hidden="true">
            {shelf.map((p, i) => (
              <a class={`shelf-item shelf-${i}`} href={h(`/p/${p.slug}`)} tabindex={-1}>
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
            <h2>{t('Featured')}</h2>
            <a class="link" href={h('/products')}>{t('See everything')}</a>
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
            <h2>{t('Just added')}</h2>
            <a class="link" href={h('/products?sort=newest')}>{t('Newest first')}</a>
          </div>
          <ProductGrid items={latest} s={s} eagerCount={0} />
          <div class="center">
            <a class="btn btn-outline btn-lg" href={h('/products')}>{total > 1 ? t('Browse all {count}', { count: w.count(total) }) : t('Browse all {many}', w)}</a>
          </div>
        </section>
      )}

      <section class="section seller-strip">
        <Monogram s={s} size={72} />
        <div class="seller-strip-text">
          <h2>{t('Sold by {store}', { store: s.storeName })}</h2>
          <p>{(storeText(s, 'about').split(/\n\s*\n/)[0] || storeText(s, 'tagline')).slice(0, 260)}</p>
          <a class="link" href={h('/about')}>{t('More about the seller')}</a>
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
