import type {
  BuyerPackageOption,
  RejectionCode,
  SubmissionRecord,
  TimerSession,
  WalletBucket,
  WalletTransaction,
  WhitelistAccount,
} from '../types/platform';

export const TIMER_DURATION_MS = 5 * 60 * 1000;
export const MAX_WHITELISTS = 10;
export const MEMBER_REWARD_USD = 0.03;
export const MIN_PAYOUT_USD = 15;
export const MIN_PAYOUT_VALID_QTY = 500;
export const MIN_BUYER_PACKAGE_QTY = 300;
export const BUYER_PRICE_IDR = 300_000;
export const BUYER_PRICE_USD = 20;
export const ACTIVATION_FEE_IDR = 50_000;
export const ACTIVATION_FEE_USD = 3;

export const BUYER_PACKAGES: BuyerPackageOption[] = [
  {
    id: 'STARTER',
    label: 'Paket Uji Coba',
    targetValidQty: 100,
    priceIdr: 110_000,
    priceUsd: 7,
  },
  {
    id: 'POPULAR',
    label: 'Paket Populer',
    targetValidQty: 300,
    priceIdr: 300_000,
    priceUsd: 20,
    badge: 'Paket Populer',
  },
  {
    id: 'SCALE',
    label: 'Paket Bisnis',
    targetValidQty: 1000,
    priceIdr: 950_000,
    priceUsd: 62,
  },
];

export const REJECTION_LABELS: Record<RejectionCode, string> = {
  'R-01': 'Akun di luar whitelist',
  'R-02': 'Akun atau postingan privat',
  'R-03': 'Tautan mati atau postingan dihapus',
  'R-04': 'URL duplikat',
  'R-05': 'Konten tidak sesuai brief',
  'R-06': 'Spam atau pola publikasi mencurigakan',
};

const TRACKING_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_term',
  'utm_content',
  'igsh',
  'igshid',
  'fbclid',
  'is_from_webapp',
  'sender_device',
  's',
  't',
];

export function normalizeUrl(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed || /^(javascript|data|vbscript|file):/i.test(trimmed)) return '';
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let parsed: URL;
  try {
    parsed = new URL(withScheme);
  } catch {
    return '';
  }

  parsed.protocol = 'https:';
  parsed.hostname = parsed.hostname.toLowerCase().replace(/^www\./, '');
  parsed.hash = '';

  for (const param of TRACKING_PARAMS) {
    parsed.searchParams.delete(param);
  }

  const pathname = parsed.pathname.replace(/\/+$/, '');
  const query = parsed.searchParams.toString();
  return `https://${parsed.hostname}${pathname}${query ? `?${query}` : ''}`;
}

export function isValidHttpUrl(raw: string): boolean {
  const normalized = normalizeUrl(raw);
  if (!normalized) return false;
  try {
    const parsed = new URL(normalized);
    return Boolean(parsed.hostname && parsed.hostname.includes('.'));
  } catch {
    return false;
  }
}

export function safeImageSrc(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/')) return trimmed;
  if (/^blob:/i.test(trimmed)) return trimmed;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(trimmed)) {
    return trimmed;
  }
  if (/^https?:\/\//i.test(trimmed)) {
    return isValidHttpUrl(trimmed) ? trimmed : '';
  }
  return '';
}

export function countActiveWhitelists(list: WhitelistAccount[]): number {
  return list.filter((w) => w.isActive).length;
}

export function canAddWhitelist(list: WhitelistAccount[], rawUrl: string): {
  ok: boolean;
  reason?: string;
  normalized?: string;
} {
  if (countActiveWhitelists(list) >= MAX_WHITELISTS) {
    return { ok: false, reason: `Batas maksimal ${MAX_WHITELISTS} akun aktif telah tercapai.` };
  }
  const normalized = normalizeUrl(rawUrl);
  if (!normalized || !isValidHttpUrl(rawUrl)) {
    return { ok: false, reason: 'Format URL profil media sosial tidak valid.' };
  }
  const exists = list.some((w) => w.isActive && w.normalizedUrl === normalized);
  if (exists) {
    return { ok: false, reason: 'URL akun ini sudah terdaftar aktif di whitelist Anda.' };
  }
  return { ok: true, normalized };
}

export function startTimerSession(
  orderId: string | null,
  current: TimerSession | null,
  nowMs: number
): { ok: boolean; session?: TimerSession; reason?: string } {
  if (current && current.status === 'RUNNING' && nowMs < current.expiresAtMs) {
    return {
      ok: false,
      reason: 'Anda masih memiliki 1 sesi timer aktif. Selesaikan atau tunggu hingga waktu berakhir.',
    };
  }
  return {
    ok: true,
    session: {
      id: `TMR-${nowMs}`,
      orderId,
      status: 'RUNNING',
      startedAtMs: nowMs,
      expiresAtMs: nowMs + TIMER_DURATION_MS,
    },
  };
}

export function evaluateTimerStatus(session: TimerSession | null, nowMs: number): TimerSession | null {
  if (!session) return null;
  if (session.status === 'RUNNING' && nowMs >= session.expiresAtMs) {
    return { ...session, status: 'EXPIRED' };
  }
  return session;
}

export function getRemainingSeconds(session: TimerSession | null, nowMs: number): number {
  if (!session || session.status !== 'RUNNING') return 0;
  return Math.max(0, Math.ceil((session.expiresAtMs - nowMs) / 1000));
}

export function formatCountdown(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function isDuplicateSubmissionUrl(
  submissions: SubmissionRecord[],
  normalizedUrl: string
): boolean {
  return submissions.some(
    (s) =>
      s.status !== 'REJECTED_CAPACITY' &&
      s.normalizedPostUrl === normalizedUrl
  );
}

export function calculateBucketBalance(
  transactions: WalletTransaction[],
  bucket: WalletBucket
): number {
  const raw = transactions
    .filter((t) => t.bucket === bucket)
    .reduce((acc, t) => (t.direction === 'CREDIT' ? acc + t.amountUsd : acc - t.amountUsd), 0);
  return Math.round(raw * 10000) / 10000;
}

export function determineRewardBucket(params: {
  isMemberActivated: boolean;
  trialRewardCount: number;
  trialMaxQty: number;
}): 'TRIAL' | 'MAIN' {
  if (params.isMemberActivated) return 'MAIN';
  return params.trialRewardCount < params.trialMaxQty ? 'TRIAL' : 'MAIN';
}

export function calculateWithdrawalEligibility(
  mainBalanceUsd: number,
  isActivated: boolean,
  hasPendingPayout = false
): { eligible: boolean; reasons: string[]; progressPercent: number } {
  const reasons: string[] = [];
  if (!isActivated) {
    reasons.push('Biaya aktivasi Member belum diverifikasi (terpisah dari saldo).');
  }
  if (hasPendingPayout) {
    reasons.push('Masih ada pengajuan penarikan yang sedang diproses.');
  }
  if (mainBalanceUsd < MIN_PAYOUT_USD) {
    reasons.push(`Saldo utama belum mencapai minimum USD ${MIN_PAYOUT_USD.toFixed(2)}.`);
  }
  const progressPercent = Math.min(100, Math.round((mainBalanceUsd / MIN_PAYOUT_USD) * 100));
  return { eligible: reasons.length === 0, reasons, progressPercent };
}

export function formatUsd(amount: number, decimals = 2): string {
  return `USD ${amount.toLocaleString('id-ID', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })}`;
}

export function formatIdr(amount: number): string {
  return `Rp${amount.toLocaleString('id-ID', {
    maximumFractionDigits: 0,
  })}`;
}

export function detectPlatformFromUrl(url: string): string {
  const lower = url.toLowerCase();
  if (lower.includes('instagram.com')) return 'Instagram';
  if (lower.includes('tiktok.com')) return 'TikTok';
  if (lower.includes('threads.net')) return 'Threads';
  if (lower.includes('x.com') || lower.includes('twitter.com')) return 'X';
  if (lower.includes('facebook.com')) return 'Facebook';
  if (lower.includes('youtube.com') || lower.includes('youtu.be')) return 'YouTube';
  return 'Media Sosial';
}
