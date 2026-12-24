import { useState } from 'react';
import {
  ArrowRight,
  Globe,
  Headphones,
  Menu,
  Play,
  ShieldCheck,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { CampaignOrder, PolicyVersion, UserRole } from '../types/platform';
import { BUYER_PACKAGES } from '../utils/rules';
import heroGirlImg from '../assets/images/hero_girl_edarkit_1797943593253.jpg';
import stepStoreImg from '../assets/images/step_store_3d_1797943590450.jpg';
import stepMemberImg from '../assets/images/step_member_laptop_3d_1797943593218.jpg';
import stepGiftImg from '../assets/images/step_gift_reward_3d_1797943593844.jpg';
import pkgBagImg from '../assets/images/pkg_shopping_bag_3d_1797943594382.jpg';
import ctaRocketImg from '../assets/images/cta_rocket_3d_1797943594544.jpg';

interface PublicHomeProps {
  campaigns: CampaignOrder[];
  policies: PolicyVersion[];
  onOpenAuth: (mode: 'login' | 'register', role?: 'BUYER' | 'MEMBER') => void;
  onQuickDemo: (role: UserRole) => void;
  onOpenPolicy: (audience: 'BUYER' | 'MEMBER' | 'PRIVACY') => void;
  onOpenFaq: () => void;
}

export function BrandMark({ size = 'md' }: { size?: 'sm' | 'md' }) {
  const iconCls = size === 'sm' ? 'h-6 w-6' : 'h-8 w-8';
  const textCls = size === 'sm' ? 'text-[1.15rem]' : 'text-[1.45rem]';
  const gradId = size === 'sm' ? 'edarkit-grad-sm' : 'edarkit-grad-md';

  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap shrink-0">
      <svg viewBox="0 0 36 36" fill="none" className={iconCls} aria-hidden="true">
        <defs>
          <linearGradient id={gradId} x1="4" y1="4" x2="32" y2="30" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#0948DF" />
            <stop offset="100%" stopColor="#2A80FF" />
          </linearGradient>
        </defs>
        <path
          d="M5.5 6.8C5.5 4.4 8.1 2.9 10.2 4.1L31.4 15.8C33.5 17 33.5 20 31.4 21.2L10.2 32.9C8.1 34.1 5.5 32.6 5.5 30.2V6.8Z"
          fill={`url(#${gradId})`}
        />
        <path
          d="M12.5 12.2C12.5 11.4 13.4 10.9 14.1 11.3L24.2 17.1C24.9 17.5 24.9 18.5 24.2 18.9L14.1 24.7C13.4 25.1 12.5 24.6 12.5 23.8V12.2Z"
          fill="#FFFFFF"
          fillOpacity="0.94"
        />
      </svg>
      <span
        className={`font-display font-extrabold tracking-[-0.025em] text-[#0B1E42] ${textCls}`}
      >
        EdarKit
      </span>
    </span>
  );
}

export function PublicHome({
  campaigns,
  onOpenAuth,
  onQuickDemo,
  onOpenPolicy,
  onOpenFaq,
}: PublicHomeProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [memberInfoOpen, setMemberInfoOpen] = useState(false);
  const [selectedPkgId, setSelectedPkgId] = useState<string>('POPULAR');

  const selectedPkg =
    BUYER_PACKAGES.find((pkg) => pkg.id === selectedPkgId) ?? BUYER_PACKAGES[1];

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <div className="min-h-screen bg-[#FFFFFF] text-[#0B1E42] overflow-x-clip">
      {/* 1. HEADER / NAVBAR */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#EDF2FA]">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8 h-[64px] sm:h-[72px] flex items-center justify-between gap-4">
          <a href="#beranda" className="shrink-0" onClick={closeMenu}>
            <BrandMark />
          </a>

          <nav
            aria-label="Navigasi utama"
            className="hidden lg:flex items-center gap-8 text-[14.5px] font-semibold text-[#1B2B4B]"
          >
            <a
              href="#beranda"
              className="relative py-2 text-[#0B1E42] whitespace-nowrap after:content-[''] after:absolute after:left-0 after:right-0 after:-bottom-0.5 after:h-[2.5px] after:rounded-full after:bg-[#0E5BF0]"
            >
              Beranda
            </a>
            <a
              href="#cara-kerja"
              className="py-2 text-[#243454] hover:text-[#0E5BF0] transition-colors whitespace-nowrap"
            >
              Cara Kerja
            </a>
            <a
              href="#paket"
              className="py-2 text-[#243454] hover:text-[#0E5BF0] transition-colors whitespace-nowrap"
            >
              Paket Buyer
            </a>
            <button
              type="button"
              onClick={() => setMemberInfoOpen(true)}
              className="py-2 text-[#243454] hover:text-[#0E5BF0] transition-colors whitespace-nowrap"
            >
              Info Member
            </button>
            <button
              type="button"
              onClick={onOpenFaq}
              className="py-2 text-[#243454] hover:text-[#0E5BF0] transition-colors whitespace-nowrap"
            >
              FAQ
            </button>
          </nav>

          <div className="hidden lg:flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-5 py-2 text-[14px] font-semibold text-[#0E5BF0] bg-white border-[1.5px] border-[#0E5BF0] hover:bg-[#F2F7FF] rounded-full transition-colors whitespace-nowrap"
            >
              Masuk
            </button>
            <button
              type="button"
              onClick={() => onOpenAuth('register', 'MEMBER')}
              className="inline-flex items-center gap-1.5 px-5 py-2 text-[14px] font-semibold text-white bg-gradient-to-r from-[#0C52E4] to-[#1A6BFF] hover:from-[#0A47CA] hover:to-[#125CE6] rounded-full shadow-[0_6px_16px_-6px_rgba(14,91,240,0.5)] transition-colors whitespace-nowrap"
            >
              Daftar
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* Mobile Controls */}
          <div className="flex lg:hidden items-center gap-2.5">
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="px-4 py-1.5 text-xs font-semibold text-[#0E5BF0] border border-[#0E5BF0] rounded-full whitespace-nowrap"
            >
              Masuk
            </button>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Tutup menu' : 'Buka menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((v) => !v)}
              className="p-2 rounded-xl text-[#0B1E42] hover:bg-[#F2F7FF] transition-colors"
            >
              {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Menu Dropdown */}
        {mobileMenuOpen && (
          <div className="lg:hidden bg-white border-t border-[#EDF2FA] px-5 pt-3 pb-5 space-y-1 shadow-[0_14px_30px_-14px_rgba(11,30,66,0.18)]">
            <a
              href="#beranda"
              onClick={closeMenu}
              className="block py-2.5 px-3 rounded-xl text-sm font-semibold text-[#0E5BF0] bg-[#F2F7FF]"
            >
              Beranda
            </a>
            <a
              href="#cara-kerja"
              onClick={closeMenu}
              className="block py-2.5 px-3 rounded-xl text-sm font-semibold text-[#243454] hover:bg-[#F7FAFF]"
            >
              Cara Kerja
            </a>
            <a
              href="#paket"
              onClick={closeMenu}
              className="block py-2.5 px-3 rounded-xl text-sm font-semibold text-[#243454] hover:bg-[#F7FAFF]"
            >
              Paket Buyer
            </a>
            <button
              type="button"
              onClick={() => {
                closeMenu();
                setMemberInfoOpen(true);
              }}
              className="w-full text-left py-2.5 px-3 rounded-xl text-sm font-semibold text-[#243454] hover:bg-[#F7FAFF]"
            >
              Info Member
            </button>
            <button
              type="button"
              onClick={() => {
                closeMenu();
                onOpenFaq();
              }}
              className="w-full text-left py-2.5 px-3 rounded-xl text-sm font-semibold text-[#243454] hover:bg-[#F7FAFF]"
            >
              FAQ
            </button>
            <div className="pt-3 flex gap-2.5">
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onOpenAuth('login');
                }}
                className="flex-1 py-2.5 text-sm font-semibold text-[#0E5BF0] border border-[#0E5BF0] rounded-full"
              >
                Masuk
              </button>
              <button
                type="button"
                onClick={() => {
                  closeMenu();
                  onOpenAuth('register', 'MEMBER');
                }}
                className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 text-sm font-semibold text-white bg-gradient-to-r from-[#0C52E4] to-[#1A6BFF] rounded-full"
              >
                Daftar
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}
      </header>

      <main id="beranda">
        {/* 2. HERO SECTION + 3. BAR KEUNGGULAN */}
        <section className="relative bg-gradient-to-br from-[#F3F8FF] via-[#F7FAFF] to-[#E6F0FF] overflow-hidden">
          {/* Soft ambient cloud glow behind hero */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -top-24 -right-24 w-[560px] h-[560px] rounded-full bg-[#DCEBFF]/65 blur-3xl"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-0 right-0 h-28 bg-gradient-to-t from-white via-white/80 to-transparent"
          />

          <div className="relative mx-auto max-w-[1200px] px-5 sm:px-8 pt-5 sm:pt-12 lg:pt-8 pb-4 sm:pb-8">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 sm:gap-8 lg:gap-4 items-center">
              {/* Left Column */}
              <div className="lg:col-span-6 lg:pr-4 pt-1 lg:pt-6 pb-1 lg:pb-14 z-10 text-center lg:text-left">
                <h1 className="font-display font-extrabold text-[#0B1E42] text-[clamp(1.65rem,3.9vw,3.15rem)] leading-[1.12] sm:leading-[1.14] tracking-[-0.03em]">
                  <span className="block">Distribusi Konten</span>
                  <span className="block">Lebih Mudah,</span>
                  <span className="block text-[#0E5BF0] mt-0.5 whitespace-nowrap">
                    Lebih{' '}
                    <span className="relative inline-block">
                      Menguntungkan
                      <svg
                        viewBox="0 0 280 18"
                        fill="none"
                        className="absolute left-[-2%] right-[-2%] -bottom-2 sm:-bottom-3 w-[104%] h-3 sm:h-4"
                        aria-hidden="true"
                      >
                        <path
                          d="M4 13C78 4.5 186 2.5 276 8.5"
                          stroke="#FFC914"
                          strokeWidth="6"
                          strokeLinecap="round"
                        />
                      </svg>
                    </span>
                  </span>
                </h1>

                <p className="mt-4 sm:mt-7 text-[14.5px] sm:text-[17.5px] leading-[1.5] sm:leading-[1.58] font-medium text-[#3F4F6B] max-w-[40ch] mx-auto lg:mx-0">
                  Platform untuk menghubungkan bisnis dengan jaringan kreator dan member aktif.
                </p>

                <div className="mt-5 sm:mt-8 flex flex-wrap items-center justify-center lg:justify-start gap-2.5 sm:gap-3.5">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register', 'MEMBER')}
                    className="inline-flex items-center gap-1.5 sm:gap-2 px-4 sm:px-7 py-2.5 sm:py-3.5 text-[13px] sm:text-[14.5px] font-semibold text-white bg-gradient-to-r from-[#0C52E4] to-[#1A6BFF] hover:from-[#0A47CA] hover:to-[#125CE6] rounded-full shadow-[0_10px_24px_-8px_rgba(14,91,240,0.55)] transition-all whitespace-nowrap shrink-0"
                  >
                    Mulai Sekarang
                    <ArrowRight className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
                  </button>
                  <a
                    href="#cara-kerja"
                    className="inline-flex items-center gap-2 sm:gap-2.5 px-4 sm:px-6 py-2.5 sm:py-3.5 text-[13px] sm:text-[14.5px] font-semibold text-[#0E5BF0] bg-white border-[1.5px] border-[#1D63ED] hover:bg-[#F3F8FF] rounded-full shadow-[0_4px_14px_-6px_rgba(14,91,240,0.2)] transition-colors whitespace-nowrap shrink-0"
                  >
                    <Play className="h-3 w-3 sm:h-3.5 sm:w-3.5 fill-[#0E5BF0] text-[#0E5BF0]" />
                    Pelajari Cara Kerja
                  </a>
                </div>
              </div>

              {/* Right Column: 3D Cartoon Girl Illustration */}
              <div className="lg:col-span-6 relative z-0 flex justify-center lg:justify-end items-end lg:-mb-10">
                <div className="relative w-full max-w-[265px] sm:max-w-[500px] lg:max-w-[560px]">
                  <img
                    src={heroGirlImg}
                    alt="Karakter EdarKit memegang smartphone dengan ikon media sosial"
                    className="w-full h-auto object-contain select-none mix-blend-multiply"
                    style={{
                      WebkitMaskImage:
                        'radial-gradient(ellipse 76% 86% at 54% 50%, #000 56%, transparent 98%)',
                      maskImage:
                        'radial-gradient(ellipse 76% 86% at 54% 50%, #000 56%, transparent 98%)',
                    }}
                  />
                </div>
              </div>
            </div>

            {/* 4. BAR KEUNGGULAN */}
            <div className="relative z-20 -mt-1 sm:-mt-5 lg:-mt-4 bg-white border border-[#E6EEF9] rounded-2xl shadow-[0_14px_38px_-16px_rgba(11,30,66,0.16)] px-3 sm:px-7 py-3 sm:py-5 grid grid-cols-2 lg:grid-cols-4 gap-x-2 sm:gap-x-0 gap-y-2.5 sm:gap-y-4 lg:gap-y-0">
              {[
                {
                  label: 'Aman & Terpercaya',
                  icon: (
                    <span className="w-9 h-9 rounded-full bg-[#EBF2FF] flex items-center justify-center shrink-0">
                      <ShieldCheck className="h-5 w-5 text-[#0E5BF0] fill-[#0E5BF0]/15 stroke-[2.2]" />
                    </span>
                  ),
                },
                {
                  label: 'Proses Cepat',
                  icon: (
                    <span className="w-9 h-9 rounded-full bg-[#FFF7DB] flex items-center justify-center shrink-0">
                      <Zap className="h-5 w-5 text-[#F5B400] fill-[#FFC400] stroke-[1.8]" />
                    </span>
                  ),
                },
                {
                  label: 'Transparan',
                  icon: (
                    <span className="w-9 h-9 rounded-full bg-[#EBF2FF] flex items-center justify-center shrink-0">
                      <TrendingUp className="h-5 w-5 text-[#0E5BF0] stroke-[2.4]" />
                    </span>
                  ),
                },
                {
                  label: 'Dukungan Tim',
                  icon: (
                    <span className="w-9 h-9 rounded-full bg-[#EBF2FF] flex items-center justify-center shrink-0">
                      <Headphones className="h-5 w-5 text-[#0E5BF0] stroke-[2.2]" />
                    </span>
                  ),
                },
              ].map((item, idx) => (
                <div
                  key={item.label}
                  className={`flex items-center justify-start sm:justify-center gap-2 sm:gap-3 px-1.5 sm:px-4 ${
                    idx > 0 ? 'lg:border-l lg:border-[#E4EBF6]' : ''
                  }`}
                >
                  <span className="scale-90 sm:scale-100 shrink-0">{item.icon}</span>
                  <span className="text-[12.5px] sm:text-[14.5px] font-bold text-[#0B1E42] leading-tight">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 5. CARA KERJA */}
        <section id="cara-kerja" className="mx-auto max-w-[1200px] px-3.5 sm:px-8 pt-6 sm:pt-12 pb-8 sm:pb-16">
          <div className="text-center max-w-md mx-auto">
            <h2 className="font-display text-[1.55rem] sm:text-[2.2rem] font-extrabold tracking-[-0.025em] text-[#0B1E42] leading-tight">
              Cara Kerja
            </h2>
            <p className="mt-1 text-[13.5px] sm:text-[15.5px] font-medium text-[#475569]">
              Sederhana dalam 3 langkah
            </p>
          </div>

          <div className="mt-6 sm:mt-10 grid grid-cols-3 gap-2 sm:gap-5 md:gap-8 lg:gap-10">
            {[
              {
                num: '1',
                img: stepStoreImg,
                alt: 'Ilustrasi toko 3D untuk kampanye Buyer',
                title: 'Buyer Siapkan Kampanye',
                desc: 'Unggah materi promosi dan tentukan target.',
              },
              {
                num: '2',
                img: stepMemberImg,
                alt: 'Ilustrasi laki-laki menggunakan laptop 3D',
                title: 'Member Distribusikan Konten',
                desc: 'Buat konten dan bagikan ke media sosial.',
              },
              {
                num: '3',
                img: stepGiftImg,
                alt: 'Ilustrasi kotak hadiah biru dengan pita kuning 3D',
                title: 'Dapatkan Imbalan',
                desc: 'Jika bukti diterima dan disetujui.',
              },
            ].map((step, idx) => (
              <div key={step.num} className="relative flex flex-col min-w-0">
                <div className="flex-1 bg-white border border-[#E2EBF6] rounded-2xl sm:rounded-[22px] px-2 pt-4 pb-3 sm:px-6 sm:pt-8 sm:pb-7 text-center shadow-[0_10px_30px_-20px_rgba(11,30,66,0.2)] relative flex flex-col items-center">
                  <span className="absolute -top-3 sm:-top-4 left-1/2 -translate-x-1/2 w-6 h-6 sm:w-8 sm:h-8 rounded-full bg-gradient-to-b from-[#1B70FF] to-[#0B51E0] text-white font-display text-[11px] sm:text-sm font-bold flex items-center justify-center shadow-[0_6px_14px_-4px_rgba(14,91,240,0.55)]">
                    {step.num}
                  </span>

                  <div className="w-full max-w-[78px] h-[56px] sm:max-w-[180px] sm:h-[130px] flex items-center justify-center mx-auto">
                    <img
                      src={step.img}
                      alt={step.alt}
                      className="w-full h-full object-contain mix-blend-multiply select-none"
                    />
                  </div>

                  <h3 className="mt-1.5 sm:mt-2 font-display text-[11px] sm:text-[17px] font-bold text-[#0B1E42] leading-tight sm:leading-snug break-words">
                    {step.title}
                  </h3>
                  <p className="mt-1 sm:mt-1.5 text-[10px] sm:text-[13px] leading-[1.3] sm:leading-relaxed text-[#52627C] max-w-[30ch]">
                    {step.desc}
                  </p>
                </div>

                {idx < 2 && (
                  <span
                    aria-hidden="true"
                    className="hidden md:flex items-center justify-center text-[#0E5BF0] absolute -right-6 lg:-right-7 top-1/2 -translate-y-1/2 z-10"
                  >
                    <ArrowRight className="h-5 w-5 stroke-[2.2]" />
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 6. PAKET DISTRIBUSI */}
        <section id="paket" className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-2 sm:pt-4 pb-10 sm:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 sm:gap-10 lg:gap-8 items-center">
            <div className="lg:col-span-4 text-center lg:text-left">
              <h2 className="font-display text-[1.75rem] sm:text-[2.25rem] font-extrabold tracking-[-0.025em] text-[#0B1E42] leading-tight">
                Paket Distribusi
              </h2>
              <p className="mt-1.5 sm:mt-2.5 text-[14.5px] sm:text-[16px] font-medium text-[#475569] max-w-[28ch] mx-auto lg:mx-0">
                Pilih paket yang sesuai untuk kebutuhan Anda.
              </p>
              {campaigns.length > 0 && (
                <p className="mt-2 text-xs font-semibold text-[#0E5BF0]">
                  {campaigns.length} kampanye aktif sedang berjalan di jaringan Member.
                </p>
              )}
              <button
                type="button"
                onClick={() => onOpenAuth('register', 'BUYER')}
                className="mt-4 sm:mt-6 inline-flex items-center gap-2 px-6 sm:px-7 py-2.5 sm:py-3 text-[13.5px] sm:text-[14px] font-semibold text-white bg-gradient-to-r from-[#0C52E4] to-[#1A6BFF] hover:from-[#0A47CA] hover:to-[#125CE6] rounded-full shadow-[0_8px_20px_-6px_rgba(14,91,240,0.5)] transition-all whitespace-nowrap"
              >
                Pesan Paket Buyer
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>

            <div className="lg:col-span-8 space-y-5">
              <div
                className="inline-flex flex-wrap items-center gap-2 p-1 rounded-full bg-[#EEF4FF] border border-[#D8E5FA]"
                role="tablist"
                aria-label="Pilihan paket distribusi"
              >
                {BUYER_PACKAGES.map((pkg) => {
                  const active = pkg.id === selectedPkg.id;
                  return (
                    <button
                      key={pkg.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => setSelectedPkgId(pkg.id)}
                      className={`px-4 py-1.5 rounded-full text-xs sm:text-[13px] font-semibold transition-all ${
                        active
                          ? 'bg-[#0E5BF0] text-white shadow-sm'
                          : 'text-[#334155] hover:text-[#0E5BF0]'
                      }`}
                    >
                      {pkg.targetValidQty.toLocaleString('id-ID')} Valid
                    </button>
                  );
                })}
              </div>

              <div className="relative bg-gradient-to-br from-[#FFFFFF] via-[#F7FAFF] to-[#E8F1FF] border border-[#DCE6F5] rounded-[24px] px-5 sm:px-9 py-6 sm:py-7 shadow-[0_14px_38px_-22px_rgba(11,30,66,0.22)]">
                <span className="absolute -top-3.5 left-6 px-4 py-1 rounded-full bg-gradient-to-r from-[#0C52E4] to-[#1B70FF] text-white text-xs font-bold tracking-wide shadow-[0_6px_14px_-6px_rgba(14,91,240,0.6)]">
                  {selectedPkg.badge ?? selectedPkg.label}
                </span>

                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between flex-1 gap-4 sm:gap-6">
                    <div className="text-center sm:text-left shrink-0">
                      <p className="font-display text-[2.2rem] font-extrabold tracking-[-0.03em] text-[#0B1E42] leading-none tabular-nums">
                        {selectedPkg.targetValidQty.toLocaleString('id-ID')}
                      </p>
                      <p className="mt-1.5 text-[13px] font-medium text-[#475569] whitespace-nowrap">
                        Distribusi Valid
                      </p>
                    </div>

                    <div
                      className="hidden sm:block h-12 w-px bg-[#D8E3F2] shrink-0"
                      aria-hidden="true"
                    />
                    <div className="sm:hidden h-px w-24 mx-auto bg-[#E2EAF5]" aria-hidden="true" />

                    <div className="text-center sm:text-left shrink-0">
                      <p className="font-display text-[1.95rem] font-extrabold tracking-[-0.03em] text-[#0B1E42] leading-none tabular-nums whitespace-nowrap">
                        Rp{selectedPkg.priceIdr.toLocaleString('id-ID')}
                      </p>
                      <p className="mt-1.5 text-[13px] font-medium text-[#475569]">(Indonesia)</p>
                    </div>

                    <div
                      className="hidden sm:block h-12 w-px bg-[#D8E3F2] shrink-0"
                      aria-hidden="true"
                    />
                    <div className="sm:hidden h-px w-24 mx-auto bg-[#E2EAF5]" aria-hidden="true" />

                    <div className="text-center sm:text-left shrink-0">
                      <p className="font-display text-[2.1rem] font-extrabold tracking-[-0.03em] text-[#0B1E42] leading-none tabular-nums">
                        ${selectedPkg.priceUsd}
                      </p>
                      <p className="mt-1.5 text-[13px] font-medium text-[#475569]">
                        (Internasional)
                      </p>
                    </div>
                  </div>

                  <div className="flex justify-center sm:justify-end shrink-0 sm:pl-3">
                    <div className="w-[108px] h-[108px] sm:w-[124px] sm:h-[124px] flex items-center justify-center">
                      <img
                        src={pkgBagImg}
                        alt="Ilustrasi tas belanja biru 3D"
                        className="w-full h-full object-contain mix-blend-multiply select-none"
                        style={{
                          WebkitMaskImage:
                            'radial-gradient(ellipse 68% 72% at 50% 50%, #000 54%, transparent 94%)',
                          maskImage:
                            'radial-gradient(ellipse 68% 72% at 50% 50%, #000 54%, transparent 94%)',
                        }}
                      />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 7. BANNER AJAKAN BERGABUNG */}
        <section className="mx-auto max-w-[1200px] px-5 sm:px-8 pb-8 sm:pb-14">
          <div className="relative overflow-hidden rounded-[22px] sm:rounded-[26px] bg-gradient-to-r from-[#D5E6FF] via-[#E4F0FF] to-[#D4E6FF] border border-[#CFE0F8] px-5 sm:px-10 py-5 sm:py-6 flex flex-col md:flex-row items-center justify-between gap-4 sm:gap-6">
            {/* Soft diagonal sheen */}
            <div
              aria-hidden="true"
              className="pointer-events-none hidden md:block absolute right-[24%] -top-12 bottom-0 w-44 bg-white/30 -skew-x-[26deg]"
            />

            <div className="relative flex flex-col sm:flex-row items-center gap-3 sm:gap-7 text-center sm:text-left">
              <div className="w-[124px] h-[80px] sm:w-[180px] sm:h-[112px] shrink-0 flex items-center justify-center -my-1">
                <img
                  src={ctaRocketImg}
                  alt="Ilustrasi roket biru meluncur 3D"
                  className="w-full h-full object-contain select-none mix-blend-multiply"
                  style={{
                    WebkitMaskImage:
                      'radial-gradient(ellipse 70% 72% at 50% 50%, #000 50%, transparent 92%)',
                    maskImage:
                      'radial-gradient(ellipse 70% 72% at 50% 50%, #000 50%, transparent 92%)',
                  }}
                />
              </div>

              <div>
                <h2 className="font-display text-[1.5rem] sm:text-[1.95rem] font-extrabold tracking-[-0.02em] text-[#0B1E42] leading-tight">
                  Bergabung Sekarang!
                </h2>
                <p className="mt-1 text-[14px] sm:text-[15.5px] font-medium text-[#3F4F6B]">
                  Mulai perjalanan Anda bersama EdarKit
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onOpenAuth('register', 'MEMBER')}
              className="relative inline-flex items-center gap-2 px-6 sm:px-7 py-2.5 sm:py-3.5 text-[14px] sm:text-[14.5px] font-semibold text-white bg-gradient-to-r from-[#0C52E4] to-[#1A6BFF] hover:from-[#0A47CA] hover:to-[#125CE6] rounded-full shadow-[0_10px_22px_-8px_rgba(14,91,240,0.55)] transition-all whitespace-nowrap shrink-0"
            >
              Daftar Gratis
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>
        </section>
      </main>

      {/* 8. FOOTER */}
      <footer className="border-t border-[#E8EEF7] bg-white">
        <div className="mx-auto max-w-[1200px] px-5 sm:px-8 pt-7 pb-6">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <a href="#beranda" className="shrink-0">
              <BrandMark size="sm" />
            </a>

            <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-[13.5px] font-semibold text-[#1B2B4B]">
              <button
                type="button"
                onClick={() => setMemberInfoOpen(true)}
                className="hover:text-[#0E5BF0] transition-colors"
              >
                Info Member
              </button>
              <button
                type="button"
                onClick={onOpenFaq}
                className="hover:text-[#0E5BF0] transition-colors"
              >
                FAQ
              </button>
              <button
                type="button"
                onClick={() => onOpenPolicy('BUYER')}
                className="hover:text-[#0E5BF0] transition-colors"
              >
                S&amp;K Buyer
              </button>
              <button
                type="button"
                onClick={() => onOpenPolicy('MEMBER')}
                className="hover:text-[#0E5BF0] transition-colors"
              >
                S&amp;K Member
              </button>
              <button
                type="button"
                onClick={() => onOpenPolicy('PRIVACY')}
                className="hover:text-[#0E5BF0] transition-colors"
              >
                Kebijakan Privasi
              </button>
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onOpenAuth('register', 'MEMBER')}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0E5BF0] hover:underline"
              >
                <Globe className="h-3.5 w-3.5" />
                Portal Member &amp; Buyer
              </button>
            </div>
          </div>

          <div className="mt-6 pt-5 border-t border-[#F0F4FA] text-center">
            <p className="text-[12.5px] font-medium text-[#64748B]">
              © 2026 EdarKit. All rights reserved.
            </p>
          </div>
        </div>
      </footer>

      {memberInfoOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D1B36]/45 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="member-info-title"
        >
          <div className="w-full sm:max-w-lg bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF2F7]">
              <h2 id="member-info-title" className="text-base font-bold text-[#0D1B36]">
                Aturan &amp; Skema Imbalan Member
              </h2>
              <button
                type="button"
                onClick={() => setMemberInfoOpen(false)}
                aria-label="Tutup info member"
                className="p-1.5 text-[#64748B] hover:text-[#0D1B36] rounded-lg"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="px-6 py-5 space-y-3 text-sm text-[#475569]">
              <p className="font-medium text-[#0B1E42]">
                Member membantu mendistribusikan materi kampanye Buyer melalui akun media sosial terverifikasi.
              </p>
              <ul className="space-y-2 list-disc pl-5">
                <li>Pendaftaran gratis dan akses materi kampanye aktif tanpa reservasi slot.</li>
                <li>Daftarkan hingga 10 akun media sosial aktif di whitelist sebelum mengirim bukti.</li>
                <li>Setiap pengiriman bukti menggunakan timer 5 menit berbasis waktu server.</li>
                <li>Imbalan USD 0,03 dicatat otomatis untuk setiap tautan yang lolos audit.</li>
                <li>
                  Penarikan minimal USD 15 (500 valid) setelah aktivasi terpisah Rp50.000 / USD 3
                  diverifikasi.
                </li>
              </ul>
            </div>

            <div className="px-6 py-4 bg-[#F8FAFD] border-t border-[#EEF2F7] flex flex-wrap items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setMemberInfoOpen(false);
                  onQuickDemo('MEMBER');
                }}
                className="px-4 py-2 text-xs sm:text-sm font-semibold text-[#0E5BF0] border border-[#0E5BF0] hover:bg-[#F2F7FF] rounded-full transition-colors"
              >
                Coba Pratinjau Demo
              </button>
              <button
                type="button"
                onClick={() => {
                  setMemberInfoOpen(false);
                  onOpenAuth('register', 'MEMBER');
                }}
                className="inline-flex items-center gap-1.5 px-5 py-2 text-xs sm:text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors"
              >
                Daftar Member
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
