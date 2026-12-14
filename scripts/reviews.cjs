// Reviews (template 1.9) end-to-end checks. Start the store on a fresh seeded DB (as for
// screenshots.cjs), then: node scripts/reviews.cjs [section…]. Sections run in order and build on each other.
const { chromium } = require('playwright');
const crypto = require('crypto');
const { execSync } = require('child_process');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const SECRET = process.env.HUB_SECRET || 'local-hub-secret-0123456789abcdefghij'; // matches .dev.vars
const SETUP_TOKEN = process.env.SETUP_TOKEN || 'local-setup-token-123';
const OWNER = { email: 'owner@example.com', password: 'demo-password-123' };
const ALI = { name: 'Ali Rahman', email: 'ali@example.com', whatsapp: '012-345 6789', password: 'ali-password-123' };
const PHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1';
const NOTE = 'PRIVATE-NOTE-7731 the gearbox was noisy';
const log = (...a) => console.log(...a);
const ok = (c, m) => { if (!c) { console.error('ASSERTION FAILED:', m); process.exitCode = 1; } else log('  ok -', m); };

const sha = (s) => crypto.createHash('sha256').update(s).digest('hex');
async function signed(method, path, body) {
  const text = body === undefined ? '' : JSON.stringify(body);
  const time = String(Math.floor(Date.now() / 1000));
  const sig = crypto.createHmac('sha256', SECRET).update(`${time}\n${method}\n${path}\n${sha(text)}`).digest('hex');
  const res = await fetch(BASE + path, { method, headers: { 'x-hub-time': time, 'x-hub-signature': sig, 'content-type': 'application/json' }, body: text || undefined });
  return { status: res.status, json: await res.json().catch(() => null) };
}
const features = (f) => signed('POST', '/api/hub/features', { features: { team: { on: false }, reviews: { on: false }, ...f }, by: 'test' });

/** Runs SQL on the local store database (for states a browser cannot reach, such as an expired link). */
const sql = (q) => execSync(`npx wrangler d1 execute DB --local --json --command ${JSON.stringify(q)}`, { cwd: __dirname + '/..', stdio: ['ignore', 'pipe', 'ignore'] }).toString();
const rows = (q) => JSON.parse(sql(q))[0].results;

/** A form POST from a signed-in page (same-origin, like the browser). */
async function post(page, path, form) {
  return page.request.post(BASE + path, { form, headers: { origin: BASE }, maxRedirects: 0 });
}

async function signIn(ctx, who) {
  const p = await ctx.newPage();
  await p.goto(BASE + '/admin/login');
  await p.fill('input[name=email]', who.email);
  await p.fill('input[name=password]', who.password);
  await Promise.all([p.waitForLoadState('networkidle'), p.click('form button[type=submit]')]);
  return p;
}

const sections = {};
const state = {};

sections.switch = async (browser) => {
  log('# Switch from the hub');
  let st = await signed('GET', '/api/hub/status');
  ok(st.json.features.reviews && st.json.features.reviews.on === false, 'Reviews are off by default');
  ok(st.json.reviews && st.json.reviews.total === 0 && st.json.reviews.average === null, 'Status reports review counts');
  ok((await fetch(BASE + '/reviews')).status === 404, 'Off: /reviews is not there');

  const ctx = await browser.newContext();
  const p = await ctx.newPage();
  await p.goto(BASE + '/admin/setup');
  if (p.url().endsWith('/admin/setup')) {
    await p.fill('input[name=token]', SETUP_TOKEN);
    await p.fill('input[name=email]', OWNER.email);
    await p.fill('input[name=password]', OWNER.password);
    await Promise.all([p.waitForLoadState('networkidle'), p.click('form button[type=submit]')]);
    await post(p, '/admin/guide/done', {});
  }
  await p.goto(BASE + '/admin/reviews');
  ok(new URL(p.url()).pathname === '/admin', 'Off: /admin/reviews leads to the overview');

  const r = await features({ reviews: { on: true } });
  ok(r.status === 200 && r.json.features.reviews.on === true && r.json.features.team.on === false, 'Hub switches Reviews on');
  st = await signed('GET', '/api/hub/status');
  ok(st.json.features.reviews.on === true, 'Status shows Reviews on');
  ok(st.json.activity.some((a) => a.action === 'feature_on' && a.detail.startsWith('reviews · ')), 'Activity names the reviews feature');
  await p.goto(BASE + '/admin/reviews');
  ok(new URL(p.url()).pathname === '/admin/reviews', 'On: owner opens Reviews');
  ok(await p.isVisible('.side-nav a[href="/admin/reviews"]'), 'Reviews is in the menu');

  await features({ reviews: { on: false } });
  await p.goto(BASE + '/admin/reviews');
  ok(new URL(p.url()).pathname === '/admin', 'Switched off again: no Reviews page');
  await features({ reviews: { on: true }, team: { on: true } });
  await ctx.close();
};

sections.links = async (browser) => {
  log('# Review links');
  const octx = await browser.newContext();
  const o = await signIn(octx, OWNER);
  state.octx = octx;
  state.owner = o;
  // Ali, a salesperson (Sales team was switched on at the end of the previous section).
  await o.goto(BASE + '/admin/team');
  await o.fill('#add input[name=name]', ALI.name);
  await o.fill('#add input[name=email]', ALI.email);
  await o.fill('#add input[name=whatsapp]', ALI.whatsapp);
  await Promise.all([o.waitForLoadState('networkidle'), o.click('#add button[type=submit]')]);
  const reset = await o.inputValue('[data-new-link] input');
  const actx = await browser.newContext();
  const a = await actx.newPage();
  await a.goto(reset);
  await a.fill('input[name=password]', ALI.password);
  await Promise.all([a.waitForLoadState('networkidle'), a.click('form button[type=submit]')]);
  await post(a, '/admin/guide/done', {});
  state.ali = a;
  state.aliId = rows("SELECT id FROM team_members WHERE email = 'ali@example.com' OR name = 'Ali Rahman'")[0].id;

  // Owner asks from the first enquiry that has a listing.
  await o.goto(BASE + '/admin/enquiries?status=all');
  const row = o.locator('.inbox-row', { has: o.locator('.inbox-product') }).first();
  const enquiryId = Number((await row.getAttribute('id')).slice(1));
  await Promise.all([o.waitForLoadState('networkidle'), row.locator('[data-ask-review]').click()]);
  const link1 = await o.inputValue('[data-review-link] input');
  ok(/\/r\/[A-Za-z0-9_-]{40,}$/.test(link1), 'Owner gets a one-time review link');
  const wa = await o.getAttribute('[data-wa-send]', 'href');
  ok(wa.startsWith('https://wa.me/?text=') && decodeURIComponent(wa).includes(link1), 'Send on WhatsApp carries the link');
  ok(rows('SELECT COUNT(*) AS n FROM review_links')[0].n === 1, 'Only the hash is stored, one link');
  ok(!sql('SELECT id FROM review_links').includes(link1.split('/r/')[1]), 'The token itself is not in the database');
  // Asking again for the same enquiry cancels the first link.
  await o.goto(BASE + '/admin/enquiries?status=all');
  await Promise.all([o.waitForLoadState('networkidle'), o.locator(`#e${enquiryId} [data-ask-review]`).click()]);
  state.link = await o.inputValue('[data-review-link] input');
  state.link1 = link1;
  state.enquiryId = enquiryId;
  ok(rows(`SELECT COUNT(*) AS n FROM review_links WHERE enquiry_id = ${enquiryId} AND cancelled_at IS NOT NULL`)[0].n === 1, 'Asking again cancels the earlier link');
  ok(rows("SELECT COUNT(*) AS n FROM activity WHERE action = 'review_link'")[0].n === 2, 'Each link is in the activity log');

  // Ali asks from his stock; a forged member id is ignored.
  await a.goto(BASE + '/admin/stock');
  ok(await a.isVisible('[data-ask-review]'), 'Salesperson sees Ask for a review on stock');
  const pid = Number(await a.locator('.stock-row form.ask-review input[name=product]').first().getAttribute('value'));
  state.productId = pid;
  const r = await post(a, '/admin/reviews/link', { product: String(pid), member: '999' });
  ok(r.status() === 200, 'Salesperson can make a link');
  ok(rows('SELECT team_member_id AS m FROM review_links ORDER BY created_at DESC, rowid DESC LIMIT 1')[0].m === state.aliId, 'The link is credited to Ali whatever the form says');
  state.aliLink = (await r.text()).match(/value="([^"]*\/r\/[^"]+)"/)[1];
  // An enquiry that is not his (leads: own) is refused.
  const other = await post(a, '/admin/reviews/link', { enquiry: String(enquiryId) });
  ok(other.status() === 404, 'Salesperson cannot ask a buyer of someone else’s lead');
  // Owner-only parts stay closed to Ali.
  await a.goto(BASE + '/admin/reviews');
  ok(new URL(a.url()).pathname === '/admin', 'Salesperson has no Reviews page');
};

sections.buyer = async (browser) => {
  log('# Buyer reviews through a link');
  const bctx = await browser.newContext({ userAgent: PHONE, viewport: { width: 390, height: 800 } });
  const b = await bctx.newPage();
  let r = await b.goto(state.link1);
  ok(r.status() === 410 && (await b.textContent('h1')).includes('already been used or has expired'), 'A cancelled link says it cannot be used');
  r = await b.goto(state.link);
  ok(r.status() === 200 && (await b.getAttribute('meta[name=robots]', 'content')).includes('noindex'), 'The review page opens and is not indexed');
  ok(await b.isVisible('[data-review-product]'), 'It shows the listing the buyer asked about');
  // Missing rating: error, typed text kept.
  await b.fill('textarea[name=body]', 'Typed before the stars');
  await b.fill('input[name=name]', 'Siti');
  await b.evaluate(() => { document.querySelector('[data-review-form]').noValidate = true; });
  await Promise.all([b.waitForLoadState('networkidle'), b.click('[data-review-form] button[type=submit]')]);
  ok(await b.isVisible('[data-error=rating]') && (await b.inputValue('textarea[name=body]')) === 'Typed before the stars', 'No stars: asked again, text kept');
  // A real review, with markup that must stay text and a private note.
  await b.click('label[for=star-5]');
  ok(await b.isChecked('#star-5'), 'Tapping the fifth star picks 5');
  await b.fill('textarea[name=body]', 'Great car <b>bold</b><script>window.__pwned=1</script> and honest seller');
  await b.fill('input[name=name]', 'Siti <i>A</i>');
  await b.fill('textarea[name=note]', NOTE);
  await Promise.all([b.waitForLoadState('networkidle'), b.click('[data-review-form] button[type=submit]')]);
  ok(await b.isVisible('[data-review-thanks]'), 'Thank-you page');
  const rev = rows('SELECT * FROM reviews');
  ok(rev.length === 1 && rev[0].status === 'waiting' && rev[0].source === 'link' && rev[0].rating === 5 && rev[0].product_id, 'Stored, waiting for the owner, with the listing');
  ok(rev[0].private_note === NOTE && rev[0].body.includes('<script>'), 'Stored as typed (escaped when shown)');
  state.reviewId = rev[0].id;
  // The same link again (another tab, a double tap): refused, still one review.
  const again = await bctx.request.post(state.link, { form: { rating: '1', name: 'Again', body: '', note: '' }, maxRedirects: 0 });
  ok(again.status() === 410 && rows('SELECT COUNT(*) AS n FROM reviews')[0].n === 1, 'A link works once');
  ok(rows("SELECT COUNT(*) AS n FROM activity WHERE action = 'review_received'")[0].n === 1, 'Received review is in the activity log');
  // Ali's link credits him.
  await b.goto(state.aliLink);
  ok((await b.textContent('[data-review-member]')).includes('Ali Rahman'), 'Ali’s link names him');
  await b.click('label[for=star-4]');
  await b.fill('input[name=name]', 'Ahmad');
  await Promise.all([b.waitForLoadState('networkidle'), b.click('[data-review-form] button[type=submit]')]);
  const ali = rows('SELECT team_member_id AS m, team_member_name AS n FROM reviews WHERE name = \'Ahmad\'')[0];
  ok(ali && ali.m === state.aliId && ali.n === 'Ali Rahman', 'Review credited to Ali');
  // An expired link.
  const o = state.owner;
  await o.goto(BASE + '/admin/reviews');
  await Promise.all([o.waitForLoadState('networkidle'), o.click('[data-ask-review]')]);
  const old = await o.inputValue('[data-review-link] input');
  sql('UPDATE review_links SET expires_at = 1 WHERE used_at IS NULL AND cancelled_at IS NULL');
  r = await b.goto(old);
  ok(r.status() === 410, 'An expired link says so');
  await bctx.close();
};

(async () => {
  const browser = await chromium.launch();
  const only = process.argv.slice(2);
  try {
    for (const [name, fn] of Object.entries(sections)) if (!only.length || only.includes(name)) await fn(browser);
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    await browser.close();
  }
  log(process.exitCode ? 'Some checks FAILED' : 'All review checks passed');
})();
