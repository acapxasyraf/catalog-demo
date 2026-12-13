import { Hono, type Context } from 'hono';
import { createSession, currentUser, destroySession, hashPassword, requireAdmin, sameOrigin, verifyPassword } from '../lib/auth';
import { COLUMNS, exportRow, parseCsv, planImport, toCsv, type PlannedRow } from '../lib/csv';
import { enquiryStats, productEnquiryStats } from '../lib/enquiries';
import { deleteImage, fetchImage, putImage, UserError } from '../lib/media';
import {
  getProductById, listCategories, listProducts, matchingIds, productImages, productVariants,
} from '../lib/products';
import { parseSpecLines, upsertProduct, type ProductInput, type VariantInput } from '../lib/save';
import { saveSettings } from '../lib/settings';
import type { AppEnv, Category, Env, ProductImage, ProductRow, Settings, Variant } from '../lib/types';
import { AVAILABILITY, clampInt, isHexColor, parseMoney, slugify } from '../lib/util';
import { AVAILABILITY_KEYS, DEFAULT_WORDING, WORDING_PRESETS, matchingPreset, words } from '../lib/wording';
import { AuthPage } from '../views/admin/layout';
import { AccountPage, CategoriesPage, Dashboard, ProductForm, ProductsList, SettingsPage } from '../views/admin/pages';
import { ImportPage, ImportPreview } from '../views/admin/import';

export const admin = new Hono<AppEnv>();
type C = Context<AppEnv>;

admin.use('*', sameOrigin);
admin.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});

const NOTICES: Record<string, string> = {
  saved: 'Changes saved.',
  settings: 'Settings saved. Your store now uses them.',
  password: 'Password changed.',
  cat_added: 'Category added.',
  cat_saved: 'Category saved.',
  cat_deleted: 'Category deleted.',
  welcome: 'Your admin account is ready. Start with your store settings.',
};
function notice(c: C) {
  const n = c.req.query('n') ?? '';
  const w = words(c.get('settings'));
  if (n === 'bulk') return `Updated ${w.count(Number(c.req.query('count')) || 0)}.`;
  if (n === 'created') return `${w.One} added.`;
  if (n === 'deleted') return `${w.One} deleted.`;
  if (n === 'bulk_deleted') return `Deleted ${w.count(Number(c.req.query('count')) || 0)}.`;
  return NOTICES[n];
}
const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

/* ------------------------------------------------------------------ */
/* First-run setup and login                                           */
/* ------------------------------------------------------------------ */

const hasAdmin = (db: D1Database) => db.prepare('SELECT 1 FROM admin_users LIMIT 1').first();

/** "token" = SETUP_TOKEN must be entered; "open" = local development; "blocked" = deployed without a token. */
function setupMode(c: C): 'token' | 'open' | 'blocked' {
  if (c.env.SETUP_TOKEN) return 'token';
  const host = new URL(c.req.url).hostname;
  return host === 'localhost' || host === '127.0.0.1' || host === '[::1]' ? 'open' : 'blocked';
}

async function tokenMatches(given: string, expected: string) {
  const enc = new TextEncoder();
  const [a, b] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(given)), crypto.subtle.digest('SHA-256', enc.encode(expected))]);
  const x = new Uint8Array(a), y = new Uint8Array(b);
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x[i] ^ y[i];
  return diff === 0;
}

admin.get('/setup', async (c) => {
  if (await hasAdmin(c.env.DB)) return c.redirect('/admin/login');
  return c.html(<AuthPage s={c.get('settings')} mode="setup" setup={setupMode(c)} />);
});
admin.post('/setup', async (c) => {
  if (await hasAdmin(c.env.DB)) return c.redirect('/admin/login');
  const mode = setupMode(c);
  const s = c.get('settings');
  if (mode === 'blocked') return c.html(<AuthPage s={s} mode="setup" setup={mode} />, 403);
  const body = await c.req.parseBody();
  if (mode === 'token' && !(await tokenMatches(String(body.token ?? ''), c.env.SETUP_TOKEN!))) {
    return c.html(<AuthPage s={s} mode="setup" setup={mode} error="That setup token is not correct. Use the value you saved with wrangler secret put SETUP_TOKEN." />, 403);
  }
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email.includes('@') || password.length < 8) {
    return c.html(<AuthPage s={s} mode="setup" setup={mode} error="Enter a valid email and a password of at least 8 characters." />, 400);
  }
  const res = await c.env.DB.prepare('INSERT INTO admin_users (email, password_hash) VALUES (?, ?)').bind(email, await hashPassword(password)).run();
  await createSession(c, res.meta.last_row_id as number);
  return c.redirect('/admin/settings?n=welcome');
});

admin.get('/login', async (c) => {
  if (await currentUser(c)) return c.redirect('/admin');
  if (!(await hasAdmin(c.env.DB))) return c.redirect('/admin/setup');
  return c.html(<AuthPage s={c.get('settings')} mode="login" next={c.req.query('next')} />);
});
admin.post('/login', async (c) => {
  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const user = await c.env.DB.prepare('SELECT id, password_hash FROM admin_users WHERE email = ?').bind(email).first<{ id: number; password_hash: string }>();
  const ok = user ? await verifyPassword(String(body.password ?? ''), user.password_hash) : false;
  if (!user || !ok) {
    return c.html(<AuthPage s={c.get('settings')} mode="login" error="That email and password do not match. Check both and try again." next={String(body.next ?? '')} />, 401);
  }
  await c.env.DB.prepare('DELETE FROM sessions WHERE expires_at < ?').bind(Math.floor(Date.now() / 1000)).run();
  await createSession(c, user.id);
  const next = String(body.next ?? '');
  return c.redirect(next.startsWith('/admin') && !next.startsWith('//') ? next : '/admin');
});
admin.post('/logout', async (c) => {
  await destroySession(c);
  return c.redirect('/admin/login');
});

// Everything below requires a session.
admin.use('*', requireAdmin);

/* ------------------------------------------------------------------ */
/* Overview                                                            */
/* ------------------------------------------------------------------ */

admin.get('/', async (c) => {
  const db = c.env.DB;
  const [stats, recent, enquiries] = await Promise.all([
    db
      .prepare(
        `SELECT COUNT(*) AS total, COALESCE(SUM(published), 0) AS published, COALESCE(SUM(1 - published), 0) AS drafts,
         COALESCE(SUM(CASE WHEN availability = 'out_of_stock' AND published = 1 THEN 1 ELSE 0 END), 0) AS out_of_stock,
         COALESCE(SUM(CASE WHEN published = 1 AND NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id = products.id) THEN 1 ELSE 0 END), 0) AS no_photo
         FROM products`,
      )
      .first<{ total: number; published: number; drafts: number; out_of_stock: number; no_photo: number }>(),
    listProducts(db, { page: 1, pageSize: 5, includeUnpublished: true, sort: 'updated' }),
    enquiryStats(db, 30),
  ]);
  return c.html(<Dashboard s={c.get('settings')} stats={stats!} recent={recent.items} enquiries={enquiries} notice={notice(c)} />);
});

/* ------------------------------------------------------------------ */
/* Product list, bulk edits, CSV                                       */
/* ------------------------------------------------------------------ */

function listFilters(q: Record<string, string | undefined>) {
  return {
    q: (q.q ?? '').trim(),
    status: q.status ?? '',
    categoryId: q.category ? Number(q.category) || null : null,
    sort: q.sort && q.sort in { newest: 1, updated: 1, enquiries: 1, name: 1, price_asc: 1 } ? q.sort : '',
  };
}

admin.get('/products', async (c) => {
  const url = new URL(c.req.url);
  const f = listFilters(c.req.query());
  const page = clampInt(c.req.query('page'), 1, 10_000, 1);
  const [categories, result] = await Promise.all([
    listCategories(c.env.DB, false),
    listProducts(c.env.DB, { q: f.q, status: f.status, categoryId: f.categoryId, page, pageSize: 25, includeUnpublished: true, sort: f.sort || (f.q ? 'relevance' : 'newest') }),
  ]);
  return c.html(<ProductsList s={c.get('settings')} url={url} filters={f} categories={categories} result={result} notice={notice(c)} />);
});

const BULK_ACTIONS = ['publish', 'unpublish', 'feature', 'unfeature', 'availability', 'category', 'delete'] as const;

admin.post('/products/bulk', async (c) => {
  const db = c.env.DB;
  const body = await c.req.parseBody({ all: true });
  const one = (k: string) => String(asArray(body[k])[0] ?? '');
  const action = one('action') as (typeof BULK_ACTIONS)[number];
  const back = new URLSearchParams();
  for (const k of ['q', 'status', 'category', 'sort']) if (one(`f_${k}`)) back.set(k, one(`f_${k}`));
  if (!BULK_ACTIONS.includes(action)) return c.redirect(`/admin/products?${back}`);

  let ids = asArray(body.ids).map(Number).filter((n) => Number.isInteger(n) && n > 0);
  if (one('scope') === 'all') {
    const f = listFilters({ q: one('f_q'), status: one('f_status'), category: one('f_category') });
    ids = await matchingIds(db, { q: f.q, status: f.status, categoryId: f.categoryId, page: 1, pageSize: 1 });
  }
  if (!ids.length) return c.redirect(`/admin/products?${back}`);

  const chunks: number[][] = [];
  for (let i = 0; i < ids.length; i += 90) chunks.push(ids.slice(i, i + 90));
  const marks = (n: number) => Array(n).fill('?').join(',');

  if (action === 'delete') {
    const keys: string[] = [];
    for (const ch of chunks) {
      const { results } = await db.prepare(`SELECT key FROM product_images WHERE product_id IN (${marks(ch.length)})`).bind(...ch).all<{ key: string }>();
      keys.push(...results.map((r) => r.key).filter((k) => !k.startsWith('ph:')));
    }
    for (let i = 0; i < keys.length; i += 1000) await c.env.MEDIA.delete(keys.slice(i, i + 1000));
    await db.batch(chunks.map((ch) => db.prepare(`DELETE FROM products WHERE id IN (${marks(ch.length)})`).bind(...ch)));
    back.set('n', 'bulk_deleted');
  } else {
    const stmts: D1PreparedStatement[] = [];
    for (const ch of chunks) {
      const set =
        action === 'publish' ? 'published = 1' :
        action === 'unpublish' ? 'published = 0' :
        action === 'feature' ? 'featured = 1' :
        action === 'unfeature' ? 'featured = 0' :
        action === 'availability' ? 'availability = ?' : 'category_id = ?';
      const value = action === 'availability' ? (one('availability') in AVAILABILITY ? one('availability') : 'in_stock') : action === 'category' ? Number(one('category_id')) || null : undefined;
      const args = value === undefined ? ch : [value, ...ch];
      stmts.push(db.prepare(`UPDATE products SET ${set}, updated_at = datetime('now') WHERE id IN (${marks(ch.length)})`).bind(...args));
      if (action === 'availability') stmts.push(db.prepare(`UPDATE product_variants SET availability = ? WHERE product_id IN (${marks(ch.length)})`).bind(value, ...ch));
    }
    await db.batch(stmts);
    back.set('n', 'bulk');
  }
  back.set('count', String(ids.length));
  return c.redirect(`/admin/products?${back}`);
});

function groupBy<T extends { product_id: number }>(rows: T[]) {
  const m = new Map<number, T[]>();
  for (const r of rows) m.set(r.product_id, [...(m.get(r.product_id) ?? []), r]);
  return m;
}

admin.get('/products/export.csv', async (c) => {
  const db = c.env.DB;
  const origin = new URL(c.req.url).origin;
  const [products, images, variants] = await db.batch([
    db.prepare('SELECT p.*, c.name AS category_name FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.id'),
    db.prepare('SELECT * FROM product_images ORDER BY product_id, sort, id'),
    db.prepare('SELECT * FROM product_variants ORDER BY product_id, sort, id'),
  ]);
  const imgs = groupBy(images.results as ProductImage[]);
  const vars = groupBy(variants.results as Variant[]);
  const rows = (products.results as ProductRow[]).map((p) => exportRow(origin, p, imgs.get(p.id) ?? [], vars.get(p.id) ?? []));
  const date = new Date().toISOString().slice(0, 10);
  return c.body(toCsv([[...COLUMNS], ...rows]), 200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="products-${date}.csv"`,
  });
});

admin.get('/products/template.csv', (c) =>
  c.body(
    toCsv([
      [...COLUMNS],
      ['', '', 'Speckled stoneware mug', 'A 350 ml mug with a speckled glaze.', 'Thrown by hand.\\nDishwasher safe.', 'Kitchen & dining', '18.00', '', 'in_stock', 'MUG-001', 'no', 'yes', 'Material: Stoneware | Capacity: 350 ml', 'https://example.com/photos/mug.jpg', '', '', ''],
      ['', '', 'Linen cushion cover', 'Washed linen with a hidden zip.', '', 'Textiles', '32.00', '', '', 'CUS-001', 'yes', 'yes', 'Material: Linen', '', 'Size', 'Colour', '40 × 40 cm / Sand; 32.00; in_stock; CUS-40-S | 50 × 50 cm / Sand; 38.00; in_stock; CUS-50-S | 50 × 50 cm / Ink; 38.00; low_stock; CUS-50-I'],
    ]),
    200,
    { 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="product-import-template.csv"' },
  ),
);

/* ---------------- Import: upload -> preview -> apply in steps ---------------- */

const MAX_IMPORT_ROWS = 2000;
// Each request stays well inside the Workers Free limit of 50 database/storage calls.
const STEP_BUDGET = 40;

async function lookupExisting(db: D1Database, rows: string[][], header: string[]) {
  const idCol = header.indexOf('id');
  const slugCol = header.indexOf('slug');
  const ids = [...new Set(rows.map((r) => Number(r[idCol])).filter((n) => idCol >= 0 && n > 0))];
  const slugs = [...new Set(rows.map((r) => (slugCol >= 0 ? (r[slugCol] ?? '').trim().toLowerCase() : '')).filter(Boolean))];
  const found: ProductRow[] = [];
  const stmts: D1PreparedStatement[] = [];
  for (let i = 0; i < ids.length; i += 90) stmts.push(db.prepare(`SELECT * FROM products WHERE id IN (${ids.slice(i, i + 90).map(() => '?').join(',')})`).bind(...ids.slice(i, i + 90)));
  for (let i = 0; i < slugs.length; i += 90) stmts.push(db.prepare(`SELECT * FROM products WHERE slug IN (${slugs.slice(i, i + 90).map(() => '?').join(',')})`).bind(...slugs.slice(i, i + 90)));
  if (stmts.length) for (const r of await db.batch(stmts)) found.push(...(r.results as ProductRow[]));
  return { byId: new Map(found.map((p) => [String(p.id), p])), bySlug: new Map(found.map((p) => [p.slug.toLowerCase(), p])) };
}

async function planFor(db: D1Database, csv: string, from = 0, to = Infinity) {
  const rows = parseCsv(csv);
  if (rows.length - 1 > MAX_IMPORT_ROWS) return { fatal: `The file has ${rows.length - 1} rows. Import at most ${MAX_IMPORT_ROWS} at a time; split larger sheets into several files.`, plan: [] as PlannedRow[], total: 0 };
  const header = (rows[0] ?? []).map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const body = rows.slice(1);
  const slice = body.slice(from, to);
  const [existing, categories] = await Promise.all([lookupExisting(db, slice, header), listCategories(db, false)]);
  const res = planImport([rows[0] ?? [], ...slice], existing.byId, existing.bySlug, categories);
  res.plan.forEach((p) => (p.line += from));
  return { fatal: res.fatal, plan: res.plan, total: body.length };
}

admin.get('/import', (c) => c.html(<ImportPage s={c.get('settings')} />));

admin.post('/import', async (c) => {
  const s = c.get('settings');
  const body = await c.req.parseBody();
  const file = body.file;
  if (!(file instanceof File) || file.size === 0) return c.html(<ImportPage s={s} error="Choose a CSV file to import." />, 400);
  if (file.size > 5 * 1024 * 1024) return c.html(<ImportPage s={s} error="The file is larger than 5 MB. Split it into smaller files." />, 400);
  const text = await file.text();
  const { fatal, plan, total } = await planFor(c.env.DB, text);
  if (fatal) return c.html(<ImportPage s={s} error={fatal} />, 400);
  const token = crypto.randomUUID();
  await c.env.MEDIA.put(`imports/${token}.csv`, text, { httpMetadata: { contentType: 'text/csv' } });
  return c.html(<ImportPreview s={s} token={token} fileName={file.name} plan={plan} total={total} />);
});

async function ensureCategory(db: D1Database, name: string, cache: Map<string, number>) {
  const k = name.toLowerCase();
  if (cache.has(k)) return cache.get(k)!;
  const hit = await db.prepare('SELECT id FROM categories WHERE lower(name) = ?').bind(k).first<{ id: number }>();
  if (hit) return cache.set(k, hit.id).get(k)!;
  const max = await db.prepare('SELECT COALESCE(MAX(sort), 0) AS m FROM categories').first<{ m: number }>();
  const r = await db.prepare('INSERT INTO categories (name, slug, sort) VALUES (?, ?, ?)').bind(name, await categorySlug(db, name), (max?.m ?? 0) + 1).run();
  return cache.set(k, r.meta.last_row_id as number).get(k)!;
}

/** Applies a product's photo list from the sheet: keeps known photos, downloads new web addresses. */
async function syncImages(env: Env, origin: string, productId: number, title: string, refs: string[], budget: { left: number }, warnings: string[]) {
  const db = env.DB;
  const current = await productImages(db, productId);
  budget.left--;
  const next: { key: string; source: string; existing?: ProductImage }[] = [];
  for (const ref of refs.slice(0, 12)) {
    let key: string | null = null;
    if (ref.startsWith('ph:')) key = ref;
    else if (ref.startsWith(`${origin}/media/`) || ref.startsWith('/media/')) key = ref.replace(origin, '').slice('/media/'.length);
    const existing = current.find((i) => (key && i.key === key) || (!key && i.source_url === ref));
    if (existing) { next.push({ key: existing.key, source: existing.source_url ?? '', existing }); continue; }
    if (key) { next.push({ key, source: '' }); continue; }
    if (!/^https?:\/\//i.test(ref)) { warnings.push(`“${title}”: “${ref}” is not a web address, skipped.`); continue; }
    if (budget.left < 3) { warnings.push(`“${title}”: stopped downloading photos to stay within limits. Run the same file again to fetch the rest.`); break; }
    try {
      budget.left -= 2;
      next.push({ key: await fetchImage(env, ref, 'products'), source: ref });
    } catch (e) {
      warnings.push(`“${title}”: ${e instanceof UserError ? e.message : 'photo download failed.'}`);
    }
  }
  const keepIds = new Set(next.map((n) => n.existing?.id).filter(Boolean));
  const stmts: D1PreparedStatement[] = [];
  for (const img of current) {
    if (keepIds.has(img.id)) continue;
    if (!next.some((n) => n.key === img.key)) await deleteImage(env, img.key);
    stmts.push(db.prepare('DELETE FROM product_images WHERE id = ?').bind(img.id));
  }
  next.forEach((n, i) => {
    stmts.push(
      n.existing
        ? db.prepare('UPDATE product_images SET sort = ? WHERE id = ?').bind(i, n.existing.id)
        : db.prepare('INSERT INTO product_images (product_id, key, alt, sort, source_url) VALUES (?, ?, ?, ?, ?)').bind(productId, n.key, title, i, n.source),
    );
  });
  if (stmts.length) { await db.batch(stmts); budget.left--; }
}

admin.post('/import/apply', async (c) => {
  const db = c.env.DB;
  const origin = new URL(c.req.url).origin;
  const body = (await c.req.json().catch(() => ({}))) as { token?: string; offset?: number };
  const token = String(body.token ?? '');
  if (!/^[0-9a-f-]{36}$/.test(token)) return c.json({ error: 'This import has expired. Upload the file again.' }, 400);
  const obj = await c.env.MEDIA.get(`imports/${token}.csv`);
  if (!obj) return c.json({ error: 'This import has expired. Upload the file again.' }, 400);
  const csv = await obj.text();
  const offset = Math.max(0, Number(body.offset) || 0);
  const budget = { left: STEP_BUDGET - 4 };
  // Plan a generous slice; stop early when the call budget runs low.
  const { plan, total } = await planFor(db, csv, offset, offset + 25);
  const out = { created: 0, updated: 0, failed: 0, errors: [] as { line: number; message: string }[], warnings: [] as string[] };
  const cats = new Map<string, number>();
  let processed = 0;
  for (const row of plan) {
    const cost = 6 + (row.images ? 2 + row.images.length * 2 : 0);
    if (processed > 0 && budget.left < cost) break;
    processed++;
    if (row.action === 'error' || !row.input) {
      out.failed++;
      out.errors.push({ line: row.line, message: row.errors.join(' ') });
      continue;
    }
    try {
      const input: ProductInput = { ...row.input };
      if (row.categoryName) { input.category_id = await ensureCategory(db, row.categoryName, cats); budget.left -= 3; }
      if (row.targetId) {
        const current = await productVariants(db, row.targetId);
        budget.left--;
        if (!row.variantsGiven) input.variants = current.map((v) => ({ ...v }));
        else {
          // Keep ids and photo links of options that are still there, so shared ?v= links keep working.
          const byKey = new Map(current.map((v) => [`${v.option1}\u0000${v.option2}`.toLowerCase(), v]));
          input.variants = input.variants.map((v) => {
            const old = byKey.get(`${v.option1}\u0000${v.option2}`.toLowerCase());
            return old ? { ...v, id: old.id, image_id: old.image_id, compare_cents: old.compare_cents } : v;
          });
        }
      }
      const id = await upsertProduct(db, input, row.targetId);
      budget.left -= 4;
      if (row.images) await syncImages(c.env, origin, id, input.title, row.images, budget, out.warnings);
      row.targetId ? out.updated++ : out.created++;
    } catch (e) {
      out.failed++;
      out.errors.push({ line: row.line, message: e instanceof Error ? e.message : 'Could not save this row.' });
    }
  }
  const next = offset + processed;
  if (next >= total) await c.env.MEDIA.delete(`imports/${token}.csv`);
  return c.json({ ...out, next: next >= total ? null : next, done: Math.min(next, total), total });
});

/* ------------------------------------------------------------------ */
/* Product form                                                        */
/* ------------------------------------------------------------------ */

admin.get('/products/new', async (c) => {
  const categories = await listCategories(c.env.DB, false);
  return c.html(<ProductForm s={c.get('settings')} p={null} images={[]} variants={[]} categories={categories} />);
});

function readVariants(body: Record<string, unknown>): VariantInput[] {
  const col = (k: string) => asArray(body[k] as string | string[] | undefined).map((v) => String(v ?? ''));
  const ids = col('v_id'), o1 = col('v_opt1'), o2 = col('v_opt2'), price = col('v_price'), sku = col('v_sku'), avail = col('v_avail'), img = col('v_image');
  return o1.map((_, i) => ({
    id: Number(ids[i]) || null,
    option1: o1[i] ?? '',
    option2: o2[i] ?? '',
    price_cents: parseMoney(price[i]),
    compare_cents: null,
    sku: sku[i] ?? '',
    availability: avail[i] ?? 'in_stock',
    image_id: Number(img[i]) || null,
  }));
}

async function saveProduct(c: C, id: number | null) {
  const env = c.env;
  const db = env.DB;
  const body = await c.req.parseBody({ all: true });
  const str = (k: string, max = 20_000) => String(asArray(body[k] as string | string[])[0] ?? '').trim().slice(0, max);
  const title = str('title', 160);
  const categories = await listCategories(db, false);
  const variants = readVariants(body);
  const fail = async (msg: string) => {
    const p = id ? await getProductById(db, id) : null;
    const images = id ? await productImages(db, id) : [];
    return c.html(
      <ProductForm
        s={c.get('settings')}
        p={{ ...(p ?? {}), title, summary: str('summary'), description: str('description'), option1_name: str('option1_name'), option2_name: str('option2_name') }}
        images={images}
        variants={variants.map((v, i) => ({ ...v, id: v.id ?? 0, product_id: id ?? 0, compare_cents: null, image_id: v.image_id ?? null, sort: i }))}
        categories={categories}
        error={msg}
      />,
      400,
    );
  };
  if (!title) return fail(`Give the ${words(c.get('settings')).one} a name.`);
  const categoryId = Number(str('category_id')) || null;

  // Upload new photos first so a bad file doesn't leave a half-saved product.
  const newKeys: string[] = [];
  try {
    for (const f of asArray(body.images as File | File[])) {
      const key = await putImage(env, f, 'products');
      if (key) newKeys.push(key);
    }
  } catch (e) {
    for (const k of newKeys) await deleteImage(env, k);
    if (e instanceof UserError) return fail(e.message);
    throw e;
  }

  id = await upsertProduct(
    db,
    {
      title,
      slug: str('slug', 80),
      summary: str('summary', 240),
      description: str('description'),
      price_cents: parseMoney(str('price')),
      compare_cents: parseMoney(str('compare')),
      category_id: categories.some((x) => x.id === categoryId) ? categoryId : null,
      sku: str('sku', 60),
      availability: str('availability'),
      featured: !!str('featured'),
      published: !!str('published'),
      specs: parseSpecLines(str('specs')),
      option1_name: str('option1_name', 40),
      option2_name: str('option2_name', 40),
      variants,
    },
    id,
  );

  // Remove photos the admin ticked.
  const existing = await productImages(db, id);
  const remove = new Set(asArray(body.remove_image as string | string[]).map((v) => Number(v)));
  for (const img of existing.filter((i) => remove.has(i.id))) {
    await deleteImage(env, img.key);
    await db.prepare('DELETE FROM product_images WHERE id = ?').bind(img.id).run();
  }
  if (newKeys.length) {
    await db.batch(newKeys.map((k, i) => db.prepare('INSERT INTO product_images (product_id, key, alt, sort) VALUES (?, ?, ?, ?)').bind(id, k, title, 1000 + i)));
  }
  // Re-number, putting the chosen main photo first.
  const cover = Number(str('cover')) || null;
  const imgs = await productImages(db, id);
  imgs.sort((a, b) => (a.id === cover ? -1 : b.id === cover ? 1 : 0));
  if (imgs.length) await db.batch(imgs.map((img, i) => db.prepare('UPDATE product_images SET sort = ? WHERE id = ?').bind(i, img.id)));

  return c.redirect(`/admin/products/${id}?n=${c.req.path.endsWith('/new') ? 'created' : 'saved'}`);
}

admin.post('/products/new', (c) => saveProduct(c, null));

admin.get('/products/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const p = await getProductById(c.env.DB, id);
  if (!p) return c.redirect('/admin/products');
  const [images, variants, categories, enquiries] = await Promise.all([
    productImages(c.env.DB, id),
    productVariants(c.env.DB, id),
    listCategories(c.env.DB, false),
    productEnquiryStats(c.env.DB, id),
  ]);
  return c.html(<ProductForm s={c.get('settings')} p={p} images={images} variants={variants} categories={categories} enquiries={enquiries} notice={notice(c)} />);
});
admin.post('/products/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  if (!(await getProductById(c.env.DB, id))) return c.redirect('/admin/products');
  return saveProduct(c, id);
});
admin.post('/products/:id{[0-9]+}/delete', async (c) => {
  const id = Number(c.req.param('id'));
  for (const img of await productImages(c.env.DB, id)) await deleteImage(c.env, img.key);
  await c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id).run();
  return c.redirect('/admin/products?n=deleted');
});

/* ------------------------------------------------------------------ */
/* Categories                                                          */
/* ------------------------------------------------------------------ */

admin.get('/categories', async (c) => {
  return c.html(<CategoriesPage s={c.get('settings')} categories={await listCategories(c.env.DB, false)} notice={notice(c)} />);
});
async function categorySlug(db: D1Database, name: string, exceptId?: number) {
  const base = slugify(name);
  for (let i = 1; i < 100; i++) {
    const slug = i === 1 ? base : `${base}-${i}`;
    const hit = await db.prepare('SELECT id FROM categories WHERE slug = ?').bind(slug).first<{ id: number }>();
    if (!hit || hit.id === exceptId) return slug;
  }
  return `${base}-${Date.now()}`;
}
admin.post('/categories', async (c) => {
  const name = String((await c.req.parseBody()).name ?? '').trim().slice(0, 60);
  if (!name) return c.redirect('/admin/categories');
  const max = await c.env.DB.prepare('SELECT COALESCE(MAX(sort), 0) AS m FROM categories').first<{ m: number }>();
  await c.env.DB.prepare('INSERT INTO categories (name, slug, sort) VALUES (?, ?, ?)').bind(name, await categorySlug(c.env.DB, name), (max?.m ?? 0) + 1).run();
  return c.redirect('/admin/categories?n=cat_added');
});
admin.post('/categories/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.parseBody();
  const name = String(body.name ?? '').trim().slice(0, 60);
  if (name) {
    await c.env.DB.prepare('UPDATE categories SET name = ?, slug = ?, sort = ? WHERE id = ?')
      .bind(name, await categorySlug(c.env.DB, name, id), clampInt(String(body.sort ?? ''), -9999, 9999, 0), id)
      .run();
  }
  return c.redirect('/admin/categories?n=cat_saved');
});
admin.post('/categories/:id{[0-9]+}/delete', async (c) => {
  const id = Number(c.req.param('id'));
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE products SET category_id = NULL WHERE category_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM categories WHERE id = ?').bind(id),
  ]);
  return c.redirect('/admin/categories?n=cat_deleted');
});

/* ------------------------------------------------------------------ */
/* Settings and account                                                */
/* ------------------------------------------------------------------ */

admin.get('/settings', (c) => c.html(<SettingsPage s={c.get('settings')} notice={notice(c)} />));
/** Item words and availability labels. A newly picked preset wins (so it also works without JavaScript); otherwise the fields are used. */
function wordingFrom(str: (k: string, max?: number) => string, prev: Settings): Pick<Settings, 'itemSingular' | 'itemPlural' | 'availabilityLabels'> {
  const preset = WORDING_PRESETS.find((p) => p.id === str('wordingPreset'));
  if (preset && preset.id !== matchingPreset(prev)) return { ...preset.wording, availabilityLabels: { ...preset.wording.availabilityLabels } };
  const word = (k: string, fallback: string) => str(k, 30).replace(/\s+/g, ' ').toLowerCase() || fallback;
  return {
    itemSingular: word('itemSingular', prev.itemSingular || DEFAULT_WORDING.itemSingular),
    itemPlural: word('itemPlural', prev.itemPlural || DEFAULT_WORDING.itemPlural),
    availabilityLabels: Object.fromEntries(AVAILABILITY_KEYS.map((k) => [k, str(`avail_${k}`, 40) || prev.availabilityLabels[k] || DEFAULT_WORDING.availabilityLabels[k]])) as Settings['availabilityLabels'],
  };
}

admin.post('/settings', async (c) => {
  const prev = c.get('settings');
  const body = await c.req.parseBody();
  const str = (k: string, max = 2000) => String(body[k] ?? '').trim().slice(0, max);
  const url = (k: string) => {
    const v = str(k, 500);
    return /^https?:\/\//i.test(v) ? v : '';
  };
  const next: Settings = {
    ...prev,
    storeName: str('storeName', 60) || prev.storeName,
    tagline: str('tagline', 120),
    heroTitle: str('heroTitle', 100),
    heroText: str('heroText', 300),
    about: str('about', 8000),
    ownerName: str('ownerName', 80),
    ownerRole: str('ownerRole', 60),
    since: str('since', 20),
    address: str('address', 200),
    hours: str('hours', 300),
    mapUrl: url('mapUrl'),
    phone: str('phone', 30),
    whatsapp: str('whatsapp', 30),
    email: str('email', 120),
    contactMethods: { whatsapp: !!body.m_whatsapp, call: !!body.m_call, sms: !!body.m_sms, email: !!body.m_email },
    messageTemplate: str('messageTemplate', 500) || prev.messageTemplate,
    socials: { instagram: url('instagram'), facebook: url('facebook'), tiktok: url('tiktok'), website: url('website') },
    themeColor: isHexColor(str('themeColor')) ? str('themeColor').toUpperCase() : prev.themeColor,
    currency: /^[A-Za-z]{3}$/.test(str('currency')) ? str('currency').toUpperCase() : prev.currency,
    locale: str('locale', 10) || prev.locale,
    countryCode: /^\d{1,4}$/.test(str('countryCode')) ? str('countryCode') : prev.countryCode,
    ...wordingFrom(str, prev),
  };
  try {
    if (body.remove_logo) {
      await Promise.all([deleteImage(c.env, prev.logoKey), deleteImage(c.env, prev.icon192Key), deleteImage(c.env, prev.icon512Key)]);
      next.logoKey = next.icon192Key = next.icon512Key = '';
    }
    const logo = await putImage(c.env, body.logo, 'brand');
    if (logo) {
      await deleteImage(c.env, prev.logoKey);
      next.logoKey = logo;
      // App icons are rendered from the logo in the browser (see admin.js).
      const i192 = await putImage(c.env, body.icon192, 'brand');
      const i512 = await putImage(c.env, body.icon512, 'brand');
      if (i192 && i512) {
        await Promise.all([deleteImage(c.env, prev.icon192Key), deleteImage(c.env, prev.icon512Key)]);
        next.icon192Key = i192;
        next.icon512Key = i512;
      }
    }
  } catch (e) {
    if (e instanceof UserError) return c.html(<SettingsPage s={next} error={e.message} />, 400);
    throw e;
  }
  await saveSettings(c.env.DB, next);
  return c.redirect('/admin/settings?n=settings');
});

admin.get('/account', (c) => c.html(<AccountPage s={c.get('settings')} email={c.get('user').email} notice={notice(c)} />));
admin.post('/account', async (c) => {
  const body = await c.req.parseBody();
  const user = c.get('user');
  const row = await c.env.DB.prepare('SELECT password_hash FROM admin_users WHERE id = ?').bind(user.id).first<{ password_hash: string }>();
  const s = c.get('settings');
  if (!row || !(await verifyPassword(String(body.current ?? ''), row.password_hash))) {
    return c.html(<AccountPage s={s} email={user.email} error="Your current password is not correct." />, 400);
  }
  const pw = String(body.password ?? '');
  if (pw.length < 8) return c.html(<AccountPage s={s} email={user.email} error="Choose a new password of at least 8 characters." />, 400);
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE admin_users SET password_hash = ? WHERE id = ?').bind(await hashPassword(pw), user.id),
    c.env.DB.prepare('DELETE FROM sessions WHERE user_id = ?').bind(user.id),
  ]);
  await createSession(c, user.id);
  return c.redirect('/admin/account?n=password');
});

