import 'dotenv/config';
import crypto from 'node:crypto';
import dns from 'node:dns/promises';
import fs from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = 3000;
const HOST = '0.0.0.0';
const TIMER_DURATION_MS = 5 * 60 * 1000;
const FIREBASE_PROJECT_ID = 'gen-lang-client-0507862298';
const TIMER_SECRET = process.env.TIMER_SIGNING_SECRET || crypto.randomBytes(32).toString('hex');
const UPLOADS_DIR = path.resolve(__dirname, 'public', 'uploads');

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

function normalizeUrlServer(raw: string): string {
  const trimmed = String(raw ?? '').trim();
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

function isPrivateOrBlockedIp(ip: string): boolean {
  const normalized = ip.toLowerCase().replace(/^::ffff:/, '');
  if (net.isIPv4(normalized)) {
    const parts = normalized.split('.').map(Number);
    if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true;
    const [a, b] = parts;
    if (a === 0 || a === 10 || a === 127) return true;
    if (a === 169 && b === 254) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
    if (a === 192 && b === 168) return true;
    if (a === 100 && b >= 64 && b <= 127) return true;
    if (a >= 224) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80') || lower.startsWith('ff')) {
      return true;
    }
    return false;
  }
  return true;
}

const recentPayoutPrepByMember = new Map<string, number>();

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

// In-memory active timers & consumed token IDs for anti-replay
interface ActiveTimerState {
  id: string;
  orderId: string | null;
  startedAtMs: number;
  expiresAtMs: number;
  consumed: boolean;
}
const activeTimersByMember = new Map<string, ActiveTimerState>();
const consumedTimerIds = new Set<string>();

function signTimerPayload(payload: {
  id: string;
  memberKey: string;
  orderId: string | null;
  startedAtMs: number;
  expiresAtMs: number;
}): string {
  const body = Buffer.from(JSON.stringify(payload), 'utf8').toString('base64url');
  const sig = crypto.createHmac('sha256', TIMER_SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}

function verifyTimerToken(token: string): {
  id: string;
  memberKey: string;
  orderId: string | null;
  startedAtMs: number;
  expiresAtMs: number;
} | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expected = crypto.createHmac('sha256', TIMER_SECRET).update(body).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
  } catch {
    return null;
  }
}

// Lightweight Firebase ID token verification via Google's public JWKS (zero IAM required)
interface CachedJwks {
  keys: Array<Record<string, unknown> & { kid?: string }>;
  expiresAtMs: number;
}
let jwksCache: CachedJwks | null = null;

async function getFirebaseJwks() {
  const now = Date.now();
  if (jwksCache && now < jwksCache.expiresAtMs) {
    return jwksCache.keys;
  }
  const resp = await fetch(
    'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Gagal mengambil kunci verifikasi Firebase Auth.');
  }
  const data = (await resp.json()) as { keys?: Array<Record<string, unknown> & { kid?: string }> };
  const keys = data.keys ?? [];
  jwksCache = { keys, expiresAtMs: now + 3600 * 1000 };
  return keys;
}

interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedFirebaseUser | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [headerB64, payloadB64, sigB64] = parts;
  try {
    const header = JSON.parse(Buffer.from(headerB64, 'base64url').toString('utf8')) as {
      alg?: string;
      kid?: string;
    };
    const payload = JSON.parse(Buffer.from(payloadB64, 'base64url').toString('utf8')) as {
      aud?: string;
      iss?: string;
      exp?: number;
      sub?: string;
      email?: string;
      email_verified?: boolean;
    };
    if (header.alg !== 'RS256' || !header.kid) return null;
    if (payload.aud !== FIREBASE_PROJECT_ID) return null;
    if (payload.iss !== `https://securetoken.google.com/${FIREBASE_PROJECT_ID}`) return null;
    const nowSec = Math.floor(Date.now() / 1000);
    if (typeof payload.exp !== 'number' || payload.exp <= nowSec) return null;
    if (!payload.sub || typeof payload.sub !== 'string') return null;

    const keys = await getFirebaseJwks();
    const jwk = keys.find((k) => k.kid === header.kid);
    if (!jwk) return null;

    const pubKey = crypto.createPublicKey({ key: jwk as crypto.JsonWebKey, format: 'jwk' });
    const isValid = crypto.verify(
      'RSA-SHA256',
      Buffer.from(`${headerB64}.${payloadB64}`),
      pubKey,
      Buffer.from(sigB64, 'base64url')
    );
    if (!isValid) return null;

    return {
      uid: payload.sub,
      email: typeof payload.email === 'string' ? payload.email : '',
      emailVerified: Boolean(payload.email_verified),
    };
  } catch {
    return null;
  }
}

async function resolveCaller(req: Request): Promise<{
  authenticated: boolean;
  uid: string | null;
  email: string | null;
  invalidToken: boolean;
}> {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return { authenticated: false, uid: null, email: null, invalidToken: false };
  }
  const match = /^Bearer\s+(.+)$/i.exec(authHeader.trim());
  if (!match) {
    return { authenticated: false, uid: null, email: null, invalidToken: true };
  }
  const verified = await verifyFirebaseIdToken(match[1]);
  if (!verified) {
    return { authenticated: false, uid: null, email: null, invalidToken: true };
  }
  return {
    authenticated: true,
    uid: verified.uid,
    email: verified.email,
    invalidToken: false,
  };
}

async function createApp() {
  await fs.mkdir(UPLOADS_DIR, { recursive: true });
  const app = express();
  app.use(express.json({ limit: '1.5mb' }));
  app.use('/uploads', express.static(UPLOADS_DIR));

  // Stage 2: Server clock & anti-tamper 5-minute timer endpoints
  app.get('/api/server-time', (_req: Request, res: Response) => {
    res.json({ serverNowMs: Date.now() });
  });

  app.post('/api/timer/start', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (caller.invalidToken) {
      res.status(401).json({ error: 'Token sesi tidak valid.' });
      return;
    }

    const memberKey = caller.uid ? `uid:${caller.uid}` : 'preview:local';
    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.slice(0, 128) : null;
    const nowMs = Date.now();
    const existing = activeTimersByMember.get(memberKey);

    if (existing && !existing.consumed && nowMs < existing.expiresAtMs) {
      res.status(409).json({
        error: 'Anda masih memiliki 1 sesi timer aktif. Selesaikan atau tunggu hingga waktu berakhir.',
      });
      return;
    }

    const id = `TMR-${nowMs}-${crypto.randomBytes(3).toString('hex')}`;
    const expiresAtMs = nowMs + TIMER_DURATION_MS;
    const timerState: ActiveTimerState = {
      id,
      orderId,
      startedAtMs: nowMs,
      expiresAtMs,
      consumed: false,
    };
    activeTimersByMember.set(memberKey, timerState);

    const serverToken = signTimerPayload({
      id,
      memberKey,
      orderId,
      startedAtMs: nowMs,
      expiresAtMs,
    });

    res.json({
      serverNowMs: nowMs,
      session: {
        id,
        orderId,
        status: 'RUNNING',
        startedAtMs: nowMs,
        expiresAtMs,
        serverToken,
      },
    });
  });

  app.post('/api/timer/verify', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (caller.invalidToken) {
      res.status(401).json({ error: 'Token sesi tidak valid.' });
      return;
    }

    const serverToken = typeof req.body?.serverToken === 'string' ? req.body.serverToken : '';
    const rawPostUrl = typeof req.body?.rawPostUrl === 'string' ? req.body.rawPostUrl : '';
    const whitelistNormalizedUrl =
      typeof req.body?.whitelistNormalizedUrl === 'string' ? req.body.whitelistNormalizedUrl : '';
    const existingUrls: string[] = Array.isArray(req.body?.existingUrls)
      ? req.body.existingUrls.filter((u: unknown) => typeof u === 'string').slice(0, 500)
      : [];
    const receivedCount = Number(req.body?.receivedCount ?? 0);
    const targetValidQty = Number(req.body?.targetValidQty ?? 300);
    const bufferPercent = Number(req.body?.bufferPercent ?? 5);

    const parsed = verifyTimerToken(serverToken);
    const expectedKey = caller.uid ? `uid:${caller.uid}` : 'preview:local';
    if (!parsed || parsed.memberKey !== expectedKey) {
      res.status(400).json({ error: 'Token sesi timer tidak valid. Mulai sesi timer baru.' });
      return;
    }
    if (consumedTimerIds.has(parsed.id)) {
      res.status(409).json({ error: 'Sesi timer ini sudah digunakan untuk pengiriman sebelumnya.' });
      return;
    }

    const nowMs = Date.now();
    if (nowMs >= parsed.expiresAtMs) {
      res.status(400).json({ error: 'Waktu pengiriman 5 menit telah berakhir (EXPIRED).' });
      return;
    }

    const normalizedPostUrl = normalizeUrlServer(rawPostUrl);
    if (!normalizedPostUrl) {
      res.status(400).json({ error: 'Format URL postingan tidak valid.' });
      return;
    }
    try {
      const postHost = new URL(normalizedPostUrl).hostname;
      if (!postHost.includes('.')) {
        res.status(400).json({ error: 'Hostname URL postingan tidak valid.' });
        return;
      }
      if (whitelistNormalizedUrl) {
        const wlHost = new URL(whitelistNormalizedUrl).hostname;
        if (wlHost !== postHost) {
          res.status(400).json({
            error: `R-01: Domain postingan (${postHost}) tidak sesuai dengan akun whitelist (${wlHost}).`,
          });
          return;
        }
      }
    } catch {
      res.status(400).json({ error: 'Format URL tidak valid.' });
      return;
    }

    if (existingUrls.includes(normalizedPostUrl)) {
      res.status(409).json({ error: 'R-04: URL sudah pernah dikirim pada sistem.' });
      return;
    }

    const maxCapacity = Math.ceil(targetValidQty * (1 + Math.max(0, bufferPercent) / 100));
    if (Number.isFinite(receivedCount) && receivedCount >= maxCapacity) {
      res.status(409).json({
        error: 'Kuota penerimaan kampanye sudah penuh (REJECTED_CAPACITY).',
      });
      return;
    }

    consumedTimerIds.add(parsed.id);
    const active = activeTimersByMember.get(expectedKey);
    if (active && active.id === parsed.id) {
      active.consumed = true;
    }

    res.json({
      ok: true,
      normalizedPostUrl,
      verifiedAtMs: nowMs,
    });
  });

  // Persistent product photo upload for authenticated cloud users
  app.post('/api/upload-photo', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (!caller.authenticated || caller.invalidToken) {
      res.status(401).json({ error: 'Masuk dengan akun Google untuk mengunggah foto ke cloud.' });
      return;
    }
    const rawBase64 = typeof req.body?.base64Data === 'string' ? req.body.base64Data : '';
    const cleaned = rawBase64.replace(/^data:image\/[a-zA-Z0-9+.-]+;base64,/, '').trim();
    if (!cleaned || cleaned.length > 1_100_000) {
      res.status(400).json({ error: 'Ukuran foto maksimal 750 KB.' });
      return;
    }
    const buf = Buffer.from(cleaned, 'base64');
    if (buf.length < 16 || buf.length > 780_000) {
      res.status(400).json({ error: 'Berkas gambar tidak valid atau terlalu besar.' });
      return;
    }

    let ext: 'jpg' | 'png' | 'webp' | null = null;
    if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
      ext = 'jpg';
    } else if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
      ext = 'png';
    } else if (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    ) {
      ext = 'webp';
    }
    if (!ext) {
      res.status(400).json({ error: 'Format gambar harus JPEG, PNG, atau WebP.' });
      return;
    }

    const fileName = `${crypto.randomUUID()}.${ext}`;
    const targetPath = path.resolve(UPLOADS_DIR, fileName);
    if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Lokasi unggahan tidak valid.' });
      return;
    }
    await fs.writeFile(targetPath, buf);
    res.json({ ok: true, url: `/uploads/${fileName}` });
  });

  // Server-side payout eligibility & anti-double-submit guard
  app.post('/api/payout/prepare', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (caller.invalidToken) {
      res.status(401).json({ error: 'Token sesi tidak valid.' });
      return;
    }
    const memberKey = caller.uid ? `uid:${caller.uid}` : 'preview:local';
    const isActivated = Boolean(req.body?.isActivated);
    const hasPendingPayout = Boolean(req.body?.hasPendingPayout);
    const mainBalanceUsd = Number(req.body?.mainBalanceUsd ?? 0);
    const method = String(req.body?.method ?? '');
    const destination = String(req.body?.destination ?? '').trim();

    if (!isActivated) {
      res.status(400).json({ error: 'Biaya aktivasi Member belum diverifikasi.' });
      return;
    }
    if (hasPendingPayout) {
      res.status(409).json({ error: 'Masih ada pengajuan penarikan yang sedang diproses.' });
      return;
    }
    if (!Number.isFinite(mainBalanceUsd) || mainBalanceUsd < 15) {
      res.status(400).json({ error: 'Saldo utama belum mencapai minimum USD 15,00.' });
      return;
    }
    if (!['BANK_IDR', 'EWALLET_IDR', 'PAYPAL_USD'].includes(method)) {
      res.status(400).json({ error: 'Metode penarikan tidak valid.' });
      return;
    }
    if (destination.length < 5 || destination.length > 200) {
      res.status(400).json({ error: 'Tujuan penarikan minimal 5 karakter.' });
      return;
    }

    const nowMs = Date.now();
    const lastMs = recentPayoutPrepByMember.get(memberKey) ?? 0;
    if (nowMs - lastMs < 5000) {
      res.status(429).json({ error: 'Tunggu beberapa detik sebelum mengirim pengajuan ulang.' });
      return;
    }
    recentPayoutPrepByMember.set(memberKey, nowMs);

    res.json({
      ok: true,
      amountUsd: Math.round(mainBalanceUsd * 10000) / 10000,
      verifiedAtMs: nowMs,
    });
  });

  // SSRF-safe public URL reachability check for Admin audit
  app.post('/api/check-url', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (!caller.authenticated || caller.invalidToken) {
      res.status(401).json({ error: 'Masuk dengan akun Google untuk memeriksa tautan.' });
      return;
    }
    const normalized = normalizeUrlServer(String(req.body?.url ?? ''));
    if (!normalized) {
      res.status(400).json({ reachable: false, statusCode: null, note: 'Format URL tidak valid.' });
      return;
    }

    let parsed: URL;
    try {
      parsed = new URL(normalized);
    } catch {
      res.status(400).json({ reachable: false, statusCode: null, note: 'URL tidak dapat diparsing.' });
      return;
    }

    const host = parsed.hostname.toLowerCase();
    if (
      !host.includes('.') ||
      host === 'localhost' ||
      host.endsWith('.local') ||
      host.endsWith('.internal') ||
      parsed.username ||
      parsed.password ||
      (parsed.port && parsed.port !== '443' && parsed.port !== '80')
    ) {
      res.status(400).json({ reachable: false, statusCode: null, note: 'Hostname tidak diizinkan.' });
      return;
    }

    try {
      const records = await dns.lookup(host, { all: true });
      if (!records.length || records.some((r) => isPrivateOrBlockedIp(r.address))) {
        res.status(400).json({ reachable: false, statusCode: null, note: 'Alamat jaringan tidak diizinkan.' });
        return;
      }
    } catch {
      res.json({ reachable: false, statusCode: null, note: 'Domain tidak ditemukan di DNS (indikasi R-03).' });
      return;
    }

    try {
      let resp = await fetch(parsed.toString(), {
        method: 'HEAD',
        redirect: 'manual',
        signal: AbortSignal.timeout(4500),
      });
      if (resp.status === 405 || resp.status === 403) {
        resp = await fetch(parsed.toString(), {
          method: 'GET',
          redirect: 'manual',
          signal: AbortSignal.timeout(4500),
        });
      }
      const ok = resp.status >= 200 && resp.status < 400;
      res.json({
        reachable: ok,
        statusCode: resp.status,
        note: ok
          ? `Server merespons HTTP ${resp.status} (tautan aktif).`
          : `Server merespons HTTP ${resp.status} (periksa manual / indikasi R-03).`,
      });
    } catch {
      res.json({
        reachable: false,
        statusCode: null,
        note: 'Gagal menjangkau URL (timeout atau diblokir platform, cek manual).',
      });
    }
  });

  // Stage 3: Gemini AI Endpoints (Authenticated Firebase users only)
  app.post('/api/ai/caption', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (!caller.authenticated || caller.invalidToken) {
      res.status(401).json({ error: 'Masuk dengan akun Google untuk menggunakan asisten AI.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' });
      return;
    }

    const productName = String(req.body?.productName ?? '').slice(0, 160);
    const shortDescription = String(req.body?.shortDescription ?? '').slice(0, 1000);
    const captionPrompt = String(req.body?.captionPrompt ?? '').slice(0, 1000);
    const destinationUrl = String(req.body?.destinationUrl ?? '').slice(0, 500);
    const platformName = String(req.body?.platformName ?? 'Instagram').slice(0, 40);
    const sellingPoints: string[] = Array.isArray(req.body?.sellingPoints)
      ? req.body.sellingPoints.map((s: unknown) => String(s).slice(0, 200)).slice(0, 10)
      : [];

    if (!productName) {
      res.status(400).json({ error: 'Data produk kampanye wajib diisi.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Kamu adalah asisten penulisan konten media sosial berbahasa Indonesia yang natural, jujur, tidak spam, dan mematuhi brief kampanye.',
        input: [
          `Buat 2 variasi caption siap pakai untuk platform ${platformName}.`,
          `Produk: ${productName}`,
          `Deskripsi: ${shortDescription}`,
          `Keunggulan: ${sellingPoints.join('; ')}`,
          `Instruksi brief: ${captionPrompt}`,
          `Tautan wajib: ${destinationUrl}`,
          'Hindari klaim medis berlebihan atau kata-kata spam. Kembalikan 2 variasi singkat.',
        ].join('\n'),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              variations: {
                type: 'array',
                items: { type: 'string' },
                description: 'Dua variasi caption natural berbahasa Indonesia.',
              },
            },
            required: ['variations'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{"variations":[]}');
      res.json({ variations: Array.isArray(parsed.variations) ? parsed.variations.slice(0, 2) : [] });
    } catch (err) {
      console.error('Gemini /api/ai/caption error:', err);
      res.status(502).json({ error: 'Gagal menghasilkan draft caption dari Gemini AI.' });
    }
  });

  app.post('/api/ai/brief', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (!caller.authenticated || caller.invalidToken) {
      res.status(401).json({ error: 'Masuk dengan akun Google untuk menggunakan asisten AI.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' });
      return;
    }

    const productName = String(req.body?.productName ?? '').slice(0, 160);
    const category = String(req.body?.category ?? '').slice(0, 80);
    const shortDescription = String(req.body?.shortDescription ?? '').slice(0, 1000);

    if (productName.trim().length < 3 || shortDescription.trim().length < 5) {
      res.status(400).json({ error: 'Isi nama produk dan deskripsi singkat terlebih dahulu.' });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Kamu membantu UMKM menyusun materi kampanye distribusi konten digital yang rapi, jujur, dan jelas dalam bahasa Indonesia.',
        input: `Buatkan materi brief untuk produk "${productName}" (kategori: ${category}). Deskripsi: ${shortDescription}`,
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              sellingPoints: {
                type: 'array',
                items: { type: 'string' },
                description: 'Tepat 3 poin keunggulan produk yang faktual.',
              },
              captionPrompt: {
                type: 'string',
                description: 'Instruksi penulisan caption 2-3 kalimat untuk Member.',
              },
              imagePrompt: {
                type: 'string',
                description: 'Deskripsi komposisi foto produk editorial yang bersih.',
              },
              distributionInstructions: {
                type: 'string',
                description: 'Aturan distribusi singkat bagi Member.',
              },
            },
            required: ['sellingPoints', 'captionPrompt', 'imagePrompt', 'distributionInstructions'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json({
        sellingPoints: Array.isArray(parsed.sellingPoints) ? parsed.sellingPoints.slice(0, 5) : [],
        captionPrompt: String(parsed.captionPrompt ?? ''),
        imagePrompt: String(parsed.imagePrompt ?? ''),
        distributionInstructions: String(parsed.distributionInstructions ?? ''),
      });
    } catch (err) {
      console.error('Gemini /api/ai/brief error:', err);
      res.status(502).json({ error: 'Gagal menyusun materi brief dari Gemini AI.' });
    }
  });

  app.post('/api/ai/precheck', async (req: Request, res: Response) => {
    const caller = await resolveCaller(req);
    if (!caller.authenticated || caller.invalidToken) {
      res.status(401).json({ error: 'Masuk dengan akun Google untuk menggunakan pra-audit AI.' });
      return;
    }
    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({ error: 'GEMINI_API_KEY belum dikonfigurasi pada server.' });
      return;
    }

    const productName = String(req.body?.productName ?? '').slice(0, 160);
    const platformName = String(req.body?.platformName ?? '').slice(0, 40);
    const accountHandle = String(req.body?.accountHandle ?? '').slice(0, 100);
    const normalizedPostUrl = String(req.body?.normalizedPostUrl ?? '').slice(0, 600);
    const distributionInstructions = String(req.body?.distributionInstructions ?? '').slice(0, 1000);

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Kamu adalah asisten pra-audit teknis & kepatuhan untuk EdarKit. Berikan evaluasi ringkas dalam bahasa Indonesia berdasarkan metadata kiriman.',
        input: [
          `Produk: ${productName}`,
          `Platform: ${platformName}`,
          `Handle terdaftar: ${accountHandle}`,
          `URL kiriman: ${normalizedPostUrl}`,
          `Instruksi brief: ${distributionInstructions}`,
          'Periksa apakah format URL postingan cocok dengan platform dan tidak mengandung pola spam URL. Sarankan status tahap 1 (PASS/FAIL), catatan singkat, dan hal yang perlu dicek manual oleh auditor pada postingan publik.',
        ].join('\n'),
        store: false,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              stage1Suggestion: { type: 'string', enum: ['PASS', 'FAIL'] },
              summary: { type: 'string' },
              manualChecklist: {
                type: 'array',
                items: { type: 'string' },
              },
            },
            required: ['stage1Suggestion', 'summary', 'manualChecklist'],
          },
        },
      });
      const parsed = JSON.parse(interaction.output_text?.trim() || '{}');
      res.json(parsed);
    } catch (err) {
      console.error('Gemini /api/ai/precheck error:', err);
      res.status(502).json({ error: 'Gagal menjalankan pra-audit AI.' });
    }
  });

  if (process.env.NODE_ENV === 'production') {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, HOST, () => {
    console.log(`EdarKit server running on http://${HOST}:${PORT}`);
  });
}

void createApp();
