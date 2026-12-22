import { auth } from './firebase';
import type { TimerSession } from '../types/platform';

async function authHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  const user = auth.currentUser;
  if (user) {
    try {
      const token = await user.getIdToken();
      headers.Authorization = `Bearer ${token}`;
    } catch {
      // Ignore if unable to get token
    }
  }
  return headers;
}

export async function apiStartTimer(orderId: string | null): Promise<{
  ok: boolean;
  session?: TimerSession;
  serverOffsetMs?: number;
  error?: string;
}> {
  const headers = await authHeaders();
  const resp = await fetch('/api/timer/start', {
    method: 'POST',
    headers,
    body: JSON.stringify({ orderId }),
  });
  const data = (await resp.json()) as {
    serverNowMs?: number;
    session?: TimerSession;
    error?: string;
  };
  if (!resp.ok || !data.session) {
    return { ok: false, error: data.error || 'Gagal memulai timer server.' };
  }
  const offset = typeof data.serverNowMs === 'number' ? data.serverNowMs - Date.now() : 0;
  return { ok: true, session: data.session, serverOffsetMs: offset };
}

export async function apiVerifySubmission(payload: {
  serverToken: string;
  rawPostUrl: string;
  whitelistNormalizedUrl: string;
  existingUrls: string[];
  receivedCount: number;
  targetValidQty: number;
  bufferPercent: number;
}): Promise<{ ok: boolean; normalizedPostUrl?: string; error?: string }> {
  const headers = await authHeaders();
  const resp = await fetch('/api/timer/verify', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as {
    ok?: boolean;
    normalizedPostUrl?: string;
    error?: string;
  };
  if (!resp.ok || !data.ok) {
    return { ok: false, error: data.error || 'Validasi server gagal.' };
  }
  return { ok: true, normalizedPostUrl: data.normalizedPostUrl };
}

export async function apiGenerateCaptions(payload: {
  productName: string;
  shortDescription: string;
  sellingPoints: string[];
  captionPrompt: string;
  destinationUrl: string;
  platformName: string;
}): Promise<{ variations?: string[]; error?: string }> {
  const headers = await authHeaders();
  const resp = await fetch('/api/ai/caption', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as { variations?: string[]; error?: string };
  if (!resp.ok) {
    return { error: data.error || 'Gagal membuat variasi caption.' };
  }
  return { variations: data.variations ?? [] };
}

export async function apiGenerateBuyerBrief(payload: {
  productName: string;
  category: string;
  shortDescription: string;
}): Promise<{
  sellingPoints?: string[];
  captionPrompt?: string;
  imagePrompt?: string;
  distributionInstructions?: string;
  error?: string;
}> {
  const headers = await authHeaders();
  const resp = await fetch('/api/ai/brief', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as {
    sellingPoints?: string[];
    captionPrompt?: string;
    imagePrompt?: string;
    distributionInstructions?: string;
    error?: string;
  };
  if (!resp.ok) {
    return { error: data.error || 'Gagal menyusun brief AI.' };
  }
  return data;
}

export async function apiPrecheckSubmission(payload: {
  productName: string;
  platformName: string;
  accountHandle: string;
  normalizedPostUrl: string;
  distributionInstructions: string;
}): Promise<{
  stage1Suggestion?: 'PASS' | 'FAIL';
  summary?: string;
  manualChecklist?: string[];
  error?: string;
}> {
  const headers = await authHeaders();
  const resp = await fetch('/api/ai/precheck', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as {
    stage1Suggestion?: 'PASS' | 'FAIL';
    summary?: string;
    manualChecklist?: string[];
    error?: string;
  };
  if (!resp.ok) {
    return { error: data.error || 'Gagal menjalankan pra-audit AI.' };
  }
  return data;
}

export async function apiUploadProductPhoto(base64Data: string): Promise<{
  ok: boolean;
  url?: string;
  error?: string;
}> {
  const headers = await authHeaders();
  const resp = await fetch('/api/upload-photo', {
    method: 'POST',
    headers,
    body: JSON.stringify({ base64Data }),
  });
  const data = (await resp.json()) as { ok?: boolean; url?: string; error?: string };
  if (!resp.ok || !data.url) {
    return { ok: false, error: data.error || 'Gagal mengunggah foto.' };
  }
  return { ok: true, url: data.url };
}

export async function apiPreparePayout(payload: {
  isActivated: boolean;
  hasPendingPayout: boolean;
  mainBalanceUsd: number;
  method: string;
  destination: string;
}): Promise<{ ok: boolean; amountUsd?: number; error?: string }> {
  const headers = await authHeaders();
  const resp = await fetch('/api/payout/prepare', {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = (await resp.json()) as { ok?: boolean; amountUsd?: number; error?: string };
  if (!resp.ok || !data.ok) {
    return { ok: false, error: data.error || 'Validasi penarikan server gagal.' };
  }
  return { ok: true, amountUsd: data.amountUsd };
}

export async function apiCheckUrlReachability(url: string): Promise<{
  reachable: boolean;
  statusCode: number | null;
  note: string;
}> {
  const headers = await authHeaders();
  const resp = await fetch('/api/check-url', {
    method: 'POST',
    headers,
    body: JSON.stringify({ url }),
  });
  const data = (await resp.json()) as {
    reachable?: boolean;
    statusCode?: number | null;
    note?: string;
    error?: string;
  };
  if (!resp.ok && data.error) {
    return { reachable: false, statusCode: null, note: data.error };
  }
  return {
    reachable: Boolean(data.reachable),
    statusCode: typeof data.statusCode === 'number' ? data.statusCode : null,
    note: data.note || 'Pengecekan selesai.',
  };
}
