import { raw } from 'hono/html';
import type { ProductImage, ProductRow, Settings } from '../../lib/types';
import { AVAILABILITY, contactLinks, formatPrice, mediaUrl, parseSpecs } from '../../lib/util';
import { IconPin, IconShare, contactIcon } from '../icons';
import { Paragraphs, Price, ProductCard } from './components';
import { Layout, Monogram } from './layout';

export function ProductPage({ s, p, images, related, url }: { s: Settings; p: ProductRow; images: ProductImage[]; related: ProductRow[]; url: string }) {
  const price = formatPrice(p.price_cents, s);
  const links = contactLinks(s, { title: p.title, price, url });
  const specs = parseSpecs(p.specs);
  const imgs = images.length ? images : [{ id: 0, product_id: p.id, key: p.image_key ?? '', alt: '', sort: 0 }];
  const origin = new URL(url).origin;
  const jsonld = {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.title,
    description: p.summary,
    sku: p.sku || undefined,
    image: imgs.map((i) => origin + mediaUrl(i.key)),
    offers:
      p.price_cents !== null
        ? { '@type': 'Offer', priceCurrency: s.currency, price: (p.price_cents / 100).toFixed(2), availability: p.availability === 'out_of_stock' ? 'https://schema.org/OutOfStock' : 'https://schema.org/InStock' }
        : undefined,
  };
  return (
    <Layout s={s} nav="product" title={p.title} description={p.summary} image={origin + mediaUrl(imgs[0].key)} canonical={url}>
      {raw(`<script type="application/ld+json">${JSON.stringify(jsonld).replace(/</g, '\\u003c')}</script>`)}
      <article class="product">
        <nav class="crumbs" aria-label="Breadcrumb">
          <a href="/products">All products</a>
          {p.category_slug && (
            <>
              <span aria-hidden="true">/</span>
              <a href={`/products?category=${p.category_slug}`}>{p.category_name}</a>
            </>
          )}
        </nav>

        <div class="product-main">
          <div class="gallery" data-gallery>
            <div class="gallery-track" tabindex={0} aria-label="Product photos">
              {imgs.map((img, i) => (
                <figure class="gallery-slide" style={i === 0 ? `view-transition-name:p-${p.id}` : undefined}>
                  <img src={mediaUrl(img.key)} alt={img.alt || `${p.title}, photo ${i + 1}`} width={800} height={800} loading={i === 0 ? 'eager' : 'lazy'} />
                </figure>
              ))}
            </div>
            {imgs.length > 1 && (
              <div class="gallery-thumbs" role="tablist" aria-label="Choose photo">
                {imgs.map((img, i) => (
                  <button type="button" role="tab" aria-selected={i === 0 ? 'true' : 'false'} aria-label={`Photo ${i + 1}`} data-index={i}>
                    <img src={mediaUrl(img.key)} alt="" width={120} height={120} loading="lazy" />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div class="product-info">
            <h1 class="product-title">{p.title}</h1>
            <div class="product-price">
              <Price p={p} s={s} />
              <span class={`stock stock-${p.availability}`}>{AVAILABILITY[p.availability] ?? p.availability}</span>
            </div>
            {p.summary && <p class="product-summary">{p.summary}</p>}

            <section class="ask" aria-labelledby="ask-h">
              <h2 id="ask-h">Ask about this product</h2>
              {links.length ? (
                <>
                  <div class="ask-buttons">
                    {links.map((l) => (
                      <a class={`btn btn-contact c-${l.method}`} href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener">
                        {contactIcon(l.method)} <span>{l.method === 'call' ? `Call ${s.phone}` : l.method === 'sms' ? 'Send SMS' : l.method === 'email' ? 'Send email' : 'Chat on WhatsApp'}</span>
                      </a>
                    ))}
                  </div>
                  <p class="muted small">Your message will include a link to this product, so the seller knows what you are asking about.</p>
                </>
              ) : (
                <p class="muted">The seller has not added contact details yet.</p>
              )}
              <button type="button" class="btn btn-ghost share-btn" data-share data-title={p.title} data-url={url}>
                <IconShare size={18} /> Share this product
              </button>
            </section>

            {p.sku && <p class="muted small">Product code: {p.sku}</p>}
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
              <a class={`btn btn-contact c-${l.method}`} href={l.href} target={l.method === 'whatsapp' ? '_blank' : undefined} rel="noopener" aria-label={l.label}>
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
