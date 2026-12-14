import { Hono, type Context } from 'hono';
import { logActivity } from '../lib/activity';
import { cancelReviewLink, createReviewLink, reviewsOn, type LinkTarget } from '../lib/reviews';
import type { AppEnv } from '../lib/types';
import { ReviewLinkPage, ReviewsAdminPage } from '../views/admin/reviews';
import { storeOrigin } from './hub';

/**
 * The owner's Reviews page (template 1.9). Mounted at /admin/reviews, after the admin's sign-in and
 * access checks; salespeople reach only POST /link (see salesAllowed).
 */
export const reviews = new Hono<AppEnv>();
type C = Context<AppEnv>;

reviews.use('*', async (c, next) => {
  if (!reviewsOn(c.env, c.get('settings'))) return c.redirect('/admin');
  await next();
});

reviews.get('/', (c) => c.html(<ReviewsAdminPage s={c.get('settings')} />));

const num = (v: unknown) => (Number(v) > 0 ? Math.floor(Number(v)) : null);
const backTo = (v: unknown) => (typeof v === 'string' && /^\/admin(\/|$|\?|#)/.test(v) ? v : '');

/** Shows a new link once, with Copy and Send on WhatsApp. */
async function showLink(c: C, target: LinkTarget, back: string) {
  const db = c.env.DB;
  const user = c.get('user');
  const token = await createReviewLink(db, target, user.id);
  const product = target.productId ? await db.prepare('SELECT id, title FROM products WHERE id = ?').bind(target.productId).first<{ id: number; title: string }>() : null;
  const member = target.memberId ? await db.prepare('SELECT name FROM team_members WHERE id = ?').bind(target.memberId).first<{ name: string }>() : null;
  await logActivity(db, user.member ? 'sales' : user.support ? 'support' : 'owner', 'review_link', `${product?.title ?? 'store'}${user.member ? ` · ${user.member.name}` : ''}`).run();
  return c.html(<ReviewLinkPage s={c.get('settings')} url={`${storeOrigin(c)}/r/${token}`} product={product?.title ?? null} member={member?.name ?? null} back={back} />);
}

/** "Ask for a review" from an enquiry, a listing or the Reviews page. A salesperson's link is always theirs. */
reviews.post('/link', async (c) => {
  const db = c.env.DB;
  const f = await c.req.parseBody();
  const me = c.get('user').member;
  const enquiryId = num(f.enquiry);
  const enquiry = enquiryId
    ? await db.prepare('SELECT id, product_id, team_member_id FROM enquiries WHERE id = ?').bind(enquiryId).first<{ id: number; product_id: number | null; team_member_id: number | null }>()
    : null;
  // A salesperson may only ask buyers of leads they can see.
  if (enquiry && me && me.perms.leads !== 'all' && enquiry.team_member_id !== me.id) return c.text('Not found', 404);
  let productId = num(f.product) ?? enquiry?.product_id ?? null;
  if (productId && !(await db.prepare('SELECT 1 FROM products WHERE id = ?').bind(productId).first())) productId = null;
  const memberId = me ? me.id : (enquiry?.team_member_id ?? null);
  return showLink(c, { productId, enquiryId: enquiry?.id ?? null, memberId }, backTo(f.back));
});

/** Unused links cannot be shown again (only their hash is kept): make a new one, cancelling the old. */
reviews.post('/links/:id/renew', async (c) => {
  const target = await cancelReviewLink(c.env.DB, c.req.param('id'));
  if (!target) return c.redirect('/admin/reviews?f=links');
  return showLink(c, target, '/admin/reviews?f=links');
});

reviews.post('/links/:id/cancel', async (c) => {
  await cancelReviewLink(c.env.DB, c.req.param('id'));
  return c.redirect('/admin/reviews?f=links&n=cancelled');
});
