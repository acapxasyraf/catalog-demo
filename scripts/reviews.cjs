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
