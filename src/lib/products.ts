import type { Category, ProductImage, ProductRow } from './types';

const BASE_SELECT = `
  SELECT p.*, c.name AS category_name, c.slug AS category_slug,
    (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY i.sort, i.id LIMIT 1) AS image_key
  FROM products p
  LEFT JOIN categories c ON c.id = p.category_id`;

/** Turns free text into a safe FTS5 prefix query: `"lamp"* "oak"*`. */
export function ftsQuery(q: string): string | null {
  const tokens = q.toLowerCase().match(/[\p{L}\p{N}]+/gu)?.slice(0, 8) ?? [];
  if (!tokens.length) return null;
  return tokens.map((t) => `"${t}"*`).join(' ');
}

export type ListOptions = {
  q?: string;
  categoryId?: number | null;
  sort?: string;
  page: number;
  pageSize: number;
  includeUnpublished?: boolean;
  status?: string; // admin filter: published | draft | featured
};

export const SORTS: Record<string, string> = {
  relevance: 'Best match',
  newest: 'Newest',
  price_asc: 'Price: low to high',
  price_desc: 'Price: high to low',
  name: 'Name A–Z',
};

export async function listProducts(db: D1Database, o: ListOptions) {
  const where: string[] = [];
  const params: unknown[] = [];
  let join = '';
  const match = o.q ? ftsQuery(o.q) : null;
  if (match) {
    join = 'JOIN (SELECT rowid AS fid, bm25(products_fts, 8.0, 3.0, 1.0, 4.0) AS rank FROM products_fts WHERE products_fts MATCH ?) f ON f.fid = p.id';
    params.push(match);
  }
  if (!o.includeUnpublished) where.push('p.published = 1');
  if (o.status === 'published') where.push('p.published = 1');
  if (o.status === 'draft') where.push('p.published = 0');
  if (o.status === 'featured') where.push('p.featured = 1');
  if (o.categoryId) {
    where.push('p.category_id = ?');
    params.push(o.categoryId);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
  let sort = o.sort ?? (match ? 'relevance' : 'newest');
  if (sort === 'relevance' && !match) sort = 'newest';
  const order =
    {
      relevance: 'f.rank ASC, p.id DESC',
      newest: 'p.created_at DESC, p.id DESC',
      price_asc: 'p.price_cents IS NULL, p.price_cents ASC, p.id DESC',
      price_desc: 'p.price_cents IS NULL, p.price_cents DESC, p.id DESC',
      name: 'p.title COLLATE NOCASE ASC',
    }[sort] ?? 'p.created_at DESC, p.id DESC';

  const countSql = `SELECT COUNT(*) AS n FROM products p ${join} ${whereSql}`;
  const listSql = `${BASE_SELECT} ${join} ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`;
  const offset = (o.page - 1) * o.pageSize;
  const [count, rows] = await db.batch([
    db.prepare(countSql).bind(...params),
    db.prepare(listSql).bind(...params, o.pageSize, offset),
  ]);
  const total = (count.results[0] as { n: number }).n;
  return {
    items: rows.results as ProductRow[],
    total,
    page: o.page,
    pageSize: o.pageSize,
    pages: Math.max(1, Math.ceil(total / o.pageSize)),
    sort,
  };
}

export async function featuredProducts(db: D1Database, limit = 8) {
  const { results } = await db
    .prepare(`${BASE_SELECT} WHERE p.published = 1 AND p.featured = 1 ORDER BY p.updated_at DESC LIMIT ?`)
    .bind(limit)
    .all<ProductRow>();
  return results;
}

export async function newestProducts(db: D1Database, limit = 8, excludeFeatured = true) {
  const { results } = await db
    .prepare(`${BASE_SELECT} WHERE p.published = 1 ${excludeFeatured ? 'AND p.featured = 0' : ''} ORDER BY p.created_at DESC, p.id DESC LIMIT ?`)
    .bind(limit)
    .all<ProductRow>();
  return results;
}

export async function relatedProducts(db: D1Database, p: ProductRow, limit = 4) {
  const { results } = await db
    .prepare(`${BASE_SELECT} WHERE p.published = 1 AND p.id != ? AND (p.category_id IS ? ) ORDER BY RANDOM() LIMIT ?`)
    .bind(p.id, p.category_id, limit)
    .all<ProductRow>();
  return results;
}

export async function getProductBySlug(db: D1Database, slug: string, includeUnpublished = false) {
  return db
    .prepare(`${BASE_SELECT} WHERE p.slug = ? ${includeUnpublished ? '' : 'AND p.published = 1'}`)
    .bind(slug)
    .first<ProductRow>();
}

export async function getProductById(db: D1Database, id: number) {
  return db.prepare(`${BASE_SELECT} WHERE p.id = ?`).bind(id).first<ProductRow>();
}

export async function productImages(db: D1Database, productId: number) {
  const { results } = await db
    .prepare('SELECT * FROM product_images WHERE product_id = ? ORDER BY sort, id')
    .bind(productId)
    .all<ProductImage>();
  return results;
}

export async function listCategories(db: D1Database, publishedOnly = true) {
  const { results } = await db
    .prepare(
      `SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id ${publishedOnly ? 'AND p.published = 1' : ''}) AS count
       FROM categories c ORDER BY c.sort, c.name`,
    )
    .all<Category>();
  return results;
}

export async function uniqueSlug(db: D1Database, base: string, exceptId?: number) {
  let slug = base;
  for (let i = 2; i < 500; i++) {
    const hit = await db.prepare('SELECT id FROM products WHERE slug = ?').bind(slug).first<{ id: number }>();
    if (!hit || hit.id === exceptId) return slug;
    slug = `${base}-${i}`;
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`;
}
