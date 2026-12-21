import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ImagePlus,
  Minus,
  Pencil,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { CATEGORY_IMAGES, INITIAL_PRODUCTS } from '../../data/catalog';
import { compressImageToDataUrl, formatRupiah } from '../../lib/format';
import {
  clearProductCustomPhoto,
  removeProduct,
  saveProduct,
  seedInitialCatalog,
  updateProductVariantsStock,
  uploadProductPhoto,
} from '../../services/db';
import {
  PRODUCT_CATEGORIES,
  type Product,
  type ProductCategory,
  type ProductVariant,
} from '../../types';
import { ProductPhoto } from '../ProductPhoto';

interface ProductsManagerProps {
  products: Product[];
  openCreateSignal?: number;
  openEditProductId?: string | null;
  onConsumeEditProduct?: () => void;
}

export function ProductsManager({
  products,
  openCreateSignal = 0,
  openEditProductId = null,
  onConsumeEditProduct,
}: ProductsManagerProps) {
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<'Semua' | ProductCategory>('Semua');
  const [seeding, setSeeding] = useState(false);
  const [uploadingId, setUploadingId] = useState<string | null>(null);
  const [savingStockKey, setSavingStockKey] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [isCreatingNew, setIsCreatingNew] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const pendingPhotoProductId = useRef<string | null>(null);
  const lastSignalRef = useRef(0);

  const isCatalogUnsynced = products.length === 0;
  const displayProducts = isCatalogUnsynced ? INITIAL_PRODUCTS : products;

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3200);
  };

  const filtered = displayProducts
    .filter((p) => (categoryFilter === 'Semua' ? true : p.category === categoryFilter))
    .filter((p) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q);
    });

  const handleSeed = async () => {
    setSeeding(true);
    try {
      const added = await seedInitialCatalog();
      flash(
        'ok',
        added > 0
          ? `Berhasil menyinkronkan ${added} produk awal ke database.`
          : 'Seluruh 16 produk awal sudah ada di database.'
      );
    } catch {
      flash('err', 'Gagal mengisi produk awal. Pastikan Anda login sebagai admin.');
    } finally {
      setSeeding(false);
    }
  };

  const handleQuickStockChange = async (
    product: Product,
    variantId: string,
    nextStockValue: number
  ) => {
    const cleanStock = Math.max(0, Math.round(nextStockValue));
    const nextVariants = product.variants.map((v) =>
      v.id === variantId ? { ...v, stock: cleanStock } : v
    );
    setSavingStockKey(`${product.id}:${variantId}`);
    try {
      await updateProductVariantsStock(product.id, nextVariants, product);
      flash('ok', `Stok ${product.name} diperbarui.`);
    } catch {
      flash('err', 'Gagal memperbarui stok.');
    } finally {
      setSavingStockKey(null);
    }
  };

  const triggerPhotoUpload = (productId: string) => {
    pendingPhotoProductId.current = productId;
    fileInputRef.current?.click();
  };

  const handlePhotoFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    const productId = pendingPhotoProductId.current;
    e.target.value = '';
    if (!file || !productId) return;

    const fallback = displayProducts.find((p) => p.id === productId);
    setUploadingId(productId);
    try {
      const dataUrl = await compressImageToDataUrl(file, 640, 0.78);
      await uploadProductPhoto(productId, dataUrl, fallback);
      flash('ok', 'Foto produk berhasil diunggah dan diperbarui.');
    } catch (err) {
      flash(
        'err',
        err instanceof Error ? err.message : 'Gagal mengunggah foto produk.'
      );
    } finally {
      setUploadingId(null);
      pendingPhotoProductId.current = null;
    }
  };

  const handleResetPhoto = async (product: Product) => {
    let fallback = CATEGORY_IMAGES.susuKurma;
    if (product.category === 'Teh & Creamy') fallback = CATEGORY_IMAGES.adeniTea;
    if (product.category === 'Jamu & Herbal') fallback = CATEGORY_IMAGES.jamuHerbal;
    if (product.category === 'Kopi & Spesial') {
      fallback = product.name.toLowerCase().includes('xibiru') ? '' : CATEGORY_IMAGES.kopiKurma;
    }
    if (product.category === 'Air Zamzam') fallback = CATEGORY_IMAGES.airZamzam;

    try {
      await clearProductCustomPhoto(product.id, fallback);
      flash('ok', 'Foto dikembalikan ke gambar bawaan.');
    } catch {
      flash('err', 'Gagal mereset foto produk.');
    }
  };

  const handleDeleteProduct = async (product: Product) => {
    try {
      await removeProduct(product.id);
      flash('ok', `${product.name} dihapus.`);
      setEditingProduct(null);
    } catch {
      flash('err', 'Gagal menghapus produk.');
    }
  };

  const openNewModal = () => {
    setIsCreatingNew(true);
    setEditingProduct({
      id: `prod-${Date.now()}`,
      name: '',
      category: 'Susu Kurma',
      description: '',
      imageUrl: CATEGORY_IMAGES.susuKurma,
      hasCustomPhoto: false,
      photoVersion: 0,
      isActive: true,
      sortOrder: products.length + 1,
      variants: [
        { id: '250ml', label: '250 ml', price: 15000, stock: 10, costPrice: 7500 },
      ],
    });
  };

  useEffect(() => {
    if (openCreateSignal > 0 && openCreateSignal !== lastSignalRef.current) {
      lastSignalRef.current = openCreateSignal;
      openNewModal();
    }
  });

  useEffect(() => {
    if (!openEditProductId) return;
    const match = displayProducts.find((p) => p.id === openEditProductId);
    if (match) {
      setIsCreatingNew(false);
      setEditingProduct(match);
    }
    onConsumeEditProduct?.();
  }, [openEditProductId, displayProducts, onConsumeEditProduct]);

  return (
    <div className="space-y-6">
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={handlePhotoFileSelected}
      />

      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
            Produk, Foto &amp; Stok
          </h2>
          <p className="text-sm text-[#57534E] mt-1">
            Atur stok harian per ukuran kemasan, unggah foto produk, atau ubah harga jual dan HPP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {products.length < 16 && (
            <button
              type="button"
              onClick={handleSeed}
              disabled={seeding}
              className="px-4 py-2 bg-white border border-[#1F4E3D] text-[#1F4E3D] text-sm font-medium rounded-lg hover:bg-[#1F4E3D]/5 cursor-pointer"
            >
              {seeding ? 'Mengisi...' : 'Isi 16 Produk Awal'}
            </button>
          )}
          <button
            type="button"
            onClick={openNewModal}
            className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4E3D] text-white text-sm font-medium rounded-lg hover:bg-[#163A2D] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Tambah Produk &amp; Foto
          </button>
        </div>
      </div>

      {notice && (
        <div
          className={`px-4 py-2.5 rounded-lg text-sm border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
              : 'bg-rose-50 border-rose-200 text-rose-900'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Search & Category */}
      <div className="flex flex-col md:flex-row gap-3 items-stretch md:items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(['Semua', ...PRODUCT_CATEGORIES] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                categoryFilter === cat
                  ? 'bg-[#1C1917] text-white'
                  : 'bg-white border border-[#E7E5E0] text-[#57534E] hover:text-[#1C1917]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari produk..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
          />
        </div>
      </div>

      {/* Sync Info Banner for Unsynced Initial Catalog */}
      {isCatalogUnsynced && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs sm:text-sm text-amber-900 leading-relaxed">
            Menampilkan 16 produk bawaan. Anda bisa langsung klik <strong>Edit Produk</strong> atau <strong>Edit Foto</strong> pada produk mana saja, atau simpan seluruh 16 produk sekaligus ke database.
          </p>
          <button
            type="button"
            onClick={handleSeed}
            disabled={seeding}
            className="px-4 py-2 bg-[#1F4E3D] text-white text-xs font-semibold rounded-lg hover:bg-[#163A2D] whitespace-nowrap shrink-0 cursor-pointer"
          >
            {seeding ? 'Menyimpan...' : 'Simpan Semua ke Database'}
          </button>
        </div>
      )}

      {/* Product Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-12 text-center">
          <h3 className="font-display text-xl font-semibold text-[#1C1917] mb-2">
            Produk tidak ditemukan
          </h3>
          <p className="text-sm text-[#57534E]">
            Ubah kata kunci pencarian atau pilih kategori lain.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((product) => (
            <div
              key={product.id}
              className="bg-white border border-[#E7E5E0] rounded-xl p-4 sm:p-5 flex flex-col lg:flex-row gap-5"
            >
              {/* Photo & Quick Actions */}
              <div className="flex sm:flex-col gap-3 shrink-0 lg:w-44">
                <div className="w-24 h-20 sm:w-full sm:h-32 rounded-lg overflow-hidden bg-[#F1EFEA] shrink-0">
                  <ProductPhoto
                    productId={product.id}
                    productName={product.name}
                    category={product.category}
                    imageUrl={product.imageUrl}
                    hasCustomPhoto={product.hasCustomPhoto}
                    photoVersion={product.photoVersion}
                  />
                </div>
                <div className="flex flex-col gap-1.5 flex-1 justify-center">
                  <button
                    type="button"
                    disabled={uploadingId === product.id}
                    onClick={() => triggerPhotoUpload(product.id)}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-[#E7E5E0] text-[#1C1917] rounded-lg hover:bg-[#F0EDE7] cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5 text-[#1F4E3D]" />
                    {uploadingId === product.id ? 'Mengunggah...' : 'Edit Foto'}
                  </button>
                  {product.hasCustomPhoto && (
                    <button
                      type="button"
                      onClick={() => handleResetPhoto(product)}
                      className="inline-flex items-center justify-center gap-1 px-2 py-1 text-[11px] text-[#78716C] hover:text-[#1C1917] cursor-pointer"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Foto Bawaan
                    </button>
                  )}
                </div>
              </div>

              {/* Info & Variant Stock Grid */}
              <div className="flex-1 min-w-0">
                <div className="flex items-start justify-between gap-4 mb-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-[#78716C]">
                      <span>{product.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className={product.isActive ? 'text-emerald-700 font-medium' : 'text-rose-700 font-medium'}>
                        {product.isActive ? 'Aktif di Katalog' : 'Disembunyikan'}
                      </span>
                    </div>
                    <h3 className="font-display text-lg font-semibold text-[#1C1917]">
                      {product.name}
                    </h3>
                    {product.description && (
                      <p className="text-xs text-[#57534E] mt-1 line-clamp-2 max-w-2xl">
                        {product.description}
                      </p>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      setIsCreatingNew(false);
                      setEditingProduct(product);
                    }}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium border border-[#E7E5E0] text-[#1C1917] rounded-lg hover:bg-[#F5F3EE] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" />
                    Edit Produk
                  </button>
                </div>

                {/* Variants Stock Controls */}
                <div className="divide-y divide-[#F0EDE7] border-t border-[#F0EDE7]">
                  {product.variants.map((variant) => {
                    const isLow = variant.stock > 0 && variant.stock <= 5;
                    const isOut = variant.stock <= 0;
                    const busy = savingStockKey === `${product.id}:${variant.id}`;
                    return (
                      <div
                        key={variant.id}
                        className="py-2.5 flex flex-wrap items-center justify-between gap-3 text-sm"
                      >
                        <div className="flex items-center gap-3 min-w-[180px]">
                          <span className="font-medium text-[#1C1917] w-16">{variant.label}</span>
                          <span className="font-mono text-xs text-[#57534E] tabular-nums">
                            Jual {formatRupiah(variant.price)}
                          </span>
                          <span className="hidden sm:inline font-mono text-[11px] text-[#A8A29E] tabular-nums">
                            Modal {formatRupiah(variant.costPrice)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-medium mr-1 ${
                              isOut ? 'text-rose-700' : isLow ? 'text-amber-700' : 'text-[#78716C]'
                            }`}
                          >
                            {isOut ? 'Habis' : isLow ? 'Menipis' : 'Stok'}
                          </span>
                          <button
                            type="button"
                            disabled={busy || variant.stock <= 0}
                            onClick={() =>
                              handleQuickStockChange(product, variant.id, variant.stock - 1)
                            }
                            className="w-7 h-7 inline-flex items-center justify-center rounded border border-[#E7E5E0] text-[#57534E] hover:bg-[#F5F3EE] disabled:opacity-40 cursor-pointer"
                            aria-label="Kurangi stok"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={100000}
                            key={`${product.id}-${variant.id}-${variant.stock}`}
                            defaultValue={variant.stock}
                            onBlur={(e) => {
                              const parsed = Number(e.target.value);
                              if (!Number.isNaN(parsed) && parsed !== variant.stock) {
                                void handleQuickStockChange(product, variant.id, parsed);
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Enter') {
                                (e.currentTarget as HTMLInputElement).blur();
                              }
                            }}
                            className="w-16 text-center font-mono text-xs font-semibold py-1 border border-[#E7E5E0] rounded tabular-nums focus:outline-none focus:border-[#1F4E3D]"
                          />
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() =>
                              handleQuickStockChange(product, variant.id, variant.stock + 1)
                            }
                            className="w-7 h-7 inline-flex items-center justify-center rounded border border-[#E7E5E0] text-[#57534E] hover:bg-[#F5F3EE] cursor-pointer"
                            aria-label="Tambah stok"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Edit / Add Product Modal */}
      {editingProduct && (
        <ProductEditorModal
          product={editingProduct}
          isNew={isCreatingNew}
          onClose={() => setEditingProduct(null)}
          onSaved={(msg) => {
            setEditingProduct(null);
            flash('ok', msg);
          }}
          onError={(msg) => flash('err', msg)}
          onDelete={isCreatingNew ? undefined : () => handleDeleteProduct(editingProduct)}
        />
      )}
    </div>
  );
}

interface EditorModalProps {
  product: Product;
  isNew: boolean;
  onClose: () => void;
  onSaved: (message: string) => void;
  onError: (message: string) => void;
  onDelete?: () => void;
}

function ProductEditorModal({
  product,
  isNew,
  onClose,
  onSaved,
  onError,
  onDelete,
}: EditorModalProps) {
  const [name, setName] = useState(product.name);
  const [category, setCategory] = useState<ProductCategory>(product.category);
  const [description, setDescription] = useState(product.description);
  const [imageUrl, setImageUrl] = useState(product.imageUrl);
  const [isActive, setIsActive] = useState(product.isActive);
  const [variants, setVariants] = useState<ProductVariant[]>(
    product.variants.map((v) => ({ ...v }))
  );
  const [pendingPhotoDataUrl, setPendingPhotoDataUrl] = useState<string | null>(null);
  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const modalFileRef = useRef<HTMLInputElement | null>(null);

  const handleModalPhotoChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setProcessingPhoto(true);
    try {
      const compressed = await compressImageToDataUrl(file, 640, 0.78);
      setPendingPhotoDataUrl(compressed);
    } catch (err) {
      onError(err instanceof Error ? err.message : 'Gagal memproses foto.');
    } finally {
      setProcessingPhoto(false);
    }
  };

  const updateVariant = (idx: number, patch: Partial<ProductVariant>) => {
    setVariants((prev) => prev.map((v, i) => (i === idx ? { ...v, ...patch } : v)));
  };

  const addVariantRow = () => {
    if (variants.length >= 10) return;
    setVariants((prev) => [
      ...prev,
      { id: `var-${Date.now()}`, label: '', price: 0, stock: 0, costPrice: 0 },
    ]);
  };

  const removeVariantRow = (idx: number) => {
    if (variants.length <= 1) return;
    setVariants((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onError('Nama produk wajib diisi.');
      return;
    }
    const cleanVariants = variants
      .filter((v) => v.label.trim().length > 0)
      .map((v, idx) => ({
        ...v,
        id:
          v.label
            .toLowerCase()
            .replace(/[^a-z0-9]/g, '')
            .slice(0, 24) || `v${idx}`,
      }));
    if (cleanVariants.length === 0) {
      onError('Minimal harus ada 1 varian ukuran kemasan.');
      return;
    }

    setSaving(true);
    try {
      await saveProduct(
        {
          id: product.id,
          name,
          category,
          description,
          imageUrl: imageUrl.trim(),
          hasCustomPhoto: product.hasCustomPhoto,
          photoVersion: product.photoVersion,
          isActive,
          sortOrder: product.sortOrder,
          variants: cleanVariants,
        },
        isNew
      );
      if (pendingPhotoDataUrl) {
        await uploadProductPhoto(product.id, pendingPhotoDataUrl);
      }
      onSaved(
        isNew
          ? pendingPhotoDataUrl
            ? 'Produk baru dan foto berhasil diupload!'
            : 'Produk baru ditambahkan.'
          : pendingPhotoDataUrl
          ? 'Perubahan produk dan foto baru disimpan!'
          : 'Perubahan produk disimpan.'
      );
    } catch {
      onError('Gagal menyimpan produk.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl border border-[#E7E5E0] max-h-[90vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <h3 className="font-display text-xl font-semibold text-[#1C1917]">
            {isNew ? 'Tambah Produk Baru' : 'Edit Produk'}
          </h3>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F5F3EE] cursor-pointer">
            <X className="w-5 h-5 text-[#57534E]" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Integrated Photo Upload Section */}
          <div className="p-4 rounded-xl bg-[#FAF9F6] border border-[#E7E5E0] flex flex-col sm:flex-row gap-4 items-start sm:items-center">
            <div className="w-full sm:w-36 h-28 rounded-lg overflow-hidden bg-[#EFECE6] border border-[#E7E5E0] shrink-0">
              {pendingPhotoDataUrl ? (
                <img
                  src={pendingPhotoDataUrl}
                  alt="Preview foto produk baru"
                  className="w-full h-full object-cover"
                />
              ) : (
                <ProductPhoto
                  productId={product.id}
                  productName={name || 'Produk Baru'}
                  category={category}
                  imageUrl={imageUrl}
                  hasCustomPhoto={product.hasCustomPhoto}
                  photoVersion={product.photoVersion}
                />
              )}
            </div>

            <div className="flex-1 space-y-2.5 w-full">
              <p className="text-sm font-semibold text-[#1C1917]">Foto Produk</p>
              <input
                ref={modalFileRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={handleModalPhotoChange}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={processingPhoto}
                  onClick={() => modalFileRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-[#1F4E3D] text-white text-xs font-semibold rounded-lg hover:bg-[#163A2D] disabled:opacity-60 cursor-pointer"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {processingPhoto
                    ? 'Memproses foto...'
                    : pendingPhotoDataUrl
                    ? 'Ganti Foto Terpilih'
                    : 'Pilih Foto dari Perangkat'}
                </button>
                {pendingPhotoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setPendingPhotoDataUrl(null)}
                    className="px-2.5 py-2 text-xs text-[#57534E] hover:text-rose-700 cursor-pointer"
                  >
                    Batalkan Foto Baru
                  </button>
                )}
              </div>
              <div>
                <input
                  type="url"
                  maxLength={500}
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  placeholder="Atau tempel URL foto (https://...)"
                  className="w-full px-3 py-1.5 bg-white border border-[#E7E5E0] rounded-lg text-xs focus:outline-none focus:border-[#1F4E3D]"
                />
              </div>
              <p className="text-[11px] text-[#78716C]">
                Format JPG, PNG, atau WebP. Foto otomatis dikompres agar cepat dimuat pelanggan.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] mb-1">Nama Produk *</label>
              <input
                type="text"
                required
                maxLength={120}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Susu Kurma Pandan"
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Kategori</label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as ProductCategory)}
                className="w-full px-3 py-2 border border-[#E7E5E0] rounded-lg text-sm bg-white focus:outline-none focus:border-[#1F4E3D]"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-end">
              <label className="inline-flex items-center gap-2 text-sm text-[#1C1917] pb-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="accent-[#1F4E3D] w-4 h-4"
                />
                Tampilkan di katalog pelanggan
              </label>
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] mb-1">Deskripsi Singkat</label>
              <textarea
                rows={2}
                maxLength={400}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Jelaskan rasa, bahan utama, atau manfaat minuman ini"
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D] resize-none"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-[#E7E5E0]">
            <div className="flex items-center justify-between mb-3">
              <span className="text-sm font-semibold text-[#1C1917]">
                Varian Kemasan, Harga &amp; Stok ({variants.length}/10)
              </span>
              {variants.length < 10 && (
                <button
                  type="button"
                  onClick={addVariantRow}
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#1F4E3D] hover:underline cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Kemasan
                </button>
              )}
            </div>

            <div className="space-y-2.5">
              <div className="hidden sm:grid grid-cols-12 gap-2 text-[11px] font-medium text-[#78716C] px-1">
                <span className="col-span-3">Ukuran</span>
                <span className="col-span-3">Harga Jual (Rp)</span>
                <span className="col-span-3">Modal/HPP (Rp)</span>
                <span className="col-span-2">Stok</span>
                <span className="col-span-1" />
              </div>

              {variants.map((v, idx) => (
                <div key={idx} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    type="text"
                    placeholder="250 ml"
                    maxLength={40}
                    value={v.label}
                    onChange={(e) => updateVariant(idx, { label: e.target.value })}
                    className="col-span-12 sm:col-span-3 px-2.5 py-1.5 border border-[#E7E5E0] rounded-lg text-sm"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Harga"
                    value={v.price}
                    onChange={(e) => updateVariant(idx, { price: Number(e.target.value) })}
                    className="col-span-4 sm:col-span-3 px-2.5 py-1.5 border border-[#E7E5E0] rounded-lg text-sm font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="HPP"
                    value={v.costPrice}
                    onChange={(e) => updateVariant(idx, { costPrice: Number(e.target.value) })}
                    className="col-span-4 sm:col-span-3 px-2.5 py-1.5 border border-[#E7E5E0] rounded-lg text-sm font-mono tabular-nums"
                  />
                  <input
                    type="number"
                    min={0}
                    placeholder="Stok"
                    value={v.stock}
                    onChange={(e) => updateVariant(idx, { stock: Number(e.target.value) })}
                    className="col-span-3 sm:col-span-2 px-2.5 py-1.5 border border-[#E7E5E0] rounded-lg text-sm font-mono tabular-nums"
                  />
                  <button
                    type="button"
                    disabled={variants.length <= 1}
                    onClick={() => removeVariantRow(idx)}
                    className="col-span-1 p-1.5 text-[#A8A29E] hover:text-rose-600 disabled:opacity-30 flex justify-center cursor-pointer"
                    aria-label="Hapus varian"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="pt-4 border-t border-[#E7E5E0] flex items-center justify-between gap-3">
            {onDelete ? (
              <button
                type="button"
                onClick={onDelete}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50 rounded-lg cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Produk
              </button>
            ) : (
              <span />
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D] disabled:opacity-60 cursor-pointer"
              >
                <Save className="w-4 h-4" />
                {saving ? 'Menyimpan...' : 'Simpan'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
