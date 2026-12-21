import { useState, type FormEvent } from 'react';
import { Lock, Save } from 'lucide-react';
import { normalizeWhatsApp } from '../../lib/format';
import { updateAdminCredentials } from '../../services/auth';
import { saveStoreSettings } from '../../services/db';
import type { StoreSettings } from '../../types';

interface OwnerSettingsPanelProps {
  settings: StoreSettings;
  currentUsername: string;
  onUpdated: (next: StoreSettings) => void;
}

export function OwnerSettingsPanel({
  settings,
  currentUsername,
  onUpdated,
}: OwnerSettingsPanelProps) {
  const [form, setForm] = useState<Omit<StoreSettings, 'updatedAt'>>({
    storeName: settings.storeName,
    tagline: settings.tagline,
    ownerWhatsApp: settings.ownerWhatsApp,
    address: settings.address,
    bankName: settings.bankName,
    bankAccountNumber: settings.bankAccountNumber,
    bankAccountHolder: settings.bankAccountHolder,
    paymentNote: settings.paymentNote,
  });
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newUsername, setNewUsername] = useState(currentUsername);
  const [newPassword, setNewPassword] = useState('');
  const [savingCred, setSavingCred] = useState(false);
  const [credNotice, setCredNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const wa = normalizeWhatsApp(form.ownerWhatsApp);
    if (wa.length < 9) {
      setNotice({ type: 'err', text: 'Masukkan nomor WhatsApp owner yang valid.' });
      return;
    }

    setSaving(true);
    setNotice(null);
    try {
      const payload = { ...form, ownerWhatsApp: wa };
      await saveStoreSettings(payload);
      onUpdated(payload);
      setNotice({ type: 'ok', text: 'Pengaturan toko & rekening invoice berhasil disimpan.' });
    } catch {
      setNotice({ type: 'err', text: 'Gagal menyimpan pengaturan toko.' });
    } finally {
      setSaving(false);
    }
  };

  const handleCredentialSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSavingCred(true);
    setCredNotice(null);
    try {
      await updateAdminCredentials(currentPassword, newUsername, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setCredNotice({ type: 'ok', text: 'Username dan password admin berhasil diperbarui.' });
    } catch (err) {
      setCredNotice({
        type: 'err',
        text: err instanceof Error ? err.message : 'Gagal memperbarui akun admin.',
      });
    } finally {
      setSavingCred(false);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h2 className="font-display text-2xl font-semibold text-[#1C1917]">
          Pengaturan Toko &amp; WhatsApp
        </h2>
        <p className="text-sm text-[#57534E] mt-1">
          Atur nomor WhatsApp tujuan pesanan pelanggan serta info rekening pembayaran yang otomatis muncul pada invoice digital.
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

      <form onSubmit={handleSubmit} className="bg-white border border-[#E7E5E0] rounded-xl p-6 space-y-5">
        <div className="space-y-4">
          <h3 className="text-sm font-semibold text-[#1C1917] pb-2 border-b border-[#F0EDE7]">
            Identitas Toko
          </h3>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Nama Toko / Usaha *
            </label>
            <input
              type="text"
              required
              maxLength={100}
              value={form.storeName}
              onChange={(e) => setForm({ ...form, storeName: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Deskripsi Singkat / Tagline
            </label>
            <input
              type="text"
              maxLength={200}
              value={form.tagline}
              onChange={(e) => setForm({ ...form, tagline: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Nomor WhatsApp Owner (Penerima Pesanan) *
            </label>
            <input
              type="tel"
              required
              maxLength={25}
              value={form.ownerWhatsApp}
              onChange={(e) => setForm({ ...form, ownerWhatsApp: e.target.value })}
              placeholder="Contoh: 087885186015"
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm tabular-nums focus:outline-none focus:border-[#1F4E3D]"
            />
            <p className="text-[11px] text-[#78716C] mt-1">
              Otomatis dikonversi ke format internasional (62...) agar link WhatsApp selalu berfungsi.
            </p>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Alamat Toko / Titik Kirim
            </label>
            <input
              type="text"
              maxLength={300}
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
            />
          </div>
        </div>

        <div className="space-y-4 pt-2">
          <h3 className="text-sm font-semibold text-[#1C1917] pb-2 border-b border-[#F0EDE7]">
            Rekening Pembayaran Invoice
          </h3>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Nama Bank / E-Wallet</label>
              <input
                type="text"
                maxLength={80}
                value={form.bankName}
                onChange={(e) => setForm({ ...form, bankName: e.target.value })}
                placeholder="BCA / Mandiri / BSI"
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#57534E] mb-1">Nomor Rekening</label>
              <input
                type="text"
                maxLength={60}
                value={form.bankAccountNumber}
                onChange={(e) => setForm({ ...form, bankAccountNumber: e.target.value })}
                className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm tabular-nums focus:outline-none focus:border-[#1F4E3D]"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">Atas Nama</label>
            <input
              type="text"
              maxLength={120}
              value={form.bankAccountHolder}
              onChange={(e) => setForm({ ...form, bankAccountHolder: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Catatan Pembayaran
            </label>
            <textarea
              rows={2}
              maxLength={400}
              value={form.paymentNote}
              onChange={(e) => setForm({ ...form, paymentNote: e.target.value })}
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D] resize-none"
            />
          </div>
        </div>

        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 px-6 py-2.5 bg-[#1F4E3D] text-white text-sm font-semibold rounded-lg hover:bg-[#163A2D] disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-4 h-4" />
            {saving ? 'Menyimpan...' : 'Simpan Pengaturan'}
          </button>
        </div>
      </form>

      {/* Change Admin Username & Password */}
      <form
        onSubmit={handleCredentialSubmit}
        className="bg-white border border-[#E7E5E0] rounded-xl p-6 space-y-4"
      >
        <div className="flex items-center gap-2 pb-2 border-b border-[#F0EDE7]">
          <Lock className="w-4 h-4 text-[#1F4E3D]" />
          <h3 className="text-sm font-semibold text-[#1C1917]">Ubah Username &amp; Password Admin</h3>
        </div>

        {credNotice && (
          <div
            className={`px-4 py-2.5 rounded-lg text-sm border ${
              credNotice.type === 'ok'
                ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                : 'bg-rose-50 border-rose-200 text-rose-900'
            }`}
          >
            {credNotice.text}
          </div>
        )}

        <div>
          <label className="block text-xs font-medium text-[#57534E] mb-1">
            Password Lama *
          </label>
          <input
            type="password"
            required
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
            placeholder="Masukkan password saat ini"
            className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Username Baru
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={40}
              value={newUsername}
              onChange={(e) => setNewUsername(e.target.value)}
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#57534E] mb-1">
              Password Baru (kosongkan jika tidak diubah)
            </label>
            <input
              type="password"
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Minimal 6 karakter"
              className="w-full px-3.5 py-2 border border-[#E7E5E0] rounded-lg text-sm focus:outline-none focus:border-[#1F4E3D]"
            />
          </div>
        </div>

        <div className="pt-1">
          <button
            type="submit"
            disabled={savingCred}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-[#1C1917] text-white text-sm font-semibold rounded-lg hover:bg-[#292524] disabled:opacity-60 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            {savingCred ? 'Memperbarui...' : 'Perbarui Akun Admin'}
          </button>
        </div>
      </form>
    </div>
  );
}
