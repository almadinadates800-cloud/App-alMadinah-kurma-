import { useMemo, useState } from 'react';
import { ArrowRight, Check, MessageCircle, Pencil, Plus, Search } from 'lucide-react';
import { HERO_IMAGE } from '../data/catalog';
import { formatRupiah, openWhatsAppUrl } from '../lib/format';
import {
  PRODUCT_CATEGORIES,
  type CartItem,
  type Product,
  type ProductCategory,
  type StoreSettings,
} from '../types';
import { ProductPhoto } from './ProductPhoto';

interface StorefrontProps {
  settings: StoreSettings;
  products: Product[];
  loading: boolean;
  isAdmin?: boolean;
  onAddToCart: (item: CartItem) => void;
  onOpenOwner: () => void;
  onEditProduct?: (productId: string) => void;
  onScrollToSection: (sectionId: string) => void;
}

export function Storefront({
  settings,
  products,
  loading,
  isAdmin = false,
  onAddToCart,
  onOpenOwner,
  onEditProduct,
  onScrollToSection,
}: StorefrontProps) {
  const [selectedCategory, setSelectedCategory] = useState<'Semua' | ProductCategory>('Semua');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedVariantByProduct, setSelectedVariantByProduct] = useState<Record<string, string>>({});
  const [justAddedKey, setJustAddedKey] = useState<string | null>(null);

  const visibleProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return products
      .filter((p) => p.isActive)
      .filter((p) => (selectedCategory === 'Semua' ? true : p.category === selectedCategory))
      .filter((p) => {
        if (!q) return true;
        return (
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.description.toLowerCase().includes(q)
        );
      });
  }, [products, selectedCategory, searchQuery]);

  const handleAdd = (product: Product) => {
    const activeVariantId = selectedVariantByProduct[product.id] || product.variants[0]?.id;
    const variant = product.variants.find((v) => v.id === activeVariantId) || product.variants[0];
    if (!variant || variant.stock <= 0) return;

    onAddToCart({
      productId: product.id,
      productName: product.name,
      variantId: variant.id,
      variantLabel: variant.label,
      unitPrice: variant.price,
      costPrice: variant.costPrice,
      qty: 1,
      imageUrl: product.imageUrl,
      hasCustomPhoto: product.hasCustomPhoto,
      photoVersion: product.photoVersion,
      maxStock: variant.stock,
    });

    const key = `${product.id}:${variant.id}`;
    setJustAddedKey(key);
    window.setTimeout(() => {
      setJustAddedKey((curr) => (curr === key ? null : curr));
    }, 1100);
  };

  const waHref = openWhatsAppUrl(
    settings.ownerWhatsApp,
    `Halo Kak ${settings.storeName}, saya ingin bertanya mengenai menu dan ketersediaan stok.`
  );

  return (
    <main>
      {/* Editorial Split Hero */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 lg:pt-12 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
          <div className="lg:col-span-5 flex flex-col justify-center">
            <p className="text-xs font-medium tracking-wide text-[#78716C] mb-4">
              {settings.address} · Pesan Langsung &amp; WhatsApp
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-semibold text-[#1C1917] leading-[1.1] tracking-tight text-balance mb-5">
              Minuman segar dari kurma, rempah &amp; bahan alami.
            </h1>
            <p className="text-base text-[#57534E] leading-relaxed max-w-lg mb-8">
              {settings.tagline} Pilih ukuran kemasan favorit Anda, pesan lewat keranjang, dan
              kami bantu cek ongkos kirim langsung melalui WhatsApp.
            </p>
            <div className="flex flex-wrap items-center gap-3">
              <button
                onClick={() => onScrollToSection('katalog')}
                className="inline-flex items-center gap-2 px-6 py-3 bg-[#1F4E3D] text-white text-sm font-medium rounded-lg hover:bg-[#163A2D] transition-colors cursor-pointer"
              >
                Lihat Semua Menu
                <ArrowRight className="w-4 h-4" />
              </button>
              <a
                href={waHref}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 bg-white border border-[#E7E5E0] text-[#1C1917] text-sm font-medium rounded-lg hover:bg-[#F5F3EE] transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#1F4E3D]" />
                Tanya via WhatsApp
              </a>
            </div>
          </div>

          <div className="lg:col-span-7">
            <div className="relative w-full aspect-[16/10] lg:aspect-auto lg:h-full lg:min-h-[400px] rounded-xl overflow-hidden bg-[#EAE7E0]">
              <img
                src={HERO_IMAGE}
                alt="Koleksi susu kurma, jamu herbal, teh rempah, dan air zamzam"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* Catalog Section */}
      <section
        id="katalog"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-16 border-t border-[#E7E5E0]"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-8">
          <div>
            <h2 className="font-display text-3xl font-semibold text-[#1C1917] tracking-tight">
              Menu &amp; Daftar Harga
            </h2>
            <p className="text-sm text-[#57534E] mt-2">
              {visibleProducts.length} produk tersedia · Pilih kemasan untuk melihat harga dan sisa stok.
            </p>
          </div>

          <div className="relative w-full md:w-72">
            <Search className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Cari susu kurma, jamu, zamzam..."
              className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E7E5E0] rounded-lg text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
            />
          </div>
        </div>

        {/* Category Filter Segmented Buttons */}
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-8">
          {(['Semua', ...PRODUCT_CATEGORIES] as const).map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                className={`px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#1F4E3D] text-white'
                    : 'bg-white text-[#57534E] border border-[#E7E5E0] hover:text-[#1C1917] hover:bg-[#F5F3EE]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>

        {/* Product Grid */}
        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div key={idx} className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-[#EAE7E0]" />
                <div className="p-5 space-y-3">
                  <div className="h-3 w-20 bg-[#EAE7E0] rounded" />
                  <div className="h-5 w-48 bg-[#EAE7E0] rounded" />
                  <div className="h-9 w-full bg-[#EAE7E0] rounded" />
                </div>
              </div>
            ))}
          </div>
        ) : visibleProducts.length === 0 ? (
          <div className="bg-white border border-[#E7E5E0] rounded-xl p-12 text-center">
            <p className="font-display text-xl text-[#1C1917] mb-2">Menu tidak ditemukan</p>
            <p className="text-sm text-[#57534E] mb-5">
              Coba kata kunci lain atau tampilkan semua kategori.
            </p>
            <button
              onClick={() => {
                setSelectedCategory('Semua');
                setSearchQuery('');
              }}
              className="px-4 py-2 text-sm font-medium bg-[#1F4E3D] text-white rounded-lg cursor-pointer"
            >
              Reset Filter
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
            {visibleProducts.map((product) => {
              const selectedVariantId =
                selectedVariantByProduct[product.id] || product.variants[0]?.id;
              const activeVariant =
                product.variants.find((v) => v.id === selectedVariantId) || product.variants[0];
              const isOut = !activeVariant || activeVariant.stock <= 0;
              const isLow = activeVariant && activeVariant.stock > 0 && activeVariant.stock <= 5;
              const added =
                activeVariant && justAddedKey === `${product.id}:${activeVariant.id}`;

              return (
                <article
                  key={product.id}
                  className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="aspect-[4/3] w-full bg-[#F1EFEA] overflow-hidden shrink-0">
                    <ProductPhoto
                      productId={product.id}
                      productName={product.name}
                      category={product.category}
                      imageUrl={product.imageUrl}
                      hasCustomPhoto={product.hasCustomPhoto}
                      photoVersion={product.photoVersion}
                    />
                  </div>

                  <div className="p-5 flex flex-col flex-1">
                    <div className="flex items-center justify-between gap-2 text-xs text-[#78716C] mb-1.5">
                      <span>{product.category}</span>
                      <div className="flex items-center gap-2.5">
                        {activeVariant && (
                          <span
                            className={
                              isOut
                                ? 'text-rose-700 font-medium'
                                : isLow
                                ? 'text-amber-700 font-medium'
                                : 'text-[#57534E]'
                            }
                          >
                            {isOut
                              ? 'Stok habis'
                              : isLow
                              ? `Tersisa ${activeVariant.stock}`
                              : `Stok ${activeVariant.stock}`}
                          </span>
                        )}
                        {isAdmin && onEditProduct && (
                          <button
                            type="button"
                            onClick={() => onEditProduct(product.id)}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-[#1F4E3D] hover:underline cursor-pointer"
                            title="Edit nama, harga, deskripsi & foto produk"
                          >
                            <Pencil className="w-3 h-3" />
                            Edit
                          </button>
                        )}
                      </div>
                    </div>

                    <h3 className="font-display text-lg font-semibold text-[#1C1917] leading-snug mb-1.5">
                      {product.name}
                    </h3>
                    <p className="text-sm text-[#57534E] leading-relaxed mb-4 line-clamp-2">
                      {product.description}
                    </p>

                    {/* Variant Size Selector */}
                    <div className="mt-auto space-y-4">
                      <div>
                        <div className="flex flex-wrap gap-1.5">
                          {product.variants.map((variant) => {
                            const selected = activeVariant?.id === variant.id;
                            const vOut = variant.stock <= 0;
                            return (
                              <button
                                key={variant.id}
                                type="button"
                                onClick={() =>
                                  setSelectedVariantByProduct((prev) => ({
                                    ...prev,
                                    [product.id]: variant.id,
                                  }))
                                }
                                className={`px-2.5 py-1.5 text-xs font-medium rounded-md border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                                  selected
                                    ? 'bg-[#1F4E3D] text-white border-[#1F4E3D]'
                                    : vOut
                                    ? 'bg-[#FAF9F6] text-[#A8A29E] border-[#E7E5E0] line-through'
                                    : 'bg-[#FAF9F6] text-[#44403C] border-[#E7E5E0] hover:border-[#1F4E3D]'
                                }`}
                              >
                                {variant.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 pt-3 border-t border-[#F0EDE7]">
                        <div>
                          <span className="font-mono text-base font-semibold text-[#1C1917] tabular-nums">
                            {activeVariant ? formatRupiah(activeVariant.price) : '-'}
                          </span>
                          {activeVariant && (
                            <span className="block text-[11px] text-[#78716C]">
                              Kemasan {activeVariant.label}
                            </span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={isOut}
                          onClick={() => handleAdd(product)}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                            isOut
                              ? 'bg-[#EFECE6] text-[#A8A29E] cursor-not-allowed'
                              : added
                              ? 'bg-emerald-700 text-white cursor-pointer'
                              : 'bg-[#1F4E3D] text-white hover:bg-[#163A2D] cursor-pointer'
                          }`}
                        >
                          {added ? (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Ditambahkan
                            </>
                          ) : (
                            <>
                              <Plus className="w-3.5 h-3.5" />
                              {isOut ? 'Habis' : 'Tambah'}
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* How to Order Section */}
      <section
        id="cara-pesan"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-20 border-t border-[#E7E5E0]"
      >
        <div className="max-w-xl mb-10">
          <h2 className="font-display text-3xl font-semibold text-[#1C1917] tracking-tight mb-2">
            Cara Pemesanan
          </h2>
          <p className="text-sm text-[#57534E]">
            Alur sederhana dari memilih minuman hingga menerima invoice resmi di WhatsApp Anda.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
          {[
            {
              num: '01',
              title: 'Pilih Produk & Ukuran',
              desc: 'Tentukan varian minuman dan ukuran kemasan (80 ml hingga 5 liter), lalu masukkan ke keranjang.',
            },
            {
              num: '02',
              title: 'Isi Data Pengiriman',
              desc: 'Lengkapi nama, nomor WhatsApp aktif, dan alamat tujuan pengiriman pada halaman checkout.',
            },
            {
              num: '03',
              title: 'Konfirmasi via WhatsApp',
              desc: 'Pesanan Anda langsung terhubung ke WhatsApp owner untuk pengecekan ongkos kirim terbaik.',
            },
            {
              num: '04',
              title: 'Terima Invoice & Bayar',
              desc: 'Owner mengirimkan tautan invoice lengkap dengan ongkir ke WhatsApp Anda untuk proses pembayaran.',
            },
          ].map((step) => (
            <div key={step.num} className="pt-5 border-t border-[#D6D3CD]">
              <span className="font-mono text-xs text-[#1F4E3D] font-medium block mb-3">
                {step.num}
              </span>
              <h3 className="font-display text-lg font-semibold text-[#1C1917] mb-2">
                {step.title}
              </h3>
              <p className="text-sm text-[#57534E] leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Footer */}
      <footer
        id="kontak"
        className="border-t border-[#E7E5E0] bg-white"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
          <div>
            <p className="font-display text-xl font-semibold text-[#1C1917] mb-1">
              {settings.storeName}
            </p>
            <p className="text-sm text-[#57534E]">{settings.address}</p>
            <p className="text-xs text-[#78716C] mt-1 font-mono tabular-nums">
              WhatsApp: +{settings.ownerWhatsApp.replace(/\D/g, '')}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-sm">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-[#1F4E3D] font-medium hover:underline underline-offset-4"
            >
              Chat WhatsApp
            </a>
            <span className="text-[#D6D3CD]" aria-hidden="true">·</span>
            <button
              onClick={onOpenOwner}
              className="text-[#57534E] hover:text-[#1C1917] font-medium cursor-pointer"
            >
              Masuk Dashboard Owner
            </button>
          </div>
        </div>
      </footer>
    </main>
  );
}
