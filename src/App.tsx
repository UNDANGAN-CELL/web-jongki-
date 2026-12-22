import { useCallback, useState } from 'react';
import type {
  ActivityLog,
  AuditDecision,
  AuthSession,
  CampaignOrder,
  PaymentRecord,
  PayoutMethod,
  PayoutRequest,
  RejectionCode,
  SubmissionRecord,
  TimerSession,
  UserRole,
  WalletTransaction,
  WhitelistAccount,
} from './types/platform';
import {
  INITIAL_LOGS,
  INITIAL_ORDERS,
  INITIAL_PAYMENTS,
  INITIAL_PAYOUTS,
  INITIAL_POLICIES,
  INITIAL_SUBMISSIONS,
  INITIAL_WALLET_TRANSACTIONS,
  INITIAL_WHITELISTS,
} from './data/mockData';
import { ACTIVATION_FEE_IDR, MEMBER_REWARD_USD, normalizeUrl } from './utils/rules';
import { PublicHome } from './components/PublicHome';
import { AuthView } from './components/AuthView';
import { MemberDashboard } from './components/MemberDashboard';
import { BuyerDashboard } from './components/BuyerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { PolicyModal } from './components/PolicyModal';
import { FaqModal } from './components/InfoModal';

type ViewMode = 'public' | 'auth' | 'dashboard';

function formatNowShort(): string {
  return `${new Date().toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })} WIB`;
}

export default function App() {
  const [view, setView] = useState<ViewMode>('public');
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [authDefaultRole, setAuthDefaultRole] = useState<'BUYER' | 'MEMBER'>('MEMBER');
  const [session, setSession] = useState<AuthSession | null>(null);
  const [openPolicyAudience, setOpenPolicyAudience] = useState<
    'BUYER' | 'MEMBER' | 'PRIVACY' | null
  >(null);
  const [openFaq, setOpenFaq] = useState(false);

  // Shared dummy state so Buyer -> Member -> Admin actions reflect live across roles
  const [orders, setOrders] = useState<CampaignOrder[]>(INITIAL_ORDERS);
  const [whitelists, setWhitelists] = useState<WhitelistAccount[]>(INITIAL_WHITELISTS);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>(INITIAL_SUBMISSIONS);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(
    INITIAL_WALLET_TRANSACTIONS
  );
  const [payouts, setPayouts] = useState<PayoutRequest[]>(INITIAL_PAYOUTS);
  const [payments, setPayments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [logs, setLogs] = useState<ActivityLog[]>(INITIAL_LOGS);
  const [timerSession, setTimerSession] = useState<TimerSession | null>(null);

  const appendLog = useCallback((actor: string, action: string, target: string, detail: string) => {
    setLogs((prev) => [
      {
        id: `LOG-${Date.now()}`,
        actor,
        action,
        target,
        detail,
        createdAt: formatNowShort(),
      },
      ...prev,
    ]);
  }, []);

  const handleOpenAuth = (mode: 'login' | 'register', role: 'BUYER' | 'MEMBER' = 'MEMBER') => {
    setAuthMode(mode);
    setAuthDefaultRole(role);
    setView('auth');
    window.scrollTo({ top: 0 });
  };

  const handleQuickDemo = (role: UserRole) => {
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
    setSession(preset[role]);
    setView('dashboard');
    window.scrollTo({ top: 0 });
  };

  const handleAuthSuccess = (next: AuthSession) => {
    setSession(next);
    setView('dashboard');
    window.scrollTo({ top: 0 });
  };

  const handleSwitchRole = (role: UserRole) => {
    handleQuickDemo(role);
  };

  const handleAddWhitelist = (item: WhitelistAccount) => {
    setWhitelists((prev) => [item, ...prev]);
    appendLog(
      session?.name ?? 'Member',
      'WHITELIST_ADDED',
      item.platformName,
      `Akun ${item.handle} ditambahkan (${item.normalizedUrl}).`
    );
  };

  const handleToggleWhitelist = (id: string) => {
    setWhitelists((prev) =>
      prev.map((w) => (w.id === id ? { ...w, isActive: !w.isActive } : w))
    );
  };

  const handleSubmitProof = (payload: {
    orderId: string;
    whitelistId: string;
    rawPostUrl: string;
    normalizedPostUrl: string;
    timerId: string;
  }) => {
    const order = orders.find((o) => o.id === payload.orderId);
    const wl = whitelists.find((w) => w.id === payload.whitelistId);
    if (!order || !wl) return;

    const nowMs = Date.now();
    setTimerSession((prev) =>
      prev && prev.id === payload.timerId
        ? { ...prev, status: 'SUBMITTED', submittedAtMs: nowMs }
        : prev
    );

    const newSub: SubmissionRecord = {
      id: `SUB-${nowMs}`,
      submissionCode: `SB-2026-${submissions.length + 101}`,
      orderId: order.id,
      orderCode: order.orderCode,
      productName: order.productName,
      memberId: 'MEM-001',
      memberName: session?.name ?? 'Nadia Pratama',
      whitelistId: wl.id,
      platformName: wl.platformName,
      accountHandle: wl.handle,
      rawPostUrl: payload.rawPostUrl,
      normalizedPostUrl: payload.normalizedPostUrl,
      status: 'ACCEPTED_PENDING_AUDIT',
      submittedAt: formatNowShort(),
      audits: [],
    };

    setSubmissions((prev) => [newSub, ...prev]);
    setOrders((prev) =>
      prev.map((o) =>
        o.id === order.id
          ? {
              ...o,
              receivedCount: o.receivedCount + 1,
              pendingAuditCount: o.pendingAuditCount + 1,
            }
          : o
      )
    );
    appendLog(
      newSub.memberName,
      'SUBMISSION_ACCEPTED',
      newSub.submissionCode,
      `Bukti diterima untuk ${order.orderCode}.`
    );
  };

  const handleResubmitRevision = (submissionId: string, newUrl: string) => {
    const normalized = normalizeUrl(newUrl);
    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === submissionId
          ? {
              ...s,
              rawPostUrl: newUrl,
              normalizedPostUrl: normalized,
              status: 'ACCEPTED_PENDING_AUDIT',
            }
          : s
      )
    );
    appendLog(session?.name ?? 'Member', 'REVISION_SUBMITTED', submissionId, `URL diperbarui: ${normalized}`);
  };

  const handleCreateOrder = (newOrder: CampaignOrder) => {
    setOrders((prev) => [newOrder, ...prev]);
    setPayments((prev) => [
      {
        id: `PAY-${Date.now()}`,
        referenceCode: `INV-${newOrder.orderCode.slice(-3)}`,
        payerName: newOrder.buyerName,
        purpose: 'ORDER_PAYMENT',
        orderId: newOrder.id,
        currency: newOrder.currency,
        amount: newOrder.priceAmount,
        status: 'PENDING',
        createdAt: '22 Des 2026',
      },
      ...prev,
    ]);
    appendLog(
      newOrder.buyerName,
      'ORDER_CREATED',
      newOrder.orderCode,
      `Pesanan paket ${newOrder.targetValidQty} dibuat (menunggu pembayaran).`
    );
  };

  const handleRequestActivation = () => {
    setPayments((prev) => [
      {
        id: `PAY-${Date.now()}`,
        referenceCode: `ACT-2026-00${prev.length + 1}`,
        payerName: session?.name ?? 'Nadia Pratama',
        purpose: 'MEMBER_ACTIVATION',
        currency: 'IDR',
        amount: ACTIVATION_FEE_IDR,
        status: 'PENDING',
        createdAt: '22 Des 2026',
      },
      ...prev,
    ]);
    appendLog(
      session?.name ?? 'Member',
      'ACTIVATION_REQUESTED',
      'MEMBER_ACTIVATION',
      'Pengajuan verifikasi biaya aktivasi terpisah Rp50.000.'
    );
  };

  const handleRequestPayout = (payload: {
    amountUsd: number;
    method: PayoutMethod;
    destination: string;
  }) => {
    const code = `WD-2026-00${payouts.length + 1}`;
    const newPayout: PayoutRequest = {
      id: `PO-${Date.now()}`,
      payoutCode: code,
      memberId: 'MEM-001',
      memberName: session?.name ?? 'Nadia Pratama',
      amountUsd: payload.amountUsd,
      method: payload.method,
      destination: payload.destination,
      currency: payload.method === 'PAYPAL_USD' ? 'USD' : 'IDR',
      status: 'REQUESTED',
      targetDueLabel: 'Target 2 × 24 jam kerja',
      createdAt: '22 Des 2026',
    };
    setPayouts((prev) => [newPayout, ...prev]);
    setWalletTransactions((prev) => [
      {
        id: `WTX-${Date.now()}-A`,
        memberId: 'MEM-001',
        bucket: 'MAIN',
        direction: 'DEBIT',
        entryType: 'PAYOUT_HOLD_OUT',
        amountUsd: payload.amountUsd,
        referenceNote: `Penahanan dana penarikan ${code}`,
        payoutCode: code,
        createdAt: '22 Des 2026',
      },
      {
        id: `WTX-${Date.now()}-B`,
        memberId: 'MEM-001',
        bucket: 'PAYOUT_HOLD',
        direction: 'CREDIT',
        entryType: 'PAYOUT_HOLD_IN',
        amountUsd: payload.amountUsd,
        referenceNote: `Dana ditahan untuk ${code}`,
        payoutCode: code,
        createdAt: '22 Des 2026',
      },
      ...prev,
    ]);
  };

  const handleAuditDecision = (payload: {
    submissionId: string;
    stage1Status: 'PASS' | 'FAIL';
    stage2Status: 'PASS' | 'FAIL';
    decision: AuditDecision;
    rejectionCode?: RejectionCode;
    note: string;
  }) => {
    const target = submissions.find((s) => s.id === payload.submissionId);
    if (!target) return;

    const nextStatus: SubmissionRecord['status'] =
      payload.decision === 'APPROVED'
        ? 'APPROVED'
        : payload.decision === 'REVISION'
        ? 'IN_REVISION'
        : 'REJECTED';

    setSubmissions((prev) =>
      prev.map((s) =>
        s.id === payload.submissionId
          ? {
              ...s,
              status: nextStatus,
              rejectionCode: payload.rejectionCode,
              revisionDueAt: payload.decision === 'REVISION' ? '25 Des 2026, 12:00 WIB' : undefined,
              audits: [
                ...s.audits,
                {
                  round: s.audits.length + 1,
                  stage1Status: payload.stage1Status,
                  stage1Note: payload.stage1Status === 'PASS' ? 'Lulus teknis' : 'Gagal teknis',
                  stage2Status: payload.stage2Status,
                  stage2Note: payload.stage2Status === 'PASS' ? 'Lulus konten' : 'Gagal konten',
                  decision: payload.decision,
                  rejectionCode: payload.rejectionCode,
                  note: payload.note,
                  decidedAt: formatNowShort(),
                },
              ],
            }
          : s
      )
    );

    setOrders((prev) =>
      prev.map((o) => {
        if (o.id !== target.orderId) return o;
        return {
          ...o,
          pendingAuditCount: Math.max(0, o.pendingAuditCount - 1),
          approvedCount: o.approvedCount + (payload.decision === 'APPROVED' ? 1 : 0),
          inRevisionCount: o.inRevisionCount + (payload.decision === 'REVISION' ? 1 : 0),
          rejectedCount: o.rejectedCount + (payload.decision === 'REJECTED' ? 1 : 0),
        };
      })
    );

    if (payload.decision === 'APPROVED') {
      setWalletTransactions((prev) => [
        {
          id: `WTX-${Date.now()}`,
          memberId: target.memberId,
          bucket: 'MAIN',
          direction: 'CREDIT',
          entryType: 'REWARD_APPROVED',
          amountUsd: MEMBER_REWARD_USD,
          referenceNote: `Imbalan disetujui ${target.orderCode}`,
          submissionCode: target.submissionCode,
          createdAt: '22 Des 2026',
        },
        ...prev,
      ]);
    }

    appendLog(
      session?.name ?? 'Admin',
      'AUDIT_DECIDED',
      target.submissionCode,
      `Putusan ${payload.decision}${payload.rejectionCode ? ` (${payload.rejectionCode})` : ''}.`
    );
  };

  const handleVerifyPayment = (paymentId: string, verified: boolean) => {
    const pay = payments.find((p) => p.id === paymentId);
    if (!pay) return;

    setPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, status: verified ? 'VERIFIED' : 'REJECTED' } : p))
    );

    if (verified && pay.purpose === 'ORDER_PAYMENT' && pay.orderId) {
      setOrders((prev) =>
        prev.map((o) => (o.id === pay.orderId ? { ...o, status: 'ACTIVE' } : o))
      );
    }
    if (verified && pay.purpose === 'MEMBER_ACTIVATION') {
      setSession((prev) =>
        prev && prev.role === 'MEMBER' ? { ...prev, isMemberActivated: true } : prev
      );
    }
    appendLog(
      session?.name ?? 'Admin',
      verified ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
      pay.referenceCode,
      `Pembayaran ${pay.payerName} ${verified ? 'diverifikasi' : 'ditolak'}.`
    );
  };

  const handleMarkPayoutPaid = (payoutId: string) => {
    const po = payouts.find((p) => p.id === payoutId);
    if (!po) return;
    setPayouts((prev) =>
      prev.map((p) =>
        p.id === payoutId ? { ...p, status: 'PAID', paidAt: formatNowShort() } : p
      )
    );
    appendLog(session?.name ?? 'Admin', 'PAYOUT_PAID', po.payoutCode, `Penarikan ditandai lunas.`);
  };

  const activePolicyModal = openPolicyAudience
    ? INITIAL_POLICIES.find((p) => p.audience === openPolicyAudience) ?? null
    : null;

  const hasPendingActivation = payments.some(
    (p) => p.purpose === 'MEMBER_ACTIVATION' && p.status === 'PENDING'
  );

  return (
    <>
      {view === 'public' && (
        <PublicHome
          campaigns={orders.filter((o) => o.status === 'ACTIVE').slice(0, 3)}
          policies={INITIAL_POLICIES}
          onOpenAuth={handleOpenAuth}
          onQuickDemo={handleQuickDemo}
          onOpenPolicy={setOpenPolicyAudience}
          onOpenFaq={() => setOpenFaq(true)}
        />
      )}

      {view === 'auth' && (
        <AuthView
          initialMode={authMode}
          initialRole={authDefaultRole}
          onBackHome={() => setView('public')}
          onSuccess={handleAuthSuccess}
          onOpenPolicy={setOpenPolicyAudience}
        />
      )}

      {view === 'dashboard' && session?.role === 'MEMBER' && (
        <MemberDashboard
          session={session}
          campaigns={orders}
          whitelists={whitelists}
          submissions={submissions}
          walletTransactions={walletTransactions}
          payouts={payouts}
          timerSession={timerSession}
          hasPendingActivation={hasPendingActivation}
          onUpdateTimer={setTimerSession}
          onAddWhitelist={handleAddWhitelist}
          onToggleWhitelist={handleToggleWhitelist}
          onSubmitProof={handleSubmitProof}
          onResubmitRevision={handleResubmitRevision}
          onRequestActivation={handleRequestActivation}
          onRequestPayout={handleRequestPayout}
          onSwitchRole={handleSwitchRole}
          onBackHome={() => setView('public')}
          onLogout={() => {
            setSession(null);
            setView('public');
          }}
        />
      )}

      {view === 'dashboard' && session?.role === 'BUYER' && (
        <BuyerDashboard
          session={session}
          orders={orders}
          submissions={submissions}
          onCreateOrder={handleCreateOrder}
          onSwitchRole={handleSwitchRole}
          onBackHome={() => setView('public')}
          onLogout={() => {
            setSession(null);
            setView('public');
          }}
        />
      )}

      {view === 'dashboard' && session?.role === 'ADMIN' && (
        <AdminDashboard
          session={session}
          orders={orders}
          submissions={submissions}
          payments={payments}
          payouts={payouts}
          walletTransactions={walletTransactions}
          policies={INITIAL_POLICIES}
          logs={logs}
          onAuditDecision={handleAuditDecision}
          onVerifyPayment={handleVerifyPayment}
          onMarkPayoutPaid={handleMarkPayoutPaid}
          onSwitchRole={handleSwitchRole}
          onBackHome={() => setView('public')}
          onLogout={() => {
            setSession(null);
            setView('public');
          }}
        />
      )}

      <PolicyModal policy={activePolicyModal} onClose={() => setOpenPolicyAudience(null)} />
      <FaqModal open={openFaq} onClose={() => setOpenFaq(false)} />
    </>
  );
}
