import { useEffect, useState, type FormEvent } from 'react';
import {
  Home,
  FolderOpen,
  ShieldCheck,
  History,
  Wallet,
  Copy,
  Check,
  Download,
  Clock,
  HelpCircle,
  ExternalLink,
  ArrowRight,
  ChevronDown,
  Sparkles,
} from 'lucide-react';
import type {
  AuthSession,
  CampaignOrder,
  PaymentRecord,
  PayoutMethod,
  PayoutRequest,
  SubmissionRecord,
  SystemConfig,
  TimerSession,
  UserRole,
  WalletTransaction,
  WhitelistAccount,
} from '../types/platform';
import { DashboardShell, type NavItem } from './DashboardShell';
import { SafeImage } from './SafeImage';
import { InfoModal } from './InfoModal';
import {
  apiGenerateCaptions,
  apiPreparePayout,
  apiStartTimer,
  apiVerifySubmission,
} from '../lib/apiClient';
import {
  ACTIVATION_FEE_IDR,
  ACTIVATION_FEE_USD,
  MAX_WHITELISTS,
  MEMBER_REWARD_USD,
  MIN_PAYOUT_USD,
  REJECTION_LABELS,
  TIMER_DURATION_MS,
  calculateBucketBalance,
  calculateWithdrawalEligibility,
  canAddWhitelist,
  countActiveWhitelists,
  detectPlatformFromUrl,
  evaluateTimerStatus,
  formatCountdown,
  formatIdr,
  formatUsd,
  getRemainingSeconds,
  isDuplicateSubmissionUrl,
  isValidHttpUrl,
  normalizeUrl,
  startTimerSession,
} from '../utils/rules';

interface MemberDashboardProps {
  session: AuthSession;
  campaigns: CampaignOrder[];
  whitelists: WhitelistAccount[];
  submissions: SubmissionRecord[];
  walletTransactions: WalletTransaction[];
  payouts: PayoutRequest[];
  payments: PaymentRecord[];
  timerSession: TimerSession | null;
  hasPendingActivation: boolean;
  systemConfig: SystemConfig;
  onUpdateTimer: (next: TimerSession | null) => void;
  onAddWhitelist: (item: WhitelistAccount) => void;
  onToggleWhitelist: (id: string) => void;
  onSubmitProof: (payload: {
    orderId: string;
    whitelistId: string;
    rawPostUrl: string;
    normalizedPostUrl: string;
    timerId: string;
  }) => void;
  onResubmitRevision: (submissionId: string, newUrl: string) => void;
  onRequestActivation: (paymentNote?: string) => void;
  onUpdatePaymentNote: (paymentId: string, paymentNote: string) => Promise<void> | void;
  onRequestPayout: (payload: {
    amountUsd: number;
    method: PayoutMethod;
    destination: string;
  }) => void;
  onSwitchRole: (role: UserRole) => void;
  onBackHome: () => void;
  onLogout: () => void;
}

const STATUS_META: Record<
  SubmissionRecord['status'],
  { label: string; colorClass: string }
> = {
  ACCEPTED_PENDING_AUDIT: { label: 'Menunggu', colorClass: 'text-[#B45309]' },
  IN_REVISION: { label: 'Revisi', colorClass: 'text-[#B45309]' },
  APPROVED: { label: 'Disetujui', colorClass: 'text-[#15803D]' },
  REJECTED: { label: 'Ditolak', colorClass: 'text-[#B91C1C]' },
  REJECTED_CAPACITY: { label: 'Kuota Penuh', colorClass: 'text-[#64748B]' },
};

const TIMER_RULES = [
  'Durasi 5 menit dihitung waktu server sejak tombol Mulai Pengiriman Bukti ditekan.',
  'Tidak dapat dijeda, di-reset, atau diperpanjang.',
  'Satu akun hanya boleh memiliki 1 sesi aktif global.',
  'Jika EXPIRED, boleh langsung mulai sesi baru tanpa masa tunggu.',
  'Jika kuota penuh saat kirim, tidak ada kompensasi dan postingan tidak wajib dihapus.',
];

const BALANCE_RULES = [
  'Imbalan USD 0,03 per bukti APPROVED pada buku besar permanen.',
  'Saldo trial terpisah dan tidak otomatis dapat ditarik (batas final 25–50: PENDING).',
  'Minimum penarikan USD 15 (500 distribusi valid), proses target 2 × 24 jam kerja.',
  'Biaya aktivasi (Rp50.000 / USD 3) dibayar terpisah, tidak dipotong dari saldo.',
  'Kurs internal USD–IDR masih menunggu penetapan (PENDING).',
];

export function MemberDashboard({
  session,
  campaigns,
  whitelists,
  submissions,
  walletTransactions,
  payouts,
  payments,
  timerSession,
  hasPendingActivation,
  systemConfig,
  onUpdateTimer,
  onAddWhitelist,
  onToggleWhitelist,
  onSubmitProof,
  onResubmitRevision,
  onRequestActivation,
  onUpdatePaymentNote,
  onRequestPayout,
  onSwitchRole,
  onBackHome,
  onLogout,
}: MemberDashboardProps) {
  const [activeTab, setActiveTab] = useState('ringkasan');
  const [selectedOrderId, setSelectedOrderId] = useState(campaigns[0]?.id ?? '');
  const [copiedKey, setCopiedKey] = useState('');
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [infoModal, setInfoModal] = useState<{ title: string; items: string[] } | null>(null);

  const [selectedWhitelistId, setSelectedWhitelistId] = useState(
    whitelists.find((w) => w.isActive)?.id ?? ''
  );
  const [postUrl, setPostUrl] = useState('');
  const [submitError, setSubmitError] = useState('');
  const [submitSuccess, setSubmitSuccess] = useState('');
  const [submittingProof, setSubmittingProof] = useState(false);

  const [aiCaptions, setAiCaptions] = useState<string[]>([]);
  const [aiCaptionError, setAiCaptionError] = useState('');
  const [aiCaptionLoading, setAiCaptionLoading] = useState(false);

  const [newWlUrl, setNewWlUrl] = useState('');
  const [newWlHandle, setNewWlHandle] = useState('');
  const [wlError, setWlError] = useState('');
  const [wlSuccess, setWlSuccess] = useState('');

  const [historyFilter, setHistoryFilter] = useState('ALL');
  const [expandedSubId, setExpandedSubId] = useState<string | null>(null);
  const [revisingId, setRevisingId] = useState<string | null>(null);
  const [revisionUrl, setRevisionUrl] = useState('');

  const [payoutMethod, setPayoutMethod] = useState<PayoutMethod>('BANK_IDR');
  const [payoutDest, setPayoutDest] = useState('');
  const [payoutFeedback, setPayoutFeedback] = useState('');
  const [payoutSubmitting, setPayoutSubmitting] = useState(false);
  const [activationNote, setActivationNote] = useState('');
  const [activationSavedMsg, setActivationSavedMsg] = useState('');

  useEffect(() => {
    const id = window.setInterval(() => {
      const current = Date.now() + serverOffsetMs;
      setNowMs(current);
      if (timerSession && timerSession.status === 'RUNNING' && current >= timerSession.expiresAtMs) {
        onUpdateTimer({ ...timerSession, status: 'EXPIRED' });
      }
    }, 500);
    return () => window.clearInterval(id);
  }, [timerSession, onUpdateTimer, serverOffsetMs]);

  const effectiveTimer = evaluateTimerStatus(timerSession, nowMs);
  const remainingSeconds = getRemainingSeconds(effectiveTimer, nowMs);
  const timerProgress =
    effectiveTimer?.status === 'RUNNING'
      ? Math.max(0, Math.min(1, (remainingSeconds * 1000) / TIMER_DURATION_MS))
      : 0;

  const activeCampaigns = campaigns.filter((c) => c.status === 'ACTIVE');
  const selectedCampaign =
    activeCampaigns.find((c) => c.id === selectedOrderId) ?? activeCampaigns[0] ?? null;

  const activeWhitelistList = whitelists.filter((w) => w.isActive);
  const activeWhitelist =
    activeWhitelistList.find((w) => w.id === selectedWhitelistId) ?? activeWhitelistList[0] ?? null;
  const activeWhitelistCount = countActiveWhitelists(whitelists);

  const currentMemberId = session.uid ?? 'MEM-001';
  const memberSubs = submissions.filter((s) => s.memberId === currentMemberId);
  const approvedCount = memberSubs.filter((s) => s.status === 'APPROVED').length;
  const revisionCount = memberSubs.filter((s) => s.status === 'IN_REVISION').length;

  const memberLedger = walletTransactions.filter((t) => t.memberId === currentMemberId);
  const trialBalance = calculateBucketBalance(memberLedger, 'TRIAL');
  const mainBalance = calculateBucketBalance(memberLedger, 'MAIN');
  const holdBalance = calculateBucketBalance(memberLedger, 'PAYOUT_HOLD');
  const hasPendingPayout = payouts.some(
    (p) => p.memberId === currentMemberId && (p.status === 'REQUESTED' || p.status === 'PROCESSING')
  );
  const pendingActivationPayment = payments.find(
    (p) => p.purpose === 'MEMBER_ACTIVATION' && p.status === 'PENDING'
  );
  const eligibility = calculateWithdrawalEligibility(
    mainBalance,
    session.isMemberActivated,
    hasPendingPayout
  );

  const filteredSubs = memberSubs.filter((s) =>
    historyFilter === 'ALL' ? true : s.status === historyFilter
  );

  const handleCopy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Ignore clipboard restriction
    }
    setCopiedKey(key);
    window.setTimeout(() => setCopiedKey(''), 1600);
  };

  const handleStartTimer = async () => {
    setSubmitError('');
    setSubmitSuccess('');
    try {
      const res = await apiStartTimer(selectedCampaign?.id ?? null);
      if (res.ok && res.session) {
        const offset = res.serverOffsetMs ?? 0;
        setServerOffsetMs(offset);
        setNowMs(Date.now() + offset);
        onUpdateTimer(res.session);
        return;
      }
      setSubmitError(res.error ?? 'Timer belum bisa dimulai.');
    } catch {
      const now = Date.now();
      const res = startTimerSession(selectedCampaign?.id ?? null, effectiveTimer, now);
      if (!res.ok || !res.session) {
        setSubmitError(res.reason ?? 'Timer belum bisa dimulai.');
        return;
      }
      setNowMs(now);
      onUpdateTimer(res.session);
    }
  };

  const handleGenerateCaptions = async () => {
    if (!selectedCampaign) return;
    setAiCaptionError('');
    setAiCaptionLoading(true);
    const activeWl = activeWhitelist;
    try {
      const res = await apiGenerateCaptions({
        productName: selectedCampaign.productName,
        shortDescription: selectedCampaign.shortDescription,
        sellingPoints: selectedCampaign.sellingPoints,
        captionPrompt: selectedCampaign.captionPrompt,
        destinationUrl: selectedCampaign.destinationUrl,
        platformName: activeWl?.platformName ?? 'Instagram',
      });
      if (res.error) {
        setAiCaptionError(res.error);
      } else {
        setAiCaptions(res.variations ?? []);
      }
    } catch {
      setAiCaptionError('Gagal menghubungi asisten AI.');
    } finally {
      setAiCaptionLoading(false);
    }
  };

  const handleProofSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError('');
    setSubmitSuccess('');

    if (!selectedCampaign) return;
    const now = Date.now() + serverOffsetMs;
    const checked = evaluateTimerStatus(timerSession, now);
    if (!checked || checked.status !== 'RUNNING') {
      setSubmitError('Tekan Mulai Pengiriman Bukti terlebih dahulu.');
      return;
    }
    const wl = activeWhitelist;
    if (!wl) {
      setSubmitError('Pilih akun whitelist aktif.');
      return;
    }
    const normalized = normalizeUrl(postUrl);
    if (!normalized || !isValidHttpUrl(postUrl)) {
      setSubmitError('URL postingan tidak valid.');
      return;
    }
    if (isDuplicateSubmissionUrl(submissions, normalized)) {
      setSubmitError('R-04: URL sudah pernah dikirim.');
      return;
    }

    if (checked.serverToken) {
      setSubmittingProof(true);
      try {
        const verified = await apiVerifySubmission({
          serverToken: checked.serverToken,
          rawPostUrl: postUrl.trim(),
          whitelistNormalizedUrl: wl.normalizedUrl,
          existingUrls: submissions
            .filter((s) => s.status !== 'REJECTED_CAPACITY')
            .map((s) => s.normalizedPostUrl),
          receivedCount: selectedCampaign.receivedCount,
          targetValidQty: selectedCampaign.targetValidQty,
          bufferPercent: systemConfig.bufferPercent,
        });
        if (!verified.ok) {
          setSubmitError(verified.error ?? 'Validasi server gagal.');
          return;
        }
      } finally {
        setSubmittingProof(false);
      }
    }

    onSubmitProof({
      orderId: selectedCampaign.id,
      whitelistId: wl.id,
      rawPostUrl: postUrl.trim(),
      normalizedPostUrl: normalized,
      timerId: checked.id,
    });
    setPostUrl('');
    setSubmitSuccess('Bukti tervalidasi server dan masuk antrean audit.');
  };

  const handleAddWhitelistSubmit = (e: FormEvent) => {
    e.preventDefault();
    setWlError('');
    setWlSuccess('');
    const check = canAddWhitelist(whitelists, newWlUrl);
    if (!check.ok || !check.normalized) {
      setWlError(check.reason ?? 'Gagal menambahkan.');
      return;
    }
    const platformName = detectPlatformFromUrl(check.normalized);
    const derivedHandle =
      newWlHandle.trim() ||
      `@${check.normalized.split('/').filter(Boolean).pop()?.replace(/^@/, '') ?? 'akun'}`;

    onAddWhitelist({
      id: `WL-${Date.now()}`,
      platformName,
      handle: derivedHandle.startsWith('@') ? derivedHandle : `@${derivedHandle}`,
      rawUrl: newWlUrl.trim(),
      normalizedUrl: check.normalized,
      isActive: true,
      addedAt: '22 Des 2026',
    });
    setNewWlUrl('');
    setNewWlHandle('');
    setWlSuccess('Akun ditambahkan.');
  };

  const handlePayoutSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPayoutFeedback('');
    if (!eligibility.eligible || payoutDest.trim().length < 5) {
      setPayoutFeedback(eligibility.reasons[0] ?? 'Lengkapi syarat penarikan & tujuan transfer.');
      return;
    }
    setPayoutSubmitting(true);
    try {
      const prepared = await apiPreparePayout({
        isActivated: session.isMemberActivated,
        hasPendingPayout,
        mainBalanceUsd: mainBalance,
        method: payoutMethod,
        destination: payoutDest.trim(),
      });
      if (!prepared.ok) {
        setPayoutFeedback(prepared.error ?? 'Pengajuan penarikan ditolak server.');
        return;
      }
      onRequestPayout({
        amountUsd: prepared.amountUsd ?? mainBalance,
        method: payoutMethod,
        destination: payoutDest.trim(),
      });
      setPayoutDest('');
      setPayoutFeedback('Pengajuan penarikan tervalidasi server & tercatat.');
    } catch {
      onRequestPayout({
        amountUsd: mainBalance,
        method: payoutMethod,
        destination: payoutDest.trim(),
      });
      setPayoutDest('');
      setPayoutFeedback('Pengajuan penarikan tercatat.');
    } finally {
      setPayoutSubmitting(false);
    }
  };

  const navItems: NavItem[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: <Home className="h-4 w-4" /> },
    {
      id: 'materi',
      label: 'Materi & Bukti',
      shortLabel: 'Materi',
      icon: <FolderOpen className="h-4 w-4" />,
    },
    {
      id: 'whitelist',
      label: 'Whitelist',
      icon: <ShieldCheck className="h-4 w-4" />,
      badge: activeWhitelistCount,
    },
    {
      id: 'riwayat',
      label: 'Riwayat',
      icon: <History className="h-4 w-4" />,
      badge: revisionCount > 0 ? revisionCount : undefined,
    },
    { id: 'saldo', label: 'Saldo', icon: <Wallet className="h-4 w-4" /> },
  ];

  const titles: Record<string, string> = {
    ringkasan: 'Ringkasan',
    materi: 'Materi & Kirim Bukti',
    whitelist: 'Whitelist',
    riwayat: 'Riwayat Bukti',
    saldo: 'Saldo & Penarikan',
  };

  const topAction =
    effectiveTimer?.status === 'RUNNING' ? (
      <button
        type="button"
        onClick={() => setActiveTab('materi')}
        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-mono font-semibold text-[#1253E0] bg-[#EEF4FF] rounded-full tabular-nums"
      >
        <Clock className="h-3.5 w-3.5" />
        {formatCountdown(remainingSeconds)}
      </button>
    ) : (
      <button
        type="button"
        onClick={() => setActiveTab('materi')}
        className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors whitespace-nowrap"
      >
        Kirim Bukti
      </button>
    );

  return (
    <DashboardShell
      session={session}
      roleTitle="Member"
      sectionTitle={titles[activeTab] ?? 'Member'}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onSwitchRole={onSwitchRole}
      onBackHome={onBackHome}
      onLogout={onLogout}
      topAction={topAction}
    >
      {/* 1. RINGKASAN — Airy, zero clutter */}
      {activeTab === 'ringkasan' && (
        <div className="space-y-6">
          {/* Hero Balance Card */}
          <div className="bg-white border border-[#EAEFF6] rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
            <div className="flex-1 min-w-0">
              <p className="text-xs font-medium text-[#64748B]">Saldo Utama</p>
              <p className="mt-1 font-mono text-4xl font-bold tracking-tight text-[#0D1B36] tabular-nums">
                {formatUsd(mainBalance)}
              </p>
              <p className="mt-1 font-mono text-xs text-[#64748B] tabular-nums">
                Estimasi {formatIdr(Math.round(mainBalance * systemConfig.usdIdrRate))} (kurs{' '}
                {formatIdr(systemConfig.usdIdrRate)}/USD)
              </p>

              <div className="mt-5 max-w-sm">
                <div className="flex justify-between text-xs text-[#64748B] font-mono tabular-nums mb-1.5">
                  <span>Progres tarik</span>
                  <span>
                    {eligibility.progressPercent}% · min. {formatUsd(MIN_PAYOUT_USD)}
                  </span>
                </div>
                <div className="h-2 bg-[#EEF3FB] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1253E0] origin-left rounded-full"
                    style={{
                      transform: `scaleX(${Math.max(0.03, eligibility.progressPercent / 100)})`,
                    }}
                  />
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setActiveTab('materi')}
              className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors whitespace-nowrap shrink-0"
            >
              Buka Materi
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {/* 3 Clean Numbers */}
          <div className="grid grid-cols-3 gap-2.5 sm:gap-5">
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-3.5 sm:p-5 min-w-0">
              <p className="text-xs text-[#64748B]">Trial</p>
              <p className="mt-1 text-[15px] sm:text-2xl font-bold tracking-tight text-[#0D1B36] tabular-nums whitespace-nowrap">
                {formatUsd(trialBalance)}
              </p>
            </div>
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-3.5 sm:p-5 min-w-0">
              <p className="text-xs text-[#64748B]">Whitelist</p>
              <p className="mt-1 text-[15px] sm:text-2xl font-bold tracking-tight text-[#0D1B36] tabular-nums whitespace-nowrap">
                {activeWhitelistCount}/{MAX_WHITELISTS}
              </p>
            </div>
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-3.5 sm:p-5 min-w-0">
              <p className="text-xs text-[#64748B]">Disetujui</p>
              <p className="mt-1 text-[15px] sm:text-2xl font-bold tracking-tight text-[#0D1B36] tabular-nums whitespace-nowrap">
                {approvedCount}
              </p>
            </div>
          </div>

          {/* Compact Activation Row */}
          <div className="bg-white border border-[#EAEFF6] rounded-2xl px-5 py-4 flex items-center justify-between gap-4">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-[#0D1B36]">
                Aktivasi Akun ·{' '}
                <span
                  className={
                    session.isMemberActivated
                      ? 'text-[#15803D]'
                      : hasPendingActivation
                      ? 'text-[#B45309]'
                      : 'text-[#64748B]'
                  }
                >
                  {session.isMemberActivated
                    ? 'Aktif'
                    : hasPendingActivation
                    ? 'Menunggu'
                    : 'Belum Aktif'}
                </span>
              </p>
              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                {formatIdr(ACTIVATION_FEE_IDR)} / {formatUsd(ACTIVATION_FEE_USD)} terpisah
              </p>
            </div>
            <button
              type="button"
              onClick={() => setActiveTab('saldo')}
              className="text-xs font-semibold text-[#1253E0] hover:underline whitespace-nowrap shrink-0"
            >
              Detail
            </button>
          </div>

          {/* Recent Activity — Minimal 1-line rows */}
          <div className="bg-white border border-[#EAEFF6] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 flex items-center justify-between border-b border-[#F1F5F9]">
              <h2 className="text-sm font-bold text-[#0D1B36]">Aktivitas Terbaru</h2>
              <button
                type="button"
                onClick={() => setActiveTab('riwayat')}
                className="text-xs font-medium text-[#1253E0] hover:underline"
              >
                Semua
              </button>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {memberSubs.slice(0, 4).map((sub) => {
                const meta = STATUS_META[sub.status];
                return (
                  <div
                    key={sub.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-[#0D1B36] truncate">
                        {sub.productName}
                      </p>
                      <p className="text-xs text-[#64748B] truncate">
                        {sub.platformName} · {sub.submissionCode}
                      </p>
                    </div>
                    <span className={`text-xs font-semibold whitespace-nowrap shrink-0 ${meta.colorClass}`}>
                      {meta.label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. MATERI & KIRIM BUKTI */}
      {activeTab === 'materi' && (
        <div className="space-y-6">
          {/* Compact Timer Bar */}
          <div className="bg-white border border-[#EAEFF6] rounded-2xl px-5 py-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3 min-w-0">
                <p
                  data-testid="timer-display"
                  className={`font-mono text-2xl sm:text-3xl font-bold tabular-nums ${
                    effectiveTimer?.status === 'RUNNING' && remainingSeconds <= 60
                      ? 'text-[#B91C1C]'
                      : 'text-[#0D1B36]'
                  }`}
                >
                  {effectiveTimer?.status === 'RUNNING'
                    ? formatCountdown(remainingSeconds)
                    : '05:00'}
                </p>
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-[#0D1B36]">
                    {effectiveTimer?.status ?? 'READY'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setInfoModal({ title: 'Aturan Timer & Kuota', items: TIMER_RULES })}
                    className="inline-flex items-center gap-1 text-xs text-[#64748B] hover:text-[#1253E0]"
                  >
                    <HelpCircle className="h-3.5 w-3.5" />
                    Aturan
                  </button>
                </div>
              </div>

              {effectiveTimer?.status !== 'RUNNING' && (
                <button
                  type="button"
                  onClick={handleStartTimer}
                  className="px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors whitespace-nowrap shrink-0"
                >
                  Mulai Pengiriman Bukti
                </button>
              )}
            </div>

            {effectiveTimer?.status === 'RUNNING' && (
              <div className="mt-3 h-1.5 bg-[#EEF3FB] rounded-full overflow-hidden">
                <div
                  className={`h-full origin-left ${
                    remainingSeconds <= 60 ? 'bg-[#B91C1C]' : 'bg-[#1253E0]'
                  }`}
                  style={{ transform: `scaleX(${timerProgress})` }}
                />
              </div>
            )}
          </div>

          {/* Horizontal Campaign Picker (Mobile-first swipe) */}
          <div className="flex gap-3 overflow-x-auto pb-1">
            {activeCampaigns.map((camp) => {
              const isSelected = camp.id === selectedCampaign?.id;
              return (
                <button
                  key={camp.id}
                  type="button"
                  onClick={() => setSelectedOrderId(camp.id)}
                  className={`shrink-0 w-[230px] text-left p-3.5 rounded-2xl border transition-colors ${
                    isSelected
                      ? 'bg-[#EEF4FF] border-[#1253E0]'
                      : 'bg-white border-[#EAEFF6] hover:border-[#C7D7F7]'
                  }`}
                >
                  <p className="text-sm font-semibold text-[#0D1B36] truncate">
                    {camp.productName}
                  </p>
                  <p className="mt-1 text-xs font-mono text-[#64748B] tabular-nums">
                    {camp.approvedCount}/{camp.targetValidQty} · {formatUsd(MEMBER_REWARD_USD)}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Active Material & Proof Form */}
          {selectedCampaign && (
            <div className="bg-white border border-[#EAEFF6] rounded-3xl p-5 sm:p-7 space-y-6">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
                <div className="md:col-span-5 space-y-2">
                  <div className="aspect-[4/3] rounded-2xl overflow-hidden bg-[#EEF3FB]">
                    <SafeImage
                      src={selectedCampaign.photos[0]?.url ?? ''}
                      alt={selectedCampaign.productName}
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="flex items-center justify-between text-xs px-1">
                    <span className="text-[#64748B]">Foto Produk</span>
                    <a
                      href={selectedCampaign.photos[0]?.url ?? ''}
                      download
                      className="inline-flex items-center gap-1 font-semibold text-[#1253E0] hover:underline"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh
                    </a>
                  </div>
                </div>

                <div className="md:col-span-7 space-y-4">
                  <div>
                    <h2 className="text-xl font-bold text-[#0D1B36]">
                      {selectedCampaign.productName}
                    </h2>
                    <a
                      href={
                        isValidHttpUrl(selectedCampaign.destinationUrl)
                          ? normalizeUrl(selectedCampaign.destinationUrl)
                          : '#'
                      }
                      target="_blank"
                      rel="noreferrer"
                      className="mt-1 inline-flex items-center gap-1 text-xs font-mono text-[#1253E0] hover:underline break-all"
                    >
                      {selectedCampaign.destinationUrl}
                      <ExternalLink className="h-3 w-3 shrink-0" />
                    </a>
                  </div>

                  <p className="text-sm text-[#475569] leading-relaxed">
                    {selectedCampaign.shortDescription}
                  </p>

                  <div className="grid grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleCopy('caption', selectedCampaign.captionPrompt)}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl transition-colors"
                    >
                      {copiedKey === 'caption' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'caption' ? 'Tersalin' : 'Salin Caption'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleCopy('image', selectedCampaign.imagePrompt)}
                      className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl transition-colors"
                    >
                      {copiedKey === 'image' ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                      {copiedKey === 'image' ? 'Tersalin' : 'Salin Image Prompt'}
                    </button>
                  </div>

                  <div className="pt-1 space-y-2.5">
                    <button
                      type="button"
                      onClick={() => {
                        void handleGenerateCaptions();
                      }}
                      disabled={aiCaptionLoading}
                      className="w-full inline-flex items-center justify-center gap-1.5 py-2.5 px-4 text-xs font-semibold text-[#1253E0] bg-[#EEF4FF] hover:bg-[#E0ECFF] disabled:opacity-60 rounded-xl transition-colors"
                    >
                      <Sparkles className="h-3.5 w-3.5" />
                      {aiCaptionLoading ? 'Menyusun Variasi AI...' : 'Buat Variasi Caption AI'}
                    </button>
                    {aiCaptionError && (
                      <p className="text-xs text-[#B91C1C]">{aiCaptionError}</p>
                    )}
                    {aiCaptions.length > 0 && (
                      <div className="space-y-2">
                        {aiCaptions.map((cap, idx) => (
                          <div
                            key={idx}
                            className="p-3 rounded-xl bg-[#F8FAFD] border border-[#E6ECF5] text-xs text-[#0D1B36] space-y-2"
                          >
                            <p className="leading-relaxed whitespace-pre-line">{cap}</p>
                            <button
                              type="button"
                              onClick={() => handleCopy(`ai-${idx}`, cap)}
                              className="inline-flex items-center gap-1 font-semibold text-[#1253E0] hover:underline"
                            >
                              {copiedKey === `ai-${idx}` ? (
                                <Check className="h-3 w-3" />
                              ) : (
                                <Copy className="h-3 w-3" />
                              )}
                              {copiedKey === `ai-${idx}` ? 'Tersalin' : `Salin Variasi ${idx + 1}`}
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Clean Submit Form */}
              <form
                onSubmit={(e) => {
                  void handleProofSubmit(e);
                }}
                className="pt-6 border-t border-[#EEF2F7] space-y-3"
                noValidate
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <select
                    aria-label="Akun whitelist"
                    value={activeWhitelist?.id ?? ''}
                    onChange={(e) => setSelectedWhitelistId(e.target.value)}
                    className="sm:col-span-4 px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl bg-white"
                  >
                    {activeWhitelistList.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.platformName} · {w.handle}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="URL postingan bukti"
                    type="url"
                    value={postUrl}
                    onChange={(e) => setPostUrl(e.target.value)}
                    placeholder="Tempel URL postingan publik..."
                    className="sm:col-span-5 px-3.5 py-2.5 text-sm font-mono border border-[#DCE3EE] rounded-xl"
                  />
                  <button
                    type="submit"
                    disabled={submittingProof}
                    className="sm:col-span-3 py-2.5 px-4 text-sm font-semibold text-white bg-[#0D1B36] hover:bg-[#1E293B] disabled:opacity-60 rounded-xl whitespace-nowrap"
                  >
                    {submittingProof ? 'Memvalidasi...' : 'Kirim Bukti'}
                  </button>
                </div>

                {postUrl.trim() && (
                  <p className="text-xs font-mono text-[#64748B] truncate">
                    → {normalizeUrl(postUrl) || 'Format belum valid'}
                  </p>
                )}
                {submitError && (
                  <p role="alert" className="text-xs font-medium text-[#B91C1C]">
                    {submitError}
                  </p>
                )}
                {submitSuccess && (
                  <p role="status" className="text-xs font-medium text-[#15803D]">
                    {submitSuccess}
                  </p>
                )}
              </form>
            </div>
          )}
        </div>
      )}

      {/* 3. WHITELIST */}
      {activeTab === 'whitelist' && (
        <div className="space-y-5">
          <form
            onSubmit={handleAddWhitelistSubmit}
            className="bg-white border border-[#EAEFF6] rounded-2xl p-5 space-y-3"
            noValidate
          >
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#0D1B36]">Akun Terdaftar</h2>
              <span className="font-mono text-xs font-semibold text-[#1253E0] tabular-nums">
                {activeWhitelistCount}/{MAX_WHITELISTS}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                aria-label="URL profil media sosial"
                type="url"
                value={newWlUrl}
                onChange={(e) => setNewWlUrl(e.target.value)}
                placeholder="https://instagram.com/namaakun"
                className="sm:col-span-6 px-3.5 py-2.5 text-sm font-mono border border-[#DCE3EE] rounded-xl"
              />
              <input
                aria-label="Handle akun"
                type="text"
                value={newWlHandle}
                onChange={(e) => setNewWlHandle(e.target.value)}
                placeholder="@handle (opsional)"
                className="sm:col-span-3 px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
              />
              <button
                type="submit"
                className="sm:col-span-3 py-2.5 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-xl"
              >
                Tambah
              </button>
            </div>
            {wlError && <p className="text-xs font-medium text-[#B91C1C]">{wlError}</p>}
            {wlSuccess && <p className="text-xs font-medium text-[#15803D]">{wlSuccess}</p>}
          </form>

          <div className="bg-white border border-[#EAEFF6] rounded-2xl divide-y divide-[#F1F5F9]">
            {whitelists.map((w) => (
              <div key={w.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D1B36] truncate">
                    {w.platformName} · <span className="font-mono text-xs font-normal">{w.handle}</span>
                  </p>
                  <p className="text-xs font-mono text-[#64748B] truncate">{w.normalizedUrl}</p>
                </div>
                <button
                  type="button"
                  onClick={() => onToggleWhitelist(w.id)}
                  className={`text-xs font-semibold whitespace-nowrap shrink-0 ${
                    w.isActive ? 'text-[#15803D]' : 'text-[#94A3B8]'
                  }`}
                >
                  {w.isActive ? 'Aktif' : 'Nonaktif'}
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 4. RIWAYAT */}
      {activeTab === 'riwayat' && (
        <div className="space-y-4">
          <div className="flex gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'ALL', label: 'Semua' },
              { id: 'ACCEPTED_PENDING_AUDIT', label: 'Menunggu' },
              { id: 'IN_REVISION', label: 'Revisi' },
              { id: 'APPROVED', label: 'Disetujui' },
              { id: 'REJECTED', label: 'Ditolak' },
            ].map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setHistoryFilter(tab.id)}
                className={`px-3.5 py-1.5 text-xs font-medium rounded-full whitespace-nowrap transition-colors ${
                  historyFilter === tab.id
                    ? 'bg-[#0D1B36] text-white'
                    : 'bg-white border border-[#E2E8F0] text-[#475569]'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="bg-white border border-[#EAEFF6] rounded-2xl divide-y divide-[#F1F5F9]">
            {filteredSubs.length === 0 && (
              <p className="px-5 py-10 text-center text-sm text-[#64748B]">Belum ada data.</p>
            )}
            {filteredSubs.map((sub) => {
              const meta = STATUS_META[sub.status];
              const isOpen = expandedSubId === sub.id;
              const latest = sub.audits[sub.audits.length - 1];
              return (
                <div key={sub.id} className="px-5 py-4">
                  <button
                    type="button"
                    onClick={() => setExpandedSubId(isOpen ? null : sub.id)}
                    className="w-full flex items-center justify-between gap-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0D1B36] truncate">
                        {sub.productName}
                      </p>
                      <p className="text-xs font-mono text-[#64748B] truncate">
                        {sub.submissionCode} · {sub.platformName}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className={`text-xs font-semibold ${meta.colorClass}`}>
                        {meta.label}
                        {sub.rejectionCode ? ` ${sub.rejectionCode}` : ''}
                      </span>
                      <ChevronDown
                        className={`h-4 w-4 text-[#94A3B8] transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </div>
                  </button>

                  {isOpen && (
                    <div className="mt-3 pt-3 border-t border-[#F1F5F9] space-y-2 text-xs text-[#475569]">
                      <p className="font-mono break-all text-[#1253E0]">{sub.normalizedPostUrl}</p>
                      {sub.rejectionCode && (
                        <p>
                          Alasan: {sub.rejectionCode} — {REJECTION_LABELS[sub.rejectionCode]}
                        </p>
                      )}
                      {latest && <p>Catatan audit: {latest.note}</p>}
                      {sub.status === 'IN_REVISION' && (
                        <div className="pt-2">
                          {revisingId === sub.id ? (
                            <div className="flex flex-col sm:flex-row gap-2">
                              <input
                                type="url"
                                value={revisionUrl}
                                onChange={(e) => setRevisionUrl(e.target.value)}
                                placeholder="URL perbaikan"
                                className="flex-1 px-3 py-2 text-xs font-mono border border-[#DCE3EE] rounded-lg"
                              />
                              <button
                                type="button"
                                onClick={() => {
                                  if (!isValidHttpUrl(revisionUrl)) return;
                                  onResubmitRevision(sub.id, revisionUrl.trim());
                                  setRevisingId(null);
                                  setRevisionUrl('');
                                }}
                                className="px-4 py-2 text-xs font-semibold text-white bg-[#1253E0] rounded-lg"
                              >
                                Kirim
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setRevisingId(sub.id);
                                setRevisionUrl(sub.rawPostUrl);
                              }}
                              className="font-semibold text-[#1253E0] hover:underline"
                            >
                              Kirim perbaikan ({sub.revisionDueAt})
                            </button>
                          )}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. SALDO & PENARIKAN */}
      {activeTab === 'saldo' && (
        <div className="space-y-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#0D1B36]">Ringkasan Saldo</h2>
            <button
              type="button"
              onClick={() => setInfoModal({ title: 'Aturan Saldo & Aktivasi', items: BALANCE_RULES })}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#64748B] hover:text-[#1253E0]"
            >
              <HelpCircle className="h-3.5 w-3.5" />
              Aturan
            </button>
          </div>

          <div className="grid grid-cols-3 gap-3 sm:gap-5">
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#64748B]">Utama</p>
              <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-[#0D1B36] tabular-nums">
                {formatUsd(mainBalance)}
              </p>
            </div>
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#64748B]">Trial (Batas {systemConfig.trialMaxQty})</p>
              <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-[#0D1B36] tabular-nums">
                {formatUsd(trialBalance)}
              </p>
            </div>
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-4 sm:p-5">
              <p className="text-xs text-[#64748B]">Ditahan</p>
              <p className="mt-1 font-mono text-lg sm:text-2xl font-bold text-[#0D1B36] tabular-nums">
                {formatUsd(holdBalance)}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            <div className="bg-white border border-[#EAEFF6] rounded-2xl p-5 space-y-3">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs text-[#64748B]">Biaya Aktivasi (Terpisah)</p>
                  <p className="mt-1 font-mono text-base font-bold text-[#0D1B36] tabular-nums">
                    {formatIdr(ACTIVATION_FEE_IDR)} / {formatUsd(ACTIVATION_FEE_USD)}
                  </p>
                </div>
                {session.isMemberActivated ? (
                  <span className="text-xs font-semibold text-[#15803D]">Aktif</span>
                ) : hasPendingActivation ? (
                  <span className="text-xs font-semibold text-[#B45309]">Menunggu</span>
                ) : (
                  <button
                    type="button"
                    onClick={() => {
                      onRequestActivation(activationNote.trim() || undefined);
                      setActivationNote('');
                      setActivationSavedMsg('Pengajuan aktivasi dikirim ke Admin.');
                    }}
                    className="px-4 py-2 text-xs font-semibold text-white bg-[#0D1B36] rounded-full whitespace-nowrap"
                  >
                    Ajukan
                  </button>
                )}
              </div>

              {!session.isMemberActivated && (
                <div className="pt-2 border-t border-[#F1F5F9] space-y-2 text-xs">
                  <p className="text-[#64748B] leading-relaxed">
                    Transfer ke BCA 8810-4421-90 / QRIS EdarKit (atau PayPal payments@edarkit.id),
                    lalu isi nama pengirim atau nomor referensi transfer:
                  </p>
                  {pendingActivationPayment?.paymentNote && (
                    <p className="font-mono text-[#0D1B36] bg-[#F8FAFD] px-2.5 py-1.5 rounded-lg">
                      Referensi: {pendingActivationPayment.paymentNote}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <input
                      type="text"
                      aria-label="Referensi transfer aktivasi"
                      value={activationNote}
                      onChange={(e) => setActivationNote(e.target.value)}
                      placeholder="Nama pengirim / no. referensi"
                      className="flex-1 min-w-0 px-3 py-1.5 border border-[#DCE3EE] rounded-lg"
                    />
                    {hasPendingActivation && pendingActivationPayment && (
                      <button
                        type="button"
                        onClick={async () => {
                          if (activationNote.trim().length < 4) return;
                          await onUpdatePaymentNote(pendingActivationPayment.id, activationNote.trim());
                          setActivationNote('');
                          setActivationSavedMsg('Referensi transfer diperbarui.');
                        }}
                        className="px-3 py-1.5 font-semibold text-[#1253E0] bg-[#EEF4FF] rounded-lg whitespace-nowrap"
                      >
                        Kirim
                      </button>
                    )}
                  </div>
                  {activationSavedMsg && <p className="font-semibold text-[#15803D]">{activationSavedMsg}</p>}
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                void handlePayoutSubmit(e);
              }}
              className="bg-white border border-[#EAEFF6] rounded-2xl p-5 space-y-3"
              noValidate
            >
              <p className="text-xs text-[#64748B]">Tarik Saldo · Min. {formatUsd(MIN_PAYOUT_USD)}</p>
              <div className="flex gap-2">
                <select
                  aria-label="Metode penarikan"
                  value={payoutMethod}
                  onChange={(e) => setPayoutMethod(e.target.value as PayoutMethod)}
                  className="px-3 py-2 text-xs border border-[#DCE3EE] rounded-xl bg-white"
                >
                  <option value="BANK_IDR">Bank</option>
                  <option value="EWALLET_IDR">e-Wallet</option>
                  <option value="PAYPAL_USD">PayPal</option>
                </select>
                <input
                  aria-label="Tujuan penarikan"
                  type="text"
                  value={payoutDest}
                  onChange={(e) => setPayoutDest(e.target.value)}
                  placeholder="Rekening / PayPal"
                  className="flex-1 min-w-0 px-3 py-2 text-xs border border-[#DCE3EE] rounded-xl"
                />
                <button
                  type="submit"
                  disabled={!eligibility.eligible || payoutSubmitting}
                  className="px-4 py-2 text-xs font-semibold text-white bg-[#1253E0] disabled:bg-[#CBD5E1] rounded-xl whitespace-nowrap"
                >
                  {payoutSubmitting ? 'Memproses...' : 'Tarik'}
                </button>
              </div>
              {!eligibility.eligible && (
                <p className="text-[11px] text-[#64748B]">{eligibility.reasons[0]}</p>
              )}
              {payoutFeedback && <p className="text-xs text-[#15803D]">{payoutFeedback}</p>}
            </form>
          </div>

          <div className="bg-white border border-[#EAEFF6] rounded-2xl overflow-hidden">
            <div className="px-5 py-4 border-b border-[#F1F5F9]">
              <h3 className="text-sm font-bold text-[#0D1B36]">Buku Besar Saldo</h3>
            </div>
            <div className="divide-y divide-[#F1F5F9]">
              {memberLedger.map((tx) => (
                <div
                  key={tx.id}
                  className="px-5 py-3.5 flex items-center justify-between gap-4 text-xs"
                >
                  <div className="min-w-0">
                    <p className="text-[#0D1B36] font-medium truncate">{tx.referenceNote}</p>
                    <p className="text-[#94A3B8] font-mono">
                      {tx.createdAt} · {tx.bucket}
                    </p>
                  </div>
                  <span
                    className={`font-mono font-semibold tabular-nums whitespace-nowrap ${
                      tx.direction === 'CREDIT' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                    }`}
                  >
                    {tx.direction === 'CREDIT' ? '+' : '-'}
                    {formatUsd(tx.amountUsd)}
                  </span>
                </div>
              ))}
            </div>
          </div>

          {payouts.filter((p) => p.memberId === currentMemberId).length > 0 && (
            <div className="bg-white border border-[#EAEFF6] rounded-2xl divide-y divide-[#F1F5F9]">
              {payouts
                .filter((p) => p.memberId === currentMemberId)
                .map((p) => (
                  <div
                    key={p.id}
                    className="px-5 py-3.5 flex items-center justify-between gap-3 text-xs"
                  >
                    <span className="font-mono text-[#0D1B36]">{p.payoutCode}</span>
                    <span className="font-mono font-semibold tabular-nums">{formatUsd(p.amountUsd)}</span>
                    <span className="text-[#B45309] font-semibold">{p.status}</span>
                  </div>
                ))}
            </div>
          )}
        </div>
      )}

      <InfoModal
        title={infoModal?.title ?? null}
        items={infoModal?.items ?? []}
        onClose={() => setInfoModal(null)}
      />
    </DashboardShell>
  );
}
