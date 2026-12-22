import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import type { AuthSession, MarketRegion, UserRole } from '../types/platform';
import { BrandMark } from './PublicHome';

interface AuthViewProps {
  initialMode: 'login' | 'register';
  initialRole: 'BUYER' | 'MEMBER';
  onBackHome: () => void;
  onSuccess: (session: AuthSession) => void;
  onOpenPolicy: (audience: 'BUYER' | 'MEMBER' | 'PRIVACY') => void;
}

export function AuthView({
  initialMode,
  initialRole,
  onBackHome,
  onSuccess,
  onOpenPolicy,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<'BUYER' | 'MEMBER'>(initialRole);
  const [marketRegion, setMarketRegion] = useState<MarketRegion>('ID');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Email tidak valid.');
      return;
    }
    if (password.length < 6) {
      setError('Kata sandi minimal 6 karakter.');
      return;
    }
    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError('Nama wajib diisi.');
        return;
      }
      if (!acceptedPolicy) {
        setError('Centang persetujuan S&K terlebih dahulu.');
        return;
      }
    }

    const nowLabel = new Date().toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });

    onSuccess({
      role,
      name: fullName.trim() || (role === 'BUYER' ? 'Sari Kopi Gayo' : 'Nadia Pratama'),
      email: cleanEmail,
      marketRegion,
      policyAcceptedVersion: 'v1.1',
      policyAcceptedAt: `${nowLabel} WIB`,
      isMemberActivated: false,
    });
  };

  const handleQuickDemo = (demoRole: UserRole) => {
    const preset: Record<UserRole, AuthSession> = {
      MEMBER: {
        role: 'MEMBER',
        name: 'Nadia Pratama',
        email: 'nadia@contohmail.id',
        marketRegion: 'ID',
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: '10 Des 2026, 09:15 WIB',
        isMemberActivated: false,
      },
      BUYER: {
        role: 'BUYER',
        name: 'Sari Kopi Gayo',
        email: 'halo@tokokopigayo.id',
        marketRegion: 'ID',
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: '18 Des 2026, 08:40 WIB',
        isMemberActivated: true,
      },
      ADMIN: {
        role: 'ADMIN',
        name: 'Admin Operasional',
        email: 'admin@edarkit.id',
        marketRegion: 'ID',
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: '01 Des 2026, 08:00 WIB',
        isMemberActivated: true,
      },
    };
    onSuccess(preset[demoRole]);
  };

  return (
    <div className="min-h-screen bg-[#F6F9FF] flex flex-col">
      <header className="bg-white border-b border-[#EEF2F7]">
        <div className="mx-auto max-w-[1160px] px-5 sm:px-6 h-16 flex items-center justify-between">
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#475569] hover:text-[#0D1B36]"
          >
            <ArrowLeft className="h-4 w-4" />
            Beranda
          </button>
          <BrandMark size="sm" />
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-10">
        <div className="w-full max-w-[420px] bg-white border border-[#E6ECF5] rounded-3xl p-7 sm:p-8 shadow-[0_14px_40px_-24px_rgba(13,27,54,0.16)]">
          <div className="grid grid-cols-2 p-1 bg-[#F1F5FB] rounded-full mb-6" role="tablist">
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'login'}
              onClick={() => {
                setMode('login');
                setError('');
              }}
              className={`py-2 text-sm font-medium rounded-full transition-colors ${
                mode === 'login' ? 'bg-white text-[#0D1B36] shadow-sm' : 'text-[#64748B]'
              }`}
            >
              Masuk
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'register'}
              onClick={() => {
                setMode('register');
                setAcceptedPolicy(false);
                setError('');
              }}
              className={`py-2 text-sm font-medium rounded-full transition-colors ${
                mode === 'register' ? 'bg-white text-[#0D1B36] shadow-sm' : 'text-[#64748B]'
              }`}
            >
              Daftar
            </button>
          </div>

          <h1 className="text-2xl font-bold text-[#0D1B36]">
            {mode === 'login' ? 'Selamat datang' : 'Buat akun baru'}
          </h1>
          <p className="mt-1 text-sm text-[#64748B]">Mode pratinjau data lokal.</p>

          <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
            <div className="grid grid-cols-2 gap-2">
              {(['MEMBER', 'BUYER'] as const).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => {
                    setRole(item);
                    setAcceptedPolicy(false);
                  }}
                  className={`py-2 text-sm font-medium rounded-xl border transition-colors ${
                    role === item
                      ? 'border-[#1253E0] bg-[#EEF4FF] text-[#1253E0]'
                      : 'border-[#E2E8F0] text-[#475569]'
                  }`}
                >
                  {item === 'MEMBER' ? 'Member' : 'Buyer'}
                </button>
              ))}
            </div>

            {mode === 'register' && (
              <>
                <input
                  id="auth-fullname"
                  aria-label="Nama lengkap atau bisnis"
                  type="text"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder={role === 'BUYER' ? 'Nama bisnis' : 'Nama lengkap'}
                  className="w-full px-4 py-2.5 text-sm border border-[#DCE3EE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1253E0]/20 focus:border-[#1253E0]"
                />
                <select
                  id="auth-region"
                  aria-label="Wilayah pasar"
                  value={marketRegion}
                  onChange={(e) => setMarketRegion(e.target.value as MarketRegion)}
                  className="w-full px-4 py-2.5 text-sm border border-[#DCE3EE] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1253E0]/20 focus:border-[#1253E0]"
                >
                  <option value="ID">Indonesia (IDR)</option>
                  <option value="INTL">Internasional (USD)</option>
                </select>
              </>
            )}

            <input
              id="auth-email"
              aria-label="Email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email utama"
              className="w-full px-4 py-2.5 text-sm border border-[#DCE3EE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1253E0]/20 focus:border-[#1253E0]"
            />

            <input
              id="auth-password"
              aria-label="Kata sandi"
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Kata sandi (min. 6 karakter)"
              className="w-full px-4 py-2.5 text-sm border border-[#DCE3EE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1253E0]/20 focus:border-[#1253E0]"
            />

            {mode === 'register' && (
              <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                <input
                  id="auth-policy-check"
                  type="checkbox"
                  checked={acceptedPolicy}
                  onChange={(e) => setAcceptedPolicy(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1253E0]"
                />
                <span className="text-xs leading-relaxed text-[#475569]">
                  Saya menyetujui{' '}
                  <button
                    type="button"
                    onClick={() => onOpenPolicy(role)}
                    className="font-semibold text-[#1253E0] hover:underline"
                  >
                    S&K {role === 'BUYER' ? 'Buyer' : 'Member'} (v1.1)
                  </button>
                  .
                </span>
              </label>
            )}

            {error && (
              <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                {error}
              </p>
            )}

            <button
              type="submit"
              className="w-full py-2.5 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors"
            >
              {mode === 'login' ? 'Masuk' : 'Daftar Akun'}
            </button>
          </form>

          <div className="mt-6 pt-5 border-t border-[#EEF2F7]">
            <p className="text-xs text-[#94A3B8] text-center mb-2.5">Pratinjau cepat</p>
            <div className="grid grid-cols-3 gap-2">
              {(['MEMBER', 'BUYER', 'ADMIN'] as UserRole[]).map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => handleQuickDemo(r)}
                  className="py-2 text-xs font-medium text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl transition-colors"
                >
                  {r === 'MEMBER' ? 'Member' : r === 'BUYER' ? 'Buyer' : 'Admin'}
                </button>
              ))}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
