import type { Order, StoreSettings } from '../types';
import { ORDER_STATUS_META } from '../types';

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  return 'Rp' + safe.toLocaleString('id-ID');
}

export function normalizeWhatsApp(input: string): string {
  const digits = input.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('0')) return '62' + digits.slice(1);
  if (digits.startsWith('8')) return '62' + digits;
  return digits;
}

export function toDateObject(ts: unknown): Date | null {
  if (!ts) return null;
  if (ts instanceof Date) return ts;
  if (typeof ts === 'object' && ts !== null && 'toDate' in ts) {
    const fn = (ts as { toDate?: () => Date }).toDate;
    if (typeof fn === 'function') return fn();
  }
  if (typeof ts === 'string' || typeof ts === 'number') {
    const d = new Date(ts);
    return Number.isNaN(d.getTime()) ? null : d;
  }
  return null;
}

export function formatDateIndo(ts: unknown, withTime = false): string {
  const date = toDateObject(ts);
  if (!date) return '-';
  const opts: Intl.DateTimeFormatOptions = {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  };
  if (withTime) {
    opts.hour = '2-digit';
    opts.minute = '2-digit';
  }
  return date.toLocaleDateString('id-ID', opts);
}

export function todayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function generateOrderToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  const bytes = new Uint8Array(24);
  crypto.getRandomValues(bytes);
  let token = 'ord_';
  for (let i = 0; i < bytes.length; i++) {
    token += chars[bytes[i] % chars.length];
  }
  return token;
}

export function generateOrderNumber(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const bytes = new Uint8Array(2);
  crypto.getRandomValues(bytes);
  const rand = ((bytes[0] << 8) | bytes[1]) % 9000 + 1000;
  return `INV-${y}${m}${d}-${rand}`;
}

function utf8ToBase64Url(input: string): string {
  const bytes = new TextEncoder().encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlToUtf8(input: string): string {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/');
  const padLen = (4 - (padded.length % 4)) % 4;
  const binary = atob(padded + '='.repeat(padLen));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new TextDecoder().decode(bytes);
}

export function encodeInvoicePayload(order: Order): string {
  const createdDate = toDateObject(order.createdAt) || new Date();
  const compact = {
    id: order.id,
    n: order.orderNumber,
    cn: order.customerName,
    cp: order.customerPhone,
    ca: order.customerAddress,
    dn: order.deliveryNotes,
    it: order.items.map((i) => [i.productName, i.variantLabel, i.unitPrice, i.qty, i.lineTotal]),
    sb: order.subtotal,
    sc: order.shippingCost,
    dc: order.discount,
    tt: order.total,
    st: order.status,
    pm: order.paymentMethod,
    on: order.ownerNotes,
    ts: createdDate.toISOString(),
  };
  return utf8ToBase64Url(JSON.stringify(compact));
}

export function decodeInvoicePayload(encoded: string): Order | null {
  try {
    if (!encoded || encoded.length > 16000) return null;
    const raw = JSON.parse(base64UrlToUtf8(encoded)) as Record<string, unknown>;
    if (typeof raw.id !== 'string' || typeof raw.n !== 'string' || !Array.isArray(raw.it)) {
      return null;
    }
    const items = raw.it
      .slice(0, 50)
      .filter((row): row is unknown[] => Array.isArray(row) && row.length >= 5)
      .map((row, idx) => ({
        productId: `shared_${idx}`,
        productName: String(row[0] ?? '').slice(0, 120),
        variantId: `var_${idx}`,
        variantLabel: String(row[1] ?? '').slice(0, 40),
        unitPrice: Math.max(0, Number(row[2]) || 0),
        costPrice: 0,
        qty: Math.max(1, Math.round(Number(row[3]) || 1)),
        lineTotal: Math.max(0, Number(row[4]) || 0),
      }));

    const statusCandidate = String(raw.st ?? 'menunggu_ongkir');
    const validStatuses = ['menunggu_ongkir', 'menunggu_pembayaran', 'diproses', 'selesai', 'dibatalkan'];
    const status = validStatuses.includes(statusCandidate)
      ? (statusCandidate as Order['status'])
      : 'menunggu_ongkir';

    const createdAt = typeof raw.ts === 'string' ? new Date(raw.ts) : new Date();
    const safeCreatedAt = Number.isNaN(createdAt.getTime()) ? new Date() : createdAt;

    return {
      id: raw.id.slice(0, 128),
      orderNumber: raw.n.slice(0, 40),
      customerName: String(raw.cn ?? '').slice(0, 120),
      customerPhone: String(raw.cp ?? '').slice(0, 25),
      customerAddress: String(raw.ca ?? '').slice(0, 500),
      deliveryNotes: String(raw.dn ?? '').slice(0, 400),
      items,
      subtotal: Math.max(0, Number(raw.sb) || 0),
      shippingCost: Math.max(0, Number(raw.sc) || 0),
      discount: Math.max(0, Number(raw.dc) || 0),
      total: Math.max(0, Number(raw.tt) || 0),
      estimatedProfit: 0,
      status,
      paymentMethod: String(raw.pm ?? '').slice(0, 60),
      ownerNotes: String(raw.on ?? '').slice(0, 400),
      stockDeducted: false,
      createdAt: safeCreatedAt,
      updatedAt: safeCreatedAt,
    };
  } catch {
    return null;
  }
}

export function getInvoiceUrl(orderOrId: string | Order): string {
  const url = new URL(window.location.href);
  if (typeof orderOrId === 'string') {
    url.search = `?invoice=${encodeURIComponent(orderOrId)}`;
  } else {
    const data = encodeInvoicePayload(orderOrId);
    url.search = `?invoice=${encodeURIComponent(orderOrId.id)}&data=${encodeURIComponent(data)}`;
  }
  url.hash = '';
  return url.toString();
}

export function buildOwnerWhatsAppOrderMessage(
  order: Order,
  settings: StoreSettings
): string {
  const itemLines = order.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.productName} (${item.variantLabel}) x${item.qty} = ${formatRupiah(item.lineTotal)}`
    )
    .join('\n');

  const lines = [
    `Halo Kak ${settings.storeName}, saya ingin memesan:`,
    '',
    `No. Pesanan: ${order.orderNumber}`,
    `Nama: ${order.customerName}`,
    `No. WA: ${order.customerPhone}`,
    `Alamat: ${order.customerAddress}`,
    order.deliveryNotes ? `Catatan: ${order.deliveryNotes}` : null,
    '',
    '*Daftar Pesanan:*',
    itemLines,
    '',
    `Subtotal: ${formatRupiah(order.subtotal)}`,
    'Ongkos kirim: Mohon diinfokan ya Kak',
    '',
    `Lihat detail pesanan: ${getInvoiceUrl(order)}`,
  ].filter((l): l is string => l !== null);

  return lines.join('\n');
}

export function buildCustomerInvoiceWhatsAppMessage(
  order: Order,
  settings: StoreSettings
): string {
  const itemLines = order.items
    .map(
      (item, idx) =>
        `${idx + 1}. ${item.productName} (${item.variantLabel}) x${item.qty} = ${formatRupiah(item.lineTotal)}`
    )
    .join('\n');

  const statusText = ORDER_STATUS_META[order.status].label;
  const paymentLines =
    settings.bankName && settings.bankAccountNumber
      ? [
          '',
          '*Pembayaran:*',
          `${settings.bankName}: ${settings.bankAccountNumber}`,
          `a.n. ${settings.bankAccountHolder}`,
          settings.paymentNote ? settings.paymentNote : null,
        ].filter((l): l is string => l !== null)
      : [];

  const lines = [
    `Halo Kak ${order.customerName}, berikut invoice pesanan dari *${settings.storeName}*:`,
    '',
    `No. Invoice: *${order.orderNumber}*`,
    `Status: *${statusText}*`,
    `Alamat Kirim: ${order.customerAddress}`,
    '',
    '*Rincian Pesanan:*',
    itemLines,
    '',
    `Subtotal: ${formatRupiah(order.subtotal)}`,
    `Ongkos Kirim: ${order.shippingCost > 0 ? formatRupiah(order.shippingCost) : 'Gratis / Belum ditentukan'}`,
    order.discount > 0 ? `Diskon: -${formatRupiah(order.discount)}` : null,
    `*Total Tagihan: ${formatRupiah(order.total)}*`,
    ...paymentLines,
    order.ownerNotes ? `\nCatatan: ${order.ownerNotes}` : null,
    '',
    `Invoice digital: ${getInvoiceUrl(order)}`,
    '',
    'Terima kasih sudah berbelanja!',
  ].filter((l): l is string => l !== null);

  return lines.join('\n');
}

export function openWhatsAppUrl(phone: string, message: string): string {
  const normalized = normalizeWhatsApp(phone);
  return `https://wa.me/${normalized}?text=${encodeURIComponent(message)}`;
}

export async function compressImageToDataUrl(
  file: File,
  maxDimension = 640,
  targetQuality = 0.78
): Promise<string> {
  if (!file.type.startsWith('image/')) {
    throw new Error('File harus berupa gambar (JPG, PNG, atau WebP).');
  }
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const element = new Image();
    element.onload = () => resolve(element);
    element.onerror = () => reject(new Error('Gambar tidak valid atau rusak.'));
    element.src = dataUrl;
  });

  const ratio = Math.min(1, maxDimension / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Gagal memproses gambar.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  let quality = targetQuality;
  let result = canvas.toDataURL('image/jpeg', quality);
  while (result.length > 420000 && quality > 0.35) {
    quality -= 0.1;
    result = canvas.toDataURL('image/jpeg', quality);
  }
  if (result.length > 440000) {
    throw new Error('Ukuran gambar masih terlalu besar. Pilih foto dengan resolusi lebih kecil.');
  }
  return result;
}
