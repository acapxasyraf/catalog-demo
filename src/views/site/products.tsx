import type { Category, ProductRow, Settings } from '../../lib/types';
import { SORTS } from '../../lib/products';
import { currencySymbol } from '../../lib/util';
import { href, tr } from '../../lib/i18n';
import { availabilityLabel, words } from '../../lib/wording';
import { IconSearch } from '../icons';
import { Pagination, ProductGrid } from './components';
import { Layout } from './layout';

type Props = {
  s: Settings;
  url: URL;
  q: string;
  correctedFrom: string | null;
  category: Category | null;
  categories: Category[];
  counts: Map<number, number>;
  filters: { min: string; max: string; inStock: boolean };
  result: { items: ProductRow[]; total: number; page: number; pages: number; pageSize: number; sort: string };
  focus: boolean;
};

export function ProductsPage({ s, url, q, correctedFrom, category, categories, counts, filters, result, focus }: Props) {
  const w = words(s);
  const t = tr(s);
  const h = (path: string) => href(s, path);
  const soldLabel = availabilityLabel(s, 'out_of_stock').toLowerCase();
  const heading = q ? t('Results for “{q}”', { q }) : category ? category.name : t('All {many}', w);
  const from = (result.page - 1) * result.pageSize + 1;
  const to = Math.min(result.total, result.page * result.pageSize);
  const filtering = !!(filters.min || filters.max || filters.inStock);
  const params = (over: Record<string, string | null>) => {
    const u = new URLSearchParams();
    const base: Record<string, string | null> = {
      q: q || null,
      category: category?.slug ?? null,
      sort: result.sort !== 'newest' && result.sort !== 'relevance' ? result.sort : null,
      min: filters.min || null,
      max: filters.max || null,
      stock: filters.inStock ? '1' : null,
      ...over,
    };
    for (const [k, v] of Object.entries(base)) if (v) u.set(k, v);
    const qs = u.toString();
    return h('/products') + (qs ? `?${qs}` : '');
  };
  const sorts = Object.entries(SORTS).filter(([k]) => k !== 'relevance' || q);
  // Canonical: the category and page, never the search or filters.
  const canon = new URL('/products', url.origin);
  if (category) canon.searchParams.set('category', category.slug);
  if (result.page > 1) canon.searchParams.set('page', String(result.page));
  const shownCats = categories.filter((c) => (counts.get(c.id) ?? 0) > 0 || c.id === category?.id);
  return (
    <Layout s={s} nav={focus ? 'search' : 'products'} title={heading} q={q} canonical={canon.toString()} noindex={!!q || filtering}>
      <div class="listing">
        <header class="listing-head">
          <h1>{heading}</h1>
          <p class="muted" aria-live="polite">
            {result.total === 0
              ? t('No {many} match', w)
              : result.total <= result.pageSize
                ? w.count(result.total)
                : t('Showing {from}–{to} of {count}', { from, to, count: w.count(result.total) })}
          </p>
        </header>
        {correctedFrom && (
          <p class="corrected">
            {t('No results for “{wrong}”, so these are results for “{q}”.', { wrong: correctedFrom, q })}{' '}
            <a class="link" href={params({ q: correctedFrom })}>{t('Search for “{wrong}” only', { wrong: correctedFrom })}</a>
          </p>
        )}

        <form class="filterbar" action={h('/products')} role="search" data-autosubmit>
          <label class="field-search">
            <IconSearch size={20} />
            <input type="search" name="q" value={q} placeholder={t('Search by name, code or keyword…')} aria-label={t('Search {many}', w)} autocomplete="off" autofocus={focus} />
          </label>
          {category && <input type="hidden" name="category" value={category.slug} />}
          <label class="field-sort">
            <span class="sr-only">{t('Sort by')}</span>
            <select name="sort" aria-label={t('Sort by')}>
              {sorts.map(([k, label]) => (
                <option value={k} selected={k === result.sort}>{t(label)}</option>
              ))}
            </select>
          </label>
          <details class="filters" open={filtering}>
            <summary>
              {t('Filters')}{filtering ? <span class="filters-n"> ({[filters.min || filters.max ? 1 : 0, filters.inStock ? 1 : 0].reduce((a, b) => a + b)})</span> : ''}
            </summary>
            <div class="filters-body">
              <fieldset class="price-range">
                <legend>{t('Price ({symbol})', { symbol: currencySymbol(s) })}</legend>
                <label><span class="sr-only">{t('Minimum price')}</span><input type="number" name="min" min="0" step="any" inputmode="decimal" placeholder={t('Min')} value={filters.min} /></label>
                <span aria-hidden="true">{t('to')}</span>
                <label><span class="sr-only">{t('Maximum price')}</span><input type="number" name="max" min="0" step="any" inputmode="decimal" placeholder={t('Max')} value={filters.max} /></label>
              </fieldset>
              <label class="check-line"><input type="checkbox" name="stock" value="1" checked={filters.inStock} /> {t('Hide {sold} {many}', { sold: soldLabel, many: w.many })}</label>
              <div class="filters-actions">
                <button class="btn btn-brand" type="submit">{t('Show results')}</button>
                {filtering && <a class="btn btn-ghost" href={params({ min: null, max: null, stock: null, page: null })}>{t('Clear filters')}</a>}
              </div>
            </div>
          </details>
        </form>

        <ul class="chips chips-scroll" aria-label={t('Filter by category')}>
          <li><a class="chip" href={params({ category: null })} aria-current={!category ? 'true' : undefined}>{t('All')}</a></li>
          {shownCats.map((c) => (
            <li>
              <a class="chip" href={params({ category: c.slug })} aria-current={category?.id === c.id ? 'true' : undefined}>
                {c.name} <span class="chip-n">{counts.get(c.id) ?? 0}</span>
              </a>
            </li>
          ))}
        </ul>

        {result.items.length ? (
          <>
            <ProductGrid items={result.items} s={s} />
            <Pagination s={s} page={result.page} pages={result.pages} baseUrl={url} />
          </>
        ) : (
          <div class="empty">
            <h2>{q ? t('Nothing found for “{q}”', { q }) : t('Nothing found')}</h2>
            <p>{filtering ? t('Try a wider price range or show {sold} {many} too.', { sold: soldLabel, many: w.many }) : t('Try a shorter word, check the spelling, or browse a different category.')}</p>
            <a class="btn btn-brand" href={filtering ? params({ min: null, max: null, stock: null }) : h('/products')}>{filtering ? t('Clear filters') : t('See all {many}', w)}</a>
          </div>
        )}
      </div>
    </Layout>
  );
}
