'use strict';
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { db, getSettings, setSetting, transaction } = require('./db');
const auth = require('./auth');
const shop = require('./shop');
const V = require('./views');
const A = require('./admin-views');

const PUBLIC = path.join(__dirname, '..', 'public');
const TYPES = { '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml', '.ttf': 'font/ttf' };
const MAX_BODY = 6 * 1024 * 1024;
const MAX_IMAGE = 4 * 1024 * 1024;

class HttpError extends Error { constructor(status, msg) { super(msg); this.status = status; } }

function send(res, status, body, type = 'text/html; charset=utf-8', headers = {}) {
  res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers });
  res.end(res.req.method === 'HEAD' ? undefined : body);
}
const json = (res, status, data) => send(res, status, JSON.stringify(data), 'application/json; charset=utf-8');
const redirect = (res, to, headers = {}) => { res.writeHead(303, { Location: to, ...headers }); res.end(); };

async function readBody(req, limit = MAX_BODY) {
  if (Number(req.headers['content-length']) > limit) throw new HttpError(413, 'Ukuran data terlalu besar (maks. foto 4 MB).');
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > limit) throw new HttpError(413, 'Ukuran data terlalu besar (maks. foto 4 MB).');
    chunks.push(c);
  }
  return Buffer.concat(chunks);
}
async function readForm(req) {
  const buf = await readBody(req);
  try {
    return await new Response(buf, { headers: { 'content-type': req.headers['content-type'] || '' } }).formData();
  } catch { throw new HttpError(400, 'Formulir tidak valid.'); }
}
async function readJson(req) {
  if (!String(req.headers['content-type']).startsWith('application/json')) throw new HttpError(415, 'Harus JSON.');
  try { return JSON.parse(await readBody(req, 50_000)) || {}; } catch (e) { throw e.status ? e : new HttpError(400, 'JSON tidak valid.'); }
}

const clientIp = (req) => (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-for']?.split(',').pop().trim()) || req.socket.remoteAddress;
const isHttps = (req) => process.env.COOKIE_SECURE === '1' || (process.env.TRUST_PROXY === '1' && req.headers['x-forwarded-proto'] === 'https');
const baseUrl = (req) => (process.env.BASE_URL || `${isHttps(req) ? 'https' : 'http'}://${String(req.headers.host || 'localhost').replace(/[^A-Za-z0-9.:\[\]-]/g, '')}`).replace(/\/$/, '');

const orderHits = new Map();
function limitOrders(ip) {
  const now = Date.now();
  const hits = (orderHits.get(ip) || []).filter((t) => now - t < 600_000);
  if (hits.length >= 20) throw new HttpError(429, 'Terlalu banyak permintaan. Coba lagi beberapa menit.');
  hits.push(now);
  orderHits.set(ip, hits);
  if (orderHits.size > 5000) orderHits.delete(orderHits.keys().next().value);
}

/* ---------- Gambar ---------- */
function sniff(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (b.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))) return 'image/png';
  if (b.toString('latin1', 0, 4) === 'RIFF' && b.toString('latin1', 8, 12) === 'WEBP') return 'image/webp';
  return null;
}
async function readImage(file) {
  if (!file || typeof file === 'string' || !file.size) return null;
  if (file.size > MAX_IMAGE) throw new HttpError(413, 'Foto maksimal 4 MB.');
  const data = Buffer.from(await file.arrayBuffer());
  const mime = sniff(data);
  if (!mime) throw new HttpError(422, 'File harus berupa foto JPG, PNG, atau WebP.');
  return { mime, data };
}
const saveImage = (img) => Number(db.prepare('INSERT INTO images (mime, data) VALUES (?, ?)').run(img.mime, img.data).lastInsertRowid);
const pruneImages = () => db.prepare(`DELETE FROM images WHERE id NOT IN (
  SELECT image_id FROM products WHERE image_id IS NOT NULL UNION SELECT thumb_id FROM products WHERE thumb_id IS NOT NULL
  UNION SELECT CAST(value AS INTEGER) FROM settings WHERE key = 'logo_id' AND value <> '')`).run();

/* ---------- Validasi produk ---------- */
function parseProduct(form) {
  const t = (k, max) => String(form.get(k) ?? '').replace(/\r\n/g, '\n').trim().slice(0, max);
  const errors = [];
  const num = (k, label, min, max, integer = true) => {
    const raw = t(k, 20), n = Number(raw);
    if (raw === '' || !Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) errors.push(`${label} tidak valid.`);
    return raw === '' ? '' : n;
  };
  const p = {
    name: shop.clean(form.get('name'), 120),
    category_id: Number(form.get('category_id')) || null,
    price: num('price', 'Harga', 0, 1e9),
    stock: num('stock', 'Stok', 0, 1e6),
    weight: num('weight', 'Berat/isi', 0.01, 1e6, false),
    unit: t('unit', 10), status: t('status', 10),
    max_preorder: num('max_preorder', 'Maks. preorder', 1, 10000),
    preorder_note: t('preorder_note', 300), description: t('description', 3000),
    composition: t('composition', 1000), extra_info: t('extra_info', 2000),
  };
  if (!p.name) errors.push('Nama produk wajib diisi.');
  if (!shop.UNITS.includes(p.unit)) errors.push('Satuan tidak valid.');
  if (!['ready', 'preorder'].includes(p.status)) errors.push('Status tidak valid.');
  if (p.category_id && !db.prepare('SELECT 1 FROM categories WHERE id = ?').get(p.category_id)) errors.push('Kategori tidak ditemukan.');
  return { p, errors };
}
const FIELDS = ['name', 'category_id', 'price', 'stock', 'weight', 'unit', 'status', 'max_preorder', 'preorder_note', 'description', 'composition', 'extra_info', 'image_id', 'thumb_id'];

async function saveProduct(res, ctx, form, existing) {
  const { p, errors } = parseProduct(form);
  let image = null, thumb = null;
  try {
    image = await readImage(form.get('image'));
    thumb = await readImage(form.get('thumb'));
  } catch (e) { errors.push(e.message); }
  if (errors.length)
    return send(res, 422, A.productForm(ctx, { ...p, id: existing?.id, image_id: existing?.image_id }, shop.listCategories(), errors));
  transaction(() => {
    p.image_id = existing?.image_id ?? null;
    p.thumb_id = existing?.thumb_id ?? null;
    if (form.get('remove_image')) p.image_id = p.thumb_id = null;
    if (image) { p.image_id = saveImage(image); p.thumb_id = thumb ? saveImage(thumb) : null; }
    const values = FIELDS.map((k) => p[k]);
    if (existing) db.prepare(`UPDATE products SET ${FIELDS.map((k) => k + ' = ?').join(', ')}, updated_at = datetime('now') WHERE id = ?`).run(...values, existing.id);
    else db.prepare(`INSERT INTO products (${FIELDS.join(', ')}) VALUES (${FIELDS.map(() => '?').join(', ')})`).run(...values);
    pruneImages();
  });
  redirect(res, `/admin/products?ok=${existing ? 'saved' : 'created'}`);
}

/* ---------- Admin ---------- */
async function admin(req, res, url) {
  const p = url.pathname.replace(/\/$/, '');
  const s = getSettings();
  const sess = auth.getSession(req);
  const post = req.method === 'POST';

  if (p === '/admin/login') {
    if (!post) return sess ? redirect(res, '/admin/dashboard') : send(res, 200, A.login(s, '', ''));
    const form = await readForm(req);
    const r = await auth.login(form.get('email'), form.get('password'), clientIp(req));
    if (r.error) return send(res, 401, A.login(s, r.error, String(form.get('email') || '')));
    return redirect(res, '/admin/dashboard', {
      'Set-Cookie': `sid=${r.token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=${r.maxAge}${isHttps(req) ? '; Secure' : ''}`,
    });
  }

  // Semua rute di bawah ini wajib login.
  if (!sess) return redirect(res, '/admin/login');
  const ctx = { s, sess, ok: url.searchParams.get('ok') };
  let form;
  if (post) {
    form = await readForm(req);
    if (form.get('_csrf') !== sess.csrf) throw new HttpError(403, 'Sesi formulir tidak valid. Muat ulang halaman.');
  }

  if (p === '/admin') return redirect(res, '/admin/dashboard');
  if (p === '/admin/logout' && post) {
    auth.logout(sess);
    return redirect(res, '/admin/login', { 'Set-Cookie': 'sid=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
  }
  if (p === '/admin/dashboard' && !post) {
    const st = db.prepare(`SELECT COUNT(*) total,
      COALESCE(SUM(status='ready' AND stock>0),0) ready, COALESCE(SUM(status='preorder'),0) preorder,
      COALESCE(SUM(status='ready' AND stock=0),0) habis, COALESCE(SUM(stock),0) stock FROM products`).get();
    st.orders = db.prepare('SELECT COUNT(*) n FROM orders').get().n;
    const low = shop.listProducts().filter((x) => x.status === 'ready' && x.stock <= 5).sort((a, b) => a.stock - b.stock);
    return send(res, 200, A.dashboard(ctx, st, low));
  }
  if (p === '/admin/products' && !post) {
    const q = shop.clean(url.searchParams.get('q'), 80);
    return send(res, 200, A.products(ctx, shop.listProducts({ q }), q));
  }
  if (p === '/admin/products/new') return post ? saveProduct(res, ctx, form) : send(res, 200, A.productForm(ctx, {}, shop.listCategories()));

  let m = /^\/admin\/products\/(\d+)\/(edit|delete|stock)$/.exec(p);
  if (m) {
    const item = shop.getProduct(m[1]);
    if (!item) throw new HttpError(404, 'Produk tidak ditemukan.');
    if (m[2] === 'edit') return post ? saveProduct(res, ctx, form, item) : send(res, 200, A.productForm(ctx, item, shop.listCategories()));
    if (!post) throw new HttpError(405, 'Metode tidak diizinkan.');
    if (m[2] === 'delete') {
      transaction(() => { db.prepare('DELETE FROM products WHERE id = ?').run(item.id); pruneImages(); });
      return redirect(res, '/admin/products?ok=deleted');
    }
    const raw = String(form.get('stock') ?? '').trim(), n = Number(raw);
    if (!raw || !Number.isInteger(n) || n < 0 || n > 1e6) throw new HttpError(422, 'Stok harus angka bulat 0 atau lebih.');
    db.prepare("UPDATE products SET stock = ?, updated_at = datetime('now') WHERE id = ?").run(n, item.id);
    return redirect(res, '/admin/products?ok=stock');
  }

  if (p === '/admin/categories') {
    if (!post) return send(res, 200, A.categories(ctx, shop.listCategories()));
    const name = shop.clean(form.get('name'), 60);
    if (!name || db.prepare('SELECT 1 FROM categories WHERE name = ?').get(name))
      return send(res, 422, A.categories(ctx, shop.listCategories(), 'Nama kategori kosong atau sudah dipakai.'));
    db.prepare('INSERT INTO categories (name, sort_order) VALUES (?, (SELECT COALESCE(MAX(sort_order),0)+1 FROM categories))').run(name);
    return redirect(res, '/admin/categories?ok=created');
  }
  m = /^\/admin\/categories\/(\d+)\/(edit|delete|up|down)$/.exec(p);
  if (m && post) {
    const id = Number(m[1]);
    if (m[2] === 'edit') {
      const name = shop.clean(form.get('name'), 60);
      if (!name || db.prepare('SELECT 1 FROM categories WHERE name = ? AND id <> ?').get(name, id))
        return send(res, 422, A.categories(ctx, shop.listCategories(), 'Nama kategori kosong atau sudah dipakai.'));
      db.prepare('UPDATE categories SET name = ? WHERE id = ?').run(name, id);
    } else if (m[2] === 'delete') {
      db.prepare('DELETE FROM categories WHERE id = ?').run(id);
      return redirect(res, '/admin/categories?ok=deleted');
    } else {
      const ids = shop.listCategories().map((c) => c.id);
      const i = ids.indexOf(id), j = i + (m[2] === 'up' ? -1 : 1);
      if (i >= 0 && j >= 0 && j < ids.length) {
        [ids[i], ids[j]] = [ids[j], ids[i]];
        transaction(() => ids.forEach((cid, k) => db.prepare('UPDATE categories SET sort_order = ? WHERE id = ?').run(k + 1, cid)));
      }
    }
    return redirect(res, '/admin/categories?ok=saved');
  }

  if (p === '/admin/orders' && !post)
    return send(res, 200, A.orders(ctx, db.prepare("SELECT *, strftime('%d/%m/%Y %H:%M', created_at, '+7 hours') || ' WIB' AS local_time FROM orders ORDER BY id DESC LIMIT 200").all()));
  m = /^\/admin\/orders\/(\d+)\/delete$/.exec(p);
  if (m && post) { db.prepare('DELETE FROM orders WHERE id = ?').run(Number(m[1])); return redirect(res, '/admin/orders?ok=deleted'); }

  if (p === '/admin/settings') {
    if (!post) return send(res, 200, A.settings(ctx));
    const name = shop.clean(form.get('store_name'), 100);
    const wa = shop.normalizePhone(form.get('whatsapp'));
    const greeting = shop.clean(form.get('greeting'), 160);
    const subtitle = shop.clean(form.get('subtitle'), 300);
    let image;
    try { image = await readImage(form.get('image')); } catch (e) { return send(res, e.status, A.settings(ctx, e.message)); }
    if (!name || !wa || !greeting || !subtitle)
      return send(res, 422, A.settings(ctx, 'Nama toko, nomor WhatsApp yang valid, salam, dan subjudul wajib diisi.'));
    transaction(() => {
      setSetting('store_name', name);
      setSetting('whatsapp', wa);
      setSetting('greeting', greeting);
      setSetting('subtitle', subtitle);
      setSetting('store_info', String(form.get('store_info') || '').trim().slice(0, 1000));
      setSetting('record_orders', form.get('record_orders') ? '1' : '0');
      if (form.get('remove_image')) setSetting('logo_id', '');
      if (image) setSetting('logo_id', saveImage(image));
      pruneImages();
    });
    return redirect(res, '/admin/settings?ok=saved');
  }
  if (p === '/admin/password' && post) {
    if (!(await auth.verifyPassword(String(form.get('current') || ''), sess.password_hash)))
      return send(res, 422, A.settings(ctx, 'Password lama salah.'));
    try { await auth.upsertAdmin(sess.email, String(form.get('next') || '')); }
    catch (e) { return send(res, 422, A.settings(ctx, e.message)); }
    return redirect(res, '/admin/login');
  }
  throw new HttpError(404, 'Halaman tidak ditemukan.');
}

/* ---------- Publik ---------- */
async function route(req, res) {
  const url = new URL(req.url, 'http://x');
  const p = url.pathname;
  const get = req.method === 'GET' || req.method === 'HEAD';

  if (!get && req.method !== 'POST') throw new HttpError(405, 'Metode tidak diizinkan.');
  if (req.method === 'POST' && req.headers.origin) {
    let host = '';
    try { host = new URL(req.headers.origin).host; } catch { /* origin "null" */ }
    if (host !== req.headers.host) throw new HttpError(403, 'Permintaan lintas situs ditolak.');
  }

  if (get && p.startsWith('/static/')) {
    const file = path.join(PUBLIC, path.normalize(p.slice(8)));
    const type = TYPES[path.extname(file)];
    if (!file.startsWith(PUBLIC + path.sep) || !type || !fs.existsSync(file)) throw new HttpError(404, 'Tidak ditemukan.');
    return send(res, 200, fs.readFileSync(file), type, { 'Cache-Control': p.includes('/fonts/') ? 'public, max-age=31536000' : 'public, max-age=600' });
  }
  let m;
  if (get && (m = /^\/media\/(\d+)$/.exec(p))) {
    const img = db.prepare('SELECT mime, data FROM images WHERE id = ?').get(Number(m[1]));
    if (!img) throw new HttpError(404, 'Tidak ditemukan.');
    // id gambar tidak pernah dipakai ulang, jadi aman di-cache lama.
    return send(res, 200, Buffer.from(img.data), img.mime, { 'Cache-Control': 'public, max-age=31536000, immutable' });
  }
  if (p === '/admin' || p.startsWith('/admin/')) return admin(req, res, url);

  if (req.method === 'POST' && p === '/api/cart') return json(res, 200, shop.resolveCart((await readJson(req)).items));
  if (req.method === 'POST' && p === '/api/order') {
    limitOrders(clientIp(req));
    const { status, ...out } = shop.createOrder(await readJson(req));
    return json(res, status, out);
  }
  if (!get) throw new HttpError(404, 'Tidak ditemukan.');

  const s = getSettings(), base = baseUrl(req);
  if (p === '/') return send(res, 200, V.landing(s, base));
  if (p === '/catalog') {
    const f = Object.fromEntries(['q', 'category', 'status', 'sort'].map((k) => [k, shop.clean(url.searchParams.get(k), 80)]));
    return send(res, 200, V.catalog(s, base, shop.listProducts(f), shop.listCategories(), f));
  }
  if ((m = /^\/product\/(\d+)$/.exec(p))) {
    const item = shop.getProduct(m[1]);
    return item ? send(res, 200, V.detail(s, base, item)) : send(res, 404, V.notFound(s, base));
  }
  if (p === '/cart') return send(res, 200, V.cartPage(s, base));
  if (p === '/checkout') return send(res, 200, V.checkout(s, base));
  if (p === '/healthz') return json(res, 200, { ok: true });
  if (p === '/robots.txt') return send(res, 200, `User-agent: *\nDisallow: /admin\nDisallow: /cart\nDisallow: /checkout\nSitemap: ${base}/sitemap.xml\n`, 'text/plain');
  if (p === '/sitemap.xml') {
    const urls = ['/', '/catalog', ...db.prepare('SELECT id FROM products').all().map((r) => `/product/${r.id}`)];
    return send(res, 200, `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.map((u) => `<url><loc>${V.esc(base + u)}</loc></url>`).join('')}</urlset>`, 'application/xml');
  }
  return send(res, 404, V.notFound(s, base));
}

function createApp() {
  return http.createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'");
    try {
      await route(req, res);
    } catch (e) {
      if (!e.status) console.error(e);
      const msg = e.status ? e.message : 'Terjadi kesalahan di server.';
      if (res.headersSent) return res.end();
      if (req.url.startsWith('/api/')) return json(res, e.status || 500, { message: msg });
      send(res, e.status || 500, `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width"><link rel="stylesheet" href="/static/css/style.css"><main class="wrap empty"><h1>${V.esc(msg)}</h1><a class="btn solid" href="/">Kembali ke halaman utama</a></main>`);
    }
  });
}
module.exports = { createApp };
