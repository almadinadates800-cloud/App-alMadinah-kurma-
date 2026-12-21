import { useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Copy,
  FileText,
  MessageCircle,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildOwnerWhatsAppOrderMessage,
  formatRupiah,
  getInvoiceUrl,
  normalizeWhatsApp,
  openWhatsAppUrl,
} from '../lib/format';
import { createCustomerOrder } from '../services/db';
import type { CartItem, Order, StoreSettings } from '../types';
import { ProductPhoto } from './ProductPhoto';

interface CartDrawerProps {
  open: boolean;
  settings: StoreSettings;
  cart: CartItem[];
  onClose: () => void;
  onUpdateQty: (productId: string, variantId: string, delta: number) => void;
  onRemoveItem: (productId: string, variantId: string) => void;
  onClearCart: () => void;
  onOpenInvoice: (orderId: string) => void;
}

export function CartDrawer({
  open,
  settings,
  cart,
  onClose,
  onUpdateQty,
  onRemoveItem,
  onClearCart,
  onOpenInvoice,
}: CartDrawerProps) {
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerAddress, setCustomerAddress] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [createdOrder, setCreatedOrder] = useState<Order | null>(null);
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const subtotal = cart.reduce((sum, item) => sum + item.unitPrice * item.qty, 0);

  const handleCheckout = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (cart.length === 0) return;
    const normalizedPhone = normalizeWhatsApp(customerPhone);
    if (!customerName.trim()) {
      setErrorMsg('Mohon isi nama lengkap Anda.');
      return;
    }
    if (normalizedPhone.length < 9) {
      setErrorMsg('Mohon isi nomor WhatsApp yang valid (contoh: 081234567890).');
      return;
    }
    if (customerAddress.trim().length < 5) {
      setErrorMsg('Mohon isi alamat pengiriman lengkap.');
      return;
    }

    setSubmitting(true);
    try {
      const order = await createCustomerOrder({
        customerName: customerName.trim(),
        customerPhone: normalizedPhone,
        customerAddress: customerAddress.trim(),
        deliveryNotes: deliveryNotes.trim(),
        cartItems: cart,
      });
      setCreatedOrder(order);
      onClearCart();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? 'Gagal menyimpan pesanan. Silakan periksa koneksi Anda lalu coba lagi.'
          : 'Terjadi kesalahan saat menyimpan pesanan.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleClose = () => {
    setErrorMsg('');
    if (createdOrder) {
      setCreatedOrder(null);
      setCustomerName('');
      setCustomerPhone('');
      setCustomerAddress('');
      setDeliveryNotes('');
    }
    onClose();
  };

  const waMessage = createdOrder
    ? buildOwnerWhatsAppOrderMessage(createdOrder, settings)
    : '';
  const waLink = createdOrder
    ? openWhatsAppUrl(settings.ownerWhatsApp, waMessage)
    : '';

  const handleCopyInvoiceLink = async () => {
    if (!createdOrder) return;
    try {
      await navigator.clipboard.writeText(getInvoiceUrl(createdOrder));
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard may be blocked
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[2px]"
        onClick={handleClose}
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 w-full max-w-md bg-white h-full flex flex-col border-l border-[#E7E5E0] shadow-xl">
        <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div>
            <h2 className="font-display text-xl font-semibold text-[#1C1917]">
              {createdOrder ? 'Pesanan Tercatat' : 'Keranjang Belanja'}
            </h2>
            {!createdOrder && cart.length > 0 && (
              <p className="text-xs text-[#78716C] tabular-nums">
                {cart.reduce((s, i) => s + i.qty, 0)} botol dipilih
              </p>
            )}
          </div>
          <button
            onClick={handleClose}
            className="p-2 rounded-lg text-[#57534E] hover:bg-[#F5F3EE] hover:text-[#1C1917] cursor-pointer"
            aria-label="Tutup keranjang"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          {createdOrder ? (
            <div className="space-y-5">
              <div className="p-5 rounded-xl bg-emerald-50 border border-emerald-200">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                  <div>
                    <h3 className="font-semibold text-emerald-950 text-sm">
                      Terima kasih, {createdOrder.customerName}!
                    </h3>
                    <p className="text-xs text-emerald-800 leading-relaxed mt-1">
                      Pesanan Anda sudah masuk dengan nomor{' '}
                      <strong className="font-mono">{createdOrder.orderNumber}</strong>. Langkah
                      selanjutnya, silakan hubungi WhatsApp owner agar ongkos kirim segera dicek
                      dan invoice dikirimkan ke nomor Anda.
                    </p>
                  </div>
                </div>
              </div>

              <div className="border border-[#E7E5E0] rounded-xl p-4 space-y-2.5 text-sm">
                <div className="flex justify-between text-[#57534E]">
                  <span>No. Pesanan</span>
                  <span className="font-mono font-medium text-[#1C1917]">
                    {createdOrder.orderNumber}
                  </span>
                </div>
                <div className="flex justify-between text-[#57534E]">
                  <span>Subtotal Produk</span>
                  <span className="font-mono font-semibold text-[#1C1917] tabular-nums">
                    {formatRupiah(createdOrder.subtotal)}
                  </span>
                </div>
                <div className="flex justify-between text-[#57534E]">
                  <span>Ongkos Kirim</span>
                  <span className="text-amber-700 font-medium text-xs">
                    Menunggu konfirmasi owner
                  </span>
                </div>
                <div className="pt-2 border-t border-[#F0EDE7] text-xs text-[#78716C]">
                  {createdOrder.items.map((item) => (
                    <div key={`${item.productId}-${item.variantId}`} className="flex justify-between py-0.5">
                      <span>
                        {item.productName} ({item.variantLabel}) x{item.qty}
                      </span>
                      <span className="font-mono tabular-nums">{formatRupiah(item.lineTotal)}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-2.5">
                <a
                  href={waLink}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D] transition-colors"
                >
                  <MessageCircle className="w-4 h-4" />
                  Kirim Pesanan ke WhatsApp Owner
                </a>

                <button
                  type="button"
                  onClick={() => {
                    const id = createdOrder.id;
                    handleClose();
                    onOpenInvoice(id);
                  }}
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 bg-white border border-[#E7E5E0] text-[#1C1917] text-sm font-medium rounded-lg hover:bg-[#F5F3EE] transition-colors cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                  Lihat Bukti Pesanan / Invoice
                </button>

                <button
                  type="button"
                  onClick={handleCopyInvoiceLink}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                >
                  <Copy className="w-3.5 h-3.5" />
                  {copied ? 'Link invoice tersalin!' : 'Salin link bukti pesanan'}
                </button>
              </div>
            </div>
          ) : cart.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center text-center py-16">
              <ShoppingBag className="w-10 h-10 text-[#D6D3CD] mb-3" strokeWidth={1.5} />
              <p className="font-display text-lg font-medium text-[#1C1917]">
                Keranjang masih kosong
              </p>
              <p className="text-sm text-[#78716C] mt-1 max-w-xs">
                Pilih susu kurma, jamu herbal, teh rempah, atau air zamzam dari katalog kami.
              </p>
            </div>
          ) : (
            <form id="checkout-form" onSubmit={handleCheckout} className="space-y-6">
              {/* Cart Items */}
              <div className="divide-y divide-[#F0EDE7]">
                {cart.map((item) => (
                  <div
                    key={`${item.productId}-${item.variantId}`}
                    className="py-3.5 first:pt-0 flex gap-3"
                  >
                    <div className="w-16 h-16 rounded-lg overflow-hidden bg-[#F1EFEA] shrink-0">
                      <ProductPhoto
                        productId={item.productId}
                        productName={item.productName}
                        category=""
                        imageUrl={item.imageUrl}
                        hasCustomPhoto={item.hasCustomPhoto}
                        photoVersion={item.photoVersion}
                      />
                    </div>

                    <div className="flex-1 min-w-0">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h4 className="text-sm font-semibold text-[#1C1917] truncate">
                            {item.productName}
                          </h4>
                          <p className="text-xs text-[#78716C]">{item.variantLabel}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId, item.variantId)}
                          className="p-1 text-[#A8A29E] hover:text-rose-600 cursor-pointer"
                          aria-label="Hapus item"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <div className="mt-2.5 flex items-center justify-between">
                        <div className="inline-flex items-center border border-[#E7E5E0] rounded-lg">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.variantId, -1)}
                            className="p-1.5 text-[#57534E] hover:text-[#1C1917] cursor-pointer"
                            aria-label="Kurangi"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2.5 text-xs font-mono font-medium tabular-nums">
                            {item.qty}
                          </span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, item.variantId, 1)}
                            disabled={item.qty >= item.maxStock}
                            className="p-1.5 text-[#57534E] hover:text-[#1C1917] disabled:opacity-40 cursor-pointer"
                            aria-label="Tambah"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>

                        <span className="font-mono text-sm font-semibold text-[#1C1917] tabular-nums">
                          {formatRupiah(item.unitPrice * item.qty)}
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>

              {/* Customer Checkout Fields */}
              <div className="pt-4 border-t border-[#E7E5E0] space-y-3.5">
                <h3 className="text-sm font-semibold text-[#1C1917]">Data Pemesan &amp; Pengiriman</h3>

                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Nama Lengkap *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={120}
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder="Contoh: Siti Rahma"
                    className="w-full px-3.5 py-2.5 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Nomor WhatsApp *
                  </label>
                  <input
                    type="tel"
                    required
                    maxLength={25}
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="Contoh: 081234567890"
                    className="w-full px-3.5 py-2.5 border border-[#E7E5E0] rounded-lg text-sm font-mono focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Alamat Lengkap Pengiriman *
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={500}
                    value={customerAddress}
                    onChange={(e) => setCustomerAddress(e.target.value)}
                    placeholder="Jalan, nomor rumah, RT/RW, kelurahan, kecamatan, kota"
                    className="w-full px-3.5 py-2.5 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D] resize-none"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#57534E] mb-1">
                    Catatan Tambahan (Opsional)
                  </label>
                  <input
                    type="text"
                    maxLength={400}
                    value={deliveryNotes}
                    onChange={(e) => setDeliveryNotes(e.target.value)}
                    placeholder="Contoh: Kirim siang, kurir instan/sameday"
                    className="w-full px-3.5 py-2.5 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {errorMsg}
                  </p>
                )}
              </div>
            </form>
          )}
        </div>

        {/* Sticky Footer */}
        {!createdOrder && cart.length > 0 && (
          <div className="p-5 border-t border-[#E7E5E0] bg-[#FAF9F6] space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="text-[#57534E]">Subtotal Produk</span>
              <span className="font-mono text-lg font-semibold text-[#1C1917] tabular-nums">
                {formatRupiah(subtotal)}
              </span>
            </div>
            <p className="text-xs text-[#78716C]">
              Ongkos kirim akan dicek oleh owner via WhatsApp setelah pesanan dikirim.
            </p>
            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              {submitting ? 'Memproses Pesanan...' : 'Pesan & Lanjut ke WhatsApp'}
            </button>
          </div>
        )}
      </aside>
    </div>
  );
}
