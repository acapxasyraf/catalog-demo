import type { EnquiryStats } from '../../lib/enquiries';
import { ADMIN_SORTS } from '../../lib/products';
import type { Category, ProductImage, ProductRow, Settings, Variant } from '../../lib/types';
import { currencySymbol, formatPriceRange, mediaUrl, parseSpecs } from '../../lib/util';
import { AVAILABILITY_KEYS, WORDING_PRESETS, availabilityLabel, availabilityLabels, matchingPreset, words, type Availability } from '../../lib/wording';
import { IconDownload, IconExternal, IconPlus, IconSearch, IconTrash, IconUpload, contactIcon } from '../icons';
import { Pagination } from '../site/components';
import { AdminLayout } from './layout';
import { TEMPLATE_VERSION } from '../../version';

type DashStats = { total: number; published: number; drafts: number; out_of_stock: number; no_photo: number };

const METHOD_LABEL: Record<string, string> = { whatsapp: 'WhatsApp', call: 'Calls', sms: 'SMS', email: 'Email' };

function EnquiryChart({ daily }: { daily: EnquiryStats['daily'] }) {
  const max = Math.max(1, ...daily.map((d) => d.n));
  const fmt = (d: string) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  return (
    <figure class="chart" aria-label="Enquiries per day, last 30 days">
      <div class="chart-plot">
        <span class="chart-max" aria-hidden="true">{max}</span>
        {daily.map((d) => (
          <div class="chart-col" tabindex={0} aria-label={`${fmt(d.day)}: ${d.n} ${d.n === 1 ? 'enquiry' : 'enquiries'}`}>
            <div class="chart-bar" style={`height:${(d.n / max) * 100}%`}></div>
            <span class="chart-tip" role="tooltip">{fmt(d.day)}<strong>{d.n}</strong></span>
          </div>
        ))}
      </div>
      <figcaption class="chart-axis" aria-hidden="true">
        <span>{fmt(daily[0].day)}</span>
        <span>Today</span>
      </figcaption>
    </figure>
  );
}

export function Dashboard({ s, stats, recent, enquiries, notice }: { s: Settings; stats: DashStats; recent: ProductRow[]; enquiries: EnquiryStats; notice?: string }) {
  const w = words(s);
  const missing: [string, string][] = [];
  if (!s.logoKey) missing.push(['Upload your logo', '/admin/settings#branding']);
  if (!s.whatsapp && !s.phone && !s.email) missing.push(['Add contact details so customers can reach you', '/admin/settings#contact']);
  if (!s.about) missing.push(['Write a short description of your store', '/admin/settings#details']);
  const attention: [number, string, string][] = (
    [
      [stats.out_of_stock, `marked “${availabilityLabel(s, 'out_of_stock')}” but still shown`, '/admin/products?status=out_of_stock'],
      [stats.drafts, 'hidden from the store', '/admin/products?status=draft'],
      [stats.no_photo, 'without a photo', '/admin/products?sort=updated'],
    ] as [number, string, string][]
  ).filter(([n]) => n > 0);
  const diff = enquiries.total - enquiries.previous;
  return (
    <AdminLayout s={s} title="Overview" section="dashboard" notice={notice} actions={<a class="btn btn-brand" href="/admin/products/new"><IconPlus size={18} /> Add product</a>}>
      <p class="summary-line">
        <strong>{stats.published}</strong> {stats.published === 1 ? w.one : w.many} in your store
        {stats.drafts > 0 && <>, <strong>{stats.drafts}</strong> hidden</>}.
      </p>

      <section class="panel">
        <div class="panel-head">
          <h2>Enquiries, last 30 days</h2>
          <a class="link" href="/admin/products?sort=enquiries">Products by enquiries</a>
        </div>
        <p class="enq-total">
          <strong>{enquiries.total}</strong> taps on your contact buttons
          {enquiries.previous > 0 ? (
            <span class="muted">
              {' '}({diff === 0 ? 'same as' : diff > 0 ? `${diff} more than` : `${-diff} fewer than`} the 30 days before)
            </span>
          ) : null}
        </p>
        {enquiries.total > 0 ? (
          <div class="enq-grid">
            <EnquiryChart daily={enquiries.daily} />
            <ul class="enq-methods" aria-label="By contact method">
              {Object.entries(enquiries.byMethod).map(([m, n]) => (
                <li>
                  <span class="enq-icon">{contactIcon(m, 18)}</span>
                  <span>{METHOD_LABEL[m]}</span>
                  <strong>{n}</strong>
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <p class="muted">When customers tap WhatsApp, Call, SMS or Email on a {w.one}, it shows up here.</p>
        )}
        {enquiries.top.length > 0 && (
          <>
            <h3 class="sub-h">Most asked about</h3>
            <ol class="toplist">
              {enquiries.top.map((t) => (
                <li>
                  <a href={`/admin/products/${t.id}`}>
                    <img src={mediaUrl(t.image_key)} alt="" width={40} height={40} loading="lazy" />
                    <span class="toplist-title">{t.title}</span>
                    <span class="muted toplist-split">
                      {Object.entries(t.byMethod).sort((a, b) => b[1] - a[1]).map(([m, n]) => `${METHOD_LABEL[m]} ${n}`).join(', ')}
                    </span>
                    <strong class="toplist-n">{t.n}</strong>
                  </a>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>

      {(attention.length > 0 || missing.length > 0) && (
        <section class="panel">
          <h2>Needs attention</h2>
          <ul class="todo">
            {attention.map(([n, label, href]) => (
              <li><a href={href}>{w.count(n)} {label}</a></li>
            ))}
            {missing.map(([label, href]) => (
              <li><a href={href}>{label}</a></li>
            ))}
          </ul>
        </section>
      )}

      <section class="panel">
        <div class="panel-head">
          <h2>Recently updated</h2>
          <a class="link" href="/admin/products?sort=updated">All products</a>
        </div>
        <ProductTable s={s} items={recent} />
      </section>
    </AdminLayout>
  );
}

function ProductTable({ s, items, selectable = false }: { s: Settings; items: ProductRow[]; selectable?: boolean }) {
  const labels = availabilityLabels(s);
  if (!items.length) return <p class="muted ptable-empty">No products match. <a class="link" href="/admin/products/new">Add a product</a> or <a class="link" href="/admin/import">import a spreadsheet</a>.</p>;
  return (
    <ul class={`ptable${selectable ? ' is-selectable' : ''}`}>
      {items.map((p) => (
        <li>
          {selectable && (
            <label class="ptable-check">
              <input type="checkbox" name="ids" value={p.id} form="bulk" aria-label={`Select ${p.title}`} data-bulk-item />
            </label>
          )}
          <a class="ptable-row" href={`/admin/products/${p.id}`}>
            <img src={mediaUrl(p.image_key)} alt="" width={56} height={56} loading="lazy" />
            <span class="ptable-main">
              <strong>{p.title}</strong>
              <span class="muted">
                {p.category_name ?? 'No category'}
                {p.option1_name ? `, ${p.option2_name ? `${p.option1_name} and ${p.option2_name.toLowerCase()}` : p.option1_name} options` : ''}
                {p.sku ? `, ${p.sku}` : ''}
              </span>
            </span>
            <span class="ptable-price">{formatPriceRange(p, s)}</span>
            <span class="ptable-badges">
              {p.published ? <span class="badge badge-ok">Visible</span> : <span class="badge">Hidden</span>}
              {p.featured ? <span class="badge badge-brand">Featured</span> : null}
              {p.availability !== 'in_stock' && <span class="badge badge-warn">{labels[p.availability as Availability]}</span>}
              {(p.enquiry_count ?? 0) > 0 && <span class="badge" title="Enquiries in the last 30 days">{p.enquiry_count} {p.enquiry_count === 1 ? 'enquiry' : 'enquiries'}</span>}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

type ListFilters = { q: string; status: string; categoryId: number | null; sort: string };

export function ProductsList({ s, url, filters, categories, result, notice }: { s: Settings; url: URL; filters: ListFilters; categories: Category[]; result: { items: ProductRow[]; total: number; page: number; pages: number }; notice?: string }) {
  const w = words(s);
  const labels = availabilityLabels(s);
  return (
    <AdminLayout
      s={s}
      title={w.Many}
      section="products"
      notice={notice}
      actions={
        <>
          <a class="btn btn-ghost" href="/admin/import"><IconUpload size={18} /> Import</a>
          <a class="btn btn-ghost" href="/admin/products/export.csv"><IconDownload size={18} /> Export</a>
          <a class="btn btn-brand" href="/admin/products/new"><IconPlus size={18} /> Add product</a>
        </>
      }
    >
      <form class="admin-filter" method="get" data-autosubmit>
        <label class="field-search">
          <IconSearch size={18} />
          <input type="search" name="q" value={filters.q} placeholder="Search title, description, code or option" aria-label={`Search ${w.many}`} />
        </label>
        <select name="status" aria-label="Status">
          <option value="" selected={!filters.status}>All statuses</option>
          <option value="published" selected={filters.status === 'published'}>Visible</option>
          <option value="draft" selected={filters.status === 'draft'}>Hidden</option>
          <option value="featured" selected={filters.status === 'featured'}>Featured</option>
          <option value="out_of_stock" selected={filters.status === 'out_of_stock'}>{availabilityLabel(s, 'out_of_stock')}</option>
        </select>
        <select name="category" aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => (
            <option value={c.id} selected={c.id === filters.categoryId}>{c.name}</option>
          ))}
        </select>
        <select name="sort" aria-label="Sort by">
          {Object.entries(ADMIN_SORTS).map(([k, v]) => (
            <option value={k} selected={(filters.sort || 'newest') === k}>{v}</option>
          ))}
        </select>
      </form>

      <form method="post" action="/admin/products/bulk" id="bulk" class="bulkbar" data-bulk data-confirm-delete="Delete the selected products and their photos? This cannot be undone.">
        <input type="hidden" name="f_q" value={filters.q} />
        <input type="hidden" name="f_status" value={filters.status} />
        <input type="hidden" name="f_category" value={filters.categoryId ?? ''} />
        <input type="hidden" name="f_sort" value={filters.sort} />
        <label class="bulk-all">
          <input type="checkbox" data-bulk-all aria-label="Select all on this page" />
          <span data-bulk-count>{result.total} {result.total === 1 ? 'product' : 'products'}</span>
        </label>
        <div class="bulk-actions" data-bulk-actions>
          {result.total > result.items.length && (
            <label class="check bulk-scope" hidden data-bulk-scope>
              <input type="checkbox" name="scope" value="all" /> Apply to all {result.total} matching {w.many}
            </label>
          )}
          <select name="action" aria-label={`Action for selected ${w.many}`} data-bulk-action>
            <option value="">Choose an action…</option>
            <option value="publish">Show in store</option>
            <option value="unpublish">Hide from store</option>
            <option value="feature">Feature on home page</option>
            <option value="unfeature">Stop featuring</option>
            <option value="availability">Set availability…</option>
            <option value="category">Move to category…</option>
            <option value="delete">Delete</option>
          </select>
          <select name="availability" aria-label="Availability" hidden data-bulk-for="availability">
            {Object.entries(labels).map(([k, v]) => <option value={k}>{v}</option>)}
          </select>
          <select name="category_id" aria-label="Category" hidden data-bulk-for="category">
            <option value="">No category</option>
            {categories.map((c) => <option value={c.id}>{c.name}</option>)}
          </select>
          <button class="btn btn-outline" type="submit">Apply</button>
        </div>
      </form>

      <section class="panel panel-flush">
        <ProductTable s={s} items={result.items} selectable />
      </section>
      <Pagination page={result.page} pages={result.pages} baseUrl={url} />
    </AdminLayout>
  );
}

type EditVariant = Pick<Variant, 'id' | 'option1' | 'option2' | 'price_cents' | 'sku' | 'availability' | 'image_id'>;

function VariantRow({ v, images, money, labels }: { v: EditVariant | null; images: ProductImage[]; money: (c: number | null | undefined) => string; labels: Record<Availability, string> }) {
  return (
    <tr data-variant-row>
      <td>
        <input type="hidden" name="v_id" value={v?.id ? String(v.id) : ''} />
        <input name="v_opt1" value={v?.option1 ?? ''} aria-label="First option value" placeholder="e.g. Large" />
      </td>
      <td data-opt2-col>
        <input name="v_opt2" value={v?.option2 ?? ''} aria-label="Second option value" placeholder="e.g. Blue" />
      </td>
      <td><input name="v_price" inputmode="decimal" value={money(v?.price_cents)} aria-label="Price" placeholder="Base" /></td>
      <td>
        <select name="v_avail" aria-label="Availability">
          {Object.entries(labels).map(([k, label]) => <option value={k} selected={(v?.availability ?? 'in_stock') === k}>{label}</option>)}
        </select>
      </td>
      <td><input name="v_sku" value={v?.sku ?? ''} aria-label="SKU" /></td>
      <td>
        <select name="v_image" aria-label="Photo">
          <option value="">Main</option>
          {images.map((img, i) => <option value={img.id} selected={v?.image_id === img.id}>Photo {i + 1}</option>)}
        </select>
      </td>
      <td>
        <button type="button" class="btn btn-ghost btn-icon danger" data-variant-remove aria-label="Remove this option"><IconTrash size={18} /></button>
      </td>
    </tr>
  );
}

export function ProductForm({ s, p, images, variants, categories, enquiries, error, notice }: { s: Settings; p: Partial<ProductRow> | null; images: ProductImage[]; variants: EditVariant[]; categories: Category[]; enquiries?: { total: number; byMethod: Record<string, number> }; error?: string; notice?: string }) {
  const isNew = !p?.id;
  const w = words(s);
  const labels = availabilityLabels(s);
  const specs = parseSpecs(p?.specs ?? '[]');
  const specText = specs.map(([k, v]) => `${k}: ${v}`).join('\n');
  const money = (c: number | null | undefined) => (c === null || c === undefined ? '' : (c / 100).toFixed(2));
  const hasOptions = !!p?.option1_name || variants.length > 0;
  return (
    <AdminLayout
      s={s}
      title={isNew ? `Add ${w.one}` : `Edit ${w.one}`}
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
              <span>{w.One} name</span>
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
                    <span class="img-n">Photo {i + 1}</span>
                    <label class="radio"><input type="radio" name="cover" value={img.id} checked={i === 0} /> Main photo</label>
                    <label class="check check-danger"><input type="checkbox" name="remove_image" value={img.id} /> Remove</label>
                  </li>
                ))}
              </ul>
            )}
            <label class="dropzone">
              <input type="file" name="images" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple data-compress="1600" />
              <span><IconPlus size={20} /> Add photos</span>
              <small class="muted">Large photos are resized to 1600 px and saved as JPG before upload, so they also show in WhatsApp link previews.</small>
            </label>
            <ul class="img-preview" data-preview></ul>
          </section>

          <section class="panel" data-variants>
            <div class="panel-head">
              <h2>Options</h2>
              <label class="switch switch-sm"><input type="checkbox" data-variants-toggle checked={hasOptions} /> <span>This {w.one} comes in options</span></label>
            </div>
            <p class="muted small" data-variants-off hidden={hasOptions}>Turn this on for {w.many} sold in different sizes, colours or materials. Each option gets its own price, stock and photo.</p>
            <div data-variants-on hidden={!hasOptions}>
              <div class="field-row">
                <label class="field"><span>First option name</span><input name="option1_name" value={p?.option1_name ?? ''} placeholder="Size" maxlength={40} data-opt1-name /></label>
                <label class="field"><span>Second option name (optional)</span><input name="option2_name" value={p?.option2_name ?? ''} placeholder="Colour" maxlength={40} data-opt2-name /></label>
              </div>
              <details class="generate">
                <summary>Create every combination</summary>
                <div class="field-row">
                  <label class="field"><span data-gen1-label>{p?.option1_name || 'First option'} values</span><input data-gen1 placeholder="Small, Medium, Large" /></label>
                  <label class="field"><span data-gen2-label>{p?.option2_name || 'Second option'} values</span><input data-gen2 placeholder="Sand, Ink" /></label>
                </div>
                <button type="button" class="btn btn-outline" data-generate>Add combinations</button>
              </details>
              <div class="vtable-wrap">
                <table class="vtable">
                  <thead>
                    <tr>
                      <th data-opt1-head>{p?.option1_name || 'Option 1'}</th>
                      <th data-opt2-col data-opt2-head>{p?.option2_name || 'Option 2'}</th>
                      <th>Price</th>
                      <th>Availability</th>
                      <th>SKU</th>
                      <th>Photo</th>
                      <th><span class="sr-only">Remove</span></th>
                    </tr>
                  </thead>
                  <tbody data-variant-body>
                    {variants.map((v) => <VariantRow v={v} images={images} money={money} labels={labels} />)}
                  </tbody>
                </table>
              </div>
              <template data-variant-template><VariantRow v={null} images={images} money={money} labels={labels} /></template>
              <button type="button" class="btn btn-ghost" data-variant-add><IconPlus size={18} /> Add an option</button>
              <p class="muted small">Leave a price empty to use the base price. To pick a photo for a new upload, save first.</p>
            </div>
          </section>
        </div>

        <div class="form-col form-col-side">
          {enquiries && (
            <section class="panel">
              <h2>Enquiries</h2>
              {enquiries.total > 0 ? (
                <p>
                  <strong>{enquiries.total}</strong> in the last 30 days
                  <span class="muted"> ({Object.entries(enquiries.byMethod).map(([m, n]) => `${METHOD_LABEL[m]} ${n}`).join(', ')})</span>
                </p>
              ) : (
                <p class="muted">No contact-button taps in the last 30 days.</p>
              )}
            </section>
          )}
          <section class="panel">
            <h2>Visibility</h2>
            <label class="switch"><input type="checkbox" name="published" value="1" checked={isNew || !!p?.published} /> <span>Show in store</span></label>
            <label class="switch"><input type="checkbox" name="featured" value="1" checked={!!p?.featured} /> <span>Feature on home page</span></label>
          </section>
          <section class="panel">
            <h2>Price and stock</h2>
            <div class="field-row">
              <label class="field">
                <span>Price ({currencySymbol(s)})</span>
                <input name="price" inputmode="decimal" value={money(p?.price_cents)} placeholder="Empty = on request" />
              </label>
              <label class="field">
                <span>Was (optional)</span>
                <input name="compare" inputmode="decimal" value={money(p?.compare_cents)} />
              </label>
            </div>
            <label class="field" data-base-stock hidden={hasOptions}>
              <span>Availability</span>
              <select name="availability">
                {Object.entries(availabilityLabels(s)).map(([k, v]) => (
                  <option value={k} selected={(p?.availability ?? 'in_stock') === k}>{v}</option>
                ))}
              </select>
            </label>
            <p class="muted small" data-options-stock hidden={!hasOptions}>Stock is set for each option.</p>
            <label class="field">
              <span>{w.One} code (SKU)</span>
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
            <button class="btn btn-brand btn-lg" type="submit">{isNew ? `Add ${w.one}` : 'Save changes'}</button>
            <a class="btn btn-ghost" href="/admin/products">Cancel</a>
          </div>
        </div>
      </form>
      {!isNew && (
        <form method="post" action={`/admin/products/${p!.id}/delete`} class="danger-zone" data-confirm="Delete this product permanently? Its photos are removed too.">
          <div>
            <h2>Delete {w.one}</h2>
            <p class="muted">Removes the {w.one} and its photos. This cannot be undone.</p>
          </div>
          <button class="btn btn-danger" type="submit"><IconTrash size={18} /> Delete {w.one}</button>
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
  const w = words(s);
  const labels = availabilityLabels(s);
  const preset = matchingPreset(s);
  const presetData = Object.fromEntries(WORDING_PRESETS.map((p) => [p.id, p.wording]));
  const stateHelp: Record<Availability, string> = {
    in_stock: 'Available now',
    low_stock: 'Almost gone',
    out_of_stock: 'No longer available',
    preorder: 'Can be ordered or booked',
  };
  return (
    <AdminLayout s={s} title="Store settings" section="settings" notice={notice} error={error}>
      <nav class="subnav" aria-label="Settings sections">
        <a href="#branding">Branding</a>
        <a href="#wording">What you sell</a>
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
                <input type="file" name="logo" accept="image/png,image/jpeg,image/webp" data-logo-input />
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

        <section class="panel" id="wording">
          <h2>What you sell</h2>
          <p class="muted">The words your store uses for the things it lists, on the site and in this admin area: “All cars”, “Ask about this property”, “Add service”.</p>
          <label class="field"><span>Start from</span>
            <select name="wordingPreset" data-wording-preset data-presets={JSON.stringify(presetData)}>
              {WORDING_PRESETS.map((p) => <option value={p.id} selected={preset === p.id}>{p.name}</option>)}
              <option value="custom" selected={preset === 'custom'}>Custom</option>
            </select>
            <small class="muted">Picking one fills in the fields below. You can then change any of them.</small>
          </label>
          <div class="field-row">
            <label class="field"><span>One item is called</span><input name="itemSingular" value={w.one} maxlength={30} placeholder="car" required data-wording="itemSingular" /></label>
            <label class="field"><span>Several are called</span><input name="itemPlural" value={w.many} maxlength={30} placeholder="cars" required data-wording="itemPlural" /></label>
          </div>
          <fieldset class="field">
            <legend>Availability labels</legend>
            <div class="field-row">
              {AVAILABILITY_KEYS.map((k) => (
                <label class="field"><span class="muted small">{stateHelp[k]}</span><input name={`avail_${k}`} value={labels[k]} maxlength={40} required data-wording={`availabilityLabels.${k}`} /></label>
              ))}
            </div>
          </fieldset>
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
            <label class="field"><span>Currency</span>
              <input name="currency" value={s.currency} maxlength={3} pattern="[A-Za-z]{3}" placeholder="MYR" list="currencies" />
              <datalist id="currencies">
                {[['MYR', 'Malaysian ringgit (RM)'], ['SGD', 'Singapore dollar'], ['BND', 'Brunei dollar'], ['IDR', 'Indonesian rupiah'], ['THB', 'Thai baht'], ['USD', 'US dollar']].map(([v, l]) => <option value={v}>{l}</option>)}
              </datalist>
              <small class="muted">Three-letter code, e.g. MYR for ringgit (shown as RM).</small>
            </label>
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
            <label class="field"><span>WhatsApp number</span><input name="whatsapp" type="tel" value={s.whatsapp} placeholder="012-345 6789" /></label>
            <label class="field"><span>Phone (calls and SMS)</span><input name="phone" type="tel" value={s.phone} /></label>
          </div>
          <div class="field-row">
            <label class="field"><span>Email</span><input name="email" type="email" value={s.email} /></label>
            <label class="field"><span>Country calling code</span><input name="countryCode" inputmode="numeric" value={s.countryCode} maxlength={4} pattern="[0-9]{1,4}" placeholder="60" />
              <small class="muted">Added to numbers that start with 0, so 012-345 6789 opens WhatsApp as +60 12-345 6789. 60 is Malaysia.</small></label>
          </div>
          <fieldset class="field">
            <legend>How customers can contact you from a {w.one} page</legend>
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
        <p class="muted small version-line">Catalog template version {TEMPLATE_VERSION}</p>
      </section>
    </AdminLayout>
  );
}
