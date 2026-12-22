export type UserRole = 'BUYER' | 'MEMBER' | 'ADMIN';
export type MarketRegion = 'ID' | 'INTL';

export type OrderStatus =
  | 'PENDING_PAYMENT'
  | 'ACTIVE'
  | 'COMPLETED'
  | 'CANCELLED';

export type TimerStatus = 'READY' | 'RUNNING' | 'SUBMITTED' | 'EXPIRED';

export type SubmissionStatus =
  | 'ACCEPTED_PENDING_AUDIT'
  | 'IN_REVISION'
  | 'APPROVED'
  | 'REJECTED'
  | 'REJECTED_CAPACITY';

export type RejectionCode = 'R-01' | 'R-02' | 'R-03' | 'R-04' | 'R-05' | 'R-06';

export type AuditStageStatus = 'PASS' | 'FAIL';
export type AuditDecision = 'APPROVED' | 'REVISION' | 'REJECTED';

export type WalletBucket = 'TRIAL' | 'MAIN' | 'PAYOUT_HOLD';
export type WalletDirection = 'CREDIT' | 'DEBIT';
export type WalletEntryType =
  | 'REWARD_APPROVED'
  | 'PAYOUT_HOLD_OUT'
  | 'PAYOUT_HOLD_IN'
  | 'PAYOUT_PAID'
  | 'TECH_CORRECTION';

export type PayoutMethod = 'BANK_IDR' | 'EWALLET_IDR' | 'PAYPAL_USD';
export type PayoutStatus = 'REQUESTED' | 'PROCESSING' | 'PAID' | 'REJECTED';

export interface PolicyVersion {
  id: string;
  audience: 'BUYER' | 'MEMBER' | 'PRIVACY';
  versionCode: string;
  title: string;
  effectiveDate: string;
  sections: { heading: string; body: string }[];
}

export interface CampaignOrder {
  id: string;
  orderCode: string;
  buyerName: string;
  productName: string;
  category: string;
  marketRegion: MarketRegion;
  currency: 'IDR' | 'USD';
  priceAmount: number;
  targetValidQty: number;
  receivedCount: number;
  pendingAuditCount: number;
  inRevisionCount: number;
  approvedCount: number;
  rejectedCount: number;
  status: OrderStatus;
  destinationUrl: string;
  shortDescription: string;
  sellingPoints: string[];
  captionPrompt: string;
  imagePrompt: string;
  distributionInstructions: string;
  photos: { id: string; url: string; label: string }[];
  policyVersionCode: string;
  createdAt: string;
}

export interface WhitelistAccount {
  id: string;
  platformName: string;
  handle: string;
  rawUrl: string;
  normalizedUrl: string;
  isActive: boolean;
  addedAt: string;
}

export interface TimerSession {
  id: string;
  orderId: string | null;
  status: TimerStatus;
  startedAtMs: number;
  expiresAtMs: number;
  submittedAtMs?: number;
}

export interface AuditRecord {
  round: number;
  stage1Status: AuditStageStatus;
  stage1Note: string;
  stage2Status: AuditStageStatus;
  stage2Note: string;
  decision: AuditDecision;
  rejectionCode?: RejectionCode;
  note: string;
  decidedAt: string;
}

export interface SubmissionRecord {
  id: string;
  submissionCode: string;
  orderId: string;
  orderCode: string;
  productName: string;
  memberId: string;
  memberName: string;
  whitelistId: string;
  platformName: string;
  accountHandle: string;
  rawPostUrl: string;
  normalizedPostUrl: string;
  status: SubmissionStatus;
  rejectionCode?: RejectionCode;
  revisionDueAt?: string;
  submittedAt: string;
  audits: AuditRecord[];
}

export interface WalletTransaction {
  id: string;
  memberId: string;
  bucket: WalletBucket;
  direction: WalletDirection;
  entryType: WalletEntryType;
  amountUsd: number;
  referenceNote: string;
  submissionCode?: string;
  payoutCode?: string;
  createdAt: string;
}

export interface PayoutRequest {
  id: string;
  payoutCode: string;
  memberId: string;
  memberName: string;
  amountUsd: number;
  method: PayoutMethod;
  destination: string;
  currency: 'IDR' | 'USD';
  status: PayoutStatus;
  targetDueLabel: string;
  createdAt: string;
  paidAt?: string;
}

export interface PaymentRecord {
  id: string;
  referenceCode: string;
  payerName: string;
  purpose: 'ORDER_PAYMENT' | 'MEMBER_ACTIVATION';
  orderId?: string;
  currency: 'IDR' | 'USD';
  amount: number;
  status: 'PENDING' | 'VERIFIED' | 'REJECTED';
  createdAt: string;
}

export interface ActivityLog {
  id: string;
  actor: string;
  action: string;
  target: string;
  detail: string;
  createdAt: string;
}

export interface AuthSession {
  role: UserRole;
  name: string;
  email: string;
  marketRegion: MarketRegion;
  policyAcceptedVersion: string;
  policyAcceptedAt: string;
  isMemberActivated: boolean;
}
