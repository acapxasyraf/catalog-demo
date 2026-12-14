// Generates seed.sql with demo store settings, categories and ~180 products.
// Usage: node scripts/seed.mjs > seed.sql
let h = 20240611;
const R = () => ((h = (Math.imul(h ^ (h >>> 15), 2246822507) + 0x9e3779b9) >>> 0) / 4294967296);
const pick = (a) => a[Math.floor(R() * a.length)];
const q = (s) => (s === null ? 'NULL' : `'${String(s).replace(/'/g, "''")}'`);

const settings = {
  storeName: 'Teak & Tide',
  tagline: 'Handmade homeware from small workshops',
  heroTitle: 'Homeware made slowly, by hand',
  heroText: 'Ceramics, lighting, baskets and textiles from twelve small workshops. Find something you like and message us. We usually reply within a few hours.',
  about:
    'Teak & Tide started in 2018 as a weekend market stall selling bowls from two potters we had met on a trip up the coast. Today we work with twelve small workshops: potters, weavers, a lamp maker and a candle studio.\n\nEverything in the catalog is made in small batches, so colours and sizes vary a little from piece to piece. If you want to see more photos, check a measurement or ask about a bigger order, message us directly. We are happy to send a video of the exact piece you will receive.\n\nWe ship across Malaysia and offer pickup from our studio by appointment.',
  ownerName: 'Nadia Rahman',
  ownerRole: 'Founder',
  since: '2018',
  address: 'Unit 4, Harbour Lane Studios, Portside',
  hours: 'Mon–Fri 10:00–18:00\nSat 10:00–14:00\nSun closed',
  mapUrl: 'https://maps.google.com/?q=Harbour+Lane+Studios',
  // Local Malaysian format on purpose: the store adds +60 for links. 03-0… is not a real subscriber number.
  phone: '03-0000 4178',
  whatsapp: '03-0000 4178',
  email: 'hello@teakandtide.example',
  contactMethods: { whatsapp: true, call: true, sms: true, email: true },
  messageTemplate: "Hi {store}, I'm interested in {product} ({price}). Is it available? {link}",
  socials: { instagram: 'https://instagram.com/', facebook: '', tiktok: '', website: '' },
  themeColor: '#2E6A57',
  currency: 'MYR',
  locale: 'en-MY',
  countryCode: '60',
  logoKey: '',
  icon192Key: '',
  icon512Key: '',
  // The "Products" wording preset (a new store starts with the general "listings").
  itemSingular: 'product',
  itemPlural: 'products',
  availabilityLabels: { in_stock: 'In stock', low_stock: 'Only a few left', out_of_stock: 'Out of stock', preorder: 'Available to order' },
};

const cats = [
  { name: 'Ceramics', slug: 'ceramics', nouns: [['bud vase', 'vase'], ['bottle vase', 'vase'], ['tall vase', 'vase'], ['serving bowl', 'bowl'], ['fruit bowl', 'bowl'], ['planter', 'bowl'], ['jug', 'vase']], price: [69, 559], mats: ['Stoneware', 'Porcelain', 'Terracotta', 'Earthenware'] },
  { name: 'Lighting', slug: 'lighting', nouns: [['table lamp', 'lamp'], ['floor lamp', 'lamp'], ['bedside lamp', 'lamp'], ['desk lamp', 'lamp']], price: [259, 1290], mats: ['Linen and oak', 'Rattan and brass', 'Paper and ash', 'Cotton and walnut'] },
  { name: 'Baskets & storage', slug: 'baskets-storage', nouns: [['storage basket', 'basket'], ['laundry basket', 'basket'], ['market basket', 'basket'], ['plant basket', 'basket']], price: [89, 389], mats: ['Seagrass', 'Rattan', 'Pandan leaf', 'Water hyacinth'] },
  { name: 'Textiles', slug: 'textiles', nouns: [['cushion cover', 'cushion'], ['floor cushion', 'cushion'], ['throw', 'cushion'], ['table runner', 'cushion']], price: [99, 639], mats: ['Washed linen', 'Handwoven cotton', 'Wool blend', 'Batik cotton'] },
  { name: 'Kitchen & dining', slug: 'kitchen-dining', nouns: [['dinner plate', 'plate'], ['side plate', 'plate'], ['coffee mug', 'mug'], ['tea cup', 'mug'], ['noodle bowl', 'bowl'], ['cereal bowl', 'bowl']], price: [45, 259], mats: ['Stoneware', 'Porcelain', 'Speckled clay'] },
  { name: 'Candles & scent', slug: 'candles-scent', nouns: [['pillar candle', 'candle'], ['jar candle', 'candle'], ['taper candle set', 'candle'], ['travel candle', 'candle']], price: [55, 229], mats: ['Soy wax', 'Beeswax', 'Coconut wax'] },
];
const adjectives = ['Speckled', 'Ridged', 'Ash-glazed', 'Matte', 'Celadon', 'Crackle', 'Hand-thrown', 'Sandstone', 'Pebble', 'Tidewater', 'Moss', 'Salt', 'Dune', 'Harbour', 'Amber', 'Inkwell', 'Rainy', 'Copper', 'Chalk', 'Kelp', 'Driftwood', 'Juniper', 'Fig', 'Clay', 'Indigo', 'Saffron'];
// Who makes what: each category draws from workshops that plausibly make it.
const workshops = {
  ceramics: ['Batu Clay Studio', 'North Pier Pottery', 'Little Kiln'],
  lighting: ['Oakhand Lamps', 'Lantern Row Works'],
  'baskets-storage': ['Sungai Weavers', 'Loom & Lime'],
  textiles: ['Loom & Lime', 'Sungai Weavers'],
  'kitchen-dining': ['Little Kiln', 'Batu Clay Studio', 'North Pier Pottery'],
  'candles-scent': ['Fernhouse Candles'],
};
const care = { vase: 'Hand wash. Watertight.', bowl: 'Dishwasher safe. Microwave safe.', plate: 'Dishwasher safe. Microwave safe.', mug: 'Dishwasher safe.', lamp: 'Wipe with a dry cloth. Uses an E27 bulb (not included).', basket: 'Keep dry. Brush off dust.', cushion: 'Machine wash cold. Line dry.', candle: 'Trim wick to 5 mm before each burn.' };

const out = [];
out.push("DELETE FROM enquiries; DELETE FROM product_variants; DELETE FROM product_images; DELETE FROM products; DELETE FROM categories; DELETE FROM settings WHERE key = 'store';");
out.push(`INSERT INTO settings (key, value) VALUES ('store', ${q(JSON.stringify(settings))});`);
cats.forEach((c, i) => out.push(`INSERT INTO categories (id, name, slug, sort) VALUES (${i + 1}, ${q(c.name)}, ${q(c.slug)}, ${i + 1});`));

const used = new Set();
const products = [];
let id = 0;
const TARGET = 184;
while (id < TARGET) {
  const ci = Math.floor(R() * cats.length);
  const c = cats[ci];
  const [noun, kind] = pick(c.nouns);
  const adj = pick(adjectives);
  const title = `${adj} ${noun}`.replace(/^./, (m) => m.toUpperCase());
  if (used.has(title)) continue;
  used.add(title);
  id++;
  const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const mat = pick(c.mats);
  const ws = pick(workshops[c.slug]);
  const priceWhole = Math.round(c.price[0] + R() * (c.price[1] - c.price[0]));
  const price = id % 29 === 0 ? null : priceWhole * 100 + (R() < 0.5 ? 0 : 90); // RM 129.00 or RM 129.90
  const compare = price && R() < 0.12 ? Math.round(price * 1.25 / 100) * 100 : null;
  const availability = R() < 0.08 ? 'out_of_stock' : R() < 0.12 ? 'low_stock' : R() < 0.06 ? 'preorder' : 'in_stock';
  const featured = R() < 0.07 ? 1 : 0;
  const height = 8 + Math.round(R() * 40);
  const summary = `${mat} ${noun} made by ${ws}, finished by hand.`;
  const description = `Each ${noun} is made in a small batch by ${ws}, so no two are exactly alike. Expect small variations in colour and texture; that is part of the charm.\n\nThe ${adj.toLowerCase()} finish works well on its own or grouped with other pieces from the same range. Ask us for more photos or a video of the piece you will receive.`;
  const specs = [['Material', mat], ['Size', kind === 'cushion' ? `${40 + Math.round(R() * 20)} × ${40 + Math.round(R() * 20)} cm` : `${height} cm tall`], ['Made by', ws], ['Care', care[kind]]];
  const sku = `${c.slug.slice(0, 3).toUpperCase()}-${String(1000 + id)}`;
  const daysAgo = Math.floor(R() * 160);

  // Some products come in options: cushions by size and colour, mugs by glaze, candles by size.
  let opt1 = '', opt2 = '', variants = [];
  const base = price;
  if (kind === 'cushion' && noun === 'cushion cover' && base) {
    opt1 = 'Size'; opt2 = 'Colour';
    const sizes = [['45 × 45 cm', 0], ['50 × 50 cm', 2000], ['60 × 60 cm', 5000]];
    const colours = R() < 0.5 ? ['Sand', 'Ink', 'Moss'] : ['Oat', 'Rust'];
    for (const [sz, extra] of sizes) for (const col of colours) variants.push({ o1: sz, o2: col, price: base + extra, sku: `${sku}-${sz.slice(0, 2)}${col.slice(0, 2).toUpperCase()}` });
  } else if (kind === 'mug' && base) {
    opt1 = 'Glaze';
    for (const g of ['Speckled white', 'Celadon', 'Ink blue', 'Rust']) variants.push({ o1: g, o2: '', price: null, sku: `${sku}-${g.slice(0, 2).toUpperCase()}` });
  } else if (kind === 'candle' && noun !== 'taper candle set' && base) {
    opt1 = 'Size';
    [['Small, 25 hours', 0], ['Medium, 45 hours', 3000], ['Large, 70 hours', 6000]].forEach(([sz, extra]) => variants.push({ o1: sz, o2: '', price: base + extra, sku: `${sku}-${sz[0]}` }));
  }
  const RANK = { in_stock: 0, low_stock: 1, preorder: 2, out_of_stock: 3 };
  variants.forEach((v) => (v.avail = R() < 0.15 ? 'out_of_stock' : R() < 0.15 ? 'low_stock' : 'in_stock'));
  const avail = variants.length ? variants.reduce((a, v) => (RANK[v.avail] < RANK[a] ? v.avail : a), 'out_of_stock') : availability;
  const prices = variants.length ? variants.map((v) => v.price ?? base) : [price];
  const pmin = prices[0] === null ? null : Math.min(...prices);
  const pmax = prices[0] === null ? null : Math.max(...prices);
  out.push(
    `INSERT INTO products (id, slug, title, summary, description, price_cents, compare_cents, category_id, sku, availability, featured, published, specs, option1_name, option2_name, price_min_cents, price_max_cents, created_at, updated_at) VALUES (${id}, ${q(slug)}, ${q(title)}, ${q(summary)}, ${q(description)}, ${price ?? 'NULL'}, ${variants.length ? 'NULL' : (compare ?? 'NULL')}, ${ci + 1}, ${q(sku)}, ${q(avail)}, ${featured}, ${id % 37 === 0 ? 0 : 1}, ${q(JSON.stringify(specs))}, ${q(opt1)}, ${q(opt2)}, ${pmin ?? 'NULL'}, ${pmax ?? 'NULL'}, datetime('now', '-${daysAgo} days', '-${Math.floor(R() * 1440)} minutes'), datetime('now', '-${Math.floor(daysAgo / 2)} days'));`,
  );
  const n = variants.length && kind === 'mug' ? 4 : 1 + Math.floor(R() * 4);
  for (let j = 0; j < n; j++) out.push(`INSERT INTO product_images (id, product_id, key, alt, sort) VALUES (${id * 10 + j}, ${id}, ${q(`ph:${kind}-${id * 11 + j}`)}, ${q(title)}, ${j});`);
  variants.forEach((v, j) => {
    const img = kind === 'mug' ? id * 10 + j : 'NULL';
    out.push(`INSERT INTO product_variants (product_id, option1, option2, price_cents, sku, availability, image_id, sort) VALUES (${id}, ${q(v.o1)}, ${q(v.o2)}, ${v.price ?? 'NULL'}, ${q(v.sku)}, ${q(v.avail)}, ${img}, ${j});`);
  });
  products.push({ id, published: id % 37 !== 0 });
}

// About 300 contact-button taps over the last 30 days, skewed towards a few popular products.
const live = products.filter((p) => p.published);
const popular = live.filter(() => R() < 0.12);
const methods = [['whatsapp', 0.58], ['call', 0.16], ['email', 0.16], ['sms', 0.10]];
const method = () => { let x = R(); for (const [m, w] of methods) { if ((x -= w) < 0) return m; } return 'whatsapp'; };
const rows = [];
for (let d = 29; d >= 0; d--) {
  const weekday = (new Date(Date.now() - d * 864e5).getUTCDay() + 6) % 7;
  const n = Math.round((weekday >= 5 ? 14 : 8) + R() * 6 + (29 - d) * 0.15);
  for (let i = 0; i < n; i++) {
    const p = R() < 0.55 ? pick(popular) : pick(live);
    rows.push(`(${p.id}, ${q(method())}, ${q(Math.floor(R() * 2 ** 48).toString(16).padStart(12, '0'))}, datetime('now', '-${d} days', '-${Math.floor(R() * 600)} minutes'))`);
  }
}
for (let i = 0; i < rows.length; i += 100) out.push(`INSERT INTO enquiries (product_id, method, visitor, created_at) VALUES ${rows.slice(i, i + 100).join(', ')};`);
// Inbox: only today's taps are still new; a few older ones carry the notes a seller might keep.
out.push("UPDATE enquiries SET status = 'done' WHERE created_at < datetime('now', '-1 day');");
const notes = ['Called back, will visit the shop on Saturday', 'Asked for delivery to Ipoh, quoted RM 25', 'Wants it in a darker glaze, checking with the potter', 'Paid by bank transfer, collected'];
notes.forEach((n, i) => out.push(`UPDATE enquiries SET note = ${q(n)} WHERE id = (SELECT id FROM enquiries WHERE status = 'done' AND method IN ('whatsapp', 'call') ORDER BY created_at DESC LIMIT 1 OFFSET ${i * 3});`));

console.log(out.join('\n'));
