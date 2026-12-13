import type { Category, ProductRow, Settings } from '../../lib/types';
import { SORTS } from '../../lib/products';
import { IconSearch } from '../icons';
import { Pagination, ProductGrid } from './components';
import { Layout } from './layout';

type Props = {
  s: Settings;
  url: URL;
  q: string;
  category: Category | null;
  categories: Category[];
  result: { items: ProductRow[]; total: number; page: number; pages: number; pageSize: number; sort: string };
  focus: boolean;
};

export function ProductsPage({ s, url, q, category, categories, result, focus }: Props) {
  const heading = q ? `Results for “${q}”` : category ? category.name : 'All products';
  const from = (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.total, result.page * result.pageSize);
  const chipHref = (slug?: string) => {
    const u = new URLSearchParams();
    if (q) u.set('q', q);
    if (slug) u.set('category', slug);
    if (result.sort !== 'newest' && result.sort !== 'relevance') u.set('sort', result.sort);
    const qs = u.toString();
    return `/products${qs ? `?${qs}` : ''}`;
  };
  const sorts = Object.entries(SORTS).filter(([k]) => k !== 'relevance' || q);
  return (
    <Layout s={s} nav={focus ? 'search' : 'products'} title={heading} q={q} canonical={`${url.origin}${url.pathname}`}>
      <div class="listing">
        <header class="listing-head">
          <h1>{heading}</h1>
          <p class="muted" aria-live="polite">
            {result.total === 0
              ? 'No products match'
              : result.total <= result.pageSize
                ? `${result.total} ${result.total === 1 ? 'product' : 'products'}`
                : `Showing ${from}–${to} of ${result.total} products`}
          </p>
        </header>

        <form class="filterbar" action="/products" role="search" data-autosubmit>
          <label class="field-search">
            <IconSearch size={20} />
            <input type="search" name="q" value={q} placeholder="Search by name, material, code…" aria-label="Search products" autocomplete="off" autofocus={focus} />
          </label>
          {category && <input type="hidden" name="category" value={category.slug} />}
          <label class="field-sort">
            <span class="sr-only">Sort by</span>
            <select name="sort" aria-label="Sort by">
              {sorts.map(([k, label]) => (
                <option value={k} selected={k === result.sort}>{label}</option>
              ))}
            </select>
          </label>
          <noscript><button class="btn btn-brand" type="submit">Apply</button></noscript>
        </form>

        <ul class="chips chips-scroll" aria-label="Filter by category">
          <li><a class="chip" href={chipHref()} aria-current={!category ? 'true' : undefined}>All</a></li>
          {categories.map((c) => (
            <li>
              <a class="chip" href={chipHref(c.slug)} aria-current={category?.id === c.id ? 'true' : undefined}>
                {c.name} <span class="chip-n">{c.count}</span>
              </a>
            </li>
          ))}
        </ul>

        {result.items.length ? (
          <>
            <ProductGrid items={result.items} s={s} />
            <Pagination page={result.page} pages={result.pages} baseUrl={url} />
          </>
        ) : (
          <div class="empty">
            <h2>Nothing found{q ? ` for “${q}”` : ''}</h2>
            <p>Try a shorter word, check the spelling, or browse a different category.</p>
            <a class="btn btn-brand" href="/products">See all products</a>
          </div>
        )}
      </div>
    </Layout>
  );
}
