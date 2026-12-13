// End-to-end walkthrough + screenshots of every page (desktop and mobile).
// Usage: start `npm run dev` on a fresh seeded DB, then: node scripts/screenshots.cjs
const { chromium, devices } = require('playwright');
const fs = require('fs');
const path = require('path');

const BASE = process.env.BASE_URL || 'http://127.0.0.1:8787';
const OUT = path.join(__dirname, '..', 'screenshots');
const ADMIN = { email: 'owner@example.com', password: 'demo-password-123' };
const SETUP_TOKEN = process.env.SETUP_TOKEN || 'local-setup-token-123'; // matches .dev.vars
const OPTIONS_SLUG = 'celadon-cushion-cover';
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
    ['03b-search-typo-corrected', '/products?q=vaze'],
    ['03c-search-price-filters', '/products?q=vases&min=80&max=250&stock=1'],
    ['04-category-page-2', '/products?category=lighting&page=2&sort=price_asc'],
    ['05-product-detail', '/p/crackle-tall-vase'],
    ['05e-product-with-options', `/p/${OPTIONS_SLUG}`],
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
      if (dir === 'mobile') assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name}: no sideways scrolling on a phone`);
    }
    if (dir === 'mobile') {
      // A product with many photos: the thumbnail strip scrolls, the page does not widen.
      await page.goto(BASE + `/p/${OPTIONS_SLUG}`, { waitUntil: 'networkidle' });
      const wide = await page.evaluate(() => {
        const strip = document.querySelector('.gallery-thumbs');
        for (let i = 0; i < 20; i++) strip.append(strip.firstElementChild.cloneNode(true));
        return document.documentElement.scrollWidth <= innerWidth && strip.scrollWidth > strip.clientWidth;
      });
      assert(wide, 'Product with 20+ photos fits a phone screen (thumbnails scroll sideways)');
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
    assert(wa.startsWith('https://wa.me/60300004178?'), `Local number 03-0000 4178 becomes +60 3-0000 4178 for WhatsApp (${wa.split('?')[0]})`);
    assert(tel === 'tel:+60300004178', `Call link uses the international number (${tel})`);
    assert(/RM\s[\d,]+\.\d\d/.test(decodeURIComponent(wa)), 'Message shows the price in ringgit');
    await page.close();
  }

  // ---------- Product options ----------
  log('\n# Product options');
  {
    const page = await desktop.newPage();
    page.on('pageerror', (e) => console.error('  pageerror:', e.message));
    await page.goto(`${BASE}/p/${OPTIONS_SLUG}`, { waitUntil: 'networkidle' });
    const before = await page.textContent('[data-v="price"]');
    await page.evaluate(() => (window.__noReload = true));
    await page.click('.opt-btn[data-value="60 × 60 cm"]');
    await page.waitForFunction(() => location.search.startsWith('?v='));
    const after = await page.textContent('[data-v="price"]');
    const still = await page.evaluate(() => window.__noReload === true);
    const wa = decodeURIComponent(await page.getAttribute('.ask-buttons a[data-track="whatsapp"]', 'href'));
    const vid = await page.evaluate(() => location.search);
    log(`  price ${before} -> ${after}; WhatsApp: ${wa}`);
    assert(still, 'Picking an option updates the page without reloading');
    assert(before !== after, 'Price changes with the size');
    assert(wa.includes(`/p/${OPTIONS_SLUG}${vid}`) && wa.includes('60 × 60 cm'), 'WhatsApp message names the option and links to it (?v=)');
    await page.goto(`${BASE}/p/${OPTIONS_SLUG}${vid}`, { waitUntil: 'networkidle' });
    assert((await page.textContent('[data-v="price"]')) === after, 'Opening the ?v= link shows the same option');
    await shot(page, 'desktop', '05f-product-option-picked', { full: false });
    await page.close();
  }

  // ---------- Search ----------
  log('\n# Search');
  {
    const page = await desktop.newPage();
    const count = async (u) => { await page.goto(BASE + u, { waitUntil: 'domcontentloaded' }); return page.locator('.grid .card').count(); };
    for (const q of ['vases', 'lighting', 'ceramic', 'cushions']) assert((await count(`/products?q=${q}`)) > 0, `"${q}" finds products (plurals and stems)`);
    await count('/products?q=vaze');
    assert(!!(await page.$('.corrected')), '"vaze" is corrected to "vase"');
    const all = await count('/products?q=vase');
    const filtered = await count('/products?q=vase&min=80&max=250&stock=1');
    assert(filtered > 0 && filtered < all, `Price and stock filters narrow results (${all} -> ${filtered})`);
    await page.goto(BASE + '/products?q=vase', { waitUntil: 'domcontentloaded' });
    const chipSum = (await page.$$eval('.chip-n', (els) => els.map((e) => Number(e.textContent)))).reduce((a, b) => a + b, 0);
    const total = Number((await page.textContent('.listing-head')).match(/(\d+)\s+product/)?.[1]);
    assert(chipSum === total, `Category counts follow the search (${chipSum} = ${total})`);
    assert(!!(await page.$('meta[name=robots][content*=noindex]')), 'Search result pages are noindex');
    await page.close();
  }

  // ---------- SEO ----------
  log('\n# Sitemap and link previews');
  {
    const page = await desktop.newPage();
    const robots = await (await page.request.get(BASE + '/robots.txt')).text();
    assert(/Disallow: \/admin/.test(robots) && /Sitemap: .*\/sitemap\.xml/.test(robots), 'robots.txt blocks /admin and names the sitemap');
    const index = await (await page.request.get(BASE + '/sitemap.xml')).text();
    assert(index.includes('sitemap-products-1.xml'), 'Sitemap index lists product sitemaps');
    const prod = await (await page.request.get(BASE + '/sitemap-products-1.xml')).text();
    const n = (prod.match(/<loc>[^<]*\/p\//g) || []).length;
    assert(n > 150, `Product sitemap lists ${n} products`);
    await page.goto(BASE + '/p/crackle-tall-vase');
    const og = await page.getAttribute('meta[property="og:image"]', 'content');
    assert(og && !og.endsWith('.svg') && og.startsWith('http'), `og:image is an absolute raster image (${og})`);
    await page.goto(BASE + '/products?category=lighting&page=2');
    const canon = await page.getAttribute('link[rel=canonical]', 'href');
    assert(canon.includes('category=lighting') && canon.includes('page=2'), `Canonical keeps category and page (${canon})`);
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
  await a.fill('input[name=token]', 'not-the-token');
  await a.fill('input[name=email]', ADMIN.email);
  await a.fill('input[name=password]', ADMIN.password);
  await Promise.all([a.waitForNavigation(), a.click('button[type=submit]')]);
  assert((await a.textContent('.alert-err')).includes('setup token is not correct'), 'Wrong setup token is refused');
  await shot(a, 'desktop', '10b-admin-setup-wrong-token', { full: false });
  await a.fill('input[name=token]', SETUP_TOKEN);
  await a.fill('input[name=email]', ADMIN.email);
  await a.fill('input[name=password]', ADMIN.password);
  await Promise.all([a.waitForNavigation(), a.click('button[type=submit]')]);
  assert(a.url().includes('/admin/settings'), 'Setup logs in and opens settings');

  // Contact taps are counted (mobile context has a normal browser user agent; headless ones are ignored as bots).
  const enqTotal = async () => { await a.goto(BASE + '/admin', { waitUntil: 'networkidle' }); return Number(await a.textContent('.enq-total strong')); };
  const t0 = await enqTotal();
  {
    const v = await mobile.newPage();
    await v.goto(BASE + '/p/crackle-tall-vase', { waitUntil: 'networkidle' });
    // Stop the browser from following wa.me / mailto, the page's own click handler still runs.
    await v.evaluate(() => window.addEventListener('click', (e) => e.target.closest('a[data-track]') && e.preventDefault()));
    await v.click('.ask-buttons a[data-track="whatsapp"]');
    await v.waitForTimeout(800);
    await v.click('.ask-buttons a[data-track="whatsapp"]');
    await v.click('.ask-buttons a[data-track="email"]');
    await v.waitForTimeout(1200);
    await v.close();
  }
  const t1 = await enqTotal();
  assert(t1 === t0 + 2, `Taps are counted, a quick repeat is not (${t0} -> ${t1})`);
  await shot(a, 'desktop', '12-admin-dashboard');
  await a.hover('.chart-col:last-child');
  await shot(a, 'desktop', '12b-admin-dashboard-chart-tooltip', { full: false });

  // Bulk edit: hide two products, check, then show them again.
  await a.goto(BASE + '/admin/products?q=lamp&status=published', { waitUntil: 'networkidle' });
  const picked = await a.$$eval('[data-bulk-item]', (els) => els.slice(0, 2).map((e) => e.value));
  for (const id of picked) await a.check(`[data-bulk-item][value="${id}"]`);
  await a.selectOption('[data-bulk-action]', 'unpublish');
  await shot(a, 'desktop', '13c-admin-products-bulk-selected', { full: false });
  await Promise.all([a.waitForNavigation(), a.click('form[data-bulk] button[type=submit]')]);
  assert((await a.textContent('.alert-ok')).includes('2'), 'Bulk edit reports 2 products changed');
  const hidden = await Promise.all(picked.map(async (id) => (await a.request.get(`${BASE}/admin/products/${id}`)).text()));
  assert(hidden.every((h) => /name="published" value="1"(?![^>]*checked)/.test(h)), 'Both products are now hidden');
  await a.goto(BASE + '/admin/products?status=draft', { waitUntil: 'networkidle' });
  for (const id of picked) await a.check(`[data-bulk-item][value="${id}"]`);
  await a.selectOption('[data-bulk-action]', 'publish');
  await Promise.all([a.waitForNavigation(), a.click('form[data-bulk] button[type=submit]')]);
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
  await a.fill('input[name=price]', '729.00');
  await a.fill('input[name=sku]', 'LIG-NEW1');
  await a.selectOption('select[name=category_id]', { label: 'Lighting' });
  await a.check('input[name=featured]');
  await a.check('[data-variants-toggle]');
  await a.fill('[data-opt1-name]', 'Shade size');
  await a.click('details.generate summary');
  await a.fill('[data-gen1]', '45 cm, 60 cm');
  await a.click('[data-generate]');
  const vrows = a.locator('[data-variant-body] tr');
  assert((await vrows.count()) === 2, 'Generator adds one row per value');
  await vrows.nth(1).locator('[name=v_price]').fill('889.00');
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

  // ---------- CSV export and import ----------
  log('\n# CSV');
  {
    const res = await a.request.get(BASE + '/admin/products/export.csv');
    const csv = await res.text();
    assert(res.ok() && res.headers()['content-type'].includes('text/csv'), 'Export downloads a CSV');
    assert(csv.split('\n')[0].includes('option1_name') && csv.includes(OPTIONS_SLUG) && csv.includes('45 × 45 cm / '), 'Export includes options');
    const tpl = await a.request.get(BASE + '/admin/products/template.csv');
    assert(tpl.ok(), 'Template downloads');
    const file = path.join(tmp, 'import.csv');
    fs.writeFileSync(file, [
      'slug,title,price,category,option1_name,option2_name,variants,images',
      'crackle-tall-vase,Crackle tall vase,399.00,Ceramics,,,,ph:vase-500',
      ',Tidal glaze espresso cup,65.00,Kitchen & dining,Glaze,,"White; ; in_stock; ESP-W | Ink; 72.00; low_stock; ESP-I",ph:mug-77|ph:mug-78',
      ',Driftwood wall hook,24,Wall decor,,,,ph:basket-31',
      ',,abc,Ceramics,,,,',
    ].join('\n'));
    await a.goto(BASE + '/admin/import', { waitUntil: 'networkidle' });
    await shot(a, 'desktop', '19-admin-import');
    await a.setInputFiles('input[name=file]', file);
    await Promise.all([a.waitForNavigation(), a.click('.import-grid button[type=submit]')]);
    const counts = await a.textContent('.import-counts');
    assert(/2\s*new/.test(counts) && /1\s*update/.test(counts) && /1\s*row with problems/.test(counts), `Preview counts rows (${counts.replace(/\s+/g, ' ').trim()})`);
    await shot(a, 'desktop', '20-admin-import-preview');
    await a.click('[data-import-start]');
    await a.waitForSelector('[data-import-result]:not([hidden])', { timeout: 30000 });
    const done = await a.textContent('[data-import-result]');
    assert(/2 added, 1 updated, 1 skipped/.test(done.replace(/\s+/g, ' ')), `Import applied (${done.replace(/\s+/g, ' ').trim().slice(0, 60)})`);
    await shot(a, 'desktop', '21-admin-import-done');
    const p1 = await a.request.get(BASE + '/p/tidal-glaze-espresso-cup');
    const h1 = await p1.text();
    assert(p1.ok() && h1.includes('data-value="Ink"') && /RM\s65(?!\.)/.test(h1), 'Imported product has its options and price');
    assert((await (await a.request.get(BASE + '/p/crackle-tall-vase')).text()).match(/RM\s399(?![.\d])/), 'Imported update changed the price');
    assert((await (await a.request.get(BASE + '/products?category=wall-decor')).text()).includes('Driftwood wall hook'), 'Import created the new category');
  }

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
  assert(/From RM\s729(?![.\d])/.test(await pub.textContent('.grid')), 'Card shows the lowest option price in ringgit ("From RM 729"; whole amounts drop .00)');
  await pub.click('text=Harbour rattan pendant lamp');
  await pub.waitForLoadState('networkidle');
  assert((await pub.locator('.opt-btn').count()) === 2, 'Product page shows the two shade sizes');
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

  // ---------- Wording: the store can call its items cars, properties… ----------
  log('\n# Wording');
  await a.goto(BASE + '/admin/settings#wording', { waitUntil: 'networkidle' });
  assert((await a.inputValue('[data-wording-preset]')) === 'products', 'Settings show the "Products" wording preset');
  await a.selectOption('[data-wording-preset]', 'cars');
  assert((await a.inputValue('input[name=itemPlural]')) === 'cars' && (await a.inputValue('input[name=avail_out_of_stock]')) === 'Sold', 'Picking "Cars" fills in the words and labels');
  await a.locator('#wording').scrollIntoViewIfNeeded();
  await shot(a, 'desktop', '17c-admin-settings-wording', { full: false });
  await Promise.all([a.waitForNavigation(), a.click('.form-settings button[type=submit]')]);
  await pub.goto(BASE + '/p/crackle-tall-vase', { waitUntil: 'networkidle' });
  assert((await pub.textContent('.topnav')).includes('All cars'), 'Store menu says "All cars"');
  assert((await pub.textContent('#ask-h')) === 'Ask about this car', 'Product page says "Ask about this car"');
  assert((await pub.textContent('[data-v="stock"]')) === 'Ready stock', 'Availability uses the store label ("Ready stock")');
  await pub.goto(BASE + '/products?stock=1', { waitUntil: 'networkidle' });
  assert((await pub.textContent('.filterbar')).includes('Hide sold cars'), 'Filter reads "Hide sold cars"');
  await a.goto(BASE + '/admin/products', { waitUntil: 'networkidle' });
  assert((await a.textContent('.admin-head h1')) === 'Cars' && (await a.textContent('.side-nav')).includes('Cars'), 'Admin calls them cars too');
  // Without JavaScript a picked preset still applies.
  const noJs = await browser.newContext({ viewport: { width: 1366, height: 900 }, javaScriptEnabled: false });
  await noJs.addCookies(await desktop.cookies());
  const nj = await noJs.newPage();
  await nj.goto(BASE + '/admin/settings', { waitUntil: 'load' });
  await nj.selectOption('[data-wording-preset]', 'properties');
  await Promise.all([nj.waitForNavigation(), nj.click('.form-settings button[type=submit]')]);
  await pub.goto(BASE + '/', { waitUntil: 'networkidle' });
  assert((await pub.textContent('.topnav')).includes('All properties'), 'Preset applies without JavaScript ("All properties")');
  await noJs.close();
  // Back to products for the rest of the run.
  await a.goto(BASE + '/admin/settings', { waitUntil: 'networkidle' });
  await a.selectOption('[data-wording-preset]', 'products');
  await Promise.all([a.waitForNavigation(), a.click('.form-settings button[type=submit]')]);
  await pub.goto(BASE + '/', { waitUntil: 'networkidle' });
  assert((await pub.textContent('.topnav')).includes('All products'), 'Switching back restores "All products"');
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
    ['19-admin-import', '/admin/import'],
    ['17-admin-settings', '/admin/settings'],
    ['18-admin-account', '/admin/account'],
  ]) {
    await m.goto(BASE + url, { waitUntil: 'networkidle' });
    await shot(m, 'mobile', name);
  }
  for (const [name, url] of [['01c-home-after-rebrand', '/'], ['05d-product-after-rebrand', '/p/crackle-tall-vase'], ['05g-options-after-rebrand', `/p/${OPTIONS_SLUG}`]]) {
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
