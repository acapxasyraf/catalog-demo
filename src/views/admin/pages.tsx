import type { Category, ProductImage, ProductRow, Settings } from '../../lib/types';
import { AVAILABILITY, formatPrice, mediaUrl, parseSpecs } from '../../lib/util';
import { IconExternal, IconPlus, IconSearch, IconTrash } from '../icons';
import { Pagination } from '../site/components';
import { AdminLayout } from './layout';

export function Dashboard({ s, stats, recent, notice }: { s: Settings; stats: { total: number; published: number; drafts: number; featured: number; categories: number }; recent: ProductRow[]; notice?: string }) {
  const missing: [string, string][] = [];
  if (!s.logoKey) missing.push(['Upload your logo', '/admin/settings#branding']);
  if (!s.whatsapp && !s.phone && !s.email) missing.push(['Add contact details so customers can reach you', '/admin/settings#contact']);
  if (!s.about) missing.push(['Write a short description of your store', '/admin/settings#details']);
  return (
    <AdminLayout s={s} title="Overview" section="dashboard" notice={notice} actions={<a class="btn btn-brand" href="/admin/products/new"><IconPlus size={18} /> Add product</a>}>
      <div class="stats">
        <a class="stat" href="/admin/products"><strong>{stats.total}</strong><span>Products</span></a>
        <a class="stat" href="/admin/products?status=published"><strong>{stats.published}</strong><span>Visible in store</span></a>
        <a class="stat" href="/admin/products?status=draft"><strong>{stats.drafts}</strong><span>Hidden drafts</span></a>
        <a class="stat" href="/admin/products?status=featured"><strong>{stats.featured}</strong><span>Featured</span></a>
        <a class="stat" href="/admin/categories"><strong>{stats.categories}</strong><span>Categories</span></a>
      </div>
      {missing.length > 0 && (
        <section class="panel">
          <h2>Finish setting up</h2>
          <ul class="todo">
            {missing.map(([label, href]) => (
              <li><a href={href}>{label}</a></li>
            ))}
          </ul>
        </section>
      )}
      <section class="panel">
        <div class="panel-head">
          <h2>Recently updated</h2>
          <a class="link" href="/admin/products">All products</a>
        </div>
        <ProductTable s={s} items={recent} />
      </section>
    </AdminLayout>
  );
}

function ProductTable({ s, items }: { s: Settings; items: ProductRow[] }) {
  if (!items.length) return <p class="muted">No products yet. <a class="link" href="/admin/products/new">Add your first product</a>.</p>;
  return (
    <ul class="ptable">
      {items.map((p) => (
        <li>
          <a class="ptable-row" href={`/admin/products/${p.id}`}>
            <img src={mediaUrl(p.image_key)} alt="" width={56} height={56} loading="lazy" />
            <span class="ptable-main">
              <strong>{p.title}</strong>
              <span class="muted">{p.category_name ?? 'No category'}{p.sku ? `, ${p.sku}` : ''}</span>
            </span>
            <span class="ptable-price">{formatPrice(p.price_cents, s)}</span>
            <span class="ptable-badges">
              {p.published ? <span class="badge badge-ok">Visible</span> : <span class="badge">Draft</span>}
              {p.featured ? <span class="badge badge-brand">Featured</span> : null}
              {p.availability !== 'in_stock' && <span class="badge badge-warn">{AVAILABILITY[p.availability]}</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

export function ProductsList({ s, url, q, status, categoryId, categories, result, notice }: { s: Settings; url: URL; q: string; status: string; categoryId: number | null; categories: Category[]; result: { items: ProductRow[]; total: number; page: number; pages: number }; notice?: string }) {
  return (
    <AdminLayout s={s} title="Products" section="products" notice={notice} actions={<a class="btn btn-brand" href="/admin/products/new"><IconPlus size={18} /> Add product</a>}>
      <form class="admin-filter" method="get" data-autosubmit>
        <label class="field-search">
          <IconSearch size={18} />
          <input type="search" name="q" value={q} placeholder="Search title, description or code" aria-label="Search products" />
        </label>
        <select name="status" aria-label="Status">
          <option value="" selected={!status}>All statuses</option>
          <option value="published" selected={status === 'published'}>Visible</option>
          <option value="draft" selected={status === 'draft'}>Drafts</option>
          <option value="featured" selected={status === 'featured'}>Featured</option>
        </select>
        <select name="category" aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option value={c.id} selected={c.id === categoryId}>{c.name}</option>
          ))}
        </select>
      </form>
      <p class="muted">{result.total} {result.total === 1 ? 'product' : 'products'}</p>
      <section class="panel panel-flush">
        <ProductTable s={s} items={result.items} />
      </section>
      <Pagination page={result.page} pages={result.pages} baseUrl={url} />
    </AdminLayout>
  );
}

export function ProductForm({ s, p, images, categories, error, notice }: { s: Settings; p: Partial<ProductRow> | null; images: ProductImage[]; categories: Category[]; error?: string; notice?: string }) {
  const isNew = !p?.id;
  const specs = parseSpecs(p?.specs ?? '[]');
  const specText = specs.map(([k, v]) => `${k}: ${v}`).join('\n');
  const money = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(2));
  return (
    <AdminLayout
      s={s}
      title={isNew ? 'Add product' : 'Edit product'}
      section="products"
      error={error}
      notice={notice}
      actions={!isNew && p?.published ? <a class="btn btn-ghost" href={`/p/${p.slug}`} target="_blank" rel="noopener"><IconExternal size={18} /> View in store</a> : undefined}
    >
      <form method="post" enctype="multipart/form-data" class="form form-product" action={isNew ? '/admin/products/new' : `/admin/products/${p!.id}`}>
        <div class="form-col">
          <section class="panel">
            <h2>Basics</h2>
            <label class="field">
              <span>Product name</span>
              <input name="title" required maxlength={160} value={p?.title ?? ''} />
            </label>
            <label class="field">
              <span>Short summary</span>
              <input name="summary" maxlength={240} value={p?.summary ?? ''} />
              <small class="muted">One sentence shown under the name and in search results.</small>
            </label>
            <label class="field">
              <span>Full description</span>
              <textarea name="description" rows={8}>{p?.description ?? ''}</textarea>
              <small class="muted">Leave an empty line between paragraphs.</small>
            </label>
            <label class="field">
              <span>Specifications</span>
              <textarea name="specs" rows={4} placeholder={'Material: Stoneware\nSize: 18 cm tall'}>{specText}</textarea>
              <small class="muted">One per line, written as “Label: value”.</small>
            </label>
          </section>

          <section class="panel">
            <h2>Photos</h2>
            {images.length > 0 && (
              <ul class="img-manage">
                {images.map((img, i) => (
                  <li>
                    <img src={mediaUrl(img.key)} alt="" width={140} height={140} />
                    <label class="radio"><input type="radio" name="cover" value={img.id} checked={i === 0} /> Main photo</label>
                    <label class="check check-danger"><input type="checkbox" name="remove_image" value={img.id} /> Remove</label>
                  </li>
                ))}
              </ul>
            )}
            <label class="dropzone">
              <input type="file" name="images" accept="image/*" multiple data-compress="1600" />
              <span><IconPlus size={20} /> Add photos</span>
              <small class="muted">JPG, PNG or WebP. Large photos are resized to 1600 px before upload.</small>
            </label>
            <ul class="img-preview" data-preview></ul>
          </section>
        </div>

        <div class="form-col form-col-side">
          <section class="panel">
            <h2>Visibility</h2>
            <label class="switch"><input type="checkbox" name="published" value="1" checked={isNew || !!p?.published} /> <span>Show in store</span></label>
            <label class="switch"><input type="checkbox" name="featured" value="1" checked={!!p?.featured} /> <span>Feature on home page</span></label>
          </section>
          <section class="panel">
            <h2>Price and stock</h2>
            <div class="field-row">
              <label class="field">
                <span>Price ({s.currency})</span>
                <input name="price" inputmode="decimal" value={money(p?.price_cents)} placeholder="Leave empty for “Price on request”" />
              </label>
              <label class="field">
                <span>Was (optional)</span>
                <input name="compare" inputmode="decimal" value={money(p?.compare_cents)} />
              </label>
            </div>
            <label class="field">
              <span>Availability</span>
              <select name="availability">
                {Object.entries(AVAILABILITY).map(([k, v]) => (
                  <option value={k} selected={(p?.availability ?? 'in_stock') === k}>{v}</option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>Product code (SKU)</span>
              <input name="sku" maxlength={60} value={p?.sku ?? ''} />
            </label>
          </section>
          <section class="panel">
            <h2>Organise</h2>
            <label class="field">
              <span>Category</span>
              <select name="category_id">
                <option value="">No category</option>
                {categories.map((c) => (
                  <option value={c.id} selected={c.id === p?.category_id}>{c.name}</option>
                ))}
              </select>
            </label>
            <label class="field">
              <span>Web address</span>
              <input name="slug" maxlength={80} value={p?.slug ?? ''} placeholder="Created from the name" pattern="[a-z0-9\-]*" />
              <small class="muted">Lowercase letters, numbers and dashes.</small>
            </label>
          </section>
          <div class="form-actions sticky-actions">
            <button class="btn btn-brand btn-lg" type="submit">{isNew ? 'Add product' : 'Save changes'}</button>
            <a class="btn btn-ghost" href="/admin/products">Cancel</a>
          </div>
        </div>
      </form>
      {!isNew && (
        <form method="post" action={`/admin/products/${p!.id}/delete`} class="danger-zone" data-confirm="Delete this product permanently? Its photos are removed too.">
          <div>
            <h2>Delete product</h2>
            <p class="muted">Removes the product and its photos. This cannot be undone.</p>
          </div>
          <button class="btn btn-danger" type="submit"><IconTrash size={18} /> Delete product</button>
        </form>
      )}
    </AdminLayout>
  );
}

export function CategoriesPage({ s, categories, notice, error }: { s: Settings; categories: Category[]; notice?: string; error?: string }) {
  return (
    <AdminLayout s={s} title="Categories" section="categories" notice={notice} error={error}>
      <section class="panel">
        <h2>Add a category</h2>
        <form method="post" action="/admin/categories" class="inline-form">
          <label class="field grow">
            <span class="sr-only">Category name</span>
            <input name="name" required maxlength={60} placeholder="Category name, e.g. Lighting" />
          </label>
          <button class="btn btn-brand" type="submit"><IconPlus size={18} /> Add category</button>
        </form>
      </section>
      <section class="panel">
        <h2>Your categories</h2>
        {categories.length === 0 && <p class="muted">No categories yet.</p>}
        <ul class="cat-list">
          {categories.map((c) => (
            <li>
              <form method="post" action={`/admin/categories/${c.id}`} class="cat-row">
                <input name="name" value={c.name} required maxlength={60} aria-label="Category name" />
                <input name="sort" type="number" value={c.sort} aria-label="Display order" class="cat-sort" title="Display order" />
                <span class="muted cat-count">{c.count} {c.count === 1 ? 'product' : 'products'}</span>
                <button class="btn btn-ghost" type="submit">Save</button>
                <button class="btn btn-ghost btn-icon danger" type="submit" formaction={`/admin/categories/${c.id}/delete`} aria-label={`Delete ${c.name}`} data-confirm-click="Delete this category? Its products stay, without a category.">
                  <IconTrash size={18} />
                </button>
              </form>
            </li>
          ))}
        </ul>
        <p class="muted small">Lower order numbers appear first.</p>
      </section>
    </AdminLayout>
  );
}

const PRESETS = ['#2E6A57', '#1F4E79', '#7A3E9D', '#B23A48', '#C26A1E', '#2B2B2B', '#0F7C8C', '#6B7F2A'];

export function SettingsPage({ s, notice, error }: { s: Settings; notice?: string; error?: string }) {
  const m = s.contactMethods;
  return (
    <AdminLayout s={s} title="Store settings" section="settings" notice={notice} error={error}>
      <nav class="subnav" aria-label="Settings sections">
        <a href="#branding">Branding</a>
        <a href="#details">Store details</a>
        <a href="#contact">Contact</a>
        <a href="#social">Social links</a>
      </nav>
      <form method="post" enctype="multipart/form-data" class="form form-settings" action="/admin/settings">
        <section class="panel" id="branding">
          <h2>Branding</h2>
          <div class="logo-field">
            <div class="logo-preview" data-logo-preview>
              {s.logoKey ? <img src={mediaUrl(s.logoKey)} alt="Current logo" /> : <span class="brand-mono" style="width:96px;height:96px;font-size:44px">{(s.storeName[0] || 'S').toUpperCase()}</span>}
            </div>
            <div>
              <label class="btn btn-outline file-btn">
                <input type="file" name="logo" accept="image/png,image/jpeg,image/webp,image/svg+xml" data-logo-input />
                Upload logo
              </label>
              {s.logoKey && <label class="check check-danger"><input type="checkbox" name="remove_logo" value="1" /> Remove logo</label>}
              <p class="muted small">A square image works best. It is also used as the app icon on phones.</p>
              <input type="file" name="icon192" hidden data-icon="192" />
              <input type="file" name="icon512" hidden data-icon="512" />
            </div>
          </div>
          <label class="field">
            <span>Store name</span>
            <input name="storeName" required maxlength={60} value={s.storeName} />
          </label>
          <label class="field">
            <span>Tagline</span>
            <input name="tagline" maxlength={120} value={s.tagline} />
          </label>
          <div class="field">
            <span>Theme colour</span>
            <div class="swatches" role="radiogroup" aria-label="Preset colours">
              {PRESETS.map((c) => (
                <button type="button" class="swatch" style={`--c:${c}`} data-swatch={c} aria-label={`Use ${c}`} aria-pressed={c.toLowerCase() === s.themeColor.toLowerCase() ? 'true' : 'false'}></button>
              ))}
              <label class="swatch swatch-custom" title="Pick any colour">
                <input type="color" name="themeColor" value={s.themeColor} data-theme-input aria-label="Custom colour" />
              </label>
              <code data-theme-value>{s.themeColor}</code>
            </div>
            <div class="theme-preview" aria-hidden="true">
              <span class="btn btn-brand">Search</span>
              <span class="chip" aria-current="true">Selected</span>
              <span class="link">Text link</span>
            </div>
          </div>
          <label class="field">
            <span>Home page headline</span>
            <input name="heroTitle" maxlength={100} value={s.heroTitle} placeholder={s.storeName} />
          </label>
          <label class="field">
            <span>Home page intro</span>
            <textarea name="heroText" rows={2} maxlength={300}>{s.heroText}</textarea>
          </label>
        </section>

        <section class="panel" id="details">
          <h2>Store details</h2>
          <label class="field">
            <span>About the store</span>
            <textarea name="about" rows={7}>{s.about}</textarea>
            <small class="muted">Shown on the “About the seller” page. Leave an empty line between paragraphs.</small>
          </label>
          <div class="field-row">
            <label class="field"><span>Owner or contact person</span><input name="ownerName" value={s.ownerName} /></label>
            <label class="field"><span>Their role</span><input name="ownerRole" value={s.ownerRole} placeholder="Founder" /></label>
          </div>
          <div class="field-row">
            <label class="field"><span>Selling since</span><input name="since" value={s.since} placeholder="2019" /></label>
            <label class="field"><span>Map link</span><input name="mapUrl" type="url" value={s.mapUrl} placeholder="https://maps.google.com/…" /></label>
          </div>
          <label class="field"><span>Address</span><input name="address" value={s.address} /></label>
          <label class="field"><span>Opening hours</span><textarea name="hours" rows={3}>{s.hours}</textarea></label>
          <div class="field-row">
            <label class="field"><span>Currency code</span><input name="currency" value={s.currency} maxlength={3} pattern="[A-Za-z]{3}" placeholder="USD" /></label>
            <label class="field"><span>Number format</span>
              <select name="locale">
                {[['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['en-MY', 'English (Malaysia)'], ['ms-MY', 'Bahasa Melayu'], ['id-ID', 'Bahasa Indonesia'], ['en-SG', 'English (Singapore)'], ['en-AU', 'English (Australia)'], ['de-DE', 'Deutsch'], ['fr-FR', 'Français']].map(([v, l]) => (
                  <option value={v} selected={s.locale === v}>{l}</option>
                ))}
              </select>
            </label>
          </div>
        </section>

        <section class="panel" id="contact">
          <h2>Contact</h2>
          <div class="field-row">
            <label class="field"><span>WhatsApp number</span><input name="whatsapp" type="tel" value={s.whatsapp} placeholder="+60 12 345 6789" /><small class="muted">Include the country code.</small></label>
            <label class="field"><span>Phone (calls and SMS)</span><input name="phone" type="tel" value={s.phone} /></label>
          </div>
          <label class="field"><span>Email</span><input name="email" type="email" value={s.email} /></label>
          <fieldset class="field">
            <legend>How customers can contact you from a product</legend>
            <div class="method-grid">
              <label class="switch"><input type="checkbox" name="m_whatsapp" value="1" checked={m.whatsapp} /> <span>WhatsApp</span></label>
              <label class="switch"><input type="checkbox" name="m_call" value="1" checked={m.call} /> <span>Phone call</span></label>
              <label class="switch"><input type="checkbox" name="m_sms" value="1" checked={m.sms} /> <span>SMS</span></label>
              <label class="switch"><input type="checkbox" name="m_email" value="1" checked={m.email} /> <span>Email</span></label>
            </div>
            <small class="muted">A method only shows when its number or address is filled in.</small>
          </fieldset>
          <label class="field">
            <span>Message customers start with</span>
            <textarea name="messageTemplate" rows={3}>{s.messageTemplate}</textarea>
            <small class="muted">Used for WhatsApp, SMS and email. {'{product}'}, {'{price}'}, {'{link}'} and {'{store}'} are replaced automatically. Keep {'{link}'} so you know which product they mean.</small>
          </label>
        </section>

        <section class="panel" id="social">
          <h2>Social links</h2>
          <div class="field-row">
            <label class="field"><span>Instagram</span><input name="instagram" type="url" value={s.socials.instagram} /></label>
            <label class="field"><span>Facebook</span><input name="facebook" type="url" value={s.socials.facebook} /></label>
          </div>
          <div class="field-row">
            <label class="field"><span>TikTok</span><input name="tiktok" type="url" value={s.socials.tiktok} /></label>
            <label class="field"><span>Website</span><input name="website" type="url" value={s.socials.website} /></label>
          </div>
        </section>
        <div class="form-actions sticky-actions">
          <button class="btn btn-brand btn-lg" type="submit">Save settings</button>
        </div>
      </form>
    </AdminLayout>
  );
}

export function AccountPage({ s, email, notice, error }: { s: Settings; email: string; notice?: string; error?: string }) {
  return (
    <AdminLayout s={s} title="Account" section="account" notice={notice} error={error}>
      <section class="panel narrow">
        <h2>Change password</h2>
        <p class="muted">Logged in as {email}</p>
        <form method="post" action="/admin/account" class="form">
          <label class="field"><span>Current password</span><input type="password" name="current" required autocomplete="current-password" /></label>
          <label class="field"><span>New password</span><input type="password" name="password" required minlength={8} autocomplete="new-password" /><small class="muted">At least 8 characters.</small></label>
          <button class="btn btn-brand" type="submit">Change password</button>
        </form>
      </section>
      <section class="panel narrow">
        <h2>Session</h2>
        <div class="form-actions">
          <a class="btn btn-outline" href="/" target="_blank" rel="noopener"><IconExternal size={18} /> View store</a>
          <form method="post" action="/admin/logout"><button class="btn btn-ghost" type="submit">Log out</button></form>
        </div>
      </section>
    </AdminLayout>
  );
}
