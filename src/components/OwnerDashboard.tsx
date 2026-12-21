import { useEffect, useState, type FormEvent } from 'react';
import {
  BarChart3,
  ClipboardList,
  Eye,
  EyeOff,
  LayoutDashboard,
  Lock,
  LogOut,
  Package,
  Plus,
  Settings,
  ShieldCheck,
  Store,
  User as UserIcon,
} from 'lucide-react';
import {
  hasAdminAccount,
  loginAdminAccount,
  logoutAdminSession,
  registerAdminAccount,
  type AdminSession,
} from '../services/auth';
import {
  subscribeAllOrders,
  subscribeAllProducts,
  subscribeExpenses,
} from '../services/db';
import type { Expense, Order, OwnerTab, Product, StoreSettings } from '../types';
import { InvoiceView } from './InvoiceView';
import { FinanceReports } from './owner/FinanceReports';
import { OrdersManager } from './owner/OrdersManager';
import { OwnerSettingsPanel } from './owner/OwnerSettingsPanel';
import { ProductsManager } from './owner/ProductsManager';

interface OwnerDashboardProps {
  adminSession: AdminSession | null;
  settings: StoreSettings;
  initialEditProductId?: string | null;
  onConsumeEditProduct?: () => void;
  onSettingsUpdated: (next: StoreSettings) => void;
  onBackToStore: () => void;
}

export function OwnerDashboard({
  adminSession,
  settings,
  initialEditProductId = null,
  onConsumeEditProduct,
  onSettingsUpdated,
  onBackToStore,
}: OwnerDashboardProps) {
  const [tab, setTab] = useState<OwnerTab>(initialEditProductId ? 'products' : 'overview');
  const [accountExists, setAccountExists] = useState<boolean>(() => hasAdminAccount());

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const [products, setProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);
  const [openCreateProductSignal, setOpenCreateProductSignal] = useState(0);

  useEffect(() => {
    setAccountExists(hasAdminAccount());
  }, [adminSession]);

  useEffect(() => {
    if (initialEditProductId) {
      setTab('products');
    }
  }, [initialEditProductId]);

  useEffect(() => {
    if (!adminSession) return;
    const unsubProducts = subscribeAllProducts(setProducts);
    const unsubOrders = subscribeAllOrders(setOrders);
    const unsubExpenses = subscribeExpenses(setExpenses);
    return () => {
      unsubProducts();
      unsubOrders();
      unsubExpenses();
    };
  }, [adminSession]);

  const handleRegister = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    if (password !== confirmPassword) {
      setAuthError('Konfirmasi password tidak sama.');
      return;
    }
    setSubmitting(true);
    try {
      await registerAdminAccount(username, password);
      setAccountExists(true);
      setPassword('');
      setConfirmPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Gagal membuat akun admin.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogin = async (e: FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setSubmitting(true);
    try {
      await loginAdminAccount(username, password);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Username atau password salah.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = () => {
    logoutAdminSession();
    setProducts([]);
    setOrders([]);
    setExpenses([]);
    setUsername('');
    setPassword('');
    setConfirmPassword('');
    setAuthError('');
    onBackToStore();
  };

  if (!adminSession) {
    return (
      <div className="max-w-md mx-auto px-4 py-14 sm:py-20">
        <div className="bg-white border border-[#E7E5E0] rounded-xl p-7 sm:p-8">
          <div className="text-center mb-6">
            <ShieldCheck className="w-10 h-10 text-[#1F4E3D] mx-auto mb-3" strokeWidth={1.5} />
            <h1 className="font-display text-2xl font-semibold text-[#1C1917] mb-1.5">
              {accountExists ? 'Login Admin' : 'Buat Akun Admin'}
            </h1>
            <p className="text-sm text-[#57534E] leading-relaxed">
              {accountExists
                ? 'Masukkan username dan password untuk masuk ke panel admin.'
                : 'Tentukan username dan password admin pilihanmu untuk pertama kali.'}
            </p>
          </div>

          <form onSubmit={accountExists ? handleLogin : handleRegister} className="space-y-4">
            <div>
              <label
                htmlFor="admin-username"
                className="block text-xs font-medium text-[#57534E] mb-1.5"
              >
                Username
              </label>
              <div className="relative">
                <UserIcon className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-username"
                  type="text"
                  autoComplete="username"
                  required
                  minLength={3}
                  maxLength={40}
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="Masukkan username"
                  className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E7E5E0] rounded-lg text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
                />
              </div>
            </div>

            <div>
              <label
                htmlFor="admin-password"
                className="block text-xs font-medium text-[#57534E] mb-1.5"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="admin-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete={accountExists ? 'current-password' : 'new-password'}
                  required
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={accountExists ? 'Masukkan password' : 'Minimal 6 karakter'}
                  className="w-full pl-10 pr-11 py-2.5 bg-white border border-[#E7E5E0] rounded-lg text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((s) => !s)}
                  className="p-2 text-[#78716C] hover:text-[#1C1917] absolute right-1 top-1/2 -translate-y-1/2 cursor-pointer"
                  aria-label={showPassword ? 'Sembunyikan password' : 'Lihat password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {!accountExists && (
              <div>
                <label
                  htmlFor="admin-password-confirm"
                  className="block text-xs font-medium text-[#57534E] mb-1.5"
                >
                  Konfirmasi Password
                </label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-[#78716C] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    id="admin-password-confirm"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    required
                    minLength={6}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Ulangi password"
                    className="w-full pl-10 pr-4 py-2.5 bg-white border border-[#E7E5E0] rounded-lg text-sm text-[#1C1917] placeholder:text-[#A8A29E] focus:outline-none focus:ring-2 focus:ring-[#1F4E3D]/20 focus:border-[#1F4E3D]"
                  />
                </div>
              </div>
            )}

            {authError && (
              <p className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-3.5 py-2.5 leading-relaxed">
                {authError}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-2.5 px-4 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? 'Memproses...'
                : accountExists
                  ? 'Masuk'
                  : 'Simpan & Masuk Admin'}
            </button>
          </form>

          <button
            type="button"
            onClick={onBackToStore}
            className="w-full mt-4 py-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] cursor-pointer"
          >
            Kembali ke Katalog Pelanggan
          </button>
        </div>
      </div>
    );
  }

  if (previewOrder) {
    const liveOrder = orders.find((o) => o.id === previewOrder.id) || previewOrder;
    return (
      <InvoiceView
        order={liveOrder}
        settings={settings}
        isOwnerView
        onBack={() => setPreviewOrder(null)}
      />
    );
  }

  const pendingOrdersCount = orders.filter((o) => o.status === 'menunggu_ongkir').length;
  const navItems: Array<{ key: OwnerTab; label: string; icon: typeof LayoutDashboard; count?: number }> = [
    { key: 'overview', label: 'Ringkasan', icon: LayoutDashboard },
    { key: 'orders', label: 'Pesanan & Invoice', icon: ClipboardList, count: pendingOrdersCount },
    { key: 'products', label: 'Produk & Stok', icon: Package },
    { key: 'finance', label: 'Keuangan', icon: BarChart3 },
    { key: 'settings', label: 'Pengaturan', icon: Settings },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-5 lg:py-8 space-y-5">
      {/* Always-visible Admin Mode Bar (Desktop + Mobile) */}
      <div className="bg-white border border-[#E7E5E0] rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs font-semibold text-[#1F4E3D]">Mode Admin Aktif</p>
          <p className="text-xs text-[#57534E] truncate">{adminSession.username}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => {
              setTab('products');
              setOpenCreateProductSignal((n) => n + 1);
            }}
            className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#1F4E3D] text-white text-xs font-semibold rounded-lg hover:bg-[#163A2D] cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            Upload Produk
          </button>
          <button
            type="button"
            onClick={onBackToStore}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FAF9F6] border border-[#E7E5E0] text-xs font-medium text-[#1C1917] rounded-lg hover:bg-[#F0EDE7] cursor-pointer"
          >
            <Store className="w-3.5 h-3.5" />
            Lihat Toko
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 rounded-lg hover:bg-rose-100 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Keluar Admin
          </button>
        </div>
      </div>

      <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
        {/* Sidebar */}
        <aside className="lg:w-60 shrink-0 space-y-4">
          <div className="bg-white border border-[#E7E5E0] rounded-xl p-2 flex lg:flex-col gap-1 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = tab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#1F4E3D] text-white'
                      : 'text-[#57534E] hover:bg-[#F5F3EE] hover:text-[#1C1917]'
                  }`}
                >
                  <span className="inline-flex items-center gap-2.5">
                    <Icon className="w-4 h-4 shrink-0" />
                    {item.label}
                  </span>
                  {item.count !== undefined && item.count > 0 && (
                    <span
                      className={`text-[11px] px-1.5 py-0.5 rounded tabular-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          <div className="hidden lg:block bg-white border border-[#E7E5E0] rounded-xl p-4 space-y-3">
            <button
              type="button"
              onClick={() => {
                setTab('products');
                setOpenCreateProductSignal((n) => n + 1);
              }}
              className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 bg-[#1F4E3D] text-white text-xs font-semibold rounded-lg hover:bg-[#163A2D] transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Upload Produk &amp; Foto
            </button>
            <div className="min-w-0 pt-2 border-t border-[#F0EDE7]">
              <p className="text-xs font-semibold text-[#1C1917] truncate">
                Admin Toko
              </p>
              <p className="text-[11px] text-[#78716C] truncate">{adminSession.username}</p>
            </div>
            <div className="flex flex-col gap-1.5 pt-2 border-t border-[#F0EDE7]">
              <button
                type="button"
                onClick={onBackToStore}
                className="inline-flex items-center gap-2 text-xs font-medium text-[#57534E] hover:text-[#1C1917] py-1 cursor-pointer"
              >
                <Store className="w-3.5 h-3.5" />
                Lihat Halaman Toko
              </button>
              <button
                type="button"
                onClick={handleLogout}
                className="inline-flex items-center gap-2 text-xs font-medium text-rose-700 hover:underline py-1 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                Keluar dari Mode Admin
              </button>
            </div>
          </div>
        </aside>

        {/* Main Viewport */}
        <section className="flex-1 min-w-0">
          {tab === 'overview' && (
            <FinanceReports orders={orders} expenses={expenses} mode="overview" />
          )}
          {tab === 'orders' && (
            <OrdersManager
              orders={orders}
              products={products}
              settings={settings}
              onPreviewInvoice={(ord) => setPreviewOrder(ord)}
            />
          )}
          {tab === 'products' && (
            <ProductsManager
              products={products}
              openCreateSignal={openCreateProductSignal}
              openEditProductId={initialEditProductId}
              onConsumeEditProduct={onConsumeEditProduct}
            />
          )}
          {tab === 'finance' && (
            <FinanceReports orders={orders} expenses={expenses} mode="finance" />
          )}
          {tab === 'settings' && (
            <OwnerSettingsPanel
              settings={settings}
              currentUsername={adminSession.username}
              onUpdated={onSettingsUpdated}
            />
          )}
        </section>
      </div>
    </div>
  );
}
