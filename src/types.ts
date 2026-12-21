export type ProductCategory =
  | 'Susu Kurma'
  | 'Teh & Creamy'
  | 'Jamu & Herbal'
  | 'Kopi & Spesial'
  | 'Air Zamzam';

export const PRODUCT_CATEGORIES: ProductCategory[] = [
  'Susu Kurma',
  'Teh & Creamy',
  'Jamu & Herbal',
  'Kopi & Spesial',
  'Air Zamzam',
];

export type OrderStatus =
  | 'menunggu_ongkir'
  | 'menunggu_pembayaran'
  | 'lunas'
  | 'selesai'
  | 'dibatalkan';

export type ExpenseCategory =
  | 'bahan_baku'
  | 'kemasan'
  | 'operasional'
  | 'pengiriman'
  | 'promosi'
  | 'lainnya';

export const ORDER_STATUS_META: Record<
  OrderStatus,
  { label: string; colorClass: string; dotColor: string; shortNote: string }
> = {
  menunggu_ongkir: {
    label: 'Menunggu Ongkir',
    colorClass: 'text-amber-800 bg-amber-50 border-amber-200',
    dotColor: 'bg-amber-600',
    shortNote: 'Owner sedang mengecek ongkos kirim',
  },
  menunggu_pembayaran: {
    label: 'Menunggu Pembayaran',
    colorClass: 'text-sky-800 bg-sky-50 border-sky-200',
    dotColor: 'bg-sky-600',
    shortNote: 'Invoice telah terbit, silakan transfer',
  },
  lunas: {
    label: 'Lunas',
    colorClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    dotColor: 'bg-emerald-600',
    shortNote: 'Pembayaran diterima, pesanan disiapkan',
  },
  selesai: {
    label: 'Selesai',
    colorClass: 'text-stone-700 bg-stone-100 border-stone-200',
    dotColor: 'bg-stone-500',
    shortNote: 'Pesanan telah diterima pelanggan',
  },
  dibatalkan: {
    label: 'Dibatalkan',
    colorClass: 'text-rose-800 bg-rose-50 border-rose-200',
    dotColor: 'bg-rose-600',
    shortNote: 'Pesanan dibatalkan',
  },
};

export const EXPENSE_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  bahan_baku: 'Bahan Baku',
  kemasan: 'Kemasan & Botol',
  operasional: 'Operasional',
  pengiriman: 'Pengiriman',
  promosi: 'Promosi',
  lainnya: 'Lainnya',
};

export interface ProductVariant {
  id: string;
  label: string;
  price: number;
  stock: number;
  costPrice: number;
}

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  description: string;
  imageUrl: string;
  hasCustomPhoto: boolean;
  photoVersion: number;
  isActive: boolean;
  sortOrder: number;
  variants: ProductVariant[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CartItem {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  costPrice: number;
  qty: number;
  imageUrl: string;
  hasCustomPhoto: boolean;
  photoVersion: number;
  maxStock: number;
}

export interface OrderItem {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  unitPrice: number;
  costPrice: number;
  qty: number;
  lineTotal: number;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerName: string;
  customerPhone: string;
  customerAddress: string;
  deliveryNotes: string;
  items: OrderItem[];
  subtotal: number;
  shippingCost: number;
  discount: number;
  total: number;
  estimatedProfit: number;
  status: OrderStatus;
  paymentMethod: string;
  ownerNotes: string;
  stockDeducted: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Expense {
  id: string;
  title: string;
  category: ExpenseCategory;
  amount: number;
  date: string; // YYYY-MM-DD
  notes: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface StoreSettings {
  storeName: string;
  tagline: string;
  ownerWhatsApp: string;
  address: string;
  bankName: string;
  bankAccountNumber: string;
  bankAccountHolder: string;
  paymentNote: string;
  updatedAt?: unknown;
}

export type AppView = 'store' | 'owner' | 'invoice';
export type OwnerTab = 'overview' | 'orders' | 'products' | 'finance' | 'settings';
