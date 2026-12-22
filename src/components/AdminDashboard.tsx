import { useEffect, useState } from 'react';
import {
  Home,
  ClipboardCheck,
  Receipt,
  Wallet,
  Settings,
  Sparkles,
  ExternalLink,
  Link2,
  CheckSquare,
} from 'lucide-react';
import type {
  ActivityLog,
  AuditDecision,
  AuthSession,
  CampaignOrder,
  PaymentRecord,
  PayoutRequest,
  PolicyVersion,
  RejectionCode,
  SubmissionRecord,
  SystemConfig,
  UserRole,
  WalletTransaction,
} from '../types/platform';
import { DashboardShell, type NavItem } from './DashboardShell';
import { REJECTION_LABELS, formatIdr, formatUsd, isValidHttpUrl, normalizeUrl } from '../utils/rules';
import { apiCheckUrlReachability, apiPrecheckSubmission } from '../lib/apiClient';

interface AdminDashboardProps {
  session: AuthSession;
  orders: CampaignOrder[];
  submissions: SubmissionRecord[];
  payments: PaymentRecord[];
  payouts: PayoutRequest[];
  walletTransactions: WalletTransaction[];
  policies: PolicyVersion[];
  logs: ActivityLog[];
  systemConfig: SystemConfig;
  onSaveSystemConfig: (cfg: SystemConfig) => Promise<void> | void;
  onAuditDecision: (payload: {
    submissionId: string;
    stage1Status: 'PASS' | 'FAIL';
    stage2Status: 'PASS' | 'FAIL';
    decision: AuditDecision;
    rejectionCode?: RejectionCode;
    note: string;
  }) => void;
  onBatchApprove: (submissionIds: string[]) => Promise<void> | void;
  onVerifyPayment: (paymentId: string, verified: boolean) => void;
  onMarkPayoutPaid: (payoutId: string) => void;
  onSeedSampleData?: () => Promise<void>;
  onSwitchRole: (role: UserRole) => void;
  onBackHome: () => void;
  onLogout: () => void;
}

export function AdminDashboard({
  session,
  orders,
  submissions,
  payments,
  payouts,
  walletTransactions,
  policies,
  logs,
  systemConfig,
  onSaveSystemConfig,
  onAuditDecision,
  onBatchApprove,
  onVerifyPayment,
  onMarkPayoutPaid,
  onSeedSampleData,
  onSwitchRole,
  onBackHome,
  onLogout,
}: AdminDashboardProps) {
  const [activeTab, setActiveTab] = useState('ringkasan');
  const [selectedSubId, setSelectedSubId] = useState(
    submissions.find((s) => s.status === 'ACCEPTED_PENDING_AUDIT')?.id ?? ''
  );
  const [stage1, setStage1] = useState<'PASS' | 'FAIL'>('PASS');
  const [stage2, setStage2] = useState<'PASS' | 'FAIL'>('PASS');
  const [decision, setDecision] = useState<AuditDecision>('APPROVED');
  const [rejectionCode, setRejectionCode] = useState<RejectionCode>('R-05');
  const [auditNote, setAuditNote] = useState('');
  const [feedback, setFeedback] = useState('');
  const [seeding, setSeeding] = useState(false);

  const [precheckLoading, setPrecheckLoading] = useState(false);
  const [precheckResult, setPrecheckResult] = useState<{
    stage1Suggestion?: 'PASS' | 'FAIL';
    summary?: string;
    manualChecklist?: string[];
    error?: string;
  } | null>(null);
  const [urlCheckLoading, setUrlCheckLoading] = useState(false);
  const [urlCheckResult, setUrlCheckResult] = useState<{
    reachable: boolean;
    note: string;
  } | null>(null);
  const [auditOrderFilter, setAuditOrderFilter] = useState('ALL');
  const [auditPlatformFilter, setAuditPlatformFilter] = useState('ALL');
  const [selectedBatchIds, setSelectedBatchIds] = useState<string[]>([]);
  const [batchLoading, setBatchLoading] = useState(false);

  const [cfgRate, setCfgRate] = useState(String(systemConfig.usdIdrRate));
  const [cfgTrialMax, setCfgTrialMax] = useState(String(systemConfig.trialMaxQty));
  const [cfgBuffer, setCfgBuffer] = useState(String(systemConfig.bufferPercent));
  const [cfgAuditMethod, setCfgAuditMethod] = useState(systemConfig.auditMethod);
  const [cfgSavedMsg, setCfgSavedMsg] = useState('');

  useEffect(() => {
    setCfgRate(String(systemConfig.usdIdrRate));
    setCfgTrialMax(String(systemConfig.trialMaxQty));
    setCfgBuffer(String(systemConfig.bufferPercent));
    setCfgAuditMethod(systemConfig.auditMethod);
  }, [
    systemConfig.usdIdrRate,
    systemConfig.trialMaxQty,
    systemConfig.bufferPercent,
    systemConfig.auditMethod,
  ]);

  const pendingAudit = submissions.filter((s) => s.status === 'ACCEPTED_PENDING_AUDIT');
  const filteredPendingAudit = pendingAudit.filter(
    (s) =>
      (auditOrderFilter === 'ALL' || s.orderId === auditOrderFilter) &&
      (auditPlatformFilter === 'ALL' || s.platformName === auditPlatformFilter)
  );
  const auditPlatforms = Array.from(new Set(pendingAudit.map((s) => s.platformName)));
  const pendingPayments = payments.filter((p) => p.status === 'PENDING');
  const pendingPayouts = payouts.filter((p) => p.status === 'REQUESTED');
  const activeSub =
    filteredPendingAudit.find((s) => s.id === selectedSubId) ?? filteredPendingAudit[0] ?? null;

  const navItems: NavItem[] = [
    { id: 'ringkasan', label: 'Ringkasan', icon: <Home className="h-4 w-4" /> },
    {
      id: 'audit',
      label: 'Audit',
      icon: <ClipboardCheck className="h-4 w-4" />,
      badge: pendingAudit.length,
    },
    {
      id: 'pembayaran',
      label: 'Pembayaran',
      shortLabel: 'Bayar',
      icon: <Receipt className="h-4 w-4" />,
      badge: pendingPayments.length,
    },
    {
      id: 'penarikan',
      label: 'Penarikan',
      shortLabel: 'Tarik',
      icon: <Wallet className="h-4 w-4" />,
      badge: pendingPayouts.length,
    },
    { id: 'konfigurasi', label: 'Pengaturan', shortLabel: 'Atur', icon: <Settings className="h-4 w-4" /> },
  ];

  const titles: Record<string, string> = {
    ringkasan: 'Ringkasan Admin',
    audit: 'Antrean Audit',
    pembayaran: 'Pembayaran',
    penarikan: 'Penarikan & Ledger',
    konfigurasi: 'Konfigurasi & Log',
  };

  return (
    <DashboardShell
      session={session}
      roleTitle="Admin"
      sectionTitle={titles[activeTab] ?? 'Admin'}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onSwitchRole={onSwitchRole}
      onBackHome={onBackHome}
      onLogout={onLogout}
    >
      {activeTab === 'ringkasan' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-5">
            {[
              { label: 'Kampanye Aktif', value: orders.filter((o) => o.status === 'ACTIVE').length },
              { label: 'Antrean Audit', value: pendingAudit.length },
              { label: 'Pembayaran', value: pendingPayments.length },
              { label: 'Penarikan', value: pendingPayouts.length },
            ].map((item) => (
              <div key={item.label} className="bg-white border border-[#EAEFF6] rounded-2xl p-5">
                <p className="text-xs text-[#64748B]">{item.label}</p>
                <p className="mt-1.5 font-mono text-3xl font-bold text-[#0D1B36] tabular-nums">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('audit')}
              className="px-5 py-2.5 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full"
            >
              Proses Audit ({pendingAudit.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('pembayaran')}
              className="px-5 py-2.5 text-sm font-semibold text-[#0D1B36] bg-white border border-[#DCE3EE] hover:bg-[#F8FAFD] rounded-full"
            >
              Cek Pembayaran ({pendingPayments.length})
            </button>
            {!session.isDemoMode && orders.length === 0 && onSeedSampleData && (
              <button
                type="button"
                disabled={seeding}
                onClick={async () => {
                  setSeeding(true);
                  try {
                    await onSeedSampleData();
                  } finally {
                    setSeeding(false);
                  }
                }}
                className="px-5 py-2.5 text-sm font-semibold text-[#1253E0] bg-[#EEF4FF] hover:bg-[#E1ECFF] disabled:opacity-60 rounded-full"
              >
                {seeding ? 'Mengisi Data...' : 'Isi Data Contoh ke Cloud'}
              </button>
            )}
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="space-y-4">
          <div className="bg-white border border-[#EAEFF6] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Filter kampanye audit"
                value={auditOrderFilter}
                onChange={(e) => {
                  setAuditOrderFilter(e.target.value);
                  setSelectedBatchIds([]);
                }}
                className="px-3 py-2 text-xs border border-[#DCE3EE] rounded-xl bg-white"
              >
                <option value="ALL">Semua Kampanye ({pendingAudit.length})</option>
                {orders.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.orderCode} — {o.productName}
                  </option>
                ))}
              </select>
              <select
                aria-label="Filter platform audit"
                value={auditPlatformFilter}
                onChange={(e) => {
                  setAuditPlatformFilter(e.target.value);
                  setSelectedBatchIds([]);
                }}
                className="px-3 py-2 text-xs border border-[#DCE3EE] rounded-xl bg-white"
              >
                <option value="ALL">Semua Platform</option>
                {auditPlatforms.map((pl) => (
                  <option key={pl} value={pl}>
                    {pl}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center gap-2">
              {filteredPendingAudit.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setSelectedBatchIds((prev) =>
                      prev.length === filteredPendingAudit.length
                        ? []
                        : filteredPendingAudit.map((s) => s.id)
                    )
                  }
                  className="px-3.5 py-2 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl"
                >
                  {selectedBatchIds.length === filteredPendingAudit.length
                    ? 'Batal Pilih'
                    : 'Pilih Semua'}
                </button>
              )}
              {selectedBatchIds.length > 0 && (
                <button
                  type="button"
                  disabled={batchLoading}
                  onClick={async () => {
                    setBatchLoading(true);
                    try {
                      await onBatchApprove(selectedBatchIds);
                      setFeedback(`${selectedBatchIds.length} kiriman disetujui secara batch.`);
                      setSelectedBatchIds([]);
                    } finally {
                      setBatchLoading(false);
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#15803D] hover:bg-[#166534] disabled:opacity-60 rounded-xl"
                >
                  <CheckSquare className="h-3.5 w-3.5" />
                  {batchLoading ? 'Memproses...' : `Setujui Terpilih (${selectedBatchIds.length})`}
                </button>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
            <div className="lg:col-span-5 space-y-2.5">
              {filteredPendingAudit.length === 0 && (
                <div className="bg-white border border-[#EAEFF6] rounded-2xl p-8 text-center text-sm text-[#64748B]">
                  Antrean kosong.
                </div>
              )}
              {filteredPendingAudit.map((sub) => {
                const checked = selectedBatchIds.includes(sub.id);
                return (
                  <div
                    key={sub.id}
                    className={`flex items-start gap-3 p-4 rounded-2xl border transition-colors ${
                      activeSub?.id === sub.id
                        ? 'bg-[#EEF4FF] border-[#1253E0]'
                        : 'bg-white border-[#EAEFF6]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      aria-label={`Pilih ${sub.submissionCode}`}
                      checked={checked}
                      onChange={() =>
                        setSelectedBatchIds((prev) =>
                          prev.includes(sub.id) ? prev.filter((id) => id !== sub.id) : [...prev, sub.id]
                        )
                      }
                      className="mt-1 h-4 w-4 rounded accent-[#1253E0]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSubId(sub.id);
                        setFeedback('');
                        setUrlCheckResult(null);
                        setPrecheckResult(null);
                      }}
                      className="flex-1 min-w-0 text-left"
                    >
                      <p className="text-sm font-semibold text-[#0D1B36] truncate">{sub.productName}</p>
                      <p className="mt-0.5 text-xs font-mono text-[#64748B]">
                        {sub.submissionCode} · {sub.platformName} · {sub.accountHandle}
                      </p>
                    </button>
                  </div>
                );
              })}
            </div>

            <div className="lg:col-span-7 bg-white border border-[#EAEFF6] rounded-3xl p-6 space-y-4">
              {feedback && <p className="text-xs font-semibold text-[#15803D]">{feedback}</p>}
              {!activeSub ? (
                <p className="text-sm text-[#64748B]">Pilih bukti untuk diaudit.</p>
              ) : (
                <>
                  <div className="pb-4 border-b border-[#F1F5F9] space-y-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-[#64748B]">
                        {activeSub.submissionCode} · {activeSub.accountHandle}
                      </p>
                      <p className="mt-1 text-base font-bold text-[#0D1B36]">{activeSub.productName}</p>
                      <p className="mt-1 text-xs font-mono text-[#1253E0] break-all">
                        {activeSub.normalizedPostUrl}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      <a
                        href={
                          isValidHttpUrl(activeSub.normalizedPostUrl)
                            ? normalizeUrl(activeSub.normalizedPostUrl)
                            : '#'
                        }
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl whitespace-nowrap"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Buka Postingan
                      </a>
                      <button
                        type="button"
                        disabled={urlCheckLoading}
                        onClick={async () => {
                          setUrlCheckLoading(true);
                          setUrlCheckResult(null);
                          try {
                            const res = await apiCheckUrlReachability(activeSub.normalizedPostUrl);
                            setUrlCheckResult({ reachable: res.reachable, note: res.note });
                          } finally {
                            setUrlCheckLoading(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] disabled:opacity-60 rounded-xl whitespace-nowrap"
                      >
                        <Link2 className="h-3.5 w-3.5" />
                        {urlCheckLoading ? 'Mengecek...' : 'Cek Tautan'}
                      </button>
                      <button
                        type="button"
                        disabled={precheckLoading}
                        onClick={async () => {
                          setPrecheckLoading(true);
                          setPrecheckResult(null);
                          const camp = orders.find((o) => o.id === activeSub.orderId);
                          try {
                            const res = await apiPrecheckSubmission({
                              productName: activeSub.productName,
                              platformName: activeSub.platformName,
                              accountHandle: activeSub.accountHandle,
                              normalizedPostUrl: activeSub.normalizedPostUrl,
                              distributionInstructions:
                                camp?.distributionInstructions ?? 'Postingan publik sesuai brief.',
                            });
                            setPrecheckResult(res);
                            if (res.stage1Suggestion) {
                              setStage1(res.stage1Suggestion);
                            }
                          } catch {
                            setPrecheckResult({ error: 'Gagal menjalankan pra-cek AI.' });
                          } finally {
                            setPrecheckLoading(false);
                          }
                        }}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-[#1253E0] bg-[#EEF4FF] hover:bg-[#E0ECFF] disabled:opacity-60 rounded-xl whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5" />
                        {precheckLoading ? 'Memeriksa...' : 'Pra-Cek AI'}
                      </button>
                    </div>
                  </div>

                  {urlCheckResult && (
                    <div
                      className={`p-3 rounded-xl text-xs font-medium border ${
                        urlCheckResult.reachable
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#15803D]'
                          : 'bg-[#FFFBEB] border-[#FDE68A] text-[#92400E]'
                      }`}
                    >
                      {urlCheckResult.note}
                    </div>
                  )}

                  {precheckResult && (
                    <div className="p-3.5 rounded-2xl bg-[#F8FAFD] border border-[#E6ECF5] text-xs space-y-1.5">
                      {precheckResult.error ? (
                        <p className="text-[#B91C1C]">{precheckResult.error}</p>
                      ) : (
                        <>
                          <p className="font-semibold text-[#0D1B36]">
                            Saran Tahap 1: {precheckResult.stage1Suggestion} — {precheckResult.summary}
                          </p>
                          {precheckResult.manualChecklist && precheckResult.manualChecklist.length > 0 && (
                            <ul className="list-disc pl-4 text-[#475569] space-y-0.5">
                              {precheckResult.manualChecklist.map((item, i) => (
                                <li key={i}>{item}</li>
                              ))}
                            </ul>
                          )}
                        </>
                      )}
                    </div>
                  )}

                <div className="grid grid-cols-2 gap-3">
                  <select
                    aria-label="Tahap 1 Teknis"
                    value={stage1}
                    onChange={(e) => setStage1(e.target.value as 'PASS' | 'FAIL')}
                    className="px-3 py-2.5 text-xs border border-[#DCE3EE] rounded-xl bg-white"
                  >
                    <option value="PASS">Tahap 1: Lulus</option>
                    <option value="FAIL">Tahap 1: Gagal</option>
                  </select>
                  <select
                    aria-label="Tahap 2 Konten"
                    value={stage2}
                    onChange={(e) => setStage2(e.target.value as 'PASS' | 'FAIL')}
                    className="px-3 py-2.5 text-xs border border-[#DCE3EE] rounded-xl bg-white"
                  >
                    <option value="PASS">Tahap 2: Lulus</option>
                    <option value="FAIL">Tahap 2: Gagal</option>
                  </select>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <select
                    aria-label="Putusan final"
                    value={decision}
                    onChange={(e) => setDecision(e.target.value as AuditDecision)}
                    className="px-3 py-2.5 text-xs border border-[#DCE3EE] rounded-xl bg-white"
                  >
                    <option value="APPROVED">APPROVED (+USD 0,03)</option>
                    <option value="REVISION">REVISION (3 × 24j)</option>
                    <option value="REJECTED">REJECTED</option>
                  </select>

                  {decision !== 'APPROVED' && (
                    <select
                      aria-label="Kode penolakan"
                      value={rejectionCode}
                      onChange={(e) => setRejectionCode(e.target.value as RejectionCode)}
                      className="px-3 py-2.5 text-xs border border-[#DCE3EE] rounded-xl bg-white"
                    >
                      {(Object.keys(REJECTION_LABELS) as RejectionCode[]).map((code) => (
                        <option key={code} value={code}>
                          {code} — {REJECTION_LABELS[code]}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <input
                  aria-label="Catatan audit"
                  type="text"
                  value={auditNote}
                  onChange={(e) => setAuditNote(e.target.value)}
                  placeholder="Catatan singkat (opsional)"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
                />

                <button
                  type="button"
                  onClick={() => {
                    onAuditDecision({
                      submissionId: activeSub.id,
                      stage1Status: stage1,
                      stage2Status: stage2,
                      decision,
                      rejectionCode: decision === 'APPROVED' ? undefined : rejectionCode,
                      note:
                        auditNote.trim() ||
                        (decision === 'APPROVED' ? 'Lolos audit.' : REJECTION_LABELS[rejectionCode]),
                    });
                    setAuditNote('');
                    setFeedback(`Putusan ${decision} tersimpan.`);
                  }}
                  className="px-6 py-2.5 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full"
                >
                  Simpan Putusan
                </button>
              </>
            )}
            </div>
          </div>
        </div>
      )}

      {activeTab === 'pembayaran' && (
        <div className="bg-white border border-[#EAEFF6] rounded-2xl divide-y divide-[#F1F5F9]">
          {payments.map((p) => (
            <div key={p.id} className="px-5 py-4 flex items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-sm font-semibold text-[#0D1B36] truncate">{p.payerName}</p>
                <p className="text-xs font-mono text-[#64748B]">
                  {p.referenceCode} · {p.purpose === 'ORDER_PAYMENT' ? 'Buyer' : 'Aktivasi'} ·{' '}
                  {p.currency === 'IDR' ? formatIdr(p.amount) : formatUsd(p.amount)}
                </p>
                {p.paymentNote && (
                  <p className="mt-1 text-xs text-[#1253E0] font-mono break-all">
                    Ref transfer: {p.paymentNote}
                  </p>
                )}
              </div>
              {p.status === 'PENDING' ? (
                <div className="flex items-center gap-3 shrink-0">
                  <button
                    type="button"
                    onClick={() => onVerifyPayment(p.id, true)}
                    className="text-xs font-semibold text-[#15803D] hover:underline"
                  >
                    Terima
                  </button>
                  <button
                    type="button"
                    onClick={() => onVerifyPayment(p.id, false)}
                    className="text-xs font-semibold text-[#B91C1C] hover:underline"
                  >
                    Tolak
                  </button>
                </div>
              ) : (
                <span
                  className={`text-xs font-semibold shrink-0 ${
                    p.status === 'VERIFIED' ? 'text-[#15803D]' : 'text-[#B91C1C]'
                  }`}
                >
                  {p.status}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {activeTab === 'penarikan' && (
        <div className="space-y-5">
          <div className="bg-white border border-[#EAEFF6] rounded-2xl divide-y divide-[#F1F5F9]">
            {payouts.map((po) => (
              <div key={po.id} className="px-5 py-4 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#0D1B36] truncate">{po.memberName}</p>
                  <p className="text-xs font-mono text-[#64748B] truncate">
                    {po.payoutCode} · {formatUsd(po.amountUsd)} · {po.destination}
                  </p>
                </div>
                {po.status === 'REQUESTED' ? (
                  <button
                    type="button"
                    onClick={() => onMarkPayoutPaid(po.id)}
                    className="text-xs font-semibold text-[#1253E0] hover:underline shrink-0"
                  >
                    Tandai Lunas
                  </button>
                ) : (
                  <span className="text-xs font-semibold text-[#15803D] shrink-0">{po.status}</span>
                )}
              </div>
            ))}
          </div>

          <div className="bg-white border border-[#EAEFF6] rounded-2xl divide-y divide-[#F1F5F9]">
            <div className="px-5 py-3.5 text-sm font-bold text-[#0D1B36]">
              Ledger ({walletTransactions.length})
            </div>
            {walletTransactions.slice(0, 6).map((tx) => (
              <div
                key={tx.id}
                className="px-5 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-[#475569] truncate flex-1">{tx.referenceNote}</span>
                <span
                  className={`font-mono font-semibold tabular-nums shrink-0 ${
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
      )}

      {activeTab === 'konfigurasi' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setCfgSavedMsg('');
              await onSaveSystemConfig({
                usdIdrRate: Math.max(1000, Number(cfgRate) || systemConfig.usdIdrRate),
                trialMaxQty: Math.max(1, Math.min(500, Math.round(Number(cfgTrialMax) || systemConfig.trialMaxQty))),
                bufferPercent: Math.max(0, Math.min(50, Number(cfgBuffer) || 0)),
                auditMethod: cfgAuditMethod.trim() || systemConfig.auditMethod,
              });
              setCfgSavedMsg('Konfigurasi operasional tersimpan.');
            }}
            className="bg-white border border-[#EAEFF6] rounded-2xl p-5 space-y-3 text-xs"
          >
            <div className="divide-y divide-[#F1F5F9]">
              {[
                ['Paket Indonesia', 'Rp300.000'],
                ['Paket Internasional', 'USD 20'],
                ['Imbalan Valid', 'USD 0,03'],
                ['Timer Server', '5 menit'],
                ['Aktivasi Member', 'Rp50.000 / USD 3'],
              ].map(([k, v]) => (
                <div key={k} className="py-2 flex justify-between gap-4">
                  <span className="text-[#64748B]">{k}</span>
                  <span className="font-mono font-semibold text-[#0D1B36]">{v}</span>
                </div>
              ))}
            </div>

            <div className="pt-2 border-t border-[#F1F5F9] space-y-2.5">
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="cfg-rate" className="text-[#64748B]">Kurs Internal (IDR/USD)</label>
                <input
                  id="cfg-rate"
                  type="number"
                  value={cfgRate}
                  onChange={(e) => setCfgRate(e.target.value)}
                  className="w-32 px-2.5 py-1.5 font-mono text-right border border-[#DCE3EE] rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="cfg-buffer" className="text-[#64748B]">Buffer Kuota (%)</label>
                <input
                  id="cfg-buffer"
                  type="number"
                  value={cfgBuffer}
                  onChange={(e) => setCfgBuffer(e.target.value)}
                  className="w-32 px-2.5 py-1.5 font-mono text-right border border-[#DCE3EE] rounded-lg"
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                <label htmlFor="cfg-trial" className="text-[#64748B]">Batas Trial (bukti)</label>
                <input
                  id="cfg-trial"
                  type="number"
                  value={cfgTrialMax}
                  onChange={(e) => setCfgTrialMax(e.target.value)}
                  className="w-32 px-2.5 py-1.5 font-mono text-right border border-[#DCE3EE] rounded-lg"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="cfg-audit" className="block text-[#64748B]">Metode Audit</label>
                <input
                  id="cfg-audit"
                  type="text"
                  value={cfgAuditMethod}
                  onChange={(e) => setCfgAuditMethod(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#DCE3EE] rounded-lg"
                />
              </div>
            </div>

            {cfgSavedMsg && <p className="font-semibold text-[#15803D]">{cfgSavedMsg}</p>}
            <button
              type="submit"
              className="px-4 py-2 text-xs font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full"
            >
              Simpan Konfigurasi
            </button>
          </form>

          <div className="bg-white border border-[#EAEFF6] rounded-2xl p-5 space-y-3">
            <p className="text-sm font-bold text-[#0D1B36]">
              Log & Kebijakan ({policies[0]?.versionCode})
            </p>
            <div className="divide-y divide-[#F1F5F9]">
              {logs.slice(0, 6).map((log) => (
                <div key={log.id} className="py-2.5 text-xs">
                  <p className="font-mono text-[#64748B]">{log.action} · {log.target}</p>
                  <p className="text-[#0D1B36]">{log.detail}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
