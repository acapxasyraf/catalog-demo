-- Store settings: a single row keyed 'store' holding JSON.
CREATE TABLE settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE categories (
  id    INTEGER PRIMARY KEY AUTOINCREMENT,
  name  TEXT NOT NULL,
  slug  TEXT NOT NULL UNIQUE,
  sort  INTEGER NOT NULL DEFAULT 0
);

CREATE TABLE products (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  slug         TEXT NOT NULL UNIQUE,
  title        TEXT NOT NULL,
  summary      TEXT NOT NULL DEFAULT '',
  description  TEXT NOT NULL DEFAULT '',
  price_cents  INTEGER,               -- NULL = "price on request"
  compare_cents INTEGER,              -- optional "was" price
  category_id  INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  sku          TEXT NOT NULL DEFAULT '',
  availability TEXT NOT NULL DEFAULT 'in_stock', -- in_stock | low_stock | out_of_stock | preorder
  featured     INTEGER NOT NULL DEFAULT 0,
  published    INTEGER NOT NULL DEFAULT 1,
  specs        TEXT NOT NULL DEFAULT '[]',        -- JSON [[label, value], ...]
  created_at   TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX idx_products_pub_created ON products(published, created_at DESC);
CREATE INDEX idx_products_pub_cat ON products(published, category_id);
CREATE INDEX idx_products_pub_price ON products(published, price_cents);
CREATE INDEX idx_products_featured ON products(published, featured);

CREATE TABLE product_images (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  product_id  INTEGER NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  key         TEXT NOT NULL,          -- R2 object key, or "ph:<seed>" for generated placeholders
  alt         TEXT NOT NULL DEFAULT '',
  sort        INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX idx_images_product ON product_images(product_id, sort);

-- Full-text search over products (external content table kept in sync by triggers).
CREATE VIRTUAL TABLE products_fts USING fts5(
  title, summary, description, sku,
  content='products', content_rowid='id',
  tokenize='unicode61 remove_diacritics 2'
);
CREATE TRIGGER products_ai AFTER INSERT ON products BEGIN
  INSERT INTO products_fts(rowid, title, summary, description, sku)
  VALUES (new.id, new.title, new.summary, new.description, new.sku);
END;
CREATE TRIGGER products_ad AFTER DELETE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, title, summary, description, sku)
  VALUES ('delete', old.id, old.title, old.summary, old.description, old.sku);
END;
CREATE TRIGGER products_au AFTER UPDATE ON products BEGIN
  INSERT INTO products_fts(products_fts, rowid, title, summary, description, sku)
  VALUES ('delete', old.id, old.title, old.summary, old.description, old.sku);
  INSERT INTO products_fts(rowid, title, summary, description, sku)
  VALUES (new.id, new.title, new.summary, new.description, new.sku);
END;

CREATE TABLE admin_users (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  email         TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,       -- SHA-256 of the cookie token
  user_id     INTEGER NOT NULL REFERENCES admin_users(id) ON DELETE CASCADE,
  expires_at  INTEGER NOT NULL        -- unix seconds
);
