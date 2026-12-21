import { useCallback, useEffect, useState } from 'react';
import { CartDrawer } from './components/CartDrawer';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header } from './components/Header';
import { InvoiceView } from './components/InvoiceView';
import { OwnerDashboard } from './components/OwnerDashboard';
import { Storefront } from './components/Storefront';
import { DEFAULT_STORE_SETTINGS, INITIAL_PRODUCTS } from './data/catalog';
import { decodeInvoicePayload } from './lib/format';
import {
  logoutAdminSession,
  subscribeAdminSession,
  type AdminSession,
} from './services/auth';
import {
  fetchOrderById,
  subscribeAllProducts,
  subscribeStoreSettings,
} from './services/db';
import type { AppView, CartItem, Order, Product, StoreSettings } from './types';

const CART_STORAGE_KEY = 'almadina_cart_v1';

function readInitialCart(): CartItem[] {
  try {
    const raw = localStorage.getItem(CART_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [view, setView] = useState<AppView>('store');
  const [invoiceId, setInvoiceId] = useState<string | null>(null);
  const [invoiceEncoded, setInvoiceEncoded] = useState<string | null>(null);
  const [activeInvoice, setActiveInvoice] = useState<Order | null>(null);
  const [loadingInvoice, setLoadingInvoice] = useState(false);

  const [adminSession, setAdminSession] = useState<AdminSession | null>(null);
  const isAdmin = adminSession !== null;

  const [settings, setSettings] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS);
  const [products, setProducts] = useState<Product[]>(INITIAL_PRODUCTS);

  const [cart, setCart] = useState<CartItem[]>(readInitialCart);
  const [cartOpen, setCartOpen] = useState(false);
  const [editProductId, setEditProductId] = useState<string | null>(null);

  // Subscribe to local admin session
  useEffect(() => subscribeAdminSession(setAdminSession), []);

  // Subscribe to local store settings and active products
  useEffect(() => subscribeStoreSettings(setSettings), []);
  useEffect(
    () => subscribeAllProducts((all) => setProducts(all.filter((p) => p.isActive))),
    []
  );

  // Detect ?invoice=<orderId>&data=<encoded> URL on first load
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const inv = params.get('invoice');
    const data = params.get('data');
    if (inv && /^[a-zA-Z0-9_-]{4,128}$/.test(inv)) {
      setInvoiceId(inv);
      setInvoiceEncoded(data);
      setView('invoice');
    }
  }, []);

  // Load invoice by local ID or decoded URL snapshot fallback
  useEffect(() => {
    if (view !== 'invoice' || !invoiceId) return;
    let active = true;
    setLoadingInvoice(true);
    fetchOrderById(invoiceId)
      .then((order) => {
        if (!active) return;
        if (order) {
          setActiveInvoice(order);
        } else if (invoiceEncoded) {
          setActiveInvoice(decodeInvoicePayload(invoiceEncoded));
        } else {
          setActiveInvoice(null);
        }
      })
      .catch(() => {
        if (!active) return;
        setActiveInvoice(invoiceEncoded ? decodeInvoicePayload(invoiceEncoded) : null);
      })
      .finally(() => {
        if (active) setLoadingInvoice(false);
      });
    return () => {
      active = false;
    };
  }, [view, invoiceId, invoiceEncoded]);

  // Persist cart in localStorage
  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota
    }
  }, [cart]);

  // Sync page title with store name
  useEffect(() => {
    document.title = `${settings.storeName} — Susu Kurma, Jamu Herbal & Air Zamzam`;
  }, [settings.storeName]);

  const handleNavigate = useCallback((nextView: AppView) => {
    setView(nextView);
    if (nextView === 'store') {
      const url = new URL(window.location.href);
      if (url.searchParams.has('invoice') || url.searchParams.has('data')) {
        url.searchParams.delete('invoice');
        url.searchParams.delete('data');
        window.history.replaceState({}, '', url.toString());
      }
      setInvoiceId(null);
      setInvoiceEncoded(null);
      setActiveInvoice(null);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const handleOpenInvoice = (orderId: string) => {
    const url = new URL(window.location.href);
    url.searchParams.set('invoice', orderId);
    url.searchParams.delete('data');
    window.history.replaceState({}, '', url.toString());
    setInvoiceId(orderId);
    setInvoiceEncoded(null);
    setView('invoice');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleScrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleAddToCart = (incoming: CartItem) => {
    setCart((prev) => {
      const idx = prev.findIndex(
        (i) => i.productId === incoming.productId && i.variantId === incoming.variantId
      );
      if (idx === -1) return [...prev, incoming];
      const next = [...prev];
      const mergedQty = Math.min(incoming.maxStock, next[idx].qty + incoming.qty);
      next[idx] = { ...next[idx], qty: mergedQty, maxStock: incoming.maxStock };
      return next;
    });
  };

  const handleUpdateQty = (productId: string, variantId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.productId !== productId || i.variantId !== variantId) return i;
          const nextQty = Math.min(i.maxStock, i.qty + delta);
          return nextQty <= 0 ? null : { ...i, qty: nextQty };
        })
        .filter((item): item is CartItem => item !== null)
    );
  };

  const handleRemoveItem = (productId: string, variantId: string) => {
    setCart((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variantId === variantId))
    );
  };

  const handleClearCart = () => setCart([]);

  const cartCount = cart.reduce((sum, item) => sum + item.qty, 0);

  return (
    <ErrorBoundary>
      <div className="min-h-screen bg-[#FAF9F6] text-[#1C1917] flex flex-col">
        <Header
          storeName={settings.storeName}
          view={view}
          cartCount={cartCount}
          isAdminSignedIn={isAdmin}
          onNavigate={handleNavigate}
          onAdminLogout={() => {
            logoutAdminSession();
            handleNavigate('store');
          }}
          onOpenCart={() => setCartOpen(true)}
          onScrollToSection={handleScrollToSection}
        />

        <div className="flex-1">
          {view === 'store' && (
            <Storefront
              settings={settings}
              products={products}
              loading={false}
              isAdmin={isAdmin}
              onAddToCart={handleAddToCart}
              onOpenOwner={() => handleNavigate('owner')}
              onEditProduct={(productId) => {
                setEditProductId(productId);
                handleNavigate('owner');
              }}
              onScrollToSection={handleScrollToSection}
            />
          )}

          {view === 'owner' && (
            <OwnerDashboard
              adminSession={adminSession}
              settings={settings}
              initialEditProductId={editProductId}
              onConsumeEditProduct={() => setEditProductId(null)}
              onSettingsUpdated={(next) => setSettings(next)}
              onBackToStore={() => handleNavigate('store')}
            />
          )}

          {view === 'invoice' && (
            <InvoiceView
              order={activeInvoice}
              loading={loadingInvoice}
              settings={settings}
              onBack={() => handleNavigate('store')}
            />
          )}
        </div>

        <CartDrawer
          open={cartOpen}
          settings={settings}
          cart={cart}
          onClose={() => setCartOpen(false)}
          onUpdateQty={handleUpdateQty}
          onRemoveItem={handleRemoveItem}
          onClearCart={handleClearCart}
          onOpenInvoice={handleOpenInvoice}
        />
      </div>
    </ErrorBoundary>
  );
}
