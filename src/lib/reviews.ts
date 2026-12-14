import type { Env, Settings } from './types';
import { newToken, sha256 } from './auth';

/**
 * Reviews (template 1.9). Buyers review the store through one-time links the owner or a salesperson
 * sends, or through an open form when the owner allows it. Every review reaches the owner first.
 * The hub switches the feature on per store; the owner decides how it behaves (ReviewSettings).
 */

export type ReviewSettings = {
  /** Shown reviews appear on the site. */
  show: boolean;
  /** Reviews from links are shown straight away (open-form reviews never are). */
  auto: boolean;
  /** Show the star average and count. */
  average: boolean;
  /** A "Write a review" form on /reviews, marked unverified. Needs `show`. */
  open: boolean;
};
export const DEFAULT_REVIEW_SETTINGS: ReviewSettings = { show: true, auto: false, average: true, open: false };

export function normalizeReviewSettings(v: unknown): ReviewSettings {
  const x = (v ?? {}) as Partial<Record<keyof ReviewSettings, unknown>>;
  const b = (k: keyof ReviewSettings) => (typeof x[k] === 'boolean' ? (x[k] as boolean) : DEFAULT_REVIEW_SETTINGS[k]);
  return { show: b('show'), auto: b('auto'), average: b('average'), open: b('open') };
}

/** Works only while the hub switched it on and the store is still connected to the hub. */
export const reviewsOn = (env: Pick<Env, 'HUB_SECRET'>, s: Pick<Settings, 'features'>) => !!env.HUB_SECRET && s.features.reviews.on;

/** Reviews are on and the owner shows them on the site. */
export const reviewsPublic = (env: Pick<Env, 'HUB_SECRET'>, s: Pick<Settings, 'features' | 'reviews'>) => reviewsOn(env, s) && s.reviews.show;

/** For the hub's status: counts and the average over every review received. */
export async function reviewStats(db: D1Database) {
  const r = await db
    .prepare("SELECT COUNT(*) AS total, COALESCE(SUM(status = 'shown'), 0) AS shown, COALESCE(SUM(status = 'waiting'), 0) AS waiting, AVG(rating) AS avg FROM reviews")
    .first<{ total: number; shown: number; waiting: number; avg: number | null }>();
  return { total: r?.total ?? 0, shown: r?.shown ?? 0, average: r?.avg == null ? null : Math.round(r.avg * 10) / 10, waiting: r?.waiting ?? 0 };
}

export const LINK_DAYS = 60;

export type LinkTarget = { productId: number | null; enquiryId: number | null; memberId: number | null };

/**
 * A one-time review link. Only the SHA-256 of the token is kept, so the link is shown once.
 * Asking again for the same enquiry cancels its earlier unused link.
 */
export async function createReviewLink(db: D1Database, target: LinkTarget, userId: number): Promise<string> {
  const token = newToken();
  const id = await sha256(token);
  const stmts = [];
  if (target.enquiryId) {
    stmts.push(db.prepare("UPDATE review_links SET cancelled_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE enquiry_id = ? AND used_at IS NULL AND cancelled_at IS NULL").bind(target.enquiryId));
  }
  stmts.push(
    db.prepare('INSERT INTO review_links (id, product_id, enquiry_id, team_member_id, created_by, expires_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(id, target.productId, target.enquiryId, target.memberId, userId, Math.floor(Date.now() / 1000) + LINK_DAYS * 86400),
  );
  await db.batch(stmts);
  return token;
}

/** Cancels an unused link. Returns what it pointed at, so a new one can be made for the same buyer. */
export async function cancelReviewLink(db: D1Database, id: string): Promise<LinkTarget | null> {
  const row = await db
    .prepare('SELECT product_id, enquiry_id, team_member_id FROM review_links WHERE id = ? AND used_at IS NULL AND cancelled_at IS NULL')
    .bind(id)
    .first<{ product_id: number | null; enquiry_id: number | null; team_member_id: number | null }>();
  if (!row) return null;
  await db.prepare("UPDATE review_links SET cancelled_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now') WHERE id = ?").bind(id).run();
  return { productId: row.product_id, enquiryId: row.enquiry_id, memberId: row.team_member_id };
}
