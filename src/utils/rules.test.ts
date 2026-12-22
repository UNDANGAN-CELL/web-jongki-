import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBucketBalance,
  calculateWithdrawalEligibility,
  canAddWhitelist,
  determineRewardBucket,
  evaluateTimerStatus,
  formatCountdown,
  getRemainingSeconds,
  isDuplicateSubmissionUrl,
  normalizeUrl,
  startTimerSession,
  TIMER_DURATION_MS,
} from './rules';
import type { SubmissionRecord, WalletTransaction, WhitelistAccount } from '../types/platform';

test('normalizeUrl standardizes scheme, www, tracking params, and trailing slash', () => {
  assert.equal(
    normalizeUrl('http://www.instagram.com/p/ABC123/?utm_source=ig_web&igsh=xyz#top'),
    'https://instagram.com/p/ABC123'
  );
  assert.equal(
    normalizeUrl('tiktok.com/@kreator/video/998877/'),
    'https://tiktok.com/@kreator/video/998877'
  );
  assert.equal(normalizeUrl('   '), '');
});

test('whitelist enforces active limit of 10 and duplicate rejection', () => {
  const active: WhitelistAccount[] = Array.from({ length: 10 }, (_, idx) => ({
    id: `W-${idx}`,
    platformName: 'Instagram',
    handle: `@akun${idx}`,
    rawUrl: `https://instagram.com/akun${idx}`,
    normalizedUrl: `https://instagram.com/akun${idx}`,
    isActive: true,
    addedAt: '2026-12-01',
  }));
  const over = canAddWhitelist(active, 'https://instagram.com/akunbaru');
  assert.equal(over.ok, false);

  const partial = active.slice(0, 2);
  assert.equal(canAddWhitelist(partial, 'http://www.instagram.com/akun0/').ok, false);
  assert.equal(canAddWhitelist(partial, 'https://instagram.com/akunbaru').ok, true);
});

test('timer enforces single global RUNNING session and immediate restart after EXPIRED', () => {
  const t0 = 1_000_000;
  const started = startTimerSession('ORD-1', null, t0);
  assert.equal(started.ok, true);
  assert.equal(started.session?.expiresAtMs, t0 + TIMER_DURATION_MS);

  const blocked = startTimerSession('ORD-2', started.session!, t0 + 10_000);
  assert.equal(blocked.ok, false);

  assert.equal(getRemainingSeconds(started.session!, t0 + 60_000), 240);
  assert.equal(formatCountdown(240), '04:00');

  const expired = evaluateTimerStatus(started.session!, t0 + TIMER_DURATION_MS);
  assert.equal(expired?.status, 'EXPIRED');

  const restarted = startTimerSession('ORD-2', expired, t0 + TIMER_DURATION_MS);
  assert.equal(restarted.ok, true);
  assert.equal(restarted.session?.status, 'RUNNING');
});

test('duplicate submission check ignores capacity-rejected entries', () => {
  const subs: SubmissionRecord[] = [
    {
      id: 'S-1',
      submissionCode: 'SUB-1',
      orderId: 'O-1',
      orderCode: 'ORD-1',
      productName: 'Kopi',
      memberId: 'M-1',
      memberName: 'Nadia',
      whitelistId: 'W-1',
      platformName: 'Instagram',
      accountHandle: '@nadia',
      rawPostUrl: 'https://instagram.com/p/1',
      normalizedPostUrl: 'https://instagram.com/p/1',
      status: 'APPROVED',
      submittedAt: '2026-12-20',
      audits: [],
    },
    {
      id: 'S-2',
      submissionCode: 'SUB-2',
      orderId: 'O-1',
      orderCode: 'ORD-1',
      productName: 'Kopi',
      memberId: 'M-1',
      memberName: 'Nadia',
      whitelistId: 'W-1',
      platformName: 'Instagram',
      accountHandle: '@nadia',
      rawPostUrl: 'https://instagram.com/p/2',
      normalizedPostUrl: 'https://instagram.com/p/2',
      status: 'REJECTED_CAPACITY',
      submittedAt: '2026-12-20',
      audits: [],
    },
  ];
  assert.equal(isDuplicateSubmissionUrl(subs, 'https://instagram.com/p/1'), true);
  assert.equal(isDuplicateSubmissionUrl(subs, 'https://instagram.com/p/2'), false);
});

test('wallet ledger calculates buckets separately and gates payout eligibility', () => {
  const txs: WalletTransaction[] = [
    {
      id: 'T1',
      memberId: 'M-1',
      bucket: 'TRIAL',
      direction: 'CREDIT',
      entryType: 'REWARD_APPROVED',
      amountUsd: 0.75,
      referenceNote: 'Trial',
      createdAt: '2026-12-10',
    },
    {
      id: 'T2',
      memberId: 'M-1',
      bucket: 'MAIN',
      direction: 'CREDIT',
      entryType: 'REWARD_APPROVED',
      amountUsd: 16.5,
      referenceNote: 'Approved batch',
      createdAt: '2026-12-11',
    },
    {
      id: 'T3',
      memberId: 'M-1',
      bucket: 'MAIN',
      direction: 'DEBIT',
      entryType: 'PAYOUT_HOLD_OUT',
      amountUsd: 2.0,
      referenceNote: 'Hold',
      createdAt: '2026-12-12',
    },
  ];
  assert.equal(calculateBucketBalance(txs, 'TRIAL'), 0.75);
  assert.equal(calculateBucketBalance(txs, 'MAIN'), 14.5);

  const notEligible = calculateWithdrawalEligibility(14.5, true);
  assert.equal(notEligible.eligible, false);
  assert.equal(calculateWithdrawalEligibility(15.0, false).eligible, false);
  assert.equal(calculateWithdrawalEligibility(15.0, true, true).eligible, false);
  assert.equal(calculateWithdrawalEligibility(15.0, true).eligible, true);
});

test('determineRewardBucket routes unactivated trial rewards until trialMaxQty', () => {
  assert.equal(
    determineRewardBucket({ isMemberActivated: false, trialRewardCount: 0, trialMaxQty: 25 }),
    'TRIAL'
  );
  assert.equal(
    determineRewardBucket({ isMemberActivated: false, trialRewardCount: 25, trialMaxQty: 25 }),
    'MAIN'
  );
  assert.equal(
    determineRewardBucket({ isMemberActivated: true, trialRewardCount: 3, trialMaxQty: 25 }),
    'MAIN'
  );
});
