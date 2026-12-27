'use strict';
// Aturan bisnis: status produk, keranjang, validasi checkout, dan pesan WhatsApp.
const { db, getSettings, transaction } = require('./db');

const UNITS = ['gram', 'kg', 'ml', 'liter', 'pcs', 'pack', 'box', 'botol'];
const COURIERS = ['GoSend', 'GrabExpress', 'Lalamove', 'Paxel', 'NCS', 'Lion Parcel', 'JNE', 'Ambil di Toko', 'Lainnya'];
const rupiah = (n) => 'Rp ' + Math.round(n).toLocaleString('id-ID');
const weightLabel = (p) => `${Number(p.weight).toLocaleString('id-ID')} ${p.unit}`;

function decorate(p) {
  if (!p) return p;
  const badge = p.status === 'preorder' ? 'preorder' : p.stock > 0 ? 'ready' : 'habis';
  const max = badge === 'preorder' ? p.max_preorder : p.stock;
  return { ...p, badge, max, priceLabel: rupiah(p.price), weightLabel: weightLabel(p) };
}

const SELECT = `SELECT p.*, c.name AS category FROM products p LEFT JOIN categories c ON c.id = p.category_id`;
const getProduct = (id) => decorate(db.prepare(`${SELECT} WHERE p.id = ?`).get(Number(id) || 0));

function listProducts({ q = '', category = '', status = '', sort = '' } = {}) {
  const where = [], args = [];
  if (q) { where.push("p.name LIKE ? ESCAPE '\\'"); args.push('%' + q.replace(/[\\%_]/g, '\\$&') + '%'); }
  if (category) { where.push('p.category_id = ?'); args.push(Number(category) || 0); }
  if (status === 'ready') where.push("p.status = 'ready' AND p.stock > 0");
  if (status === 'preorder') where.push("p.status = 'preorder'");
  if (status === 'habis') where.push("p.status = 'ready' AND p.stock = 0");
  const order = sort === 'murah' ? 'p.price ASC, p.name' : sort === 'mahal' ? 'p.price DESC, p.name'
    : 'c.sort_order IS NULL, c.sort_order, p.created_at DESC, p.id DESC';
  return db.prepare(`${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY ${order}`)
    .all(...args).map(decorate);
}

const listCategories = () =>
  db.prepare(`SELECT c.*, (SELECT COUNT(*) FROM products p WHERE p.category_id = c.id) AS total
              FROM categories c ORDER BY c.sort_order, c.name`).all();

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f\u007f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);

function normalizePhone(v) {
  let d = String(v || '').replace(/[\s().+-]/g, '');
  if (d.startsWith('0')) d = '62' + d.slice(1);
  else if (d.startsWith('8')) d = '62' + d;
  return /^62\d{8,13}$/.test(d) ? d : null;
}

function validateCustomer(c = {}) {
  const errors = {};
  const out = {
    name: clean(c.name, 100), phone: clean(c.phone, 25), address: clean(c.address, 400),
    district: clean(c.district, 80), city: clean(c.city, 80), province: clean(c.province, 80),
    postal: clean(c.postal, 10), note: clean(c.note, 400), courier: clean(c.courier, 40),
    courierOther: clean(c.courierOther, 60),
  };
  if (out.name.length < 2) errors.name = 'Nama pemesan wajib diisi.';
  if (!normalizePhone(out.phone)) errors.phone = 'Isi nomor HP yang valid, contoh 081234567890.';
  if (out.address.length < 8) errors.address = 'Alamat lengkap wajib diisi (jalan, nomor, RT/RW).';
  if (!out.district) errors.district = 'Kecamatan wajib diisi.';
  if (!out.city) errors.city = 'Kota/Kabupaten wajib diisi.';
  if (!out.province) errors.province = 'Provinsi wajib diisi.';
  if (out.postal && !/^\d{5}$/.test(out.postal)) errors.postal = 'Kode pos harus 5 angka.';
  if (!COURIERS.includes(out.courier)) errors.courier = 'Pilih kurir.';
  if (out.courier === 'Lainnya' && !out.courierOther) errors.courierOther = 'Tuliskan nama kurir.';
  return { customer: out, errors };
}

// Harga & stok SELALU diambil dari database, tidak pernah dari browser.
function resolveCart(items) {
  if (!Array.isArray(items) || items.length > 100) return { lines: [], problems: ['Keranjang tidak valid.'], total: 0, count: 0 };
  const wanted = new Map();
  for (const it of items) {
    const id = Number(it?.id), qty = Number(it?.qty);
    if (Number.isInteger(id) && Number.isInteger(qty) && qty > 0) wanted.set(id, (wanted.get(id) || 0) + qty);
  }
  const lines = [], problems = [];
  for (const [id, qty] of wanted) {
    const p = getProduct(id);
    if (!p) { problems.push('Ada produk yang sudah tidak tersedia dan dikeluarkan dari keranjang.'); continue; }
    if (p.badge === 'habis') { problems.push(`${p.name} sudah habis dan dikeluarkan dari keranjang.`); continue; }
    const q = Math.min(qty, p.max);
    if (q < qty) problems.push(`Jumlah ${p.name} disesuaikan menjadi ${q} (${p.badge === 'ready' ? 'sisa stok' : 'batas preorder'}).`);
    lines.push({
      id, name: p.name, qty: q, max: p.max, price: p.price, priceLabel: p.priceLabel, weight: p.weightLabel,
      badge: p.badge, preorderNote: p.preorder_note, thumb: p.thumb_id || p.image_id,
      subtotal: p.price * q, subtotalLabel: rupiah(p.price * q),
    });
  }
  const total = lines.reduce((s, l) => s + l.subtotal, 0);
  return { lines, problems, total, totalLabel: rupiah(total), count: lines.reduce((s, l) => s + l.qty, 0) };
}

function buildMessage(cart, c, storeName) {
  const items = cart.lines.map((l) => [
    `*${l.name}*${l.badge === 'preorder' ? ' (PREORDER)' : ''}`,
    `Jumlah: ${l.qty}`, `Kemasan: ${l.weight}`, `Harga: ${l.priceLabel}`, `Subtotal: ${l.subtotalLabel}`,
  ].join('\n')).join('\n\n');
  return [
    "Assalamu'alaikum Warahmatullahi Wabarakatuh.", '',
    `Halo Admin ${storeName}.`, '',
    'Saya ingin melakukan pemesanan produk dengan rincian sebagai berikut:', '',
    '*DETAIL PESANAN*', '', items, '',
    `*TOTAL BELANJA: ${cart.totalLabel}*`, '',
    '*DATA PEMESAN*', '',
    `Nama: ${c.name}`, `No. HP: ${c.phone}`, '',
    'Alamat:', c.address, `Kecamatan ${c.district}`, c.city, c.province, ...(c.postal ? [`Kode Pos ${c.postal}`] : []), '',
    `Pilihan Kurir: ${c.courier === 'Lainnya' ? c.courierOther : c.courier}`, '',
    `Catatan: ${c.note || '-'}`, '',
    'Mohon informasi selanjutnya mengenai konfirmasi pesanan dan ongkos kirim.', '',
    'Terima kasih.', '',
    "Wassalamu'alaikum Warahmatullahi Wabarakatuh.", '',
    storeName,
  ].join('\n');
}

const waLink = (number, text) => `https://wa.me/${number}?text=${encodeURIComponent(text)}`;

const askMessage = (storeName) =>
  `Assalamu'alaikum Warahmatullahi Wabarakatuh.\n\nHalo Admin ${storeName}.\n\nSaya ingin bertanya mengenai produk yang tersedia.\n\nMohon informasinya.\n\nTerima kasih.`;

function createOrder({ items, customer, expectedTotal }) {
  const { customer: c, errors } = validateCustomer(customer);
  const cart = resolveCart(items);
  if (Object.keys(errors).length) return { status: 422, errors, cart };
  if (!cart.lines.length) return { status: 409, cart, message: 'Keranjang kosong atau produk sudah tidak tersedia.' };
  if (cart.problems.length || cart.total !== Number(expectedTotal))
    return { status: 409, cart, message: 'Harga atau stok baru saja berubah. Periksa ringkasan, lalu kirim lagi.' };
  const s = getSettings();
  const text = buildMessage(cart, c, s.store_name);
  if (s.record_orders === '1') {
    transaction(() => db.prepare('INSERT INTO orders (customer_name, phone, courier, total, message) VALUES (?, ?, ?, ?, ?)')
      .run(c.name, c.phone, c.courier === 'Lainnya' ? c.courierOther : c.courier, cart.total, text));
  }
  return { status: 200, url: waLink(s.whatsapp, text), text };
}

module.exports = {
  COURIERS, UNITS, rupiah, clean, normalizePhone, getProduct, listProducts, listCategories,
  validateCustomer, resolveCart, buildMessage, waLink, askMessage, createOrder,
};
