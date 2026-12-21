import { DEFAULT_STORE_SETTINGS, INITIAL_PRODUCTS } from '../data/catalog';
import { generateOrderNumber, generateOrderToken } from '../lib/format';
import type {
  CartItem,
  Expense,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  ProductVariant,
  StoreSettings,
} from '../types';

export type Unsubscribe = () => void;

const SETTINGS_KEY = 'almadina_settings_v1';
const PRODUCTS_KEY = 'almadina_products_v1';
const ORDERS_KEY = 'almadina_orders_v1';
const EXPENSES_KEY = 'almadina_expenses_v1';
const PHOTO_CACHE_PREFIX = 'almadina_photo_';

const memoryPhotoCache = new Map<string, string>();
const productListeners = new Set<(products: Product[]) => void>();
const orderListeners = new Set<(orders: Order[]) => void>();
const expenseListeners = new Set<(expenses: Expense[]) => void>();
const settingsListeners = new Set<(settings: StoreSettings) => void>();

let storageBound = false;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function writeJson<T>(key: string, value: T): void {
  localStorage.setItem(key, JSON.stringify(value));
}

function bindStorageEvents(): void {
  if (storageBound || typeof window === 'undefined') return;
  storageBound = true;
  window.addEventListener('storage', (e) => {
    if (e.key === PRODUCTS_KEY) emitProducts();
    if (e.key === ORDERS_KEY) emitOrders();
    if (e.key === EXPENSES_KEY) emitExpenses();
    if (e.key === SETTINGS_KEY) emitSettings();
  });
}

function getStoredSettingsSync(): StoreSettings {
  const saved = readJson<Partial<StoreSettings> | null>(SETTINGS_KEY, null);
  if (!saved) return { ...DEFAULT_STORE_SETTINGS };
  const next: StoreSettings = {
    ...DEFAULT_STORE_SETTINGS,
    ...saved,
  };
  if (!next.ownerWhatsApp || next.ownerWhatsApp === '6281234567890') {
    next.ownerWhatsApp = DEFAULT_STORE_SETTINGS.ownerWhatsApp;
  }
  if (!next.storeName || next.storeName === 'Al Madina Drinkery') {
    next.storeName = DEFAULT_STORE_SETTINGS.storeName;
  }
  if (!next.bankAccountHolder || next.bankAccountHolder === 'Al Madina Drinkery') {
    next.bankAccountHolder = DEFAULT_STORE_SETTINGS.bankAccountHolder;
  }
  if (!next.address || next.address === 'Jl. Melati No. 12, Jakarta Selatan') {
    next.address = DEFAULT_STORE_SETTINGS.address;
  }
  return next;
}

function getStoredProductsSync(): Product[] {
  const saved = readJson<Product[] | null>(PRODUCTS_KEY, null);
  if (!Array.isArray(saved) || saved.length === 0) {
    return INITIAL_PRODUCTS.map((p) => ({
      ...p,
      variants: p.variants.map((v) => ({ ...v })),
    }));
  }
  return [...saved].sort((a, b) => a.sortOrder - b.sortOrder);
}

function getStoredOrdersSync(): Order[] {
  const saved = readJson<Order[] | null>(ORDERS_KEY, null);
  if (!Array.isArray(saved)) return [];
  return [...saved].sort((a, b) => {
    const ta = new Date(a.createdAt as string | number | Date).getTime() || 0;
    const tb = new Date(b.createdAt as string | number | Date).getTime() || 0;
    return tb - ta;
  });
}

function getStoredExpensesSync(): Expense[] {
  const saved = readJson<Expense[] | null>(EXPENSES_KEY, null);
  if (!Array.isArray(saved)) return [];
  return [...saved].sort((a, b) => b.date.localeCompare(a.date));
}

function emitProducts(): void {
  const items = getStoredProductsSync();
  productListeners.forEach((cb) => cb(items));
}

function emitOrders(): void {
  const items = getStoredOrdersSync();
  orderListeners.forEach((cb) => cb(items));
}

function emitExpenses(): void {
  const items = getStoredExpensesSync();
  expenseListeners.forEach((cb) => cb(items));
}

function emitSettings(): void {
  const settings = getStoredSettingsSync();
  settingsListeners.forEach((cb) => cb(settings));
}

// ---- Store Settings ----
export async function fetchStoreSettings(): Promise<StoreSettings> {
  return getStoredSettingsSync();
}

export function subscribeStoreSettings(onData: (settings: StoreSettings) => void): Unsubscribe {
  bindStorageEvents();
  settingsListeners.add(onData);
  onData(getStoredSettingsSync());
  return () => {
    settingsListeners.delete(onData);
  };
}

export async function saveStoreSettings(
  settings: Omit<StoreSettings, 'updatedAt'>
): Promise<void> {
  const next: StoreSettings = {
    storeName: settings.storeName.trim().slice(0, 100),
    tagline: settings.tagline.trim().slice(0, 200),
    ownerWhatsApp: settings.ownerWhatsApp.trim().slice(0, 25),
    address: settings.address.trim().slice(0, 300),
    bankName: settings.bankName.trim().slice(0, 80),
    bankAccountNumber: settings.bankAccountNumber.trim().slice(0, 60),
    bankAccountHolder: settings.bankAccountHolder.trim().slice(0, 120),
    paymentNote: settings.paymentNote.trim().slice(0, 400),
    updatedAt: new Date().toISOString(),
  };
  writeJson(SETTINGS_KEY, next);
  emitSettings();
}

// ---- Products ----
export async function fetchPublicProducts(): Promise<Product[]> {
  return getStoredProductsSync().filter((p) => p.isActive);
}

export function subscribeAllProducts(onData: (products: Product[]) => void): Unsubscribe {
  bindStorageEvents();
  productListeners.add(onData);
  onData(getStoredProductsSync());
  return () => {
    productListeners.delete(onData);
  };
}

export async function seedInitialCatalog(): Promise<number> {
  const current = getStoredProductsSync();
  const existingIds = new Set(current.map((p) => p.id));
  const toAdd = INITIAL_PRODUCTS.filter((p) => !existingIds.has(p.id)).map((p) => ({
    ...p,
    variants: p.variants.map((v) => ({ ...v })),
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }));

  if (toAdd.length > 0 || !localStorage.getItem(PRODUCTS_KEY)) {
    writeJson(PRODUCTS_KEY, [...current, ...toAdd]);
    emitProducts();
  }
  return toAdd.length;
}

export async function saveProduct(
  product: Omit<Product, 'createdAt' | 'updatedAt'>,
  isNew: boolean
): Promise<void> {
  const cleanVariants: ProductVariant[] = product.variants.slice(0, 10).map((v) => ({
    id: v.id.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64) || 'var',
    label: v.label.trim().slice(0, 40),
    price: Math.max(0, Number(v.price) || 0),
    stock: Math.max(0, Math.round(Number(v.stock) || 0)),
    costPrice: Math.max(0, Number(v.costPrice) || 0),
  }));

  const current = getStoredProductsSync();
  const idx = current.findIndex((p) => p.id === product.id);
  const now = new Date().toISOString();

  const record: Product = {
    id: product.id,
    name: product.name.trim().slice(0, 120),
    category: product.category,
    description: product.description.trim().slice(0, 400),
    imageUrl: product.imageUrl.trim().slice(0, 500),
    hasCustomPhoto: product.hasCustomPhoto,
    photoVersion: product.photoVersion,
    isActive: product.isActive,
    sortOrder: product.sortOrder,
    variants: cleanVariants,
    createdAt: idx >= 0 && !isNew ? current[idx].createdAt : now,
    updatedAt: now,
  };

  if (idx >= 0) {
    current[idx] = record;
  } else {
    current.push(record);
  }

  writeJson(PRODUCTS_KEY, current);
  emitProducts();
}

export async function updateProductVariantsStock(
  productId: string,
  variants: ProductVariant[],
  fallbackProduct?: Product
): Promise<void> {
  const cleanVariants = variants.slice(0, 10).map((v) => ({
    id: v.id,
    label: v.label,
    price: Math.max(0, Number(v.price) || 0),
    stock: Math.max(0, Math.round(Number(v.stock) || 0)),
    costPrice: Math.max(0, Number(v.costPrice) || 0),
  }));

  const current = getStoredProductsSync();
  const idx = current.findIndex((p) => p.id === productId);
  const now = new Date().toISOString();

  if (idx >= 0) {
    current[idx] = { ...current[idx], variants: cleanVariants, updatedAt: now };
  } else if (fallbackProduct) {
    current.push({ ...fallbackProduct, variants: cleanVariants, updatedAt: now });
  }

  writeJson(PRODUCTS_KEY, current);
  emitProducts();
}

export async function removeProduct(productId: string): Promise<void> {
  const current = getStoredProductsSync().filter((p) => p.id !== productId);
  writeJson(PRODUCTS_KEY, current);
  try {
    localStorage.removeItem(`${PHOTO_CACHE_PREFIX}${productId}`);
  } catch {
    // ignore
  }
  emitProducts();
}

// ---- Product Photos (stored locally per productId) ----
export async function uploadProductPhoto(
  productId: string,
  dataUrl: string,
  fallbackProduct?: Product
): Promise<number> {
  const photoVersion = Date.now();
  memoryPhotoCache.set(`${productId}:${photoVersion}`, dataUrl);
  try {
    localStorage.setItem(`${PHOTO_CACHE_PREFIX}${productId}`, dataUrl);
  } catch {
    throw new Error('Penyimpanan browser penuh. Gunakan foto dengan ukuran lebih kecil.');
  }

  const current = getStoredProductsSync();
  const idx = current.findIndex((p) => p.id === productId);
  const now = new Date().toISOString();

  if (idx >= 0) {
    current[idx] = {
      ...current[idx],
      hasCustomPhoto: true,
      photoVersion,
      updatedAt: now,
    };
  } else if (fallbackProduct) {
    current.push({
      ...fallbackProduct,
      hasCustomPhoto: true,
      photoVersion,
      updatedAt: now,
    });
  }

  writeJson(PRODUCTS_KEY, current);
  emitProducts();
  return photoVersion;
}

export async function clearProductCustomPhoto(
  productId: string,
  fallbackImageUrl: string
): Promise<void> {
  try {
    localStorage.removeItem(`${PHOTO_CACHE_PREFIX}${productId}`);
  } catch {
    // ignore
  }
  const current = getStoredProductsSync();
  const idx = current.findIndex((p) => p.id === productId);
  if (idx >= 0) {
    current[idx] = {
      ...current[idx],
      hasCustomPhoto: false,
      photoVersion: 0,
      imageUrl: fallbackImageUrl,
      updatedAt: new Date().toISOString(),
    };
    writeJson(PRODUCTS_KEY, current);
    emitProducts();
  }
}

export async function fetchProductPhoto(
  productId: string,
  photoVersion: number
): Promise<string | null> {
  const cacheKey = `${productId}:${photoVersion}`;
  if (memoryPhotoCache.has(cacheKey)) {
    return memoryPhotoCache.get(cacheKey) || null;
  }
  try {
    const saved =
      localStorage.getItem(`${PHOTO_CACHE_PREFIX}${productId}`) ||
      localStorage.getItem(`${PHOTO_CACHE_PREFIX}${productId}_${photoVersion}`);
    if (saved) {
      memoryPhotoCache.set(cacheKey, saved);
      return saved;
    }
  } catch {
    // ignore
  }
  return null;
}

// ---- Orders & Invoices ----
export async function createCustomerOrder(payload: {
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryNotes: string;
  cartItems: CartItem[];
}): Promise<Order> {
  const orderId = generateOrderToken();
  const orderNumber = generateOrderNumber();
  const items: OrderItem[] = payload.cartItems.slice(0, 50).map((item) => ({
    productId: item.productId.slice(0, 128),
    productName: item.productName.slice(0, 120),
    variantId: item.variantId.slice(0, 64),
    variantLabel: item.variantLabel.slice(0, 40),
    unitPrice: item.unitPrice,
    costPrice: item.costPrice,
    qty: item.qty,
    lineTotal: item.unitPrice * item.qty,
  }));

  const subtotal = items.reduce((sum, i) => sum + i.lineTotal, 0);
  const totalCost = items.reduce((sum, i) => sum + i.costPrice * i.qty, 0);
  const estimatedProfit = subtotal - totalCost;
  const now = new Date().toISOString();

  const newOrder: Order = {
    id: orderId,
    orderNumber,
    customerName: payload.customerName.trim().slice(0, 120),
    customerPhone: payload.customerPhone.trim().slice(0, 25),
    customerAddress: payload.customerAddress.trim().slice(0, 500),
    deliveryNotes: payload.deliveryNotes.trim().slice(0, 400),
    items,
    subtotal,
    shippingCost: 0,
    discount: 0,
    total: subtotal,
    estimatedProfit,
    status: 'menunggu_ongkir',
    paymentMethod: '',
    ownerNotes: '',
    stockDeducted: false,
    createdAt: now,
    updatedAt: now,
  };

  const current = getStoredOrdersSync();
  writeJson(ORDERS_KEY, [newOrder, ...current]);
  emitOrders();
  return newOrder;
}

export async function fetchOrderById(orderId: string): Promise<Order | null> {
  return getStoredOrdersSync().find((o) => o.id === orderId) || null;
}

export function subscribeAllOrders(onData: (orders: Order[]) => void): Unsubscribe {
  bindStorageEvents();
  orderListeners.add(onData);
  onData(getStoredOrdersSync());
  return () => {
    orderListeners.delete(onData);
  };
}

export async function updateOrderByOwner(
  order: Order,
  updates: {
    shippingCost: number;
    discount: number;
    status: OrderStatus;
    paymentMethod: string;
    ownerNotes: string;
    deductStockNow?: boolean;
  },
  allProducts: Product[]
): Promise<void> {
  const shippingCost = Math.max(0, Math.round(updates.shippingCost));
  const discount = Math.max(0, Math.round(updates.discount));
  const total = Math.max(0, order.subtotal + shippingCost - discount);
  const shouldDeduct = Boolean(updates.deductStockNow) && !order.stockDeducted;
  const now = new Date().toISOString();

  const orders = getStoredOrdersSync();
  const idx = orders.findIndex((o) => o.id === order.id);
  if (idx >= 0) {
    orders[idx] = {
      ...orders[idx],
      shippingCost,
      discount,
      total,
      status: updates.status,
      paymentMethod: updates.paymentMethod.trim().slice(0, 60),
      ownerNotes: updates.ownerNotes.trim().slice(0, 400),
      stockDeducted: shouldDeduct ? true : orders[idx].stockDeducted,
      updatedAt: now,
    };
    writeJson(ORDERS_KEY, orders);
    emitOrders();
  }

  if (shouldDeduct) {
    const qtyByProduct = new Map<string, Map<string, number>>();
    for (const item of order.items) {
      if (!qtyByProduct.has(item.productId)) {
        qtyByProduct.set(item.productId, new Map());
      }
      const variantMap = qtyByProduct.get(item.productId)!;
      variantMap.set(item.variantId, (variantMap.get(item.variantId) || 0) + item.qty);
    }

    const baseProducts = getStoredProductsSync().length > 0 ? getStoredProductsSync() : allProducts;
    const nextProducts = baseProducts.map((prod) => {
      const variantQtyMap = qtyByProduct.get(prod.id);
      if (!variantQtyMap) return prod;
      const nextVariants = prod.variants.map((v) => {
        const sold = variantQtyMap.get(v.id) || 0;
        return sold > 0 ? { ...v, stock: Math.max(0, v.stock - sold) } : v;
      });
      return { ...prod, variants: nextVariants, updatedAt: now };
    });

    writeJson(PRODUCTS_KEY, nextProducts);
    emitProducts();
  }
}

export async function deleteOrder(orderId: string): Promise<void> {
  const next = getStoredOrdersSync().filter((o) => o.id !== orderId);
  writeJson(ORDERS_KEY, next);
  emitOrders();
}

// ---- Expenses ----
export function subscribeExpenses(onData: (expenses: Expense[]) => void): Unsubscribe {
  bindStorageEvents();
  expenseListeners.add(onData);
  onData(getStoredExpensesSync());
  return () => {
    expenseListeners.delete(onData);
  };
}

export async function addExpense(
  payload: Omit<Expense, 'id' | 'createdAt' | 'updatedAt'>
): Promise<void> {
  const id = `exp_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
  const now = new Date().toISOString();
  const nextExpense: Expense = {
    id,
    title: payload.title.trim().slice(0, 120),
    category: payload.category,
    amount: Math.max(1, Math.round(payload.amount)),
    date: payload.date,
    notes: payload.notes.trim().slice(0, 300),
    createdAt: now,
    updatedAt: now,
  };
  writeJson(EXPENSES_KEY, [nextExpense, ...getStoredExpensesSync()]);
  emitExpenses();
}

export async function deleteExpense(expenseId: string): Promise<void> {
  const next = getStoredExpensesSync().filter((e) => e.id !== expenseId);
  writeJson(EXPENSES_KEY, next);
  emitExpenses();
}
