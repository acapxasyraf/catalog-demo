// End-to-end walkthrough + screenshots of every page (desktop and mobile).
// Usage: start `npm run dev` on a fresh seeded DB, then: node scripts/screenshots.cjs
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const OUT = path.join(__dirname, '..', 'screenshots');
const ADMIN = { email: 'owner@example.com', password: 'demo-password-123' };
const log = (...a) => console.log(...a);
const assert = (c, m) => { if (!c) { console.error('ASSERTION FAILED:', m); process.exitCode = 1; } else log('  ok -', m); };

async function shot(page, dir, name, { full = true } = {}) {
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(900);
  // Fixed bars would float mid-page in a full-page capture; pin them to the end of the page instead.
  const style = full ? await page.addStyleTag({ content: '.tabbar,.contactbar{position:relative!important} body{padding-bottom:0!important} .admin .side{position:relative!important;height:auto!important} @media (max-width:860px){.admin .side{order:2}} .sticky-actions,.subnav{position:static!important}' }) : null;
  fs.mkdirSync(path.join(OUT, dir), { recursive: true });
  await page.screenshot({ path: path.join(OUT, dir, name + '.png'), fullPage: full });
  if (style) await style.evaluate((el) => el.remove());
  log(`  shot ${dir}/${name}.png`);
}

async function makeImage(browser, svgUrl, size, file) {
  const p = await browser.newPage({ viewport: { width: size, height: size } });
  await p.goto(svgUrl.replace(/\/ph\/.*/, '/offline'));
  await p.setContent(`<img src="${svgUrl}" style="width:${size}px;height:${size}px;display:block">`);
  await p.waitForTimeout(300);
  await p.screenshot({ path: file });
  await p.close();
}

(async () => {
  const browser = await chromium.launch();
  const tmp = fs.mkdtempSync('/tmp/shots-');
  const photo = path.join(tmp, 'photo.png');
  await makeImage(browser, `${BASE}/ph/lamp-9001.svg`, 2000, photo);
  const logo = path.join(tmp, 'logo.png');
  {
    const p = await browser.newPage({ viewport: { width: 600, height: 600 } });
    await p.setContent(`<div style="width:600px;height:600px;display:grid;place-items:center;background:#fff">
      <svg width="460" height="460" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46" fill="#1F4E79"/>
      <path d="M20 58c10-8 20-8 30 0s20 8 30 0" stroke="#fff" stroke-width="5" fill="none" stroke-linecap="round"/>
      <path d="M50 22v26M38 30h24" stroke="#F2C14E" stroke-width="6" stroke-linecap="round"/></svg></div>`);
    await p.screenshot({ path: logo });
    await p.close();
  }

  const desktop = await browser.newContext({ viewport: { width: 1366, height: 900 }, deviceScaleFactor: 1 });
  const mobile = await browser.newContext({ ...devices['iPhone 13'] });

  const publicPages = [
    ['01-home', '/'],
    ['02-all-products', '/products'],
    ['03-search-results', '/products?q=vase'],
    ['04-category-page-2', '/products?category=textiles&page=2&sort=price_asc'],
    ['05-product-detail', '/p/crackle-tall-vase'],
    ['06-about-seller', '/about'],
    ['07-search-no-results', '/products?q=zzxq'],
    ['08-offline', '/offline'],
    ['09-not-found', '/p/does-not-exist'],
  ];

  for (const [ctx, dir] of [[desktop, 'desktop'], [mobile, 'mobile']]) {
    log(`\n# Public site (${dir})`);
    const page = await ctx.newPage();
    page.on('pageerror', (e) => console.error('  pageerror:', e.message));
    for (const [name, url] of publicPages) {
      await page.goto(BASE + url, { waitUntil: 'networkidle' });
      await shot(page, dir, name);
    }
    if (dir === 'mobile') {
      await page.goto(BASE + '/p/crackle-tall-vase', { waitUntil: 'networkidle' });
      await shot(page, dir, '05b-product-detail-screen', { full: false });
      await page.goto(BASE + '/', { waitUntil: 'networkidle' });
      await shot(page, dir, '01b-home-screen', { full: false });
    }
    await page.close();
  }

  // ---------- Contact links carry the product link ----------
  log('\n# Contact links');
  {
    const page = await desktop.newPage();
    await page.goto(BASE + '/p/crackle-tall-vase');
    const hrefs = await page.$$eval('.ask-buttons a', (as) => as.map((a) => a.getAttribute('href')));
    const productUrl = `${BASE}/p/crackle-tall-vase`;
    const wa = hrefs.find((h) => h.startsWith('https://wa.me/'));
    const mail = hrefs.find((h) => h.startsWith('mailto:'));
    const sms = hrefs.find((h) => h.startsWith('sms:'));
    const tel = hrefs.find((h) => h.startsWith('tel:'));
    log('  WhatsApp:', decodeURIComponent(wa));
    log('  Email:   ', decodeURIComponent(mail));
    assert(wa && decodeURIComponent(wa).includes(productUrl), 'WhatsApp message includes product link');
    assert(mail && decodeURIComponent(mail).includes(productUrl), 'Email body includes product link');
    assert(sms && decodeURIComponent(sms).includes(productUrl), 'SMS body includes product link');
    assert(!!tel, 'Call link present');
    await page.close();
  }

  // ---------- PWA installability (Chrome DevTools Protocol) ----------
  log('\n# PWA');
  {
    const page = await desktop.newPage();
    await page.goto(BASE + '/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => navigator.serviceWorker.controller || navigator.serviceWorker.ready.then(() => true), null, { timeout: 10000 });
    const sw = await page.evaluate(async () => !!(await navigator.serviceWorker.getRegistration()));
    assert(sw, 'Service worker registered');
    const cdp = await desktop.newCDPSession(page);
    const manifest = await cdp.send('Page.getAppManifest');
    assert(manifest.errors.length === 0, `Manifest parses without errors (${manifest.url})`);
    const inst = await cdp.send('Page.getInstallabilityErrors');
    log('  installability errors:', JSON.stringify(inst.installabilityErrors));
    assert(inst.installabilityErrors.length === 0, 'Chrome reports the app as installable');
    // Offline: reload a visited page with the network cut.
    await page.reload({ waitUntil: 'networkidle' });
    await desktop.setOffline(true);
    await page.goto(BASE + '/products?q=never-visited', { waitUntil: 'domcontentloaded' }).catch(() => {});
    const offlineTitle = await page.title();
    assert(/offline/i.test(offlineTitle), `Unvisited page while offline shows the offline page ("${offlineTitle}")`);
    await page.goto(BASE + '/', { waitUntil: 'domcontentloaded' }).catch(() => {});
    assert(/Teak|Homeware/.test(await page.title()), 'Visited page still opens offline');
    await desktop.setOffline(false);
    await page.close();
  }

  // ---------- Admin (desktop): first-run setup ----------
  log('\n# Admin (desktop)');
  const a = await desktop.newPage();
  a.on('pageerror', (e) => console.error('  pageerror:', e.message));
  await a.goto(BASE + '/admin', { waitUntil: 'networkidle' });
  assert(a.url().endsWith('/admin/setup'), 'First visit redirects to account setup');
  await shot(a, 'desktop', '10-admin-setup');
  await a.fill('input[name=email]', ADMIN.email);
  await a.fill('input[name=password]', ADMIN.password);
  await Promise.all([a.waitForNavigation(), a.click('button[type=submit]')]);
  assert(a.url().includes('/admin/settings'), 'Setup logs in and opens settings');

  await a.goto(BASE + '/admin', { waitUntil: 'networkidle' });
  await shot(a, 'desktop', '12-admin-dashboard');
  await a.goto(BASE + '/admin/products', { waitUntil: 'networkidle' });
  await shot(a, 'desktop', '13-admin-products');
  await a.goto(BASE + '/admin/products?q=lamp&status=published', { waitUntil: 'networkidle' });
  await shot(a, 'desktop', '13b-admin-products-search');

  // Create a product with a photo.
  await a.goto(BASE + '/admin/products/new', { waitUntil: 'networkidle' });
  await a.fill('input[name=title]', 'Harbour rattan pendant lamp');
  await a.fill('input[name=summary]', 'Hand-woven rattan shade on a brass ceiling cup.');
  await a.fill('textarea[name=description]', 'Woven by Sungai Weavers from sustainably harvested rattan.\n\nCasts a warm, patterned light. Supplied with 1.2 m of fabric cable.');
  await a.fill('textarea[name=specs]', 'Material: Rattan and brass\nShade: 45 cm across\nBulb: E27, not included');
  await a.fill('input[name=price]', '189.00');
  await a.fill('input[name=sku]', 'LIG-NEW1');
  await a.selectOption('select[name=category_id]', { label: 'Lighting' });
  await a.check('input[name=featured]');
  await a.setInputFiles('input[name=images]', photo);
  await a.waitForSelector('[data-preview] li');
  await a.waitForFunction(() => !document.querySelector('.form-product button[type=submit]').disabled);
  const sizes = await a.$eval('input[name=images]', (i) => [...i.files].map((f) => `${f.type} ${Math.round(f.size / 1024)}KB`));
  log('  photo prepared for upload:', sizes.join(', '));
  await shot(a, 'desktop', '15-admin-add-product');
  await Promise.all([a.waitForNavigation(), a.click('.form-product button[type=submit]')]);
  assert(/\/admin\/products\/\d+/.test(a.url()), 'Product created');
  await shot(a, 'desktop', '14-admin-edit-product');
  const newId = a.url().match(/products\/(\d+)/)[1];

  await a.goto(BASE + '/admin/categories', { waitUntil: 'networkidle' });
  await shot(a, 'desktop', '16-admin-categories');
  await a.goto(BASE + '/admin/settings', { waitUntil: 'networkidle' });
  await shot(a, 'desktop', '17-admin-settings');
  await a.goto(BASE + '/admin/account', { waitUntil: 'networkidle' });
  await shot(a, 'desktop', '18-admin-account');

  // New product is live and searchable.
  const pub = await desktop.newPage();
  await pub.goto(BASE + '/products?q=rattan pendant', { waitUntil: 'networkidle' });
  assert((await pub.textContent('.grid')).includes('Harbour rattan pendant lamp'), 'New product appears in search');
  await pub.click('text=Harbour rattan pendant lamp');
  await pub.waitForLoadState('networkidle');
  const img = await pub.getAttribute('.gallery-slide img', 'src');
  assert(img.startsWith('/media/products/'), `Uploaded photo is served from R2 (${img})`);
  await shot(pub, 'desktop', '05c-new-product-detail');

  // ---------- Branding: upload logo + change theme ----------
  log('\n# Branding');
  await a.goto(BASE + '/admin/settings', { waitUntil: 'networkidle' });
  await a.setInputFiles('[data-logo-input]', logo);
  await a.waitForFunction(() => document.querySelector('[data-icon="512"]').files.length === 1);
  await a.click('[data-swatch="#1F4E79"]');
  await shot(a, 'desktop', '17b-admin-settings-branding-preview', { full: false });
  await Promise.all([a.waitForNavigation(), a.click('.form-settings button[type=submit]')]);
  assert(a.url().includes('/admin/settings'), 'Settings saved');
  await pub.goto(BASE + '/', { waitUntil: 'networkidle' });
  const brand = await pub.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--brand').trim());
  assert(brand.toLowerCase() === '#1f4e79', `Store uses the new theme colour (${brand})`);
  assert(!!(await pub.$('.brand img.brand-logo')), 'Store shows the uploaded logo');
  const mf = await (await pub.request.get(BASE + '/manifest.webmanifest')).json();
  assert(mf.theme_color === '#1F4E79' && mf.icons[0].src.startsWith('/media/brand/'), 'Manifest uses new colour and logo icons');
  await shot(pub, 'desktop', '01c-home-after-rebrand');
  await pub.close();

  // ---------- Admin (mobile) ----------
  log('\n# Admin (mobile)');
  const m = await mobile.newPage();
  await m.goto(BASE + '/admin', { waitUntil: 'networkidle' });
  assert(m.url().includes('/admin/login'), 'Logged-out visit goes to login');
  await shot(m, 'mobile', '11-admin-login');
  await m.fill('input[name=email]', ADMIN.email);
  await m.fill('input[name=password]', 'wrong-password');
  await Promise.all([m.waitForNavigation(), m.click('button[type=submit]')]);
  assert((await m.textContent('.alert-err')).includes('do not match'), 'Wrong password is rejected');
  await m.fill('input[name=email]', ADMIN.email);
  await m.fill('input[name=password]', ADMIN.password);
  await Promise.all([m.waitForNavigation(), m.click('button[type=submit]')]);
  for (const [name, url] of [
    ['12-admin-dashboard', '/admin'],
    ['13-admin-products', '/admin/products'],
    ['14-admin-edit-product', `/admin/products/${newId}`],
    ['15-admin-add-product', '/admin/products/new'],
    ['16-admin-categories', '/admin/categories'],
    ['17-admin-settings', '/admin/settings'],
    ['18-admin-account', '/admin/account'],
  ]) {
    await m.goto(BASE + url, { waitUntil: 'networkidle' });
    await shot(m, 'mobile', name);
  }
  for (const [name, url] of [['01c-home-after-rebrand', '/'], ['05d-product-after-rebrand', '/p/crackle-tall-vase']]) {
    await m.goto(BASE + url, { waitUntil: 'networkidle' });
    await shot(m, 'mobile', name, { full: false });
  }

  // Desktop login page (needs a logged-out context).
  const anon = await browser.newContext({ viewport: { width: 1366, height: 900 } });
  const l = await anon.newPage();
  await l.goto(BASE + '/admin/login', { waitUntil: 'networkidle' });
  await shot(l, 'desktop', '11-admin-login');

  await browser.close();
  log(process.exitCode ? '\nSome checks failed.' : '\nAll checks passed.');
})();
