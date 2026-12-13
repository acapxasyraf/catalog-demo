import { raw } from 'hono/html';
import type { ProductImage, ProductRow, Settings, Variant } from '../../lib/types';
import { contactLinks, formatPrice, mediaUrl, parseSpecs, shareImage } from '../../lib/util';
import { availabilityLabel, words } from '../../lib/wording';
import { IconPin, IconShare, contactIcon } from '../icons';
import { Paragraphs, ProductCard } from './components';
import { Layout, Monogram } from './layout';

const variantLabel = (v: Pick<Variant, 'option1' | 'option2'>) => [v.option1, v.option2].filter(Boolean).join(' / ');
const unique = (xs: string[]) => [...new Set(xs.filter(Boolean))];

/** Which variant an option button leads to, given the current selection. */
function targetFor(variants: Variant[], current: Variant, which: 1 | 2, value: string) {
  if (which === 1) return variants.find((v) => v.option1 === value && v.option2 === current.option2) ?? variants.find((v) => v.option1 === value);
  return variants.find((v) => v.option2 === value && v.option1 === current.option1) ?? variants.find((v) => v.option2 === value);
}

type Props = { s: Settings; p: ProductRow; images: ProductImage[]; variants: Variant[]; selectedId: number | null; related: ProductRow[]; url: string };

export function ProductPage({ s, p, images, variants, selectedId, related, url }: Props) {
  const w = words(s);
  const imgs = images.length ? images : [{ id: 0, product_id: p.id, key: p.image_key ?? '', alt: '', sort: 0 }];
  const origin = new URL(url).origin;
  const selected = variants.find((v) => v.id === selectedId) ?? variants.find((v) => v.availability !== 'out_of_stock') ?? variants[0] ?? null;

  // What the page shows for the current selection (or the product itself when it has no options).
  const view = (v: Variant | null) => {
    const priceCents = v ? (v.price_cents ?? p.price_cents) : p.price_cents;
    const compareCents = v ? v.compare_cents : p.compare_cents;
    const title = v ? `${p.title} (${variantLabel(v)})` : p.title;
    const link = v ? `${url}?v=${v.id}` : url;
    const price = formatPrice(priceCents, s);
    const imageIndex = v?.image_id ? imgs.findIndex((i) => i.id === v.image_id) : -1;
    return {
      id: v?.id ?? null,
      o1: v?.option1 ?? '',
      o2: v?.option2 ?? '',
      price,
      ask: priceCents === null,
      compare: compareCents && priceCents !== null && compareCents > priceCents ? formatPrice(compareCents, s) : '',
      avail: v?.availability ?? p.availability,
      availLabel: availabilityLabel(s, v?.availability ?? p.availability),
      sku: v ? v.sku || p.sku : p.sku,
      image: imageIndex,
      url: link,
      links: Object.fromEntries(contactLinks(s, { title, price, url: link }).map((l) => [l.method, l.href])),
    };
  };
  const current = view(selected);
  const links = contactLinks(s, { title: selected ? `${p.title} (${variantLabel(selected)})` : p.title, price: current.price, url: current.url });
  const specs = parseSpecs(p.specs);
  const o1Values = unique(variants.map((v) => v.option1));
  const o2Values = unique(variants.map((v) => v.option2));
  const priced = variants.map((v) => v.price_cents ?? p.price_cents).filter((n): n is number => n !== null);
  const offer =
    priced.length > 1 && Math.min(...priced) !== Math.max(...priced)
      ? { '@type': 'AggregateOffer', priceCurrency: s.currency, lowPrice: (Math.min(...priced) / 100).toFixed(2), highPrice: (Math.max(...priced) / 100).toFixed(2), offerCount: variants.length }
      : p.price_cents !== null || priced.length
        ? { '@type': 'Offer', priceCurrency: s.currency, price: ((priced[0] ?? p.price_cents!) / 100).toFixed(2), availability: p.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' }
        : undefined;
  const jsonld = { '@context': 'https://schema.org', '@type': 'Product', name: p.title, description: p.summary, sku: p.sku || undefined, image: imgs.map((i) => origin + mediaUrl(i.key)), offers: offer };
  const minCents = p.price_min_cents ?? p.price_cents;
  const head = (
    <>
      {minCents !== null && <meta property="product:price:amount" content={(minCents / 100).toFixed(2)} />}
      {minCents !== null && <meta property="product:price:currency" content={s.currency} />}
      {raw(`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`)}
    </>
  );

  const optionGroup = (name: string, values: string[], which: 1 | 2) => (
    <fieldset class="opt">
      <legend>
        {name}: <strong data-opt-current={which}>{which === 1 ? selected?.option1 : selected?.option2}</strong>
      </legend>
      <div class="opt-values">
        {values.map((value) => {
          const t = selected && targetFor(variants, selected, which, value);
          const isCurrent = (which === 1 ? selected?.option1 : selected?.option2) === value;
          const exact = t && (which === 1 ? t.option2 === selected?.option2 : t.option1 === selected?.option1);
          return (
            <a
              class={`opt-btn${t?.availability === 'out_of_stock' ? ' is-out' : ''}${exact ? '' : ' is-other'}`}
              href={t ? `?v=${t.id}` : undefined}
              aria-current={isCurrent ? 'true' : undefined}
              data-opt={which}
              data-value={value}
              rel="nofollow"
            >
              {value}
            </a>
          );
        })}
      </div>
    </fieldset>
  );

  return (
    <Layout s={s} nav="product" title={p.title} description={p.summary} image={shareImage(origin, s, imgs[0].key)} canonical={url} ogType="product" head={head}>
      <article class="product" data-product-id={p.id} data-variant-id={selected?.id ?? ''}>
        <nav class="crumbs" aria-label="Breadcrumb">
          <a href="/products">All {w.many}</a>
          {p.category_slug && (
            <>
              <span aria-hidden="true">/</span>
              <a href={`/products?category=${p.category_slug}`}>{p.category_name}</a>
            </>
          )}
        </nav>

        <div class="product-main">
          <div class="gallery" data-gallery data-start={current.image > 0 ? current.image : 0}>
            <div class="gallery-track" tabindex={0} aria-label={`${w.One} photos`}>
              {imgs.map((img, i) => (
                <figure class="gallery-slide" style={i === 0 ? `view-transition-name:p-${p.id}` : undefined}>
                  <img src={mediaUrl(img.key)} alt={img.alt || `${p.title}, photo ${i + 1}`} width={800} height={800} loading={i === 0 ? 'eager' : 'lazy'} />
                </figure>
              ))}
            </div>
            {imgs.length > 1 && (
              <div class="gallery-thumbs" aria-label="Choose photo">
                {imgs.map((img, i) => (
                  <button type="button" aria-current={i === 0 ? 'true' : undefined} aria-label={`Show photo ${i + 1}`} data-index={i}>
                    <img src={mediaUrl(img.key)} alt="" width={120} height={120} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div class="product-info">
            <h1 class="product-title">{p.title}</h1>
            <div class="product-price">
              <span class="price">
                <span class={current.ask ? 'price-ask' : ''} data-v="price">{current.price}</span>
                <s class="price-was" data-v="compare" hidden={!current.compare}>{current.compare}</s>
              </span>
              <span class={`stock stock-${current.avail}`} data-v="stock">{current.availLabel}</span>
            </div>
            {p.summary && <p class="product-summary">{p.summary}</p>}

            {selected && (
              <div class="options">
                {optionGroup(p.option1_name, o1Values, 1)}
                {p.option2_name && o2Values.length > 0 && optionGroup(p.option2_name, o2Values, 2)}
                {raw(
                  `<script type="application/json" id="variant-data">${JSON.stringify({
                    variants: variants.map((v) => view(v)),
                  }).replace(/</g, '\\u003c')}</script>`,
                )}
              </div>
            )}

            <section class="ask" aria-labelledby="ask-h">
              <h2 id="ask-h">Ask about this {w.one}</h2>
              {links.length ? (
                <>
                  <div class="ask-buttons">
                    {links.map((l) => (
                      <a class={`btn btn-contact c-${l.method}`} href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener" data-track={l.method}>
                        {contactIcon(l.method)} <span>{l.method === 'call' ? `Call ${s.phone}` : l.method === 'sms' ? 'Send SMS' : l.method === 'email' ? 'Send email' : 'Chat on WhatsApp'}</span>
                      </a>
                    ))}
                  </div>
                  <p class="muted small">
                    Your message will include a link to this {w.one}{selected ? ' and the option you picked' : ''}, so the seller knows what you are asking about.
                  </p>
                </>
              ) : (
                <p class="muted">The seller has not added contact details yet.</p>
              )}
              <button type="button" class="btn btn-ghost share-btn" data-share data-title={p.title} data-url={current.url}>
                <IconShare size={18} /> Share this {w.one}
              </button>
            </section>

            <p class="muted small" data-v="sku-line" hidden={!current.sku}>
              {w.One} code: <span data-v="sku">{current.sku}</span>
            </p>
          </div>
        </div>

        <div class="product-more">
          <section class="product-desc">
            <h2>Details</h2>
            {p.description ? <Paragraphs text={p.description} /> : <p class="muted">No further details yet.</p>}
          </section>
          {specs.length > 0 && (
            <section class="product-specs">
              <h2>Specifications</h2>
              <dl>
                {specs.map(([k, v]) => (
                  <div><dt>{k}</dt><dd>{v}</dd></div>
                ))}
              </dl>
            </section>
          )}
          <aside class="seller-card" aria-label="Seller">
            <div class="seller-card-head">
              <Monogram s={s} size={48} />
              <div>
                <strong>{s.storeName}</strong>
                {s.ownerName && <span class="muted">{s.ownerName}{s.ownerRole ? `, ${s.ownerRole}` : ''}</span>}
              </div>
            </div>
            {s.address && <p class="seller-card-line"><IconPin size={18} /> {s.address}</p>}
            <a class="link" href="/about">About the seller</a>
          </aside>
        </div>

        {related.length > 0 && (
          <section class="section related">
            <div class="section-head">
              <h2>{p.category_name ? `More ${p.category_name.toLowerCase()}` : 'You may also like'}</h2>
              {p.category_slug && <a class="link" href={`/products?category=${p.category_slug}`}>See all</a>}
            </div>
            <div class="rail">
              {related.map((r) => (
                <ProductCard p={r} s={s} />
              ))}
            </div>
          </section>
        )}
      </article>

      {links.length > 0 && (
        <div class="contactbar" aria-label="Contact the seller">
          <span class="contactbar-label">Ask the seller</span>
          <div class="contactbar-btns">
            {links.map((l) => (
              <a class={`btn btn-contact c-${l.method}`} href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener" aria-label={l.label} data-track={l.method}>
                {contactIcon(l.method, 22)}
                <span>{l.label}</span>
              </a>
            ))}
          </div>
        </div>
      )}
    </Layout>
  );
}
