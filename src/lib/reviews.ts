import type { Env, Settings } from './types';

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
