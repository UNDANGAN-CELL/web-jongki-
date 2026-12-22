import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User } from 'firebase/auth';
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
  SystemConfig,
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
import {
  ACTIVATION_FEE_IDR,
  MEMBER_REWARD_USD,
  determineRewardBucket,
  normalizeUrl,
} from './utils/rules';
import { PublicHome } from './components/PublicHome';
import { AuthView } from './components/AuthView';
import { MemberDashboard } from './components/MemberDashboard';
import { BuyerDashboard } from './components/BuyerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { PolicyModal } from './components/PolicyModal';
import { FaqModal } from './components/InfoModal';
import { auth } from './lib/firebase';
import {
  DEFAULT_SYSTEM_CONFIG,
  fsAddWhitelist,
  fsAuditDecision,
  fsBatchApproveSubmissions,
  fsCreateOrder,
  fsMarkPayoutPaid,
  fsRequestActivation,
  fsRequestPayout,
  fsResubmitRevision,
  fsSaveSystemConfig,
  fsSeedSampleData,
  fsSubmitProof,
  fsToggleWhitelist,
  fsUpdatePaymentNote,
  fsVerifyPayment,
  loadUserAccount,
  subscribeWorkspaceData,
} from './lib/firestoreStore';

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
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [pendingGoogleUser, setPendingGoogleUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);

  const [openPolicyAudience, setOpenPolicyAudience] = useState<
    'BUYER' | 'MEMBER' | 'PRIVACY' | null
  >(null);
  const [openFaq, setOpenFaq] = useState(false);

  // Shared state (seeded with INITIAL_* in demo mode, synced from Firestore when signed in)
  const [orders, setOrders] = useState<CampaignOrder[]>(INITIAL_ORDERS);
  const [whitelists, setWhitelists] = useState<WhitelistAccount[]>(INITIAL_WHITELISTS);
  const [submissions, setSubmissions] = useState<SubmissionRecord[]>(INITIAL_SUBMISSIONS);
  const [walletTransactions, setWalletTransactions] = useState<WalletTransaction[]>(
    INITIAL_WALLET_TRANSACTIONS
  );
  const [payouts, setPayouts] = useState<PayoutRequest[]>(INITIAL_PAYOUTS);
  const [payments, setPayments] = useState<PaymentRecord[]>(INITIAL_PAYMENTS);
  const [logs, setLogs] = useState<ActivityLog[]>(INITIAL_LOGS);
  const [systemConfig, setSystemConfig] = useState<SystemConfig>(DEFAULT_SYSTEM_CONFIG);
  const [timerSession, setTimerSession] = useState<TimerSession | null>(null);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        try {
          const loaded = await loadUserAccount(user);
          if (loaded) {
            setPendingGoogleUser(null);
            setSession(loaded);
          } else {
            setPendingGoogleUser(user);
          }
        } catch (err) {
          console.error('Failed to load user account:', err);
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  const isCloudSession = Boolean(
    authReady && firebaseUser && session && !session.isDemoMode && session.uid
  );

  useEffect(() => {
    if (!isCloudSession || !firebaseUser || !session) return;

    const unsub = subscribeWorkspaceData({
      uid: firebaseUser.uid,
      role: session.role,
      isAdmin: Boolean(session.isBootstrappedAdmin),
      onOrders: setOrders,
      onWhitelists: setWhitelists,
      onSubmissions: setSubmissions,
      onWalletTransactions: setWalletTransactions,
      onPayouts: setPayouts,
      onPayments: setPayments,
      onLogs: setLogs,
      onSystemConfig: setSystemConfig,
    });
    return unsub;
  }, [isCloudSession, firebaseUser, session?.role, session?.isBootstrappedAdmin]);

  const resetDemoData = useCallback(() => {
    setOrders(INITIAL_ORDERS);
    setWhitelists(INITIAL_WHITELISTS);
    setSubmissions(INITIAL_SUBMISSIONS);
    setWalletTransactions(INITIAL_WALLET_TRANSACTIONS);
    setPayouts(INITIAL_PAYOUTS);
    setPayments(INITIAL_PAYMENTS);
    setLogs(INITIAL_LOGS);
  }, []);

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
    resetDemoData();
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
    setSession(preset[role]);
    setView('dashboard');
    window.scrollTo({ top: 0 });
  };

  const handleAuthSuccess = (next: AuthSession) => {
    if (next.isDemoMode) {
      resetDemoData();
    }
    setSession(next);
    setView('dashboard');
    window.scrollTo({ top: 0 });
  };

  const handleSwitchRole = (role: UserRole) => {
    if (session && !session.isDemoMode && session.isBootstrappedAdmin) {
      setSession({ ...session, role });
      window.scrollTo({ top: 0 });
      return;
    }
    handleQuickDemo(role);
  };

  const handleAddWhitelist = (item: WhitelistAccount) => {
    if (isCloudSession && session?.uid) {
      void fsAddWhitelist(session.uid, item, session.name);
      return;
    }
    setWhitelists((prev) => [item, ...prev]);
    appendLog(
      session?.name ?? 'Member',
      'WHITELIST_ADDED',
      item.platformName,
      `Akun ${item.handle} ditambahkan (${item.normalizedUrl}).`
    );
  };

  const handleToggleWhitelist = (id: string) => {
    const current = whitelists.find((w) => w.id === id);
    if (isCloudSession && current) {
      void fsToggleWhitelist(id, !current.isActive);
      return;
    }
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

    const nowLabel = formatNowShort();
    const newSub: SubmissionRecord = {
      id: `SUB-${nowMs}`,
      submissionCode: `SB-2026-${submissions.length + 101}`,
      orderId: order.id,
      orderCode: order.orderCode,
      buyerId: order.buyerId ?? session?.uid ?? 'BUYER-001',
      productName: order.productName,
      memberId: session?.uid ?? 'MEM-001',
      memberName: session?.name ?? 'Nadia Pratama',
      whitelistId: wl.id,
      platformName: wl.platformName,
      accountHandle: wl.handle,
      rawPostUrl: payload.rawPostUrl,
      normalizedPostUrl: payload.normalizedPostUrl,
      status: 'ACCEPTED_PENDING_AUDIT',
      submittedAt: nowLabel,
      audits: [],
    };

    if (isCloudSession && session?.uid) {
      void fsSubmitProof({
        uid: session.uid,
        order,
        whitelist: wl,
        submission: newSub,
        nowLabel,
      });
      return;
    }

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
    const targetSub = submissions.find((s) => s.id === submissionId);
    const targetOrder = targetSub ? orders.find((o) => o.id === targetSub.orderId) : undefined;

    if (isCloudSession && session?.uid && targetSub) {
      void fsResubmitRevision({
        uid: session.uid,
        actorName: session.name,
        submission: targetSub,
        order: targetOrder,
        rawPostUrl: newUrl,
        normalizedPostUrl: normalized,
        nowLabel: formatNowShort(),
      });
      return;
    }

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
    if (targetOrder) {
      setOrders((prev) =>
        prev.map((o) =>
          o.id === targetOrder.id
            ? {
                ...o,
                pendingAuditCount: o.pendingAuditCount + 1,
                inRevisionCount: Math.max(0, o.inRevisionCount - 1),
              }
            : o
        )
      );
    }
    appendLog(session?.name ?? 'Member', 'REVISION_SUBMITTED', submissionId, `URL diperbarui: ${normalized}`);
  };

  const handleCreateOrder = (newOrder: CampaignOrder, paymentNote?: string) => {
    if (isCloudSession && session?.uid) {
      void fsCreateOrder(session.uid, newOrder, formatNowShort(), paymentNote);
      return;
    }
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
        paymentNote: paymentNote?.trim() || undefined,
        createdAt: formatNowShort(),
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

  const handleRequestActivation = (paymentNote?: string) => {
    if (isCloudSession && session?.uid) {
      void fsRequestActivation(session.uid, session.name, payments.length, formatNowShort(), paymentNote);
      return;
    }
    setPayments((prev) => [
      {
        id: `PAY-${Date.now()}`,
        referenceCode: `ACT-2026-00${prev.length + 1}`,
        payerName: session?.name ?? 'Nadia Pratama',
        purpose: 'MEMBER_ACTIVATION',
        currency: 'IDR',
        amount: ACTIVATION_FEE_IDR,
        status: 'PENDING',
        paymentNote: paymentNote?.trim() || undefined,
        createdAt: formatNowShort(),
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

  const handleUpdatePaymentNote = async (paymentId: string, paymentNote: string) => {
    if (isCloudSession) {
      await fsUpdatePaymentNote(paymentId, paymentNote);
      return;
    }
    setPayments((prev) =>
      prev.map((p) => (p.id === paymentId ? { ...p, paymentNote: paymentNote.trim() } : p))
    );
  };

  const handleRequestPayout = (payload: {
    amountUsd: number;
    method: PayoutMethod;
    destination: string;
  }) => {
    const code = `WD-2026-00${payouts.length + 1}`;
    const nowLabel = formatNowShort();

    if (isCloudSession && session?.uid) {
      void fsRequestPayout({
        uid: session.uid,
        memberName: session.name,
        payoutCode: code,
        amountUsd: payload.amountUsd,
        method: payload.method,
        destination: payload.destination,
        nowLabel,
      });
      return;
    }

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
      createdAt: nowLabel,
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
        createdAt: nowLabel,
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
        createdAt: nowLabel,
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
    const targetOrder = orders.find((o) => o.id === target.orderId);

    if (isCloudSession && session?.uid) {
      void fsAuditDecision({
        adminUid: session.uid,
        adminName: session.name,
        submission: target,
        order: targetOrder,
        stage1Status: payload.stage1Status,
        stage2Status: payload.stage2Status,
        decision: payload.decision,
        rejectionCode: payload.rejectionCode,
        note: payload.note,
        nowLabel: formatNowShort(),
        trialMaxQty: systemConfig.trialMaxQty,
      });
      return;
    }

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
        const nextApproved = o.approvedCount + (payload.decision === 'APPROVED' ? 1 : 0);
        return {
          ...o,
          pendingAuditCount: Math.max(0, o.pendingAuditCount - 1),
          approvedCount: nextApproved,
          inRevisionCount: o.inRevisionCount + (payload.decision === 'REVISION' ? 1 : 0),
          rejectedCount: o.rejectedCount + (payload.decision === 'REJECTED' ? 1 : 0),
          status: nextApproved >= o.targetValidQty && o.status === 'ACTIVE' ? 'COMPLETED' : o.status,
        };
      })
    );

    if (payload.decision === 'APPROVED') {
      const memberTrialCount = walletTransactions.filter(
        (t) => t.memberId === target.memberId && t.bucket === 'TRIAL' && t.entryType === 'REWARD_APPROVED'
      ).length;
      const bucket = determineRewardBucket({
        isMemberActivated: target.memberId === 'MEM-001' ? Boolean(session?.isMemberActivated) : true,
        trialRewardCount: memberTrialCount,
        trialMaxQty: systemConfig.trialMaxQty,
      });
      setWalletTransactions((prev) => [
        {
          id: `WTX-${Date.now()}`,
          memberId: target.memberId,
          bucket,
          direction: 'CREDIT',
          entryType: 'REWARD_APPROVED',
          amountUsd: MEMBER_REWARD_USD,
          referenceNote:
            bucket === 'TRIAL'
              ? `Imbalan trial disetujui ${target.orderCode}`
              : `Imbalan disetujui ${target.orderCode}`,
          submissionCode: target.submissionCode,
          createdAt: formatNowShort(),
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

  const handleBatchApprove = async (submissionIds: string[]) => {
    const targets = submissions.filter(
      (s) => submissionIds.includes(s.id) && s.status === 'ACCEPTED_PENDING_AUDIT'
    );
    if (targets.length === 0) return;

    if (isCloudSession && session?.uid) {
      await fsBatchApproveSubmissions({
        adminUid: session.uid,
        adminName: session.name,
        items: targets.map((submission) => ({
          submission,
          order: orders.find((o) => o.id === submission.orderId),
        })),
        nowLabel: formatNowShort(),
        trialMaxQty: systemConfig.trialMaxQty,
      });
      return;
    }

    for (const target of targets) {
      handleAuditDecision({
        submissionId: target.id,
        stage1Status: 'PASS',
        stage2Status: 'PASS',
        decision: 'APPROVED',
        note: 'Lolos audit batch.',
      });
    }
  };

  const handleVerifyPayment = (paymentId: string, verified: boolean) => {
    const pay = payments.find((p) => p.id === paymentId);
    if (!pay) return;

    if (isCloudSession && session?.uid) {
      void fsVerifyPayment({
        adminUid: session.uid,
        adminName: session.name,
        payment: pay,
        verified,
        nowLabel: formatNowShort(),
      });
      return;
    }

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
    const nowLabel = formatNowShort();

    if (isCloudSession && session?.uid) {
      void fsMarkPayoutPaid({
        adminUid: session.uid,
        adminName: session.name,
        payout: po,
        nowLabel,
      });
      return;
    }

    setPayouts((prev) =>
      prev.map((p) =>
        p.id === payoutId ? { ...p, status: 'PAID', paidAt: nowLabel } : p
      )
    );
    setWalletTransactions((prev) => [
      {
        id: `WTX-${Date.now()}-PAID`,
        memberId: po.memberId,
        bucket: 'PAYOUT_HOLD',
        direction: 'DEBIT',
        entryType: 'PAYOUT_PAID',
        amountUsd: po.amountUsd,
        referenceNote: `Penarikan ${po.payoutCode} lunas dibayarkan`,
        payoutCode: po.payoutCode,
        createdAt: nowLabel,
      },
      ...prev,
    ]);
    appendLog(session?.name ?? 'Admin', 'PAYOUT_PAID', po.payoutCode, `Penarikan ditandai lunas.`);
  };

  const handleSaveSystemConfig = async (cfg: SystemConfig) => {
    setSystemConfig(cfg);
    if (isCloudSession) {
      await fsSaveSystemConfig(cfg);
    }
  };

  const handleLogout = async () => {
    if (firebaseUser) {
      await signOut(auth);
    }
    setSession(null);
    setPendingGoogleUser(null);
    resetDemoData();
    setView('public');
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
          pendingGoogleUser={pendingGoogleUser}
          onPendingGoogleUser={setPendingGoogleUser}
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
          payments={payments}
          timerSession={timerSession}
          hasPendingActivation={hasPendingActivation}
          systemConfig={systemConfig}
          onUpdateTimer={setTimerSession}
          onAddWhitelist={handleAddWhitelist}
          onToggleWhitelist={handleToggleWhitelist}
          onSubmitProof={handleSubmitProof}
          onResubmitRevision={handleResubmitRevision}
          onRequestActivation={handleRequestActivation}
          onUpdatePaymentNote={handleUpdatePaymentNote}
          onRequestPayout={handleRequestPayout}
          onSwitchRole={handleSwitchRole}
          onBackHome={() => setView('public')}
          onLogout={() => {
            void handleLogout();
          }}
        />
      )}

      {view === 'dashboard' && session?.role === 'BUYER' && (
        <BuyerDashboard
          session={session}
          orders={orders}
          submissions={submissions}
          payments={payments}
          onCreateOrder={handleCreateOrder}
          onUpdatePaymentNote={handleUpdatePaymentNote}
          onSwitchRole={handleSwitchRole}
          onBackHome={() => setView('public')}
          onLogout={() => {
            void handleLogout();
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
          systemConfig={systemConfig}
          onSaveSystemConfig={handleSaveSystemConfig}
          onAuditDecision={handleAuditDecision}
          onBatchApprove={handleBatchApprove}
          onVerifyPayment={handleVerifyPayment}
          onMarkPayoutPaid={handleMarkPayoutPaid}
          onSeedSampleData={
            isCloudSession && session.uid
              ? async () => {
                  await fsSeedSampleData(session.uid!);
                }
              : undefined
          }
          onSwitchRole={handleSwitchRole}
          onBackHome={() => setView('public')}
          onLogout={() => {
            void handleLogout();
          }}
        />
      )}

      <PolicyModal policy={activePolicyModal} onClose={() => setOpenPolicyAudience(null)} />
      <FaqModal open={openFaq} onClose={() => setOpenFaq(false)} />
    </>
  );
}
