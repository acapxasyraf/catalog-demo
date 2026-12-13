-- Product options (up to two, e.g. Size and Colour) and their variants.
ALTER TABLE products ADD COLUMN option1_name TEXT NOT NULL DEFAULT '';
ALTER TABLE products ADD COLUMN option2_name TEXT NOT NULL DEFAULT '';
-- Effective price range across variants (equal to price_cents when there are none).
-- Listing, sorting and price filters use these, so cards can show "From $X".
ALTER TABLE products ADD COLUMN price_min_cents INTEGER;
ALTER TABLE products ADD COLUMN price_max_cents INTEGER;
UPDATE products SET price_min_cents = price_cents, price_max_cents = price_cents;
CREATE INDEX idx_products_pub_price_min ON products(published, price_min_cents);
DROP INDEX idx_products_pub_price;

-- Where an imported photo came from, so re-running a CSV import doesn't download it again.
ALTER TABLE product_images ADD COLUMN source_url TEXT NOT NULL DEFAULT '';

CREATE TABLE product_variants (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id    INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  option1       TEXT NOT NULL DEFAULT '',
  option2       TEXT NOT NULL DEFAULT '',
  price_cents   INTEGER,              -- NULL = same as the product's base price
  compare_cents INTEGER,
  sku           TEXT NOT NULL DEFAULT '',
  availability  TEXT NOT NULL DEFAULT 'in_stock',
  image_id      INTEGER REFERENCES product_images(id) ON DELETE SET NULL,
  sort          INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_variants_product ON product_variants(product_id, sort);

-- Taps on contact buttons. "visitor" is a salted hash that changes daily, never the IP itself.
CREATE TABLE enquiries (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER REFERENCES products(id) ON DELETE SET NULL,
  variant_id  INTEGER,
  method      TEXT NOT NULL,           -- whatsapp | call | sms | email
  visitor     TEXT NOT NULL,
  created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_enquiries_created ON enquiries(created_at);
CREATE INDEX idx_enquiries_product ON enquiries(product_id, created_at);
CREATE INDEX idx_enquiries_dedupe ON enquiries(visitor, product_id, method, created_at);

-- Rebuild search: stemming (vase/vases), and category + variant values are searchable.
-- A standalone FTS table kept in sync by triggers, so category renames and variant edits reindex.
DROP TRIGGER products_ai;
DROP TRIGGER products_ad;
DROP TRIGGER products_au;
DROP TABLE products_fts;
CREATE VIRTUAL TABLE products_fts USING fts5(
  title, summary, description, sku, category, extra,
  tokenize = 'porter unicode61 remove_diacritics 2'
);

CREATE TRIGGER products_fts_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
  SELECT p.id, p.title, p.summary, p.description, p.sku, COALESCE(c.name, ''),
    COALESCE((SELECT group_concat(v.option1 || ' ' || v.option2 || ' ' || v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id), '')
  FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = NEW.id;
END;
CREATE TRIGGER products_fts_au AFTER UPDATE ON products BEGIN
  DELETE FROM products_fts WHERE rowid = OLD.id;
  INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
  SELECT p.id, p.title, p.summary, p.description, p.sku, COALESCE(c.name, ''),
    COALESCE((SELECT group_concat(v.option1 || ' ' || v.option2 || ' ' || v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id), '')
  FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = NEW.id;
END;
CREATE TRIGGER products_fts_ad AFTER DELETE ON products BEGIN
  DELETE FROM products_fts WHERE rowid = OLD.id;
END;

CREATE TRIGGER variants_fts_ai AFTER INSERT ON product_variants BEGIN
  DELETE FROM products_fts WHERE rowid = NEW.product_id;
  INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
  SELECT p.id, p.title, p.summary, p.description, p.sku, COALESCE(c.name, ''),
    COALESCE((SELECT group_concat(v.option1 || ' ' || v.option2 || ' ' || v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id), '')
  FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = NEW.product_id;
END;
CREATE TRIGGER variants_fts_au AFTER UPDATE ON product_variants BEGIN
  DELETE FROM products_fts WHERE rowid = NEW.product_id;
  INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
  SELECT p.id, p.title, p.summary, p.description, p.sku, COALESCE(c.name, ''),
    COALESCE((SELECT group_concat(v.option1 || ' ' || v.option2 || ' ' || v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id), '')
  FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = NEW.product_id;
END;
CREATE TRIGGER variants_fts_ad AFTER DELETE ON product_variants BEGIN
  DELETE FROM products_fts WHERE rowid = OLD.product_id;
  INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
  SELECT p.id, p.title, p.summary, p.description, p.sku, COALESCE(c.name, ''),
    COALESCE((SELECT group_concat(v.option1 || ' ' || v.option2 || ' ' || v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id), '')
  FROM products p LEFT JOIN categories c ON c.id = p.category_id WHERE p.id = OLD.product_id;
END;

CREATE TRIGGER categories_fts_au AFTER UPDATE OF name ON categories BEGIN
  DELETE FROM products_fts WHERE rowid IN (SELECT id FROM products WHERE category_id = NEW.id);
  INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
  SELECT p.id, p.title, p.summary, p.description, p.sku, NEW.name,
    COALESCE((SELECT group_concat(v.option1 || ' ' || v.option2 || ' ' || v.sku, ' ') FROM product_variants v WHERE v.product_id = p.id), '')
  FROM products p WHERE p.category_id = NEW.id;
END;

-- Index existing products.
INSERT INTO products_fts(rowid, title, summary, description, sku, category, extra)
SELECT p.id, p.title, p.summary, p.description, p.sku, COALESCE(c.name, ''), ''
FROM products p LEFT JOIN categories c ON c.id = p.category_id;
