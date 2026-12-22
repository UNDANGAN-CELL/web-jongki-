import { useState, type FormEvent } from 'react';
import { ArrowLeft } from 'lucide-react';
import { signInWithPopup, type User } from 'firebase/auth';
import type { AuthSession, MarketRegion, UserRole } from '../types/platform';
import { BrandMark } from './PublicHome';
import { auth, googleProvider } from '../lib/firebase';
import { createOrUpdateUserProfile, loadUserAccount } from '../lib/firestoreStore';

interface AuthViewProps {
  initialMode: 'login' | 'register';
  initialRole: 'BUYER' | 'MEMBER';
  pendingGoogleUser: User | null;
  onPendingGoogleUser: (user: User | null) => void;
  onBackHome: () => void;
  onSuccess: (session: AuthSession) => void;
  onOpenPolicy: (audience: 'BUYER' | 'MEMBER' | 'PRIVACY') => void;
}

export function AuthView({
  initialMode,
  initialRole,
  pendingGoogleUser,
  onPendingGoogleUser,
  onBackHome,
  onSuccess,
  onOpenPolicy,
}: AuthViewProps) {
  const [mode, setMode] = useState<'login' | 'register'>(initialMode);
  const [role, setRole] = useState<'BUYER' | 'MEMBER'>(initialRole);
  const [marketRegion, setMarketRegion] = useState<MarketRegion>('ID');
  const [fullName, setFullName] = useState(pendingGoogleUser?.displayName ?? '');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [acceptedPolicy, setAcceptedPolicy] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);
  const [error, setError] = useState('');

  const handleGoogleAuth = async () => {
    setError('');
    setLoadingGoogle(true);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const user = result.user;
      const existing = await loadUserAccount(user);
      if (existing) {
        onPendingGoogleUser(null);
        onSuccess(existing);
      } else {
        onPendingGoogleUser(user);
        setFullName(user.displayName || '');
        setMode('register');
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Gagal masuk dengan Google.';
      if (!msg.includes('popup-closed-by-user')) {
        setError('Login Google dibatalkan atau gagal. Coba lagi.');
      }
    } finally {
      setLoadingGoogle(false);
    }
  };

  const handleCompleteGoogleOnboarding = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingGoogleUser) return;
    setError('');

    if (fullName.trim().length < 2) {
      setError('Nama wajib diisi minimal 2 karakter.');
      return;
    }
    if (!acceptedPolicy) {
      setError('Centang persetujuan S&K terlebih dahulu.');
      return;
    }

    setLoadingGoogle(true);
    try {
      const nowLabel = `${new Date().toLocaleString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })} WIB`;

      const session = await createOrUpdateUserProfile({
        user: pendingGoogleUser,
        role,
        displayName: fullName.trim(),
        marketRegion,
        policyAcceptedAt: nowLabel,
      });
      onPendingGoogleUser(null);
      onSuccess(session);
    } catch {
      setError('Gagal menyimpan profil akun ke database.');
    } finally {
      setLoadingGoogle(false);
    }
  };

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
      isDemoMode: true,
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
        isDemoMode: true,
      },
      BUYER: {
        role: 'BUYER',
        name: 'Sari Kopi Gayo',
        email: 'halo@tokokopigayo.id',
        marketRegion: 'ID',
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: '18 Des 2026, 08:40 WIB',
        isMemberActivated: true,
        isDemoMode: true,
      },
      ADMIN: {
        role: 'ADMIN',
        name: 'Admin Operasional',
        email: 'admin@edarkit.id',
        marketRegion: 'ID',
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: '01 Des 2026, 08:00 WIB',
        isMemberActivated: true,
        isDemoMode: true,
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
          {pendingGoogleUser ? (
            <form onSubmit={handleCompleteGoogleOnboarding} className="space-y-4" noValidate>
              <div>
                <h1 className="text-xl font-bold text-[#0D1B36]">Lengkapi Profil Akun</h1>
                <p className="mt-1 text-xs text-[#64748B]">
                  Terhubung sebagai {pendingGoogleUser.email}
                </p>
              </div>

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

              <input
                aria-label="Nama lengkap atau bisnis"
                type="text"
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder={role === 'BUYER' ? 'Nama bisnis' : 'Nama lengkap'}
                className="w-full px-4 py-2.5 text-sm border border-[#DCE3EE] rounded-xl focus:outline-none focus:ring-2 focus:ring-[#1253E0]/20 focus:border-[#1253E0]"
              />

              <select
                aria-label="Wilayah pasar"
                value={marketRegion}
                onChange={(e) => setMarketRegion(e.target.value as MarketRegion)}
                className="w-full px-4 py-2.5 text-sm border border-[#DCE3EE] rounded-xl bg-white focus:outline-none focus:ring-2 focus:ring-[#1253E0]/20 focus:border-[#1253E0]"
              >
                <option value="ID">Indonesia (IDR)</option>
                <option value="INTL">Internasional (USD)</option>
              </select>

              <label className="flex items-start gap-2.5 pt-1 cursor-pointer">
                <input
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

              {error && (
                <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                  {error}
                </p>
              )}

              <button
                type="submit"
                disabled={loadingGoogle}
                className="w-full py-2.5 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] disabled:opacity-60 rounded-full transition-colors"
              >
                {loadingGoogle ? 'Menyimpan...' : 'Simpan & Masuk Dashboard'}
              </button>
            </form>
          ) : (
            <>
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
              <p className="mt-1 text-sm text-[#64748B]">
                Masuk dengan Google untuk menyimpan data ke cloud, atau coba pratinjau lokal.
              </p>

              <button
                type="button"
                onClick={handleGoogleAuth}
                disabled={loadingGoogle}
                className="mt-5 w-full py-2.5 px-4 flex items-center justify-center gap-2.5 text-sm font-semibold text-[#0D1B36] bg-white border border-[#DCE3EE] hover:bg-[#F8FAFD] disabled:opacity-60 rounded-full transition-colors"
              >
                <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
                  <path
                    fill="#4285F4"
                    d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
                  />
                </svg>
                {loadingGoogle ? 'Menghubungkan...' : 'Lanjutkan dengan Google'}
              </button>

              <div className="my-5 flex items-center gap-3 text-xs text-[#94A3B8]">
                <span className="flex-1 h-px bg-[#EEF2F7]" />
                <span>atau mode pratinjau lokal</span>
                <span className="flex-1 h-px bg-[#EEF2F7]" />
              </div>

              <form onSubmit={handleSubmit} className="space-y-4" noValidate>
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
                  {mode === 'login' ? 'Masuk Pratinjau' : 'Daftar Pratinjau'}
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
            </>
          )}
        </div>
      </main>
    </div>
  );
}
