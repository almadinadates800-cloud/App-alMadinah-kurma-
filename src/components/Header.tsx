import { Menu, ShoppingBag, X } from 'lucide-react';
import { useState } from 'react';
import type { AppView } from '../types';

interface HeaderProps {
  storeName: string;
  view: AppView;
  cartCount: number;
  isAdminSignedIn?: boolean;
  onNavigate: (view: AppView) => void;
  onAdminLogout?: () => void;
  onOpenCart: () => void;
  onScrollToSection: (sectionId: string) => void;
}

export function Header({
  storeName,
  view,
  cartCount,
  isAdminSignedIn = false,
  onNavigate,
  onAdminLogout,
  onOpenCart,
  onScrollToSection,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLink = (action: () => void) => {
    setMobileOpen(false);
    action();
  };

  return (
    <header className="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur-sm border-b border-[#E7E5E0] no-print">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          onClick={() => handleLink(() => onNavigate('store'))}
          className="font-display text-sm sm:text-lg lg:text-xl font-semibold tracking-tight text-[#1C1917] whitespace-nowrap truncate max-w-[54vw] sm:max-w-none shrink-0 cursor-pointer hover:text-[#1F4E3D] transition-colors"
        >
          {storeName}
        </button>

        {/* Zone 2: 4 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#57534E]">
          <button
            onClick={() => {
              if (view !== 'store') onNavigate('store');
              setTimeout(() => onScrollToSection('katalog'), 50);
            }}
            className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Katalog
          </button>
          <button
            onClick={() => {
              if (view !== 'store') onNavigate('store');
              setTimeout(() => onScrollToSection('cara-pesan'), 50);
            }}
            className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Cara Pesan
          </button>
          <button
            onClick={() => {
              if (view !== 'store') onNavigate('store');
              setTimeout(() => onScrollToSection('kontak'), 50);
            }}
            className="hover:text-[#1C1917] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Kontak
          </button>
          <button
            onClick={() => onNavigate('owner')}
            className={`transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              view === 'owner'
                ? 'text-[#1F4E3D] font-semibold underline underline-offset-4'
                : 'hover:text-[#1C1917]'
            }`}
          >
            {isAdminSignedIn ? 'Panel Admin' : 'Login Admin'}
          </button>
        </nav>

        {/* Zone 3: Single Primary Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenCart}
            className="inline-flex items-center gap-2 px-4 py-2 bg-[#1F4E3D] text-white text-sm font-medium rounded-lg hover:bg-[#163A2D] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>Keranjang</span>
            {cartCount > 0 && (
              <span className="font-mono text-xs tabular-nums bg-white/20 px-1.5 py-0.5 rounded">
                {cartCount}
              </span>
            )}
          </button>

          <button
            onClick={() => setMobileOpen((prev) => !prev)}
            className="md:hidden p-2 rounded-lg text-[#1C1917] hover:bg-[#EFECE6] cursor-pointer"
            aria-label="Toggle Menu"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#E7E5E0] bg-[#FAF9F6] px-4 py-3 flex flex-col gap-1">
          <button
            onClick={() =>
              handleLink(() => {
                onNavigate('store');
                setTimeout(() => onScrollToSection('katalog'), 50);
              })
            }
            className="text-left px-3 py-2.5 text-sm font-medium text-[#1C1917] rounded-lg hover:bg-[#EFECE6]"
          >
            Katalog
          </button>
          <button
            onClick={() =>
              handleLink(() => {
                onNavigate('store');
                setTimeout(() => onScrollToSection('cara-pesan'), 50);
              })
            }
            className="text-left px-3 py-2.5 text-sm font-medium text-[#1C1917] rounded-lg hover:bg-[#EFECE6]"
          >
            Cara Pesan
          </button>
          <button
            onClick={() =>
              handleLink(() => {
                onNavigate('store');
                setTimeout(() => onScrollToSection('kontak'), 50);
              })
            }
            className="text-left px-3 py-2.5 text-sm font-medium text-[#1C1917] rounded-lg hover:bg-[#EFECE6]"
          >
            Kontak
          </button>
          <button
            onClick={() => handleLink(() => onNavigate('owner'))}
            className="text-left px-3 py-2.5 text-sm font-medium text-[#1F4E3D] rounded-lg hover:bg-[#EFECE6]"
          >
            {isAdminSignedIn ? 'Panel Admin' : 'Login Admin'}
          </button>
          {isAdminSignedIn && onAdminLogout && (
            <button
              onClick={() => handleLink(onAdminLogout)}
              className="text-left px-3 py-2.5 text-sm font-medium text-rose-700 rounded-lg hover:bg-rose-50"
            >
              Keluar Admin
            </button>
          )}
        </div>
      )}
    </header>
  );
}
