import { CONTACT_METHODS, type ContactMethod } from './types';

const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|whatsapp|headless|lighthouse/i;
const DEDUPE_MINUTES = 30;
const MAX_PER_VISITOR_PER_DAY = 40;

async function sha256(s: string) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** A per-store random salt, created on first use, so visitor hashes can't be reversed to IPs. */
async function salt(db: D1Database) {
  const row = await db.prepare("SELECT value FROM settings WHERE key = 'salt'").first<{ value: string }>();
  if (row) return row.value;
  const value = crypto.randomUUID() + crypto.randomUUID();
  await db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES ('salt', ?)").bind(value).run();
  return (await db.prepare("SELECT value FROM settings WHERE key = 'salt'").first<{ value: string }>())!.value;
}

/**
 * Records a tap on a contact button. Ignores bots, repeats by the same visitor within
 * 30 minutes, and anything past 40 taps per visitor per day. Never stores the IP address.
 */
export async function recordEnquiry(
  db: D1Database,
  req: { ip: string; ua: string },
  body: { product_id?: unknown; variant_id?: unknown; method?: unknown },
): Promise<'recorded' | 'ignored'> {
  const method = String(body.method ?? '') as ContactMethod;
  if (!CONTACT_METHODS.includes(method) || BOT.test(req.ua)) return 'ignored';
  const productId = Number.isInteger(body.product_id) ? (body.product_id as number) : null;
  const variantId = Number.isInteger(body.variant_id) ? (body.variant_id as number) : null;
  if (productId !== null) {
    const ok = await db.prepare('SELECT 1 FROM products WHERE id = ? AND published = 1').bind(productId).first();
    if (!ok) return 'ignored';
  }
  const day = new Date().toISOString().slice(0, 10);
  const visitor = (await sha256(`${await salt(db)}|${day}|${req.ip}|${req.ua}`)).slice(0, 32);
  const recent = await db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM enquiries WHERE visitor = ?1 AND product_id IS ?2 AND method = ?3 AND created_at >= datetime('now', '-${DEDUPE_MINUTES} minutes')) AS dup,
         (SELECT COUNT(*) FROM enquiries WHERE visitor = ?1 AND created_at >= date('now')) AS today`,
    )
    .bind(visitor, productId, method)
    .first<{ dup: number; today: number }>();
  if (recent && (recent.dup > 0 || recent.today >= MAX_PER_VISITOR_PER_DAY)) return 'ignored';
  await db
    .prepare('INSERT INTO enquiries (product_id, variant_id, method, visitor) VALUES (?, ?, ?, ?)')
    .bind(productId, variantId, method, visitor)
    .run();
  return 'recorded';
}

export type EnquiryStats = {
  total: number;
  previous: number;
  byMethod: Record<ContactMethod, number>;
  daily: { day: string; n: number }[];
  top: { id: number; title: string; slug: string; image_key: string | null; n: number; byMethod: Record<string, number> }[];
};

export async function enquiryStats(db: D1Database, days = 30): Promise<EnquiryStats> {
  const since = `-${days} days`;
  const [totals, methods, daily, top] = await db.batch([
    db.prepare(
      `SELECT
         (SELECT COUNT(*) FROM enquiries WHERE created_at >= datetime('now', ?1)) AS total,
         (SELECT COUNT(*) FROM enquiries WHERE created_at >= datetime('now', ?2) AND created_at < datetime('now', ?1)) AS previous`,
    ).bind(since, `-${days * 2} days`),
    db.prepare(`SELECT method, COUNT(*) AS n FROM enquiries WHERE created_at >= datetime('now', ?) GROUP BY method`).bind(since),
    db.prepare(`SELECT date(created_at) AS day, COUNT(*) AS n FROM enquiries WHERE created_at >= date('now', ?) GROUP BY day ORDER BY day`).bind(`-${days - 1} days`),
    db.prepare(
      `SELECT p.id, p.title, p.slug, COUNT(*) AS n, group_concat(e.method) AS methods,
         (SELECT key FROM product_images i WHERE i.product_id = p.id ORDER BY i.sort, i.id LIMIT 1) AS image_key
       FROM enquiries e JOIN products p ON p.id = e.product_id
       WHERE e.created_at >= datetime('now', ?) GROUP BY p.id ORDER BY n DESC, p.title LIMIT 8`,
    ).bind(since),
  ]);
  const t = totals.results[0] as { total: number; previous: number };
  const byMethod = { whatsapp: 0, call: 0, sms: 0, email: 0 } as Record<ContactMethod, number>;
  for (const r of methods.results as { method: ContactMethod; n: number }[]) if (r.method in byMethod) byMethod[r.method] = r.n;
  // Fill missing days with zero so the chart has one bar per day.
  const counts = new Map((daily.results as { day: string; n: number }[]).map((r) => [r.day, r.n]));
  const series: { day: string; n: number }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    series.push({ day: d, n: counts.get(d) ?? 0 });
  }
  return {
    total: t.total,
    previous: t.previous,
    byMethod,
    daily: series,
    top: (top.results as { id: number; title: string; slug: string; image_key: string | null; n: number; methods: string }[]).map((r) => {
      const bm: Record<string, number> = {};
      for (const m of r.methods.split(',')) bm[m] = (bm[m] ?? 0) + 1;
      return { id: r.id, title: r.title, slug: r.slug, image_key: r.image_key, n: r.n, byMethod: bm };
    }),
  };
}

export async function productEnquiryStats(db: D1Database, productId: number, days = 30) {
  const { results } = await db
    .prepare(`SELECT method, COUNT(*) AS n FROM enquiries WHERE product_id = ? AND created_at >= datetime('now', ?) GROUP BY method`)
    .bind(productId, `-${days} days`)
    .all<{ method: string; n: number }>();
  const byMethod: Record<string, number> = {};
  let total = 0;
  for (const r of results) {
    byMethod[r.method] = r.n;
    total += r.n;
  }
  return { total, byMethod };
}
