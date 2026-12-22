import { useState } from 'react';
import {
  Home,
  ClipboardCheck,
  Receipt,
  Wallet,
  Settings,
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
  UserRole,
  WalletTransaction,
} from '../types/platform';
import { DashboardShell, type NavItem } from './DashboardShell';
import { REJECTION_LABELS, formatIdr, formatUsd } from '../utils/rules';

interface AdminDashboardProps {
  session: AuthSession;
  orders: CampaignOrder[];
  submissions: SubmissionRecord[];
  payments: PaymentRecord[];
  payouts: PayoutRequest[];
  walletTransactions: WalletTransaction[];
  policies: PolicyVersion[];
  logs: ActivityLog[];
  onAuditDecision: (payload: {
    submissionId: string;
    stage1Status: 'PASS' | 'FAIL';
    stage2Status: 'PASS' | 'FAIL';
    decision: AuditDecision;
    rejectionCode?: RejectionCode;
    note: string;
  }) => void;
  onVerifyPayment: (paymentId: string, verified: boolean) => void;
  onMarkPayoutPaid: (payoutId: string) => void;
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
  onAuditDecision,
  onVerifyPayment,
  onMarkPayoutPaid,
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

  const pendingAudit = submissions.filter((s) => s.status === 'ACCEPTED_PENDING_AUDIT');
  const pendingPayments = payments.filter((p) => p.status === 'PENDING');
  const pendingPayouts = payouts.filter((p) => p.status === 'REQUESTED');
  const activeSub = pendingAudit.find((s) => s.id === selectedSubId) ?? pendingAudit[0] ?? null;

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
          </div>
        </div>
      )}

      {activeTab === 'audit' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 space-y-2.5">
            {pendingAudit.length === 0 && (
              <div className="bg-white border border-[#EAEFF6] rounded-2xl p-8 text-center text-sm text-[#64748B]">
                Antrean kosong.
              </div>
            )}
            {pendingAudit.map((sub) => (
              <button
                key={sub.id}
                type="button"
                onClick={() => {
                  setSelectedSubId(sub.id);
                  setFeedback('');
                }}
                className={`w-full text-left p-4 rounded-2xl border transition-colors ${
                  activeSub?.id === sub.id
                    ? 'bg-[#EEF4FF] border-[#1253E0]'
                    : 'bg-white border-[#EAEFF6]'
                }`}
              >
                <p className="text-sm font-semibold text-[#0D1B36] truncate">{sub.productName}</p>
                <p className="mt-0.5 text-xs font-mono text-[#64748B]">
                  {sub.submissionCode} · {sub.platformName}
                </p>
              </button>
            ))}
          </div>

          <div className="lg:col-span-7 bg-white border border-[#EAEFF6] rounded-3xl p-6 space-y-4">
            {feedback && <p className="text-xs font-semibold text-[#15803D]">{feedback}</p>}
            {!activeSub ? (
              <p className="text-sm text-[#64748B]">Pilih bukti untuk diaudit.</p>
            ) : (
              <>
                <div className="pb-4 border-b border-[#F1F5F9]">
                  <p className="text-xs font-mono text-[#64748B]">{activeSub.submissionCode}</p>
                  <p className="mt-1 text-base font-bold text-[#0D1B36]">{activeSub.productName}</p>
                  <p className="mt-1 text-xs font-mono text-[#1253E0] break-all">
                    {activeSub.normalizedPostUrl}
                  </p>
                </div>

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
          <div className="bg-white border border-[#EAEFF6] rounded-2xl p-5 divide-y divide-[#F1F5F9] text-xs">
            {[
              ['Paket Indonesia', 'Rp300.000'],
              ['Paket Internasional', 'USD 20'],
              ['Imbalan Valid', 'USD 0,03'],
              ['Timer Server', '5 menit'],
              ['Aktivasi Member', 'Rp50.000 / USD 3'],
              ['Kurs Internal', 'PENDING'],
              ['Buffer Kuota', 'PENDING'],
              ['Batas Trial (25–50)', 'PENDING'],
              ['Metode Audit', 'PENDING'],
            ].map(([k, v]) => (
              <div key={k} className="py-2.5 flex justify-between gap-4">
                <span className="text-[#64748B]">{k}</span>
                <span className="font-mono font-semibold text-[#0D1B36]">{v}</span>
              </div>
            ))}
          </div>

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
