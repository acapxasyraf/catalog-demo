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
    'Teak & Tide started in 2018 as a weekend market stall selling bowls from two potters we had met on a trip up the coast. Today we work with twelve small workshops: potters, weavers, a lamp maker and a candle studio.\n\nEverything in the catalog is made in small batches, so colours and sizes vary a little from piece to piece. If you want to see more photos, check a measurement or ask about a bigger order, message us directly. We are happy to send a video of the exact piece you will receive.\n\nWe ship nationwide and offer pickup from our studio by appointment.',
  ownerName: 'Nadia Rahman',
  ownerRole: 'Founder',
  since: '2018',
  address: 'Unit 4, Harbour Lane Studios, Portside',
  hours: 'Mon–Fri 10:00–18:00\nSat 10:00–14:00\nSun closed',
  mapUrl: 'https://maps.google.com/?q=Harbour+Lane+Studios',
  phone: '+1 555 0142 778',
  whatsapp: '+1 555 0142 778',
  email: 'hello@teakandtide.example',
  contactMethods: { whatsapp: true, call: true, sms: true, email: true },
  messageTemplate: "Hi {store}, I'm interested in {product} ({price}). Is it available? {link}",
  socials: { instagram: 'https://instagram.com/', facebook: '', tiktok: '', website: '' },
  themeColor: '#2E6A57',
  currency: 'USD',
  locale: 'en-US',
  logoKey: '',
  icon192Key: '',
  icon512Key: '',
};

const cats = [
  { name: 'Ceramics', slug: 'ceramics', nouns: [['bud vase', 'vase'], ['bottle vase', 'vase'], ['tall vase', 'vase'], ['serving bowl', 'bowl'], ['fruit bowl', 'bowl'], ['planter', 'bowl'], ['jug', 'vase']], price: [18, 140], mats: ['Stoneware', 'Porcelain', 'Terracotta', 'Earthenware'] },
  { name: 'Lighting', slug: 'lighting', nouns: [['table lamp', 'lamp'], ['floor lamp', 'lamp'], ['bedside lamp', 'lamp'], ['desk lamp', 'lamp']], price: [65, 320], mats: ['Linen and oak', 'Rattan and brass', 'Paper and ash', 'Cotton and walnut'] },
  { name: 'Baskets & storage', slug: 'baskets-storage', nouns: [['storage basket', 'basket'], ['laundry basket', 'basket'], ['market basket', 'basket'], ['plant basket', 'basket']], price: [22, 95], mats: ['Seagrass', 'Rattan', 'Pandan leaf', 'Water hyacinth'] },
  { name: 'Textiles', slug: 'textiles', nouns: [['cushion cover', 'cushion'], ['floor cushion', 'cushion'], ['throw', 'cushion'], ['table runner', 'cushion']], price: [24, 160], mats: ['Washed linen', 'Handwoven cotton', 'Wool blend', 'Batik cotton'] },
  { name: 'Kitchen & dining', slug: 'kitchen-dining', nouns: [['dinner plate', 'plate'], ['side plate', 'plate'], ['coffee mug', 'mug'], ['tea cup', 'mug'], ['noodle bowl', 'bowl'], ['cereal bowl', 'bowl']], price: [12, 64], mats: ['Stoneware', 'Porcelain', 'Speckled clay'] },
  { name: 'Candles & scent', slug: 'candles-scent', nouns: [['pillar candle', 'candle'], ['jar candle', 'candle'], ['taper candle set', 'candle'], ['travel candle', 'candle']], price: [14, 58], mats: ['Soy wax', 'Beeswax', 'Coconut wax'] },
];
const adjectives = ['Speckled', 'Ridged', 'Ash-glazed', 'Matte', 'Celadon', 'Crackle', 'Hand-thrown', 'Sandstone', 'Pebble', 'Tidewater', 'Moss', 'Salt', 'Dune', 'Harbour', 'Amber', 'Inkwell', 'Rainy', 'Copper', 'Chalk', 'Kelp', 'Driftwood', 'Juniper', 'Fig', 'Clay', 'Indigo', 'Saffron'];
const workshops = ['Batu Clay Studio', 'Lantern Row Works', 'Sungai Weavers', 'North Pier Pottery', 'Little Kiln', 'Fernhouse Candles', 'Oakhand Lamps', 'Loom & Lime'];
const care = { vase: 'Hand wash. Watertight.', bowl: 'Dishwasher safe. Microwave safe.', plate: 'Dishwasher safe. Microwave safe.', mug: 'Dishwasher safe.', lamp: 'Wipe with a dry cloth. Uses an E27 bulb (not included).', basket: 'Keep dry. Brush off dust.', cushion: 'Machine wash cold. Line dry.', candle: 'Trim wick to 5 mm before each burn.' };

const out = [];
out.push('DELETE FROM product_images; DELETE FROM products; DELETE FROM categories; DELETE FROM settings;');
out.push(`INSERT INTO settings (key, value) VALUES ('store', ${q(JSON.stringify(settings))});`);
cats.forEach((c, i) => out.push(`INSERT INTO categories (id, name, slug, sort) VALUES (${i + 1}, ${q(c.name)}, ${q(c.slug)}, ${i + 1});`));

const used = new Set();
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
  const ws = pick(workshops);
  const priceDollars = Math.round(c.price[0] + R() * (c.price[1] - c.price[0]));
  const price = id % 29 === 0 ? null : priceDollars * 100 + (R() < 0.5 ? 0 : 50);
  const compare = price && R() < 0.12 ? Math.round(price * 1.25 / 100) * 100 : null;
  const availability = R() < 0.08 ? 'out_of_stock' : R() < 0.12 ? 'low_stock' : R() < 0.06 ? 'preorder' : 'in_stock';
  const featured = R() < 0.07 ? 1 : 0;
  const height = 8 + Math.round(R() * 40);
  const summary = `${mat} ${noun} made by ${ws}, finished by hand.`;
  const description = `Each ${noun} is made in a small batch by ${ws}, so no two are exactly alike. Expect small variations in colour and texture; that is part of the charm.\n\nThe ${adj.toLowerCase()} finish works well on its own or grouped with other pieces from the same range. Ask us for more photos or a video of the piece you will receive.`;
  const specs = [['Material', mat], ['Size', kind === 'cushion' ? `${40 + Math.round(R() * 20)} × ${40 + Math.round(R() * 20)} cm` : `${height} cm tall`], ['Made by', ws], ['Care', care[kind]]];
  const sku = `${c.slug.slice(0, 3).toUpperCase()}-${String(1000 + id)}`;
  const daysAgo = Math.floor(R() * 160);
  out.push(
    `INSERT INTO products (id, slug, title, summary, description, price_cents, compare_cents, category_id, sku, availability, featured, published, specs, created_at, updated_at) VALUES (${id}, ${q(slug)}, ${q(title)}, ${q(summary)}, ${q(description)}, ${price ?? 'NULL'}, ${compare ?? 'NULL'}, ${ci + 1}, ${q(sku)}, ${q(availability)}, ${featured}, ${id % 37 === 0 ? 0 : 1}, ${q(JSON.stringify(specs))}, datetime('now', '-${daysAgo} days', '-${Math.floor(R() * 1440)} minutes'), datetime('now', '-${Math.floor(daysAgo / 2)} days'));`,
  );
  const n = 1 + Math.floor(R() * 4);
  for (let j = 0; j < n; j++) out.push(`INSERT INTO product_images (product_id, key, alt, sort) VALUES (${id}, ${q(`ph:${kind}-${id * 11 + j}`)}, ${q(title)}, ${j});`);
}
console.log(out.join('\n'));
