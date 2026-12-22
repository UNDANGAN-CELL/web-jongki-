import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Unsubscribe,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  ActivityLog,
  AuditDecision,
  AuthSession,
  CampaignOrder,
  MarketRegion,
  PaymentRecord,
  PayoutMethod,
  PayoutRequest,
  RejectionCode,
  SubmissionRecord,
  SystemConfig,
  UserRole,
  WalletTransaction,
  WhitelistAccount,
} from '../types/platform';
import {
  INITIAL_ORDERS,
  INITIAL_PAYMENTS,
  INITIAL_PAYOUTS,
  INITIAL_SUBMISSIONS,
  INITIAL_WALLET_TRANSACTIONS,
  INITIAL_WHITELISTS,
} from '../data/mockData';
import { ADMIN_EMAIL, OperationType, db, handleFirestoreError } from './firebase';
import { ACTIVATION_FEE_IDR, MEMBER_REWARD_USD, determineRewardBucket } from '../utils/rules';

export const DEFAULT_SYSTEM_CONFIG: SystemConfig = {
  usdIdrRate: 16200,
  trialMaxQty: 25,
  bufferPercent: 5,
  auditMethod: 'Audit Tiga Tahap (Manual + Pra-cek)',
};

function clampStr(val: string, maxLen: number): string {
  return val.trim().slice(0, maxLen);
}

export function isBootstrappedAdminEmail(user: User | null): boolean {
  return Boolean(user?.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL);
}

export async function checkIsAdminUser(user: User): Promise<boolean> {
  if (isBootstrappedAdminEmail(user)) return true;
  const path = `admins/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'admins', user.uid));
    return snap.exists();
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function loadUserAccount(user: User): Promise<AuthSession | null> {
  const path = `users/${user.uid}`;
  try {
    const snap = await getDoc(doc(db, 'users', user.uid));
    const isAdmin = await checkIsAdminUser(user);
    if (!snap.exists()) {
      if (isAdmin) {
        return {
          uid: user.uid,
          role: 'ADMIN',
          name: user.displayName || 'Admin Operasional',
          email: user.email || ADMIN_EMAIL,
          marketRegion: 'ID',
          policyAcceptedVersion: 'v1.1',
          policyAcceptedAt: 'Terdaftar sebagai Admin',
          isMemberActivated: true,
          isDemoMode: false,
          isBootstrappedAdmin: true,
        };
      }
      return null;
    }

    const data = snap.data() as {
      displayName: string;
      role: 'MEMBER' | 'BUYER';
      marketRegion: MarketRegion;
      policyAcceptedVersion: string;
      policyAcceptedAt: string;
      isMemberActivated: boolean;
    };

    return {
      uid: user.uid,
      role: isAdmin ? 'ADMIN' : data.role,
      name: data.displayName,
      email: user.email || '',
      marketRegion: data.marketRegion,
      policyAcceptedVersion: data.policyAcceptedVersion,
      policyAcceptedAt: data.policyAcceptedAt,
      isMemberActivated: Boolean(data.isMemberActivated),
      isDemoMode: false,
      isBootstrappedAdmin: isAdmin,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, path);
  }
}

export async function createOrUpdateUserProfile(params: {
  user: User;
  role: 'MEMBER' | 'BUYER';
  displayName: string;
  marketRegion: MarketRegion;
  policyAcceptedAt: string;
}): Promise<AuthSession> {
  const { user, role, displayName, marketRegion, policyAcceptedAt } = params;
  const userRef = doc(db, 'users', user.uid);
  const privateRef = doc(db, 'users', user.uid, 'private', 'profile');
  const path = `users/${user.uid}`;

  try {
    const existing = await getDoc(userRef);
    const batch = writeBatch(db);
    const cleanName = clampStr(displayName || user.displayName || 'Pengguna EdarKit', 120);
    const cleanEmail = clampStr((user.email || '').toLowerCase(), 254);

    if (!existing.exists()) {
      batch.set(userRef, {
        uid: user.uid,
        displayName: cleanName,
        role,
        marketRegion,
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: clampStr(policyAcceptedAt, 64),
        isMemberActivated: false,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      batch.update(userRef, {
        displayName: cleanName,
        role,
        marketRegion,
        policyAcceptedVersion: 'v1.1',
        policyAcceptedAt: clampStr(policyAcceptedAt, 64),
        updatedAt: serverTimestamp(),
      });
    }

    batch.set(privateRef, {
      uid: user.uid,
      email: cleanEmail,
      updatedAt: serverTimestamp(),
    });

    await batch.commit();
    const isAdmin = await checkIsAdminUser(user);
    return {
      uid: user.uid,
      role: isAdmin ? 'ADMIN' : role,
      name: cleanName,
      email: cleanEmail,
      marketRegion,
      policyAcceptedVersion: 'v1.1',
      policyAcceptedAt,
      isMemberActivated: existing.exists() ? Boolean(existing.data()?.isMemberActivated) : false,
      isDemoMode: false,
      isBootstrappedAdmin: isAdmin,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export function subscribeWorkspaceData(params: {
  uid: string;
  role: UserRole;
  isAdmin: boolean;
  onOrders: (items: CampaignOrder[]) => void;
  onWhitelists: (items: WhitelistAccount[]) => void;
  onSubmissions: (items: SubmissionRecord[]) => void;
  onWalletTransactions: (items: WalletTransaction[]) => void;
  onPayouts: (items: PayoutRequest[]) => void;
  onPayments: (items: PaymentRecord[]) => void;
  onLogs: (items: ActivityLog[]) => void;
  onSystemConfig: (cfg: SystemConfig) => void;
}): () => void {
  const {
    uid,
    role,
    isAdmin,
    onOrders,
    onWhitelists,
    onSubmissions,
    onWalletTransactions,
    onPayouts,
    onPayments,
    onLogs,
    onSystemConfig,
  } = params;

  const unsubs: Unsubscribe[] = [];

  // 1. Orders
  const ordersQuery = isAdmin
    ? query(collection(db, 'orders'), orderBy('createdAt', 'desc'), limit(50))
    : role === 'BUYER'
    ? query(collection(db, 'orders'), where('buyerId', '==', uid), limit(50))
    : query(collection(db, 'orders'), where('status', '==', 'ACTIVE'), limit(50));

  unsubs.push(
    onSnapshot(
      ordersQuery,
      (snap) => {
        const rows: CampaignOrder[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as CampaignOrder),
            id: d.id,
            createdAt: String(data.createdAtLabel ?? 'Baru saja'),
          };
        });
        onOrders(rows);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
    )
  );

  // 2. Whitelists (Admin or Member)
  if (isAdmin || role === 'MEMBER') {
    const wlQuery = isAdmin
      ? query(collection(db, 'whitelists'), limit(50))
      : query(collection(db, 'whitelists'), where('memberId', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        wlQuery,
        (snap) => {
          onWhitelists(
            snap.docs.map((d) => ({ ...(d.data() as WhitelistAccount), id: d.id }))
          );
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'whitelists')
      )
    );
  } else {
    onWhitelists([]);
  }

  // 3. Submissions
  const subQuery = isAdmin
    ? query(collection(db, 'submissions'), orderBy('createdAt', 'desc'), limit(50))
    : role === 'BUYER'
    ? query(
        collection(db, 'submissions'),
        where('buyerId', '==', uid),
        where('status', '==', 'APPROVED'),
        limit(50)
      )
    : query(collection(db, 'submissions'), where('memberId', '==', uid), limit(50));

  unsubs.push(
    onSnapshot(
      subQuery,
      (snap) => {
        onSubmissions(
          snap.docs.map((d) => ({ ...(d.data() as SubmissionRecord), id: d.id }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'submissions')
    )
  );

  // 4. Wallet Transactions
  if (isAdmin || role === 'MEMBER') {
    const wtxQuery = isAdmin
      ? query(collection(db, 'walletTransactions'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'walletTransactions'), where('memberId', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        wtxQuery,
        (snap) => {
          const rows: WalletTransaction[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as WalletTransaction),
              id: d.id,
              createdAt: String(data.createdAtLabel ?? 'Baru saja'),
            };
          });
          onWalletTransactions(rows);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'walletTransactions')
      )
    );
  } else {
    onWalletTransactions([]);
  }

  // 5. Payouts
  if (isAdmin || role === 'MEMBER') {
    const poQuery = isAdmin
      ? query(collection(db, 'payouts'), orderBy('createdAt', 'desc'), limit(50))
      : query(collection(db, 'payouts'), where('memberId', '==', uid), limit(50));
    unsubs.push(
      onSnapshot(
        poQuery,
        (snap) => {
          const rows: PayoutRequest[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as PayoutRequest),
              id: d.id,
              createdAt: String(data.createdAtLabel ?? 'Baru saja'),
            };
          });
          onPayouts(rows);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'payouts')
      )
    );
  } else {
    onPayouts([]);
  }

  // 6. Payments
  const payQuery = isAdmin
    ? query(collection(db, 'payments'), orderBy('createdAt', 'desc'), limit(50))
    : query(collection(db, 'payments'), where('payerId', '==', uid), limit(50));
  unsubs.push(
    onSnapshot(
      payQuery,
      (snap) => {
        const rows: PaymentRecord[] = snap.docs.map((d) => {
          const data = d.data() as Record<string, unknown>;
          return {
            ...(data as unknown as PaymentRecord),
            id: d.id,
            createdAt: String(data.createdAtLabel ?? 'Baru saja'),
          };
        });
        onPayments(rows);
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'payments')
    )
  );

  // 7. Activity Logs (Admin only)
  if (isAdmin) {
    const logsQuery = query(collection(db, 'activityLogs'), orderBy('createdAt', 'desc'), limit(50));
    unsubs.push(
      onSnapshot(
        logsQuery,
        (snap) => {
          const rows: ActivityLog[] = snap.docs.map((d) => {
            const data = d.data() as Record<string, unknown>;
            return {
              ...(data as unknown as ActivityLog),
              id: d.id,
              createdAt: String(data.createdAtLabel ?? 'Baru saja'),
            };
          });
          onLogs(rows);
        },
        (error) => handleFirestoreError(error, OperationType.LIST, 'activityLogs')
      )
    );
  } else {
    onLogs([]);
  }

  // 8. System Config (global)
  unsubs.push(
    onSnapshot(
      doc(db, 'systemConfig', 'global'),
      (snap) => {
        if (snap.exists()) {
          const d = snap.data() as Partial<SystemConfig>;
          onSystemConfig({
            usdIdrRate: typeof d.usdIdrRate === 'number' ? d.usdIdrRate : DEFAULT_SYSTEM_CONFIG.usdIdrRate,
            trialMaxQty: typeof d.trialMaxQty === 'number' ? d.trialMaxQty : DEFAULT_SYSTEM_CONFIG.trialMaxQty,
            bufferPercent: typeof d.bufferPercent === 'number' ? d.bufferPercent : DEFAULT_SYSTEM_CONFIG.bufferPercent,
            auditMethod: typeof d.auditMethod === 'string' ? d.auditMethod : DEFAULT_SYSTEM_CONFIG.auditMethod,
          });
        }
      },
      (error) => handleFirestoreError(error, OperationType.GET, 'systemConfig/global')
    )
  );

  return () => {
    for (const unsub of unsubs) unsub();
  };
}

export async function fsAddWhitelist(uid: string, item: WhitelistAccount, actorName: string) {
  const path = `whitelists/${item.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'whitelists', item.id), {
      id: item.id,
      memberId: uid,
      platformName: clampStr(item.platformName, 40),
      handle: clampStr(item.handle, 100),
      rawUrl: clampStr(item.rawUrl, 500),
      normalizedUrl: clampStr(item.normalizedUrl, 500),
      isActive: item.isActive,
      addedAt: clampStr(item.addedAt, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: uid,
      actor: clampStr(actorName, 120),
      action: 'WHITELIST_ADDED',
      target: clampStr(item.platformName, 120),
      detail: clampStr(`Akun ${item.handle} ditambahkan (${item.normalizedUrl}).`, 400),
      createdAtLabel: item.addedAt,
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsToggleWhitelist(id: string, nextActive: boolean) {
  const path = `whitelists/${id}`;
  try {
    await updateDoc(doc(db, 'whitelists', id), {
      isActive: nextActive,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsSubmitProof(params: {
  uid: string;
  order: CampaignOrder;
  whitelist: WhitelistAccount;
  submission: SubmissionRecord;
  nowLabel: string;
}) {
  const { uid, order, whitelist, submission, nowLabel } = params;
  const path = `submissions/${submission.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'submissions', submission.id), {
      id: submission.id,
      submissionCode: clampStr(submission.submissionCode, 40),
      orderId: order.id,
      orderCode: clampStr(order.orderCode, 40),
      buyerId: order.buyerId ?? uid,
      productName: clampStr(order.productName, 160),
      memberId: uid,
      memberName: clampStr(submission.memberName, 120),
      whitelistId: whitelist.id,
      platformName: clampStr(whitelist.platformName, 40),
      accountHandle: clampStr(whitelist.handle, 100),
      rawPostUrl: clampStr(submission.rawPostUrl, 600),
      normalizedPostUrl: clampStr(submission.normalizedPostUrl, 600),
      status: 'ACCEPTED_PENDING_AUDIT',
      submittedAt: clampStr(submission.submittedAt, 64),
      audits: [],
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(doc(db, 'orders', order.id), {
      receivedCount: order.receivedCount + 1,
      pendingAuditCount: order.pendingAuditCount + 1,
      updatedAt: serverTimestamp(),
    });
    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: uid,
      actor: clampStr(submission.memberName, 120),
      action: 'SUBMISSION_ACCEPTED',
      target: clampStr(submission.submissionCode, 120),
      detail: clampStr(`Bukti diterima untuk ${order.orderCode}.`, 400),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsResubmitRevision(params: {
  uid: string;
  actorName: string;
  submission: SubmissionRecord;
  order: CampaignOrder | undefined;
  rawPostUrl: string;
  normalizedPostUrl: string;
  nowLabel: string;
}) {
  const { uid, actorName, submission, order, rawPostUrl, normalizedPostUrl, nowLabel } = params;
  const path = `submissions/${submission.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'submissions', submission.id), {
      rawPostUrl: clampStr(rawPostUrl, 600),
      normalizedPostUrl: clampStr(normalizedPostUrl, 600),
      status: 'ACCEPTED_PENDING_AUDIT',
      updatedAt: serverTimestamp(),
    });
    if (order) {
      batch.update(doc(db, 'orders', order.id), {
        pendingAuditCount: order.pendingAuditCount + 1,
        inRevisionCount: Math.max(0, order.inRevisionCount - 1),
        updatedAt: serverTimestamp(),
      });
    }
    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: uid,
      actor: clampStr(actorName, 120),
      action: 'REVISION_SUBMITTED',
      target: clampStr(submission.submissionCode, 120),
      detail: clampStr(`URL diperbarui: ${normalizedPostUrl}`, 400),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsCreateOrder(
  uid: string,
  order: CampaignOrder,
  nowLabel: string,
  paymentNote?: string
) {
  const path = `orders/${order.id}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'orders', order.id), {
      id: order.id,
      orderCode: clampStr(order.orderCode, 40),
      buyerId: uid,
      buyerName: clampStr(order.buyerName, 120),
      productName: clampStr(order.productName, 160),
      category: clampStr(order.category, 80),
      marketRegion: order.marketRegion,
      currency: order.currency,
      priceAmount: order.priceAmount,
      targetValidQty: order.targetValidQty,
      receivedCount: 0,
      pendingAuditCount: 0,
      inRevisionCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      status: 'PENDING_PAYMENT',
      destinationUrl: clampStr(order.destinationUrl, 500),
      shortDescription: clampStr(order.shortDescription, 1200),
      sellingPoints: order.sellingPoints.slice(0, 15).map((s) => clampStr(s, 200)),
      captionPrompt: clampStr(order.captionPrompt, 1200),
      imagePrompt: clampStr(order.imagePrompt, 1200),
      distributionInstructions: clampStr(order.distributionInstructions, 1200),
      photos: order.photos.slice(0, 5),
      policyVersionCode: clampStr(order.policyVersionCode, 20),
      createdAtLabel: clampStr(order.createdAt, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const payId = `PAY-${Date.now()}`;
    const paymentPayload: Record<string, unknown> = {
      id: payId,
      referenceCode: clampStr(`INV-${order.orderCode.slice(-3)}`, 40),
      payerId: uid,
      payerName: clampStr(order.buyerName, 120),
      purpose: 'ORDER_PAYMENT',
      orderId: order.id,
      currency: order.currency,
      amount: order.priceAmount,
      status: 'PENDING',
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (paymentNote && paymentNote.trim()) {
      paymentPayload.paymentNote = clampStr(paymentNote, 240);
    }
    batch.set(doc(db, 'payments', payId), paymentPayload);
    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: uid,
      actor: clampStr(order.buyerName, 120),
      action: 'ORDER_CREATED',
      target: clampStr(order.orderCode, 120),
      detail: clampStr(`Pesanan paket ${order.targetValidQty} dibuat (menunggu pembayaran).`, 400),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsRequestActivation(
  uid: string,
  payerName: string,
  count: number,
  nowLabel: string,
  paymentNote?: string
) {
  const payId = `PAY-${Date.now()}`;
  const path = `payments/${payId}`;
  try {
    const batch = writeBatch(db);
    const paymentPayload: Record<string, unknown> = {
      id: payId,
      referenceCode: clampStr(`ACT-2026-00${count + 1}`, 40),
      payerId: uid,
      payerName: clampStr(payerName, 120),
      purpose: 'MEMBER_ACTIVATION',
      currency: 'IDR',
      amount: ACTIVATION_FEE_IDR,
      status: 'PENDING',
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    if (paymentNote && paymentNote.trim()) {
      paymentPayload.paymentNote = clampStr(paymentNote, 240);
    }
    batch.set(doc(db, 'payments', payId), paymentPayload);
    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: uid,
      actor: clampStr(payerName, 120),
      action: 'ACTIVATION_REQUESTED',
      target: 'MEMBER_ACTIVATION',
      detail: 'Pengajuan verifikasi biaya aktivasi terpisah Rp50.000.',
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsUpdatePaymentNote(
  paymentId: string,
  paymentNote: string,
  paymentProofUrl?: string
) {
  const path = `payments/${paymentId}`;
  try {
    const updatePayload: Record<string, unknown> = {
      paymentNote: clampStr(paymentNote, 240),
      updatedAt: serverTimestamp(),
    };
    if (paymentProofUrl && paymentProofUrl.trim()) {
      updatePayload.paymentProofUrl = clampStr(paymentProofUrl, 500);
    }
    await updateDoc(doc(db, 'payments', paymentId), updatePayload);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function fsRequestPayout(params: {
  uid: string;
  memberName: string;
  payoutCode: string;
  amountUsd: number;
  method: PayoutMethod;
  destination: string;
  nowLabel: string;
}) {
  const { uid, memberName, payoutCode, amountUsd, method, destination, nowLabel } = params;
  const now = Date.now();
  const poId = `PO-${now}`;
  const path = `payouts/${poId}`;
  try {
    const batch = writeBatch(db);
    batch.set(doc(db, 'payouts', poId), {
      id: poId,
      payoutCode: clampStr(payoutCode, 40),
      memberId: uid,
      memberName: clampStr(memberName, 120),
      amountUsd,
      method,
      destination: clampStr(destination, 200),
      currency: method === 'PAYPAL_USD' ? 'USD' : 'IDR',
      status: 'REQUESTED',
      targetDueLabel: 'Target 2 × 24 jam kerja',
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    const txA = `WTX-${now}-A`;
    const txB = `WTX-${now}-B`;
    batch.set(doc(db, 'walletTransactions', txA), {
      id: txA,
      memberId: uid,
      bucket: 'MAIN',
      direction: 'DEBIT',
      entryType: 'PAYOUT_HOLD_OUT',
      amountUsd,
      referenceNote: clampStr(`Penahanan dana penarikan ${payoutCode}`, 240),
      payoutCode: clampStr(payoutCode, 40),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    batch.set(doc(db, 'walletTransactions', txB), {
      id: txB,
      memberId: uid,
      bucket: 'PAYOUT_HOLD',
      direction: 'CREDIT',
      entryType: 'PAYOUT_HOLD_IN',
      amountUsd,
      referenceNote: clampStr(`Dana ditahan untuk ${payoutCode}`, 240),
      payoutCode: clampStr(payoutCode, 40),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

async function resolveMemberRewardBucket(memberId: string, trialMaxQty: number): Promise<'TRIAL' | 'MAIN'> {
  let isActivated = false;
  try {
    const userSnap = await getDoc(doc(db, 'users', memberId));
    if (userSnap.exists()) {
      isActivated = Boolean(userSnap.data()?.isMemberActivated);
    }
  } catch {
    isActivated = false;
  }
  if (isActivated) return 'MAIN';

  const trialQuery = query(
    collection(db, 'walletTransactions'),
    where('memberId', '==', memberId),
    where('bucket', '==', 'TRIAL'),
    limit(trialMaxQty + 5)
  );
  const trialSnap = await getDocs(trialQuery);
  const trialRewardCount = trialSnap.docs.filter(
    (d) => d.data()?.entryType === 'REWARD_APPROVED'
  ).length;
  return determineRewardBucket({
    isMemberActivated: isActivated,
    trialRewardCount,
    trialMaxQty,
  });
}

export async function fsAuditDecision(params: {
  adminUid: string;
  adminName: string;
  submission: SubmissionRecord;
  order: CampaignOrder | undefined;
  stage1Status: 'PASS' | 'FAIL';
  stage2Status: 'PASS' | 'FAIL';
  decision: AuditDecision;
  rejectionCode?: RejectionCode;
  note: string;
  nowLabel: string;
  trialMaxQty?: number;
}) {
  const {
    adminUid,
    adminName,
    submission,
    order,
    stage1Status,
    stage2Status,
    decision,
    rejectionCode,
    note,
    nowLabel,
    trialMaxQty = DEFAULT_SYSTEM_CONFIG.trialMaxQty,
  } = params;
  const path = `submissions/${submission.id}`;
  const nextStatus: SubmissionRecord['status'] =
    decision === 'APPROVED'
      ? 'APPROVED'
      : decision === 'REVISION'
      ? 'IN_REVISION'
      : 'REJECTED';

  const newAudit = {
    round: submission.audits.length + 1,
    stage1Status,
    stage1Note: stage1Status === 'PASS' ? 'Lulus teknis' : 'Gagal teknis',
    stage2Status,
    stage2Note: stage2Status === 'PASS' ? 'Lulus konten' : 'Gagal konten',
    decision,
    ...(rejectionCode ? { rejectionCode } : {}),
    note: clampStr(note, 400),
    decidedAt: clampStr(nowLabel, 64),
  };

  try {
    const rewardBucket =
      decision === 'APPROVED'
        ? await resolveMemberRewardBucket(submission.memberId, trialMaxQty)
        : null;

    const batch = writeBatch(db);
    const subUpdate: Record<string, unknown> = {
      status: nextStatus,
      audits: [...submission.audits, newAudit],
      updatedAt: serverTimestamp(),
    };
    if (rejectionCode) subUpdate.rejectionCode = rejectionCode;
    if (decision === 'REVISION') subUpdate.revisionDueAt = '3 × 24 jam sejak keputusan';

    batch.update(doc(db, 'submissions', submission.id), subUpdate);

    if (order) {
      const nextApproved = order.approvedCount + (decision === 'APPROVED' ? 1 : 0);
      const nextOrderStatus =
        nextApproved >= order.targetValidQty && order.status === 'ACTIVE'
          ? 'COMPLETED'
          : order.status;
      batch.update(doc(db, 'orders', order.id), {
        pendingAuditCount: Math.max(0, order.pendingAuditCount - 1),
        approvedCount: nextApproved,
        inRevisionCount: order.inRevisionCount + (decision === 'REVISION' ? 1 : 0),
        rejectedCount: order.rejectedCount + (decision === 'REJECTED' ? 1 : 0),
        status: nextOrderStatus,
        updatedAt: serverTimestamp(),
      });
    }

    if (decision === 'APPROVED' && rewardBucket) {
      const txId = `WTX-${Date.now()}`;
      batch.set(doc(db, 'walletTransactions', txId), {
        id: txId,
        memberId: submission.memberId,
        bucket: rewardBucket,
        direction: 'CREDIT',
        entryType: 'REWARD_APPROVED',
        amountUsd: MEMBER_REWARD_USD,
        referenceNote: clampStr(
          rewardBucket === 'TRIAL'
            ? `Imbalan trial disetujui ${submission.orderCode}`
            : `Imbalan disetujui ${submission.orderCode}`,
          240
        ),
        submissionCode: clampStr(submission.submissionCode, 40),
        createdAtLabel: clampStr(nowLabel, 64),
        createdAt: serverTimestamp(),
      });
    }

    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: adminUid,
      actor: clampStr(adminName, 120),
      action: 'AUDIT_DECIDED',
      target: clampStr(submission.submissionCode, 120),
      detail: clampStr(`Putusan ${decision}${rejectionCode ? ` (${rejectionCode})` : ''}.`, 400),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });

    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsBatchApproveSubmissions(params: {
  adminUid: string;
  adminName: string;
  items: { submission: SubmissionRecord; order: CampaignOrder | undefined }[];
  nowLabel: string;
  trialMaxQty: number;
}) {
  const { adminUid, adminName, items, nowLabel, trialMaxQty } = params;
  for (let i = 0; i < items.length; i++) {
    const { submission, order } = items[i];
    await fsAuditDecision({
      adminUid,
      adminName,
      submission,
      order,
      stage1Status: 'PASS',
      stage2Status: 'PASS',
      decision: 'APPROVED',
      note: 'Lolos audit batch.',
      nowLabel,
      trialMaxQty,
    });
  }
}

export async function fsVerifyPayment(params: {
  adminUid: string;
  adminName: string;
  payment: PaymentRecord;
  verified: boolean;
  nowLabel: string;
}) {
  const { adminUid, adminName, payment, verified, nowLabel } = params;
  const path = `payments/${payment.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'payments', payment.id), {
      status: verified ? 'VERIFIED' : 'REJECTED',
      updatedAt: serverTimestamp(),
    });

    if (verified && payment.purpose === 'ORDER_PAYMENT' && payment.orderId) {
      batch.update(doc(db, 'orders', payment.orderId), {
        status: 'ACTIVE',
        updatedAt: serverTimestamp(),
      });
    }
    if (verified && payment.purpose === 'MEMBER_ACTIVATION' && payment.payerId) {
      const userRef = doc(db, 'users', payment.payerId);
      const userSnap = await getDoc(userRef);
      if (userSnap.exists()) {
        batch.update(userRef, {
          isMemberActivated: true,
          updatedAt: serverTimestamp(),
        });
      }
    }

    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: adminUid,
      actor: clampStr(adminName, 120),
      action: verified ? 'PAYMENT_VERIFIED' : 'PAYMENT_REJECTED',
      target: clampStr(payment.referenceCode, 120),
      detail: clampStr(`Pembayaran ${payment.payerName} ${verified ? 'diverifikasi' : 'ditolak'}.`, 400),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsMarkPayoutPaid(params: {
  adminUid: string;
  adminName: string;
  payout: PayoutRequest;
  nowLabel: string;
}) {
  const { adminUid, adminName, payout, nowLabel } = params;
  const path = `payouts/${payout.id}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'payouts', payout.id), {
      status: 'PAID',
      paidAt: clampStr(nowLabel, 64),
      updatedAt: serverTimestamp(),
    });
    const txId = `WTX-${Date.now()}-PAID`;
    batch.set(doc(db, 'walletTransactions', txId), {
      id: txId,
      memberId: payout.memberId,
      bucket: 'PAYOUT_HOLD',
      direction: 'DEBIT',
      entryType: 'PAYOUT_PAID',
      amountUsd: payout.amountUsd,
      referenceNote: clampStr(`Penarikan ${payout.payoutCode} lunas dibayarkan`, 240),
      payoutCode: clampStr(payout.payoutCode, 40),
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    const logId = `LOG-${Date.now()}`;
    batch.set(doc(db, 'activityLogs', logId), {
      id: logId,
      actorId: adminUid,
      actor: clampStr(adminName, 120),
      action: 'PAYOUT_PAID',
      target: clampStr(payout.payoutCode, 120),
      detail: 'Penarikan ditandai lunas dan saldo tertahan didebit.',
      createdAtLabel: clampStr(nowLabel, 64),
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fsSaveSystemConfig(cfg: SystemConfig) {
  const path = 'systemConfig/global';
  try {
    await setDoc(doc(db, 'systemConfig', 'global'), {
      usdIdrRate: cfg.usdIdrRate,
      trialMaxQty: cfg.trialMaxQty,
      bufferPercent: cfg.bufferPercent,
      auditMethod: clampStr(cfg.auditMethod, 80),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

/** Explicit one-time admin seed (<= 10 docs) guarded behind user action */
export async function fsSeedSampleData(adminUid: string) {
  try {
    const batch = writeBatch(db);
    // 3 active sample orders
    for (const order of INITIAL_ORDERS.slice(0, 3)) {
      batch.set(doc(db, 'orders', order.id), {
        ...order,
        buyerId: adminUid,
        createdAtLabel: order.createdAt,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    // 2 sample whitelists owned by adminUid for quick testing
    for (const wl of INITIAL_WHITELISTS.slice(0, 2)) {
      batch.set(doc(db, 'whitelists', wl.id), {
        ...wl,
        memberId: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    // 2 sample submissions
    for (const sub of INITIAL_SUBMISSIONS.slice(0, 2)) {
      batch.set(doc(db, 'submissions', sub.id), {
        ...sub,
        buyerId: adminUid,
        memberId: adminUid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    // 1 wallet transaction, 1 payment, 1 systemConfig = 10 docs total
    const tx = INITIAL_WALLET_TRANSACTIONS[1];
    batch.set(doc(db, 'walletTransactions', tx.id), {
      ...tx,
      memberId: adminUid,
      createdAtLabel: tx.createdAt,
      createdAt: serverTimestamp(),
    });
    const pay = INITIAL_PAYMENTS[2];
    batch.set(doc(db, 'payments', pay.id), {
      ...pay,
      payerId: adminUid,
      createdAtLabel: pay.createdAt,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(db, 'systemConfig', 'global'), {
      ...DEFAULT_SYSTEM_CONFIG,
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, 'seed_sample_data');
  }
}

export { INITIAL_PAYOUTS };
