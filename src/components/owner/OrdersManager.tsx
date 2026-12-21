import { useState } from 'react';
import {
  Check,
  Copy,
  FileText,
  MessageCircle,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildCustomerInvoiceWhatsAppMessage,
  formatDateIndo,
  formatRupiah,
  getInvoiceUrl,
  openWhatsAppUrl,
} from '../../lib/format';
import { deleteOrder, updateOrderByOwner } from '../../services/db';
import {
  ORDER_STATUS_META,
  type Order,
  type OrderStatus,
  type Product,
  type StoreSettings,
} from '../../types';

interface OrdersManagerProps {
  orders: Order[];
  products: Product[];
  settings: StoreSettings;
  onPreviewInvoice: (order: Order) => void;
}

const STATUS_TABS: Array<{ value: 'all' | OrderStatus; label: string }> = [
  { value: 'all', label: 'Semua' },
  { value: 'menunggu_ongkir', label: 'Perlu Ongkir' },
  { value: 'menunggu_pembayaran', label: 'Menunggu Bayar' },
  { value: 'lunas', label: 'Lunas' },
  { value: 'selesai', label: 'Selesai' },
  { value: 'dibatalkan', label: 'Batal' },
];

export function OrdersManager({
  orders,
  products,
  settings,
  onPreviewInvoice,
}: OrdersManagerProps) {
  const [statusFilter, setStatusFilter] = useState<'all' | OrderStatus>('all');
  const [search, setSearch] = useState('');
  const [activeOrderId, setActiveOrderId] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3200);
  };

  const filtered = orders
    .filter((o) => (statusFilter === 'all' ? true : o.status === statusFilter))
    .filter((o) => {
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        o.orderNumber.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q) ||
        o.customerPhone.includes(q)
      );
    });

  const activeOrder = orders.find((o) => o.id === activeOrderId) || null;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
          Pesanan &amp; Invoice Customer
        </h2>
        <p className="text-sm text-[#57534E] mt-1">
          Masukkan ongkos kirim, perbarui status pembayaran, potong stok otomatis, lalu bagikan invoice langsung ke WhatsApp customer.
        </p>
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

      {/* Filter & Search */}
      <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {STATUS_TABS.map((tab) => {
            const count =
              tab.value === 'all'
                ? orders.length
                : orders.filter((o) => o.status === tab.value).length;
            return (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={`px-3 py-1.5 text-xs font-medium rounded-lg whitespace-nowrap shrink-0 cursor-pointer ${
                  statusFilter === tab.value
                    ? 'bg-[#1C1917] text-white'
                    : 'bg-white border border-[#E7E5E0] text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>

        <div className="relative w-full md:w-64">
          <Search className="w-4 h-4 text-[#78716C] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama atau no. invoice..."
            className="w-full pl-9 pr-3 py-2 bg-white border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
          />
        </div>
      </div>

      {/* Orders Table */}
      <div className="bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
        {filtered.length === 0 ? (
          <div className="p-12 text-center">
            <p className="font-display text-lg text-[#1C1917] mb-1">Belum ada pesanan</p>
            <p className="text-sm text-[#78716C]">
              Pesanan baru dari pelanggan di halaman katalog akan otomatis muncul di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left text-xs text-[#78716C] bg-[#FAF9F6] border-b border-[#E7E5E0]">
                  <th className="py-3 px-4 font-medium">Invoice</th>
                  <th className="py-3 px-4 font-medium">Customer</th>
                  <th className="py-3 px-4 font-medium">Status</th>
                  <th className="py-3 px-4 font-medium text-right">Ongkir</th>
                  <th className="py-3 px-4 font-medium text-right">Total</th>
                  <th className="py-3 px-4 font-medium text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F0EDE7]">
                {filtered.map((order) => {
                  const meta = ORDER_STATUS_META[order.status];
                  const waHref = openWhatsAppUrl(
                    order.customerPhone,
                    buildCustomerInvoiceWhatsAppMessage(order, settings)
                  );
                  return (
                    <tr key={order.id} className="hover:bg-[#FAF9F6]/70">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className="font-mono text-xs font-semibold text-[#1C1917]">
                          {order.orderNumber}
                        </span>
                        <span className="block text-[11px] text-[#78716C]">
                          {formatDateIndo(order.createdAt, true)}
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-medium text-[#1C1917] block">
                          {order.customerName}
                        </span>
                        <span className="text-xs font-mono text-[#78716C] tabular-nums">
                          +{order.customerPhone.replace(/\D/g, '')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-block px-2 py-0.5 text-[11px] font-semibold rounded border ${meta.colorClass}`}
                        >
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs tabular-nums text-[#57534E] whitespace-nowrap">
                        {order.status === 'menunggu_ongkir' && order.shippingCost === 0
                          ? 'Belum dicek'
                          : formatRupiah(order.shippingCost)}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono text-xs font-semibold tabular-nums text-[#1C1917] whitespace-nowrap">
                        {formatRupiah(order.total)}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setActiveOrderId(order.id)}
                            className="px-2.5 py-1.5 text-xs font-medium bg-[#FAF9F6] border border-[#E7E5E0] text-[#1C1917] rounded-md hover:bg-[#EFECE6] cursor-pointer"
                          >
                            Kelola
                          </button>
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#1F4E3D] text-white rounded-md hover:bg-[#163A2D]"
                            title="Share Invoice ke WhatsApp Customer"
                          >
                            <MessageCircle className="w-3.5 h-3.5" />
                            <span className="hidden sm:inline">Share WA</span>
                          </a>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Order Detail Drawer */}
      {activeOrder && (
        <OrderDetailModal
          order={activeOrder}
          products={products}
          settings={settings}
          onClose={() => setActiveOrderId(null)}
          onPreviewInvoice={() => {
            onPreviewInvoice(activeOrder);
            setActiveOrderId(null);
          }}
          onSaved={(msg) => flash('ok', msg)}
          onError={(msg) => flash('err', msg)}
          onDeleted={() => {
            setActiveOrderId(null);
            flash('ok', 'Pesanan dihapus.');
          }}
        />
      )}
    </div>
  );
}

interface OrderDetailModalProps {
  order: Order;
  products: Product[];
  settings: StoreSettings;
  onClose: () => void;
  onPreviewInvoice: () => void;
  onSaved: (msg: string) => void;
  onError: (msg: string) => void;
  onDeleted: () => void;
}

function OrderDetailModal({
  order,
  products,
  settings,
  onClose,
  onPreviewInvoice,
  onSaved,
  onError,
  onDeleted,
}: OrderDetailModalProps) {
  const [shippingCost, setShippingCost] = useState(order.shippingCost);
  const [discount, setDiscount] = useState(order.discount);
  const [status, setStatus] = useState<OrderStatus>(
    order.status === 'menunggu_ongkir' ? 'menunggu_pembayaran' : order.status
  );
  const [paymentMethod, setPaymentMethod] = useState(order.paymentMethod || 'Transfer Bank');
  const [ownerNotes, setOwnerNotes] = useState(order.ownerNotes);
  const [deductStock, setDeductStock] = useState(!order.stockDeducted);
  const [saving, setSaving] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);

  const previewTotal = Math.max(0, order.subtotal + (Number(shippingCost) || 0) - (Number(discount) || 0));

  const previewOrderObj: Order = {
    ...order,
    shippingCost: Number(shippingCost) || 0,
    discount: Number(discount) || 0,
    total: previewTotal,
    status,
    paymentMethod,
    ownerNotes,
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await updateOrderByOwner(
        order,
        {
          shippingCost: Number(shippingCost) || 0,
          discount: Number(discount) || 0,
          status,
          paymentMethod,
          ownerNotes,
          deductStockNow:
            deductStock && (status === 'lunas' || status === 'selesai' || status === 'menunggu_pembayaran'),
        },
        products
      );
      onSaved(
        deductStock && !order.stockDeducted && status !== 'dibatalkan'
          ? 'Invoice diperbarui & stok produk dipotong otomatis.'
          : 'Detail pesanan & ongkos kirim disimpan.'
      );
    } catch {
      onError('Gagal menyimpan perubahan pesanan.');
    } finally {
      setSaving(false);
    }
  };

  const handleCopyInvoiceLink = async () => {
    try {
      await navigator.clipboard.writeText(getInvoiceUrl(order));
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 1800);
    } catch {
      // ignore
    }
  };

  const handleDelete = async () => {
    try {
      await deleteOrder(order.id);
      onDeleted();
    } catch {
      onError('Gagal menghapus pesanan.');
    }
  };

  const waHref = openWhatsAppUrl(
    order.customerPhone,
    buildCustomerInvoiceWhatsAppMessage(previewOrderObj, settings)
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[2px]" onClick={onClose} />
      <div className="relative z-10 w-full max-w-2xl bg-white rounded-xl border border-[#E7E5E0] max-h-[92vh] flex flex-col">
        <div className="px-6 py-4 border-b border-[#E7E5E0] flex items-center justify-between">
          <div>
            <h3 className="font-display text-xl font-semibold text-[#1C1917]">
              {order.orderNumber}
            </h3>
            <p className="text-xs text-[#78716C]">
              {order.customerName} · +{order.customerPhone.replace(/\D/g, '')}
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-[#F5F3EE] cursor-pointer">
            <X className="w-5 h-5 text-[#57534E]" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {/* Address & Items */}
          <div className="bg-[#FAF9F6] rounded-xl p-4 space-y-3 text-sm">
            <div>
              <span className="text-xs text-[#78716C] block">Alamat Pengiriman</span>
              <span className="text-[#1C1917]">{order.customerAddress}</span>
              {order.deliveryNotes && (
                <span className="block text-xs text-[#78716C] mt-1">
                  Catatan: {order.deliveryNotes}
                </span>
              )}
            </div>
            <div className="pt-2 border-t border-[#E7E5E0] space-y-1">
              {order.items.map((item, idx) => (
                <div key={idx} className="flex justify-between text-xs">
                  <span className="text-[#1C1917]">
                    {item.productName} ({item.variantLabel}) x{item.qty}
                  </span>
                  <span className="font-mono tabular-nums text-[#57534E]">
                    {formatRupiah(item.lineTotal)}
                  </span>
                </div>
              ))}
              <div className="flex justify-between pt-2 border-t border-[#E7E5E0] font-semibold">
                <span>Subtotal Produk</span>
                <span className="font-mono tabular-nums">{formatRupiah(order.subtotal)}</span>
              </div>
            </div>
          </div>

          {/* Editable Shipping & Status */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Ongkos Kirim (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={shippingCost}
                onChange={(e) => setShippingCost(Number(e.target.value))}
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Diskon (Rp)
              </label>
              <input
                type="number"
                min={0}
                value={discount}
                onChange={(e) => setDiscount(Number(e.target.value))}
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Status Pesanan
              </label>
              <select
                value={status}
                onChange={(e) => setStatus(e.target.value as OrderStatus)}
                className="w-full px-3 py-2 border border-[#E7E5E0] rounded-lg text-sm bg-white focus:outline-none focus:border-[#1F4E3D]"
              >
                {Object.entries(ORDER_STATUS_META).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Metode Pembayaran
              </label>
              <input
                type="text"
                maxLength={60}
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
                placeholder="Transfer Bank / QRIS / COD"
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Catatan Owner (Tampil di Invoice)
              </label>
              <input
                type="text"
                maxLength={400}
                value={ownerNotes}
                onChange={(e) => setOwnerNotes(e.target.value)}
                placeholder="Contoh: Estimasi kurir tiba pukul 14.00"
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>
          </div>

          {/* Stock Deduction Checkbox */}
          {!order.stockDeducted ? (
            <label className="flex items-center gap-2.5 text-sm text-[#1C1917] bg-amber-50 border border-amber-200 rounded-lg px-3.5 py-2.5 cursor-pointer">
              <input
                type="checkbox"
                checked={deductStock}
                onChange={(e) => setDeductStock(e.target.checked)}
                className="accent-[#1F4E3D] w-4 h-4"
              />
              <span>Potong stok produk secara otomatis saat menyimpan perubahan ini</span>
            </label>
          ) : (
            <p className="text-xs text-emerald-700">
              Stok produk untuk pesanan ini sudah dipotong sebelumnya.
            </p>
          )}

          {/* Total Preview */}
          <div className="flex items-center justify-between pt-4 border-t border-[#E7E5E0]">
            <span className="text-sm font-medium text-[#57534E]">Total Tagihan Invoice</span>
            <span className="font-mono text-2xl font-semibold text-[#1F4E3D] tabular-nums">
              {formatRupiah(previewTotal)}
            </span>
          </div>

          {/* Share & Invoice Actions */}
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-[200px] inline-flex items-center justify-center gap-2 px-4 py-2.5 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D]"
            >
              <MessageCircle className="w-4 h-4" />
              Share Invoice ke WA Customer
            </a>
            <button
              type="button"
              onClick={onPreviewInvoice}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#E7E5E0] text-sm font-medium rounded-lg hover:bg-[#F5F3EE] cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              Lihat / Cetak
            </button>
            <button
              type="button"
              onClick={handleCopyInvoiceLink}
              className="inline-flex items-center gap-1.5 px-3.5 py-2.5 bg-white border border-[#E7E5E0] text-sm font-medium rounded-lg hover:bg-[#F5F3EE] cursor-pointer"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
              {copiedLink ? 'Tersalin' : 'Salin Link'}
            </button>
          </div>
        </div>

        <div className="px-6 py-4 border-t border-[#E7E5E0] bg-[#FAF9F6] flex items-center justify-between rounded-b-xl">
          <button
            type="button"
            onClick={handleDelete}
            className="inline-flex items-center gap-1 text-xs font-medium text-rose-700 hover:underline cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Hapus Pesanan
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-5 py-2 bg-[#1C1917] text-white text-sm font-semibold rounded-lg hover:bg-[#292524] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-4 h-4" />
              {saving ? 'Menyimpan...' : 'Simpan Perubahan'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
