import { useState } from 'react';
import {
  ArrowLeft,
  Check,
  Copy,
  MessageCircle,
  Printer,
} from 'lucide-react';
import {
  buildCustomerInvoiceWhatsAppMessage,
  buildOwnerWhatsAppOrderMessage,
  formatDateIndo,
  formatRupiah,
  getInvoiceUrl,
  openWhatsAppUrl,
} from '../lib/format';
import { ORDER_STATUS_META, type Order, type StoreSettings } from '../types';

interface InvoiceViewProps {
  order: Order | null;
  loading?: boolean;
  settings: StoreSettings;
  isOwnerView?: boolean;
  onBack: () => void;
}

export function InvoiceView({
  order,
  loading = false,
  settings,
  isOwnerView = false,
  onBack,
}: InvoiceViewProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyLink = async () => {
    if (!order) return;
    try {
      await navigator.clipboard.writeText(getInvoiceUrl(order));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore clipboard restrictions
    }
  };

  if (loading) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center">
        <p className="text-sm text-[#57534E]">Memuat data invoice...</p>
      </div>
    );
  }

  if (!order) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="font-display text-2xl font-semibold text-[#1C1917] mb-2">
          Invoice Tidak Ditemukan
        </h1>
        <p className="text-sm text-[#57534E] mb-6">
          Pastikan tautan invoice yang Anda buka sudah lengkap dan benar.
        </p>
        <button
          onClick={onBack}
          className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1F4E3D] text-white text-sm font-medium rounded-lg hover:bg-[#163A2D] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Kembali ke Toko
        </button>
      </div>
    );
  }

  const meta = ORDER_STATUS_META[order.status];
  const shareToCustomerHref = openWhatsAppUrl(
    order.customerPhone,
    buildCustomerInvoiceWhatsAppMessage(order, settings)
  );
  const contactOwnerHref = openWhatsAppUrl(
    settings.ownerWhatsApp,
    buildOwnerWhatsAppOrderMessage(order, settings)
  );

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      {/* Action Bar (hidden on print) */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6 no-print">
        <button
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-sm font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {isOwnerView ? 'Kembali' : 'Kembali ke Toko'}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleCopyLink}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E7E5E0] text-xs font-medium text-[#1C1917] rounded-lg hover:bg-[#F5F3EE] cursor-pointer"
          >
            {copiedLink ? <Check className="w-3.5 h-3.5 text-emerald-700" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedLink ? 'Tersalin' : 'Salin Link'}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E7E5E0] text-xs font-medium text-[#1C1917] rounded-lg hover:bg-[#F5F3EE] cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" />
            Cetak / PDF
          </button>

          {isOwnerView ? (
            <a
              href={shareToCustomerHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4E3D] text-white text-xs font-semibold rounded-lg hover:bg-[#163A2D]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Kirim ke WA Customer
            </a>
          ) : (
            <a
              href={contactOwnerHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#1F4E3D] text-white text-xs font-semibold rounded-lg hover:bg-[#163A2D]"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              Chat Owner via WA
            </a>
          )}
        </div>
      </div>

      {/* Printable Invoice Card */}
      <article className="bg-white border border-[#E7E5E0] rounded-xl p-6 sm:p-10 print-only-area">
        {/* Top Row */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6 pb-6 border-b border-[#E7E5E0]">
          <div>
            <h1 className="font-display text-2xl sm:text-3xl font-semibold text-[#1C1917]">
              {settings.storeName}
            </h1>
            <p className="text-sm text-[#57534E] mt-1">{settings.address}</p>
            <p className="text-xs font-mono text-[#78716C] mt-1 tabular-nums">
              WA: +{settings.ownerWhatsApp.replace(/\D/g, '')}
            </p>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-medium text-[#78716C] tracking-wide mb-1">
              Invoice Digital
            </p>
            <p className="font-mono text-lg font-semibold text-[#1C1917] tabular-nums">
              {order.orderNumber}
            </p>
            <p className="text-xs text-[#78716C] mt-1">
              {formatDateIndo(order.createdAt, true)}
            </p>
            <div className="mt-2.5 sm:flex sm:justify-end">
              <span
                className={`inline-block px-2.5 py-1 text-xs font-semibold rounded border ${meta.colorClass}`}
              >
                {meta.label}
              </span>
            </div>
          </div>
        </div>

        {/* Customer Info */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 py-6 border-b border-[#E7E5E0] text-sm">
          <div>
            <p className="text-xs font-medium text-[#78716C] mb-1.5">Ditagihkan Kepada</p>
            <p className="font-semibold text-[#1C1917]">{order.customerName}</p>
            <p className="font-mono text-xs text-[#57534E] mt-0.5 tabular-nums">
              +{order.customerPhone.replace(/\D/g, '')}
            </p>
            <p className="text-[#57534E] mt-1.5 leading-relaxed">{order.customerAddress}</p>
          </div>

          <div className="sm:text-right">
            <p className="text-xs font-medium text-[#78716C] mb-1.5">Informasi Tambahan</p>
            <p className="text-[#1C1917]">{meta.shortNote}</p>
            {order.paymentMethod && (
              <p className="text-[#57534E] mt-1">Metode: {order.paymentMethod}</p>
            )}
            {order.deliveryNotes && (
              <p className="text-xs text-[#78716C] mt-2">
                Catatan customer: {order.deliveryNotes}
              </p>
            )}
          </div>
        </div>

        {/* Line Items Table */}
        <div className="py-6 border-b border-[#E7E5E0] overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-left text-xs text-[#78716C] border-b border-[#F0EDE7]">
                <th className="pb-3 font-medium">Produk</th>
                <th className="pb-3 font-medium">Kemasan</th>
                <th className="pb-3 font-medium text-right">Harga</th>
                <th className="pb-3 font-medium text-right">Qty</th>
                <th className="pb-3 font-medium text-right">Jumlah</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F0EDE7]">
              {order.items.map((item, idx) => (
                <tr key={`${item.productId}-${item.variantId}-${idx}`}>
                  <td className="py-3 font-medium text-[#1C1917]">{item.productName}</td>
                  <td className="py-3 text-[#57534E] whitespace-nowrap">{item.variantLabel}</td>
                  <td className="py-3 text-right font-mono tabular-nums text-[#57534E]">
                    {formatRupiah(item.unitPrice)}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums text-[#1C1917]">
                    {item.qty}
                  </td>
                  <td className="py-3 text-right font-mono tabular-nums font-medium text-[#1C1917]">
                    {formatRupiah(item.lineTotal)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Totals */}
        <div className="py-6 flex flex-col sm:flex-row justify-between gap-8">
          <div className="max-w-sm text-xs text-[#57534E] space-y-1.5">
            {settings.bankName && settings.bankAccountNumber && (
              <>
                <p className="font-semibold text-[#1C1917] text-sm mb-2">
                  Instruksi Pembayaran
                </p>
                <p>
                  Bank: <strong className="text-[#1C1917]">{settings.bankName}</strong>
                </p>
                <p>
                  No. Rekening:{' '}
                  <strong className="font-mono text-[#1C1917] tabular-nums">
                    {settings.bankAccountNumber}
                  </strong>
                </p>
                <p>
                  Atas Nama:{' '}
                  <strong className="text-[#1C1917]">{settings.bankAccountHolder}</strong>
                </p>
                {settings.paymentNote && (
                  <p className="pt-1 text-[#78716C] leading-relaxed">{settings.paymentNote}</p>
                )}
              </>
            )}
            {order.ownerNotes && (
              <p className="pt-3 text-[#1C1917]">
                <span className="font-semibold">Catatan Toko:</span> {order.ownerNotes}
              </p>
            )}
          </div>

          <div className="w-full sm:w-72 space-y-2.5 text-sm">
            <div className="flex justify-between text-[#57534E]">
              <span>Subtotal Produk</span>
              <span className="font-mono tabular-nums text-[#1C1917]">
                {formatRupiah(order.subtotal)}
              </span>
            </div>
            <div className="flex justify-between text-[#57534E]">
              <span>Ongkos Kirim</span>
              <span className="font-mono tabular-nums text-[#1C1917]">
                {order.status === 'menunggu_ongkir' && order.shippingCost === 0
                  ? 'Menunggu cek'
                  : formatRupiah(order.shippingCost)}
              </span>
            </div>
            {order.discount > 0 && (
              <div className="flex justify-between text-emerald-700">
                <span>Diskon</span>
                <span className="font-mono tabular-nums">
                  -{formatRupiah(order.discount)}
                </span>
              </div>
            )}
            <div className="pt-3 border-t border-[#1C1917] flex justify-between items-baseline">
              <span className="font-semibold text-[#1C1917]">Total Tagihan</span>
              <span className="font-mono text-xl font-semibold text-[#1F4E3D] tabular-nums">
                {formatRupiah(order.total)}
              </span>
            </div>
          </div>
        </div>

        <p className="pt-6 border-t border-[#F0EDE7] text-center text-xs text-[#78716C]">
          Terima kasih telah memesan di {settings.storeName}. Simpan halaman ini sebagai bukti transaksi Anda.
        </p>
      </article>
    </div>
  );
}
