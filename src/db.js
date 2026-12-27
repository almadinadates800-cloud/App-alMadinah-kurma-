'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { DatabaseSync } = require('node:sqlite');

const DATA_DIR = path.resolve(process.env.DATA_DIR || path.join(__dirname, '..', 'data'));
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new DatabaseSync(path.join(DATA_DIR, 'toko.db'));

db.exec(`
PRAGMA journal_mode = WAL;
PRAGMA foreign_keys = ON;
PRAGMA busy_timeout = 5000;

CREATE TABLE IF NOT EXISTS admins (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  csrf TEXT NOT NULL,
  expires_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS categories (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL UNIQUE COLLATE NOCASE,
  sort_order INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS images (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mime TEXT NOT NULL,
  data BLOB NOT NULL
);
CREATE TABLE IF NOT EXISTS products (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
  price INTEGER NOT NULL CHECK (price >= 0),
  weight REAL NOT NULL CHECK (weight > 0),
  unit TEXT NOT NULL,
  stock INTEGER NOT NULL DEFAULT 0 CHECK (stock >= 0),
  status TEXT NOT NULL CHECK (status IN ('ready','preorder')),
  max_preorder INTEGER NOT NULL DEFAULT 20 CHECK (max_preorder > 0),
  preorder_note TEXT NOT NULL DEFAULT '',
  description TEXT NOT NULL DEFAULT '',
  composition TEXT NOT NULL DEFAULT '',
  extra_info TEXT NOT NULL DEFAULT '',
  image_id INTEGER REFERENCES images(id),
  thumb_id INTEGER REFERENCES images(id),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS orders (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  customer_name TEXT NOT NULL,
  phone TEXT NOT NULL,
  courier TEXT NOT NULL,
  total INTEGER NOT NULL,
  message TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

// Database lama membatasi satuan di tabel; bangun ulang tabel tanpa batasan itu (divalidasi di aplikasi).
const oldTable = db.prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'products'").get().sql;
if (oldTable.includes('CHECK (unit IN')) {
  const seq = db.prepare("SELECT seq FROM sqlite_sequence WHERE name = 'products'").get()?.seq;
  db.exec('BEGIN IMMEDIATE');
  db.exec(oldTable.replace(/ CHECK \(unit IN \([^)]*\)\)/, '').replace(/CREATE TABLE "?products"?/, 'CREATE TABLE products_new'));
  db.exec('INSERT INTO products_new SELECT * FROM products; DROP TABLE products; ALTER TABLE products_new RENAME TO products;');
  if (seq) db.prepare("UPDATE sqlite_sequence SET seq = ? WHERE name = 'products'").run(seq);
  db.exec('COMMIT');
}

const DEFAULTS = {
  store_name: 'almadinah kurma x didalamrumah.id',
  whatsapp: '6287885186015',
  greeting: 'Assalamu’alaikum Warahmatullahi Wabarakatuh',
  subtitle: 'Temukan pilihan kurma dan produk pilihan berkualitas untuk menemani momen terbaik Anda dan keluarga.',
  store_info: '',
  logo_id: '',
  record_orders: '1',
};
const insertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
for (const [k, v] of Object.entries(DEFAULTS)) insertSetting.run(k, v);

if (!db.prepare("SELECT 1 FROM settings WHERE key = 'seeded'").get()) {
  const ins = db.prepare('INSERT OR IGNORE INTO categories (name, sort_order) VALUES (?, ?)');
  ['Kurma', 'Madu & Minuman', 'Oleh-oleh Timur Tengah'].forEach((n, i) => ins.run(n, i + 1));
  insertSetting.run('seeded', '1');
}

db.prepare("UPDATE settings SET value = ? WHERE key = 'store_name' AND value = ?")
  .run(DEFAULTS.store_name, 'Almadinah Kurma x didalamrumah.id');

const getSettings = () =>
  Object.fromEntries(db.prepare('SELECT key, value FROM settings').all().map((r) => [r.key, r.value]));
const setSetting = (k, v) =>
  db.prepare('INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(k, String(v));

function transaction(fn) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const out = fn();
    db.exec('COMMIT');
    return out;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}

module.exports = { db, getSettings, setSetting, transaction, DATA_DIR };
