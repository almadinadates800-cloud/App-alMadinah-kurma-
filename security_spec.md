# Security Specification — Al Madina Drinkery

## 1. Data Invariants
1. Only the verified owner (`almadinadates800@gmail.com` with `email_verified == true` or UID present in `/admins/{uid}`) can create/update/delete `products`, `product_photos`, `store_settings`, and `expenses`, or list/update/delete `orders`.
2. Public visitors can only read active products (`resource.data.isActive == true`), the `store_settings/main` storefront config, and `product_photos/{productId}` by exact document ID.
3. Public customers can create an `orders/{orderId}` document ONLY when:
   - `orderId` is a valid alphanumeric capability token of length `20..128`.
   - `status` is strictly `'menunggu_ongkir'`.
   - `shippingCost == 0`, `discount == 0`, `total == subtotal`, `stockDeducted == false`, and `ownerNotes == ''`.
   - `createdAt == request.time` and `updatedAt == request.time`.
4. Customers cannot `list` orders (zero PII scraping). Opening a shared invoice requires knowing the exact 24+ character capability token `orderId`.
5. Every collection enforces strict `keys().hasAll(...) && keys().hasOnly(...)` schema validation, string `.size()` limits, numeric bounds, and `request.time` timestamp integrity.

## 2. Dirty Dozen Attack Payloads (Expected: PERMISSION_DENIED)
1. **Fake Paid Order**: Customer creates order with `status: "lunas"`.
2. **Negative Shipping Discount**: Customer creates order with `shippingCost: -50000` or `total: 0`.
3. **Shadow Field Injection**: Create/update includes extra field `isAdmin: true` or `isVerified: true`.
4. **Email Spoofing**: Auth token has `email: "almadinadates800@gmail.com"` with `email_verified: false`.
5. **Public Order Scraping**: Unauthenticated user or non-admin calls `list` on `/orders`.
6. **Guessable Order Token**: Customer creates or fetches `/orders/123` (`size() < 20`).
7. **Unauthorized Stock Tampering**: Non-admin updates `/products/{id}` `variants`.
8. **Client-Spoofed Timestamp**: Create/update sets `updatedAt` to a past/future Date instead of `request.time`.
9. **Immutable Timestamp Rewrite**: Admin updates `/orders/{id}` changing `createdAt`.
10. **Oversized Photo / Payload**: Upload sets `dataUrl` larger than 450,000 bytes or `customerAddress` > 500 chars.
11. **Unbounded Variants List**: Admin saves a product with > 10 variants.
12. **Expense Exfiltration**: Non-admin reads or writes `/expenses`.
