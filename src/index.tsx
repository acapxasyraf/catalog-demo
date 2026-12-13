import { Hono } from 'hono';
import { createSession, currentUser, destroySession, hashPassword, requireAdmin, sameOrigin, verifyPassword, type AdminVars } from './lib/auth';
import { placeholderSvg } from './lib/placeholder';
import {
  featuredProducts, getProductById, getProductBySlug, listCategories, listProducts, newestProducts, productImages, relatedProducts, uniqueSlug,
} from './lib/products';
import { getSettings, saveSettings } from './lib/settings';
import type { Env, Settings } from './lib/types';
import { AVAILABILITY, clampInt, isHexColor, mediaUrl, parseMoney, slugify } from './lib/util';
import { AuthPage } from './views/admin/layout';
import { AccountPage, CategoriesPage, Dashboard, ProductForm, ProductsList, SettingsPage } from './views/admin/pages';
import { AboutPage, MessagePage } from './views/site/about';
import { HomePage } from './views/site/home';
import { ProductPage } from './views/site/product';
import { ProductsPage } from './views/site/products';

type App = { Bindings: Env; Variables: AdminVars & { settings: Settings } };
const app = new Hono<App>();

// Load store settings once per request.
app.use('*', async (c, next) => {
  c.set('settings', await getSettings(c.env.DB));
  await next();
  c.header('X-Content-Type-Options', 'nosniff');
  c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
});

/* ------------------------------------------------------------------ */
/* Public site                                                         */
/* ------------------------------------------------------------------ */

app.get('/', async (c) => {
  const s = c.get('settings');
  const db = c.env.DB;
  const [featured, latest, categories, total] = await Promise.all([
    featuredProducts(db, 8),
    newestProducts(db, 8, true),
    listCategories(db),
    db.prepare('SELECT COUNT(*) AS n FROM products WHERE published = 1').first<{ n: number }>(),
  ]);
  return c.html(<HomePage s={s} featured={featured} latest={latest} categories={categories} total={total?.n ?? 0} />);
});

app.get('/products', async (c) => {
  const s = c.get('settings');
  const url = new URL(c.req.url);
  const q = (c.req.query('q') ?? '').trim().slice(0, 100);
  const categories = await listCategories(c.env.DB);
  const category = categories.find((x) => x.slug === c.req.query('category')) ?? null;
  const sort = c.req.query('sort');
  const pageSize = clampInt(c.env.PAGE_SIZE, 6, 96, 24);
  const page = clampInt(c.req.query('page'), 1, 10_000, 1);
  const result = await listProducts(c.env.DB, { q, categoryId: category?.id, sort, page, pageSize });
  if (page > result.pages && result.total > 0) {
    url.searchParams.set('page', String(result.pages));
    return c.redirect(url.pathname + url.search);
  }
  return c.html(<ProductsPage s={s} url={url} q={q} category={category} categories={categories} result={result} focus={c.req.query('focus') === 'search'} />);
});

app.get('/p/:slug', async (c) => {
  const s = c.get('settings');
  const p = await getProductBySlug(c.env.DB, c.req.param('slug'));
  if (!p) return c.html(<MessagePage s={s} code={404} title="This product is no longer listed" text="It may have been sold out or renamed. Have a look at what else is available." />, 404);
  const [images, related] = await Promise.all([productImages(c.env.DB, p.id), relatedProducts(c.env.DB, p, 4)]);
  const url = `${new URL(c.req.url).origin}/p/${p.slug}`;
  return c.html(<ProductPage s={s} p={p} images={images} related={related} url={url} />);
});

app.get('/about', async (c) => {
  const s = c.get('settings');
  const [categories, total] = await Promise.all([
    listCategories(c.env.DB),
    c.env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE published = 1').first<{ n: number }>(),
  ]);
  return c.html(<AboutPage s={s} categories={categories} total={total?.n ?? 0} />);
});

app.get('/offline', (c) =>
  c.html(<MessagePage s={c.get('settings')} title="You are offline" text="Pages you have opened before still work. Reconnect to see the latest products and prices." />),
);

app.get('/manifest.webmanifest', (c) => {
  const s = c.get('settings');
  const icons = s.icon512Key
    ? [
        { src: mediaUrl(s.icon192Key), sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: mediaUrl(s.icon512Key), sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: mediaUrl(s.icon512Key), sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ]
    : [
        { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        { src: '/icons/maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
      ];
  const manifest = {
    id: '/',
    name: s.storeName,
    short_name: s.storeName.length > 12 ? s.storeName.split(/\s+/)[0].slice(0, 12) : s.storeName,
    description: s.tagline,
    start_url: '/?source=pwa',
    scope: '/',
    display: 'standalone',
    orientation: 'portrait',
    background_color: '#F3F5F3',
    theme_color: s.themeColor,
    categories: ['shopping'],
    icons,
    shortcuts: [
      { name: 'Browse products', url: '/products', icons: [{ src: icons[0].src, sizes: '192x192' }] },
      { name: 'Search', url: '/products?focus=search', icons: [{ src: icons[0].src, sizes: '192x192' }] },
    ],
  };
  return c.body(JSON.stringify(manifest), 200, { 'Content-Type': 'application/manifest+json', 'Cache-Control': 'no-cache' });
});

// Uploaded images from R2. Keys contain a random id, so they can be cached forever.
app.get('/media/*', async (c) => {
  const key = c.req.path.slice('/media/'.length);
  const obj = await c.env.MEDIA.get(key);
  if (!obj) return c.notFound();
  const headers = new Headers();
  obj.writeHttpMetadata(headers);
  headers.set('etag', obj.httpEtag);
  headers.set('Cache-Control', 'public, max-age=31536000, immutable');
  if (c.req.header('if-none-match') === obj.httpEtag) return new Response(null, { status: 304, headers });
  return new Response(obj.body, { headers });
});

app.get('/ph/:file', (c) => {
  const seed = c.req.param('file').replace(/\.svg$/, '').slice(0, 40);
  return c.body(placeholderSvg(seed), 200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'public, max-age=604800' });
});

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

const admin = new Hono<App>();
admin.use('*', sameOrigin);
admin.use('*', async (c, next) => {
  await next();
  c.header('Cache-Control', 'no-store');
});

const NOTICES: Record<string, string> = {
  saved: 'Changes saved.',
  created: 'Product added.',
  deleted: 'Product deleted.',
  settings: 'Settings saved. Your store now uses them.',
  password: 'Password changed.',
  cat_added: 'Category added.',
  cat_saved: 'Category saved.',
  cat_deleted: 'Category deleted.',
  welcome: 'Your admin account is ready. Start with your store settings.',
};
const notice = (c: { req: { query: (k: string) => string | undefined } }) => NOTICES[c.req.query('n') ?? ''];

admin.get('/setup', async (c) => {
  if (await c.env.DB.prepare('SELECT 1 FROM admin_users LIMIT 1').first()) return c.redirect('/admin/login');
  return c.html(<AuthPage s={c.get('settings')} mode="setup" />);
});
admin.post('/setup', async (c) => {
  if (await c.env.DB.prepare('SELECT 1 FROM admin_users LIMIT 1').first()) return c.redirect('/admin/login');
  const body = await c.req.parseBody();
  const email = String(body.email ?? '').trim().toLowerCase();
  const password = String(body.password ?? '');
  if (!email.includes('@') || password.length < 8) {
    return c.html(<AuthPage s={c.get('settings')} mode="setup" error="Enter a valid email and a password of at least 8 characters." />, 400);
  }
  const res = await c.env.DB.prepare('INSERT INTO admin_users (email, password_hash) VALUES (?, ?)').bind(email, await hashPassword(password)).run();
  await createSession(c, res.meta.last_row_id as number);
  return c.redirect('/admin/settings?n=welcome');
});

admin.get('/login', async (c) => {
  if (await currentUser(c)) return c.redirect('/admin');
  if (!(await c.env.DB.prepare('SELECT 1 FROM admin_users LIMIT 1').first())) return c.redirect('/admin/setup');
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

admin.get('/', async (c) => {
  const db = c.env.DB;
  const stats = await db
    .prepare(
      `SELECT COUNT(*) AS total, COALESCE(SUM(published), 0) AS published, COALESCE(SUM(1 - published), 0) AS drafts,
       COALESCE(SUM(featured), 0) AS featured, (SELECT COUNT(*) FROM categories) AS categories FROM products`,
    )
    .first<{ total: number; published: number; drafts: number; featured: number; categories: number }>();
  const { results: recent } = await db
    .prepare(
      `SELECT p.*, c.name AS category_name,
       (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY i.sort, i.id LIMIT 1) AS image_key
       FROM products p LEFT JOIN categories c ON c.id = p.category_id ORDER BY p.updated_at DESC, p.id DESC LIMIT 6`,
    )
    .all();
  return c.html(<Dashboard s={c.get('settings')} stats={stats!} recent={recent as any} notice={notice(c)} />);
});

admin.get('/products', async (c) => {
  const url = new URL(c.req.url);
  const q = (c.req.query('q') ?? '').trim();
  const status = c.req.query('status') ?? '';
  const categoryId = c.req.query('category') ? Number(c.req.query('category')) : null;
  const page = clampInt(c.req.query('page'), 1, 10_000, 1);
  const [categories, result] = await Promise.all([
    listCategories(c.env.DB, false),
    listProducts(c.env.DB, { q, status, categoryId, page, pageSize: 25, includeUnpublished: true, sort: q ? 'relevance' : 'newest' }),
  ]);
  return c.html(<ProductsList s={c.get('settings')} url={url} q={q} status={status} categoryId={categoryId} categories={categories} result={result} notice={notice(c)} />);
});

admin.get('/products/new', async (c) => {
  const categories = await listCategories(c.env.DB, false);
  return c.html(<ProductForm s={c.get('settings')} p={null} images={[]} categories={categories} />);
});

const MAX_UPLOAD = 10 * 1024 * 1024;
const EXT: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'image/avif': 'avif' };

async function putImage(env: Env, file: File, prefix: string): Promise<string | null> {
  if (!(file instanceof File) || file.size === 0) return null;
  const ext = EXT[file.type];
  if (!ext || file.size > MAX_UPLOAD) throw new UserError(`“${file.name}” is not a supported image under 10 MB. Use JPG, PNG or WebP.`);
  const key = `${prefix}/${crypto.randomUUID()}.${ext}`;
  await env.MEDIA.put(key, await file.arrayBuffer(), { httpMetadata: { contentType: file.type } });
  return key;
}

async function deleteImage(env: Env, key: string | null | undefined) {
  if (key && !key.startsWith('ph:')) await env.MEDIA.delete(key);
}

class UserError extends Error {}

const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

async function saveProduct(c: any, id: number | null) {
  const env: Env = c.env;
  const db = env.DB;
  const body = await c.req.parseBody({ all: true });
  const str = (k: string, max = 10_000) => String(asArray(body[k])[0] ?? '').trim().slice(0, max);
  const title = str('title', 160);
  const categories = await listCategories(db, false);
  const fail = async (msg: string) => {
    const p = id ? await getProductById(db, id) : null;
    const images = id ? await productImages(db, id) : [];
    return c.html(<ProductForm s={c.get('settings')} p={{ ...(p ?? {}), title, summary: str('summary'), description: str('description') }} images={images} categories={categories} error={msg} />, 400);
  };
  if (!title) return fail('Give the product a name.');

  const specs = str('specs')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .map((l) => {
      const i = l.indexOf(':');
      return i > 0 ? [l.slice(0, i).trim(), l.slice(i + 1).trim()] : [l, ''];
    });
  const categoryId = Number(str('category_id')) || null;
  const availability = AVAILABILITY[str('availability')] ? str('availability') : 'in_stock';
  const slug = await uniqueSlug(db, slugify(str('slug') || title), id ?? undefined);
  const values = [
    slug, title, str('summary', 240), str('description', 20_000), parseMoney(str('price')), parseMoney(str('compare')),
    categories.some((x) => x.id === categoryId) ? categoryId : null, str('sku', 60), availability,
    str('featured') ? 1 : 0, str('published') ? 1 : 0, JSON.stringify(specs),
  ];

  // Upload new photos first so a bad file doesn't leave a half-saved product.
  const newKeys: string[] = [];
  try {
    for (const f of asArray(body.images as File | File[])) {
      const key = await putImage(env, f as File, 'products');
      if (key) newKeys.push(key);
    }
  } catch (e) {
    for (const k of newKeys) await deleteImage(env, k);
    if (e instanceof UserError) return fail(e.message);
    throw e;
  }

  if (id) {
    await db
      .prepare(
        `UPDATE products SET slug=?, title=?, summary=?, description=?, price_cents=?, compare_cents=?, category_id=?, sku=?,
         availability=?, featured=?, published=?, specs=?, updated_at=datetime('now') WHERE id=?`,
      )
      .bind(...values, id)
      .run();
  } else {
    const r = await db
      .prepare(
        `INSERT INTO products (slug, title, summary, description, price_cents, compare_cents, category_id, sku, availability, featured, published, specs)
         VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`,
      )
      .bind(...values)
      .run();
    id = r.meta.last_row_id as number;
  }

  // Remove photos the admin ticked.
  const existing = await productImages(db, id);
  const remove = new Set(asArray(body.remove_image).map((v) => Number(v)));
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
  const [images, categories] = await Promise.all([productImages(c.env.DB, id), listCategories(c.env.DB, false)]);
  return c.html(<ProductForm s={c.get('settings')} p={p} images={images} categories={categories} notice={notice(c)} />);
});
admin.post('/products/:id{[0-9]+}', async (c) => {
  const id = Number(c.req.param('id'));
  if (!(await getProductById(c.env.DB, id))) return c.redirect('/admin/products');
  return saveProduct(c, id);
});
admin.post('/products/:id{[0-9]+}/delete', async (c) => {
  const id = Number(c.req.param('id'));
  for (const img of await productImages(c.env.DB, id)) await deleteImage(c.env, img.key);
  await c.env.DB.batch([
    c.env.DB.prepare('DELETE FROM product_images WHERE product_id = ?').bind(id),
    c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id),
  ]);
  return c.redirect('/admin/products?n=deleted');
});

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

admin.get('/settings', (c) => c.html(<SettingsPage s={c.get('settings')} notice={notice(c)} />));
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
  };
  try {
    if (body.remove_logo) {
      await Promise.all([deleteImage(c.env, prev.logoKey), deleteImage(c.env, prev.icon192Key), deleteImage(c.env, prev.icon512Key)]);
      next.logoKey = next.icon192Key = next.icon512Key = '';
    }
    const logo = await putImage(c.env, body.logo as File, 'brand');
    if (logo) {
      await deleteImage(c.env, prev.logoKey);
      next.logoKey = logo;
      // App icons are rendered from the logo in the browser (see admin.js).
      const i192 = await putImage(c.env, body.icon192 as File, 'brand');
      const i512 = await putImage(c.env, body.icon512 as File, 'brand');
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

app.route('/admin', admin);

app.notFound((c) =>
  c.html(<MessagePage s={c.get('settings')} code={404} title="Page not found" text="The link may be broken or the page may have moved." />, 404),
);
app.onError((err, c) => {
  console.error(err);
  return c.text('Something went wrong on our side. Please try again in a moment.', 500);
});

export default app;
