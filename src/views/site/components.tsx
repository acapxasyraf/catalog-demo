import type { ProductRow, Settings } from '../../lib/types';
import { formatPrice, formatPriceRange, mediaUrl } from '../../lib/util';
import { availabilityLabel } from '../../lib/wording';
import { IconChevronL, IconChevronR } from '../icons';

export function Price({ p, s }: { p: ProductRow; s: Settings }) {
  const min = p.price_min_cents ?? p.price_cents;
  return (
    <span class="price">
      <span class={min === null ? 'price-ask' : ''}>{formatPriceRange(p, s)}</span>
      {p.compare_cents && p.price_cents !== null && p.compare_cents > p.price_cents && p.price_min_cents === p.price_max_cents ? (
        <s class="price-was">{formatPrice(p.compare_cents, s)}</s>
      ) : null}
    </span>
  );
}

export function ProductCard({ p, s, vt = true, eager = false }: { p: ProductRow; s: Settings; vt?: boolean; eager?: boolean }) {
  const flag = p.availability === 'out_of_stock' || p.availability === 'low_stock' || p.availability === 'preorder';
  return (
    <a class="card" href={`/p/${p.slug}`}>
      <div class="card-img" style={vt ? `view-transition-name:p-${p.id}` : undefined}>
        <img src={mediaUrl(p.image_key)} alt="" width={800} height={800} loading={eager ? 'eager' : 'lazy'} decoding="async" />
        {flag && <span class={`flag flag-${p.availability}`}>{availabilityLabel(s, p.availability)}</span>}
      </div>
      <div class="card-body">
        {p.category_name && <span class="card-cat">{p.category_name}</span>}
        <h3 class="card-title">{p.title}</h3>
        <Price p={p} s={s} />
      </div>
    </a>
  );
}

export function ProductGrid({ items, s, eagerCount = 4 }: { items: ProductRow[]; s: Settings; eagerCount?: number }) {
  return (
    <div class="grid">
      {items.map((p, i) => (
        <ProductCard p={p} s={s} eager={i < eagerCount} />
      ))}
    </div>
  );
}

function pageList(page: number, pages: number): (number | '…')[] {
  const set = new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages));
  if (page <= 3) [2, 3, 4].forEach((n) => n <= pages && set.add(n));
  if (page >= pages - 2) [pages - 1, pages - 2, pages - 3].forEach((n) => n >= 1 && set.add(n));
  const sorted = [...set].sort((a, b) => a - b);
  const out: (number | '…')[] = [];
  sorted.forEach((n, i) => {
    if (i && n - sorted[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}

export function Pagination({ page, pages, baseUrl }: { page: number; pages: number; baseUrl: URL }) {
  if (pages <= 1) return null;
  const href = (n: number) => {
    const u = new URL(baseUrl);
    if (n === 1) u.searchParams.delete('page');
    else u.searchParams.set('page', String(n));
    u.searchParams.delete('focus');
    return u.pathname + u.search;
  };
  return (
    <nav class="pager" aria-label="Pages">
      {page > 1 ? (
        <a class="pager-step" href={href(page - 1)} rel="prev">
          <IconChevronL size={18} /> <span>Previous</span>
        </a>
      ) : (
        <span class="pager-step is-off" aria-hidden="true"><IconChevronL size={18} /> <span>Previous</span></span>
      )}
      <ol class="pager-nums">
        {pageList(page, pages).map((n) =>
          n === '…' ? (
            <li class="pager-gap" aria-hidden="true">…</li>
          ) : (
            <li>
              <a href={href(n)} aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`}>{n}</a>
            </li>
          ),
        )}
      </ol>
      <span class="pager-mobile">Page {page} of {pages}</span>
      {page < pages ? (
        <a class="pager-step" href={href(page + 1)} rel="next">
          <span>Next</span> <IconChevronR size={18} />
        </a>
      ) : (
        <span class="pager-step is-off" aria-hidden="true"><span>Next</span> <IconChevronR size={18} /></span>
      )}
    </nav>
  );
}

export function Paragraphs({ text }: { text: string }) {
  return (
    <>
      {text
        .split(/\n\s*\n/)
        .map((t) => t.trim())
        .filter(Boolean)
        .map((t) => (
          <p>{t}</p>
        ))}
    </>
  );
}
