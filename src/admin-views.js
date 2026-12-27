'use strict';
const { esc, icon, logo, brand, page, badge, options, rupiah } = require('./views');
const { UNITS } = require('./shop');

const FLASH = {
  saved: 'Perubahan berhasil disimpan.', created: 'Data berhasil ditambahkan.', deleted: 'Data berhasil dihapus.',
  stock: 'Stok berhasil diperbarui.', password: 'Password diganti. Silakan masuk kembali.',
};
const csrf = (sess) => `<input type="hidden" name="_csrf" value="${sess.csrf}">`;

function layout({ s, sess, title, body, active, ok, error }) {
  const nav = [['dashboard', 'Dashboard'], ['products', 'Produk'], ['categories', 'Kategori'], ['orders', 'Pesanan'], ['settings', 'Pengaturan']];
  return page({
    s, title: `${title} | Admin`, noindex: true, script: 'admin', bodyClass: 'admin',
    body: `<header class="top"><div class="wrap"><a class="brand" href="/admin/dashboard">${logo(s)}<span class="brandname">Dapur Admin</span></a>
<nav><a class="navlink" href="/catalog" target="_blank">Lihat toko</a>
<form method="post" action="/admin/logout">${csrf(sess)}<button class="linkbtn">Keluar</button></form></nav></div>
<div class="wrap tabs">${nav.map(([k, l]) => `<a href="/admin/${k}" class="${active === k ? 'on' : ''}">${l}</a>`).join('')}</div></header>
<main class="wrap">${FLASH[ok] ? `<p class="flash ok" data-toast="ok">${FLASH[ok]}</p>` : ''}${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ''}${body}</main>`,
  });
}

const login = (s, error = '', email = '') => page({
  s, title: 'Masuk Admin', noindex: true, script: 'admin', bodyClass: 'landing',
  body: `<main class="hero"><div class="heroarch"><div class="inner">${logo(s)}<h1 class="loginh">Masuk Admin</h1><p>${brand(s.store_name)}</p>
${error ? `<p class="flash bad" role="alert">${esc(error)}</p>` : ''}
<form method="post" action="/admin/login" class="loginform">
<label class="field"><span>Email</span><input type="email" name="email" value="${esc(email)}" autocomplete="username" required></label>
<label class="field"><span>Password</span><input type="password" name="password" autocomplete="current-password" required></label>
<button class="btn gold big block">Masuk</button></form></div></div></main>`,
});

function dashboard(ctx, st, low) {
  const tiles = [['Total produk', st.total], ['Ready Stock', st.ready], ['Preorder', st.preorder], ['Habis', st.habis], ['Total stok', st.stock]];
  if (ctx.s.record_orders === '1') tiles.push(['Pesanan tercatat', st.orders]);
  return layout({ ...ctx, title: 'Dashboard', active: 'dashboard',
    body: `<div class="pagehead"><h1>Dashboard</h1><p>Masuk sebagai ${esc(ctx.sess.email)}</p></div>
<div class="tiles">${tiles.map(([l, v]) => `<div class="tile"><b>${Number(v).toLocaleString('id-ID')}</b><span>${l}</span></div>`).join('')}</div>
<p><a class="btn solid" href="/admin/products/new">Tambah Produk</a></p>
<h2>Stok perlu diperhatikan</h2>${low.length ? `<ul class="rows">${low.map((p) => `<li><a href="/admin/products/${p.id}/edit">${esc(p.name)}</a><span>${badge(p)} Stok ${p.stock}</span></li>`).join('')}</ul>` : '<p class="muted">Semua stok aman.</p>'}` });
}

function products(ctx, list, q) {
  return layout({ ...ctx, title: 'Produk', active: 'products',
    body: `<div class="pagehead row"><h1>Manajemen Produk</h1><a class="btn solid" href="/admin/products/new">Tambah Produk</a></div>
<form class="filters" method="get"><label class="search">${icon('search')}<input type="search" name="q" value="${esc(q)}" placeholder="Cari nama produk"></label><button class="btn line">Cari</button></form>
${list.length ? `<ul class="plist">${list.map((p) => `<li>
<img src="${p.thumb_id || p.image_id ? '/media/' + (p.thumb_id || p.image_id) : '/static/img/placeholder.svg'}" alt="" width="64" height="76" loading="lazy">
<div class="grow"><b>${esc(p.name)}</b><span>${p.priceLabel} · ${esc(p.weightLabel)} · ${esc(p.category || 'Tanpa kategori')}</span>${badge(p)}</div>
<form class="stockform" method="post" action="/admin/products/${p.id}/stock">${csrf(ctx.sess)}<label>Stok <input type="number" name="stock" min="0" max="1000000" value="${p.stock}" required></label><button class="btn line">Simpan</button></form>
<div class="actions"><a class="btn line" href="/admin/products/${p.id}/edit">Edit</a>
<form method="post" action="/admin/products/${p.id}/delete" data-confirm="Hapus produk “${esc(p.name)}”? Tindakan ini tidak bisa dibatalkan.">${csrf(ctx.sess)}<button class="btn danger">Hapus</button></form></div></li>`).join('')}</ul>`
    : `<div class="empty">${icon('star')}<h2>${q ? 'Produk tidak ditemukan' : 'Belum ada produk'}</h2><p>Tekan “Tambah Produk” untuk mengisi katalog.</p></div>`}` });
}

function productForm(ctx, p, categories, errors = []) {
  const v = (k, d = '') => esc(p[k] ?? d);
  const isNew = !p.id;
  return layout({ ...ctx, title: isNew ? 'Tambah Produk' : 'Edit Produk', active: 'products', error: errors.join(' '),
    body: `<p class="back"><a href="/admin/products">&larr; Daftar produk</a></p><div class="pagehead"><h1>${isNew ? 'Tambah Produk' : 'Edit Produk'}</h1></div>
<form class="sheet" method="post" action="${isNew ? '/admin/products/new' : `/admin/products/${p.id}/edit`}" enctype="multipart/form-data" data-images>
${csrf(ctx.sess)}
<div class="field"><span>Foto produk (JPG, PNG, atau WebP)</span>
<img class="preview arched" src="${p.image_id ? '/media/' + p.image_id : '/static/img/placeholder.svg'}" alt="Pratinjau foto" width="160" height="192">
<input type="file" name="image" accept="image/jpeg,image/png,image/webp">
${p.image_id ? '<label class="check"><input type="checkbox" name="remove_image" value="1"> Hapus foto ini</label>' : ''}</div>
<label class="field"><span>Nama produk</span><input name="name" value="${v('name')}" maxlength="120" required></label>
<label class="field"><span>Kategori</span><select name="category_id">${options([['', 'Tanpa kategori'], ...categories.map((c) => [c.id, c.name])], p.category_id ?? '')}</select></label>
<div class="two">
<label class="field"><span>Harga jual (Rp)</span><input name="price" type="number" inputmode="numeric" min="0" max="1000000000" step="1" value="${v('price')}" required></label>
<label class="field"><span>Jumlah stok</span><input name="stock" type="number" inputmode="numeric" min="0" max="1000000" step="1" value="${v('stock', 0)}" required></label>
<label class="field"><span>Berat / isi kemasan</span><input name="weight" type="number" inputmode="decimal" min="0.01" step="0.01" value="${v('weight')}" required></label>
<label class="field"><span>Satuan</span><select name="unit">${options(UNITS.map((u) => [u, u]), p.unit || 'gram')}</select></label>
<label class="field"><span>Status</span><select name="status">${options([['ready', 'READY STOCK'], ['preorder', 'PREORDER']], p.status || 'ready')}</select></label>
<label class="field"><span>Maks. preorder per pesanan</span><input name="max_preorder" type="number" min="1" max="10000" value="${v('max_preorder', 20)}" required></label>
</div>
<p class="muted small">Produk Ready Stock dengan stok 0 otomatis tampil HABIS. Produk Preorder tetap bisa dipesan.</p>
<label class="field"><span>Ketentuan preorder (mis. estimasi 7 hari)</span><input name="preorder_note" value="${v('preorder_note')}" maxlength="300"></label>
<label class="field"><span>Deskripsi produk</span><textarea name="description" rows="4" maxlength="3000">${v('description')}</textarea></label>
<label class="field"><span>Komposisi produk</span><textarea name="composition" rows="2" maxlength="1000">${v('composition')}</textarea></label>
<label class="field"><span>Informasi tambahan</span><textarea name="extra_info" rows="3" maxlength="2000">${v('extra_info')}</textarea></label>
<button class="btn gold big">Simpan Produk</button></form>` });
}

function categories(ctx, list, error) {
  return layout({ ...ctx, title: 'Kategori', active: 'categories', error,
    body: `<div class="pagehead"><h1>Kategori</h1><p>Gunakan tombol panah untuk mengatur urutan.</p></div>
<form class="filters" method="post" action="/admin/categories">${csrf(ctx.sess)}<input name="name" placeholder="Nama kategori baru" maxlength="60" required aria-label="Nama kategori baru"><button class="btn solid">Tambah</button></form>
${list.length ? `<ul class="plist">${list.map((c, i) => `<li>
<form class="grow inline" method="post" action="/admin/categories/${c.id}/edit">${csrf(ctx.sess)}<input name="name" value="${esc(c.name)}" maxlength="60" required aria-label="Nama kategori"><button class="btn line">Simpan</button></form>
<span class="muted">${c.total} produk</span><div class="actions">
${[['up', '↑', i === 0], ['down', '↓', i === list.length - 1]].map(([d, a, off]) => `<form method="post" action="/admin/categories/${c.id}/${d}">${csrf(ctx.sess)}<button class="btn line" ${off ? 'disabled' : ''} aria-label="${d === 'up' ? 'Naikkan' : 'Turunkan'}">${a}</button></form>`).join('')}
<form method="post" action="/admin/categories/${c.id}/delete" data-confirm="Hapus kategori “${esc(c.name)}”? Produknya tidak ikut terhapus.">${csrf(ctx.sess)}<button class="btn danger">Hapus</button></form></div></li>`).join('')}</ul>` : '<p class="muted">Belum ada kategori.</p>'}` });
}

function orders(ctx, list) {
  return layout({ ...ctx, title: 'Pesanan', active: 'orders',
    body: `<div class="pagehead"><h1>Pesanan Tercatat</h1><p>Dicatat saat customer membuka WhatsApp. Cocokkan dengan chat masuk, karena customer bisa saja belum menekan kirim. Stok diubah manual di menu Produk.</p></div>
${list.length ? list.map((o) => `<details class="order"><summary><b>#${o.id} ${esc(o.customer_name)}</b><span>${rupiah(o.total)} · ${esc(o.courier)} · ${esc(o.local_time)}</span></summary>
<pre>${esc(o.message)}</pre><form method="post" action="/admin/orders/${o.id}/delete" data-confirm="Hapus catatan pesanan #${o.id}?">${csrf(ctx.sess)}<button class="btn danger">Hapus catatan</button></form></details>`).join('') : '<p class="muted">Belum ada pesanan.</p>'}` });
}

function settings(ctx, error) {
  const s = ctx.s;
  return layout({ ...ctx, title: 'Pengaturan', active: 'settings', error,
    body: `<div class="pagehead"><h1>Pengaturan Toko</h1></div>
<form class="sheet" method="post" action="/admin/settings" enctype="multipart/form-data" data-images>${csrf(ctx.sess)}
<div class="field"><span>Logo toko</span><img class="preview" src="${s.logo_id ? '/media/' + Number(s.logo_id) : '/static/img/logo.svg'}" alt="Logo saat ini" width="96" height="96">
<input type="file" name="image" accept="image/jpeg,image/png,image/webp">${s.logo_id ? '<label class="check"><input type="checkbox" name="remove_image" value="1"> Kembalikan logo bawaan</label>' : ''}</div>
<label class="field"><span>Nama toko</span><input name="store_name" value="${esc(s.store_name)}" maxlength="100" required></label>
<label class="field"><span>Nomor WhatsApp admin</span><input name="whatsapp" value="${esc(s.whatsapp)}" inputmode="tel" required></label>
<label class="field"><span>Salam pembuka customer</span><input name="greeting" value="${esc(s.greeting)}" maxlength="160" required></label>
<label class="field"><span>Subjudul halaman utama</span><textarea name="subtitle" rows="2" maxlength="300" required>${esc(s.subtitle)}</textarea></label>
<label class="field"><span>Informasi toko (alamat, jam buka, dll.)</span><textarea name="store_info" rows="3" maxlength="1000">${esc(s.store_info)}</textarea></label>
<label class="check"><input type="checkbox" name="record_orders" value="1" ${s.record_orders === '1' ? 'checked' : ''}> Catat pesanan di dashboard</label>
<button class="btn gold big">Simpan Pengaturan</button></form>
<h2>Ganti Password</h2><form class="sheet" method="post" action="/admin/password">${csrf(ctx.sess)}
<label class="field"><span>Password lama</span><input type="password" name="current" autocomplete="current-password" required></label>
<label class="field"><span>Password baru (min. 10 karakter)</span><input type="password" name="next" autocomplete="new-password" minlength="10" required></label>
<button class="btn line">Ganti Password</button></form>` });
}

module.exports = { login, dashboard, products, productForm, categories, orders, settings };
