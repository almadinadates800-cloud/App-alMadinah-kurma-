import { useMemo, useState, type FormEvent } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download, Plus, Trash2 } from 'lucide-react';
import { formatDateIndo, formatRupiah, toDateObject, todayIsoDate } from '../../lib/format';
import { addExpense, deleteExpense } from '../../services/db';
import {
  EXPENSE_CATEGORY_LABELS,
  type Expense,
  type ExpenseCategory,
  type Order,
} from '../../types';

interface FinanceReportsProps {
  orders: Order[];
  expenses: Expense[];
  mode?: 'overview' | 'finance';
}

type DateRangeKey = 'all' | 'month' | '7d' | 'today';

export function FinanceReports({ orders, expenses, mode = 'finance' }: FinanceReportsProps) {
  const [range, setRange] = useState<DateRangeKey>('month');
  const [title, setTitle] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('bahan_baku');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayIsoDate());
  const [notes, setNotes] = useState('');
  const [savingExpense, setSavingExpense] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const flash = (type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => setNotice(null), 3000);
  };

  const rangeStart = useMemo(() => {
    const now = new Date();
    if (range === 'today') {
      return new Date(now.getFullYear(), now.getMonth(), now.getDate());
    }
    if (range === '7d') {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
      d.setDate(d.getDate() - 6);
      return d;
    }
    if (range === 'month') {
      return new Date(now.getFullYear(), now.getMonth(), 1);
    }
    return null;
  }, [range]);

  const filteredOrders = useMemo(() => {
    return orders.filter((o) => {
      if (!rangeStart) return true;
      const d = toDateObject(o.createdAt);
      return d ? d >= rangeStart : true;
    });
  }, [orders, rangeStart]);

  const filteredExpenses = useMemo(() => {
    return expenses.filter((e) => {
      if (!rangeStart) return true;
      const d = new Date(`${e.date}T00:00:00`);
      return !Number.isNaN(d.getTime()) ? d >= rangeStart : true;
    });
  }, [expenses, rangeStart]);

  const metrics = useMemo(() => {
    const paidOrders = filteredOrders.filter(
      (o) => o.status === 'lunas' || o.status === 'selesai'
    );
    const pendingShipping = orders.filter((o) => o.status === 'menunggu_ongkir').length;
    const revenueProducts = paidOrders.reduce((s, o) => s + o.subtotal - o.discount, 0);
    const shippingCollected = paidOrders.reduce((s, o) => s + o.shippingCost, 0);
    const totalRevenue = revenueProducts + shippingCollected;
    const grossProfit = paidOrders.reduce((s, o) => s + o.estimatedProfit - o.discount, 0);
    const totalExpenses = filteredExpenses.reduce((s, e) => s + e.amount, 0);
    const netProfit = grossProfit - totalExpenses;
    const totalBottles = paidOrders.reduce(
      (s, o) => s + o.items.reduce((is, i) => is + i.qty, 0),
      0
    );

    return {
      paidCount: paidOrders.length,
      pendingShipping,
      revenueProducts,
      totalRevenue,
      grossProfit,
      totalExpenses,
      netProfit,
      totalBottles,
    };
  }, [filteredOrders, filteredExpenses, orders]);

  const chartData = useMemo(() => {
    const map = new Map<string, { label: string; omzet: number; pengeluaran: number }>();

    const keyForDate = (d: Date) => {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    };

    // Seed last 7 days if range is 7d or month so chart is clear
    const daysToSeed = range === 'today' ? 1 : 7;
    const now = new Date();
    for (let i = daysToSeed - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const key = keyForDate(d);
      map.set(key, {
        label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
        omzet: 0,
        pengeluaran: 0,
      });
    }

    for (const o of filteredOrders) {
      if (o.status !== 'lunas' && o.status !== 'selesai') continue;
      const d = toDateObject(o.createdAt);
      if (!d) continue;
      const key = keyForDate(d);
      const existing = map.get(key) || {
        label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
        omzet: 0,
        pengeluaran: 0,
      };
      existing.omzet += o.subtotal - o.discount;
      map.set(key, existing);
    }

    for (const e of filteredExpenses) {
      const d = new Date(`${e.date}T00:00:00`);
      if (Number.isNaN(d.getTime())) continue;
      const existing = map.get(e.date) || {
        label: d.toLocaleDateString('id-ID', { day: 'numeric', month: 'short' }),
        omzet: 0,
        pengeluaran: 0,
      };
      existing.pengeluaran += e.amount;
      map.set(e.date, existing);
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-14)
      .map(([, val]) => val);
  }, [filteredOrders, filteredExpenses, range]);

  const topProducts = useMemo(() => {
    const map = new Map<string, { name: string; qty: number; revenue: number; profit: number }>();
    for (const o of filteredOrders) {
      if (o.status !== 'lunas' && o.status !== 'selesai') continue;
      for (const item of o.items) {
        const entry = map.get(item.productName) || {
          name: item.productName,
          qty: 0,
          revenue: 0,
          profit: 0,
        };
        entry.qty += item.qty;
        entry.revenue += item.lineTotal;
        entry.profit += (item.unitPrice - item.costPrice) * item.qty;
        map.set(item.productName, entry);
      }
    }
    return Array.from(map.values())
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 8);
  }, [filteredOrders]);

  const handleAddExpense = async (e: FormEvent) => {
    e.preventDefault();
    const numericAmount = Number(amount);
    if (!title.trim() || !numericAmount || numericAmount <= 0) {
      flash('err', 'Isi keterangan dan nominal pengeluaran yang valid.');
      return;
    }
    setSavingExpense(true);
    try {
      await addExpense({
        title: title.trim(),
        category,
        amount: numericAmount,
        date,
        notes: notes.trim(),
      });
      setTitle('');
      setAmount('');
      setNotes('');
      flash('ok', 'Pengeluaran berhasil dicatat.');
    } catch {
      flash('err', 'Gagal mencatat pengeluaran.');
    } finally {
      setSavingExpense(false);
    }
  };

  const handleDeleteExpense = async (id: string) => {
    try {
      await deleteExpense(id);
      flash('ok', 'Catatan pengeluaran dihapus.');
    } catch {
      flash('err', 'Gagal menghapus catatan pengeluaran.');
    }
  };

  const handleExportCsv = () => {
    const header = [
      'No Invoice',
      'Tanggal',
      'Customer',
      'No WA',
      'Status',
      'Subtotal',
      'Ongkir',
      'Diskon',
      'Total',
      'Estimasi Laba Kotor',
    ];
    const rows = filteredOrders.map((o) => [
      o.orderNumber,
      formatDateIndo(o.createdAt),
      `"${o.customerName.replace(/"/g, '""')}"`,
      o.customerPhone,
      o.status,
      o.subtotal,
      o.shippingCost,
      o.discount,
      o.total,
      o.estimatedProfit,
    ]);
    const csv = [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `laporan-penjualan-${todayIsoDate()}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
            {mode === 'overview' ? 'Ringkasan Bisnis' : 'Laporan Penjualan & Keuangan'}
          </h2>
          <p className="text-sm text-[#57534E] mt-1">
            Hanya menghitung omzet dari pesanan berstatus Lunas dan Selesai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex bg-[#EFECE6] p-1 rounded-lg">
            {(
              [
                ['today', 'Hari Ini'],
                ['7d', '7 Hari'],
                ['month', 'Bulan Ini'],
                ['all', 'Semua'],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setRange(k)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                  range === k
                    ? 'bg-white text-[#1C1917] shadow-sm'
                    : 'text-[#57534E] hover:text-[#1C1917]'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-white border border-[#E7E5E0] text-xs font-medium text-[#1C1917] rounded-lg hover:bg-[#F5F3EE] cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            Unduh CSV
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

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#78716C] mb-1.5">Omzet Penjualan Produk</p>
          <p className="font-mono text-2xl font-semibold text-[#1C1917] tabular-nums">
            {formatRupiah(metrics.revenueProducts)}
          </p>
          <p className="text-xs text-[#78716C] mt-1.5 tabular-nums">
            {metrics.paidCount} pesanan lunas · {metrics.totalBottles} botol
          </p>
        </div>

        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#78716C] mb-1.5">Estimasi Laba Kotor</p>
          <p className="font-mono text-2xl font-semibold text-[#1F4E3D] tabular-nums">
            {formatRupiah(metrics.grossProfit)}
          </p>
          <p className="text-xs text-[#78716C] mt-1.5">
            Harga jual dikurangi HPP/modal
          </p>
        </div>

        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#78716C] mb-1.5">Total Pengeluaran</p>
          <p className="font-mono text-2xl font-semibold text-rose-700 tabular-nums">
            {formatRupiah(metrics.totalExpenses)}
          </p>
          <p className="text-xs text-[#78716C] mt-1.5 tabular-nums">
            {filteredExpenses.length} transaksi tercatat
          </p>
        </div>

        <div className="bg-white border border-[#E7E5E0] rounded-xl p-5">
          <p className="text-xs font-medium text-[#78716C] mb-1.5">Laba Bersih</p>
          <p
            className={`font-mono text-2xl font-semibold tabular-nums ${
              metrics.netProfit >= 0 ? 'text-[#1F4E3D]' : 'text-rose-700'
            }`}
          >
            {formatRupiah(metrics.netProfit)}
          </p>
          <p className="text-xs text-[#78716C] mt-1.5">
            {metrics.pendingShipping > 0
              ? `${metrics.pendingShipping} pesanan menunggu ongkir`
              : 'Laba kotor dikurangi pengeluaran'}
          </p>
        </div>
      </div>

      {/* Chart + Top Products */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white border border-[#E7E5E0] rounded-xl p-5">
          <div className="mb-4">
            <h3 className="font-display text-lg font-semibold text-[#1C1917]">
              Grafik Omzet vs Pengeluaran
            </h3>
            <p className="text-xs text-[#78716C]">Perbandingan harian (Rp)</p>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#F0EDE7" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={{ stroke: '#E7E5E0' }}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fontSize: 11, fill: '#78716C' }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => `${Math.round(Number(v) / 1000)}rb`}
                />
                <Tooltip
                  formatter={(value) => formatRupiah(Number(value))}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #E7E5E0',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="omzet" name="Omzet" fill="#1F4E3D" radius={[4, 4, 0, 0]} />
                <Bar dataKey="pengeluaran" name="Pengeluaran" fill="#D97706" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-white border border-[#E7E5E0] rounded-xl p-5">
          <h3 className="font-display text-lg font-semibold text-[#1C1917] mb-1">
            Produk Terlaris
          </h3>
          <p className="text-xs text-[#78716C] mb-4">Berdasarkan total omzet periode ini</p>

          {topProducts.length === 0 ? (
            <p className="text-sm text-[#78716C] py-10 text-center">
              Belum ada penjualan selesai pada periode ini.
            </p>
          ) : (
            <div className="divide-y divide-[#F0EDE7]">
              {topProducts.map((item) => (
                <div key={item.name} className="py-2.5 flex items-center justify-between gap-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-[#1C1917] truncate">{item.name}</p>
                    <p className="text-xs text-[#78716C] tabular-nums">{item.qty} botol terjual</p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-mono text-xs font-semibold text-[#1C1917] tabular-nums">
                      {formatRupiah(item.revenue)}
                    </p>
                    <p className="font-mono text-[11px] text-[#1F4E3D] tabular-nums">
                      +{formatRupiah(item.profit)}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Expense Management */}
      {mode === 'finance' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <form
            onSubmit={handleAddExpense}
            className="lg:col-span-4 bg-white border border-[#E7E5E0] rounded-xl p-5 space-y-3.5 h-fit"
          >
            <h3 className="font-display text-lg font-semibold text-[#1C1917]">
              Catat Pengeluaran
            </h3>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Keterangan *
              </label>
              <input
                type="text"
                required
                maxLength={120}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Contoh: Beli kurma sukari 5 kg"
                className="w-full px-3 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Kategori</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full px-2.5 py-2 border border-[#E7E5E0] rounded-lg text-xs bg-white focus:outline-none focus:border-[#1F4E3D]"
                >
                  {Object.entries(EXPENSE_CATEGORY_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#57534E] mb-1">Tanggal</label>
                <input
                  type="date"
                  required
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full px-2.5 py-2 border border-[#E7E5E0] rounded-lg text-xs font-mono focus:outline-none focus:border-[#1F4E3D]"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Nominal (Rp) *
              </label>
              <input
                type="number"
                required
                min={1}
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="150000"
                className="w-full px-3 py-2 border border-[#E7E5E0] rounded-lg text-sm font-mono tabular-nums focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">
                Catatan (Opsional)
              </label>
              <input
                type="text"
                maxLength={300}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Nama supplier atau keterangan lain"
                className="w-full px-3 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <button
              type="submit"
              disabled={savingExpense}
              className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D] disabled:opacity-60 cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              {savingExpense ? 'Menyimpan...' : 'Tambah Pengeluaran'}
            </button>
          </form>

          <div className="lg:col-span-8 bg-white border border-[#E7E5E0] rounded-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#E7E5E0]">
              <h3 className="font-display text-lg font-semibold text-[#1C1917]">
                Riwayat Pengeluaran
              </h3>
            </div>

            {filteredExpenses.length === 0 ? (
              <p className="text-sm text-[#78716C] py-12 text-center">
                Belum ada pengeluaran tercatat pada periode ini.
              </p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead>
                    <tr className="text-left text-xs text-[#78716C] bg-[#FAF9F6] border-b border-[#E7E5E0]">
                      <th className="py-2.5 px-4 font-medium">Tanggal</th>
                      <th className="py-2.5 px-4 font-medium">Keterangan</th>
                      <th className="py-2.5 px-4 font-medium">Kategori</th>
                      <th className="py-2.5 px-4 font-medium text-right">Nominal</th>
                      <th className="py-2.5 px-4 font-medium text-right">Hapus</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE7]">
                    {filteredExpenses.map((exp) => (
                      <tr key={exp.id} className="hover:bg-[#FAF9F6]/70">
                        <td className="py-3 px-4 font-mono text-xs text-[#57534E] whitespace-nowrap">
                          {exp.date}
                        </td>
                        <td className="py-3 px-4">
                          <span className="font-medium text-[#1C1917] block">{exp.title}</span>
                          {exp.notes && (
                            <span className="text-xs text-[#78716C]">{exp.notes}</span>
                          )}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#57534E] whitespace-nowrap">
                          {EXPENSE_CATEGORY_LABELS[exp.category]}
                        </td>
                        <td className="py-3 px-4 text-right font-mono text-xs font-semibold text-rose-700 tabular-nums whitespace-nowrap">
                          {formatRupiah(exp.amount)}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => handleDeleteExpense(exp.id)}
                            className="p-1.5 text-[#A8A29E] hover:text-rose-600 cursor-pointer"
                            aria-label="Hapus pengeluaran"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
