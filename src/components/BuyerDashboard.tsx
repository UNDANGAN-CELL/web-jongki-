import { useState, type FormEvent } from 'react';
import {
  Home,
  PlusCircle,
  FileCheck2,
  ExternalLink,
  Copy,
  Check,
  Search,
  Sparkles,
  Download,
} from 'lucide-react';
import type {
  AuthSession,
  CampaignOrder,
  MarketRegion,
  PaymentRecord,
  SubmissionRecord,
  UserRole,
} from '../types/platform';
import { DashboardShell, type NavItem } from './DashboardShell';
import { SafeImage } from './SafeImage';
import { PHOTO_KOPI } from '../data/mockData';
import { apiGenerateBuyerBrief, apiUploadProductPhoto } from '../lib/apiClient';
import {
  BUYER_PACKAGES,
  formatIdr,
  formatUsd,
  isValidHttpUrl,
  normalizeUrl,
} from '../utils/rules';

interface BuyerDashboardProps {
  session: AuthSession;
  orders: CampaignOrder[];
  submissions: SubmissionRecord[];
  payments: PaymentRecord[];
  onCreateOrder: (order: CampaignOrder, paymentNote?: string) => void;
  onUpdatePaymentNote: (paymentId: string, paymentNote: string) => Promise<void> | void;
  onSwitchRole: (role: UserRole) => void;
  onBackHome: () => void;
  onLogout: () => void;
}

async function compressImageToBase64(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error('Format gambar tidak valid.'));
    el.src = dataUrl;
  });
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(img.width * scale));
  canvas.height = Math.max(1, Math.round(img.height * scale));
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.82);
}

export function BuyerDashboard({
  session,
  orders,
  submissions,
  payments,
  onCreateOrder,
  onUpdatePaymentNote,
  onSwitchRole,
  onBackHome,
  onLogout,
}: BuyerDashboardProps) {
  const [activeTab, setActiveTab] = useState('progres');
  const [selectedOrderId, setSelectedOrderId] = useState<string>(orders[0]?.id ?? '');
  const [reportQuery, setReportQuery] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  const [marketRegion, setMarketRegion] = useState<MarketRegion>('ID');
  const [selectedPkgId, setSelectedPkgId] = useState<'STARTER' | 'POPULAR' | 'SCALE'>('POPULAR');
  const [productName, setProductName] = useState('');
  const [category, setCategory] = useState('Makanan & Minuman');
  const [destinationUrl, setDestinationUrl] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [sellingPoints, setSellingPoints] = useState('');
  const [captionPrompt, setCaptionPrompt] = useState('');
  const [imagePrompt, setImagePrompt] = useState('');
  const [instructions, setInstructions] = useState('');
  const [photoUrlInput, setPhotoUrlInput] = useState('');
  const [initialPaymentNote, setInitialPaymentNote] = useState('');
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');
  const [uploadedPreviews, setUploadedPreviews] = useState<string[]>([]);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [aiBriefLoading, setAiBriefLoading] = useState(false);
  const [aiBriefError, setAiBriefError] = useState('');

  const [transferNoteInput, setTransferNoteInput] = useState('');
  const [transferSavedMsg, setTransferSavedMsg] = useState('');

  const selectedPkg = BUYER_PACKAGES.find((p) => p.id === selectedPkgId) ?? BUYER_PACKAGES[1];
  const activeOrder = orders.find((o) => o.id === selectedOrderId) ?? orders[0] ?? null;
  const activeOrderPayment = activeOrder
    ? payments.find((p) => p.purpose === 'ORDER_PAYMENT' && p.orderId === activeOrder.id) ?? null
    : null;
  const approvedLinks = submissions.filter(
    (s) =>
      s.status === 'APPROVED' &&
      (!activeOrder || s.orderId === activeOrder.id) &&
      (reportQuery.trim() === '' ||
        s.normalizedPostUrl.toLowerCase().includes(reportQuery.toLowerCase()) ||
        s.platformName.toLowerCase().includes(reportQuery.toLowerCase()))
  );

  const handleFileChange = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setFormError('');
    const picked = Array.from(files).slice(0, 3);
    if (session.isDemoMode) {
      setUploadedPreviews((prev) => [...prev, ...picked.map((f) => URL.createObjectURL(f))].slice(0, 3));
      return;
    }

    setUploadingPhotos(true);
    try {
      const nextUrls: string[] = [];
      for (const file of picked) {
        const compressed = await compressImageToBase64(file);
        const uploaded = await apiUploadProductPhoto(compressed);
        if (!uploaded.ok || !uploaded.url) {
          setFormError(uploaded.error ?? 'Gagal mengunggah salah satu foto produk.');
          break;
        }
        nextUrls.push(uploaded.url);
      }
      if (nextUrls.length > 0) {
        setUploadedPreviews((prev) => [...prev, ...nextUrls].slice(0, 3));
      }
    } catch {
      setFormError('Gagal memproses berkas gambar.');
    } finally {
      setUploadingPhotos(false);
    }
  };

  const handleCreateSubmit = (e: FormEvent) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (productName.trim().length < 3) {
      setFormError('Nama produk wajib diisi.');
      return;
    }
    if (!isValidHttpUrl(destinationUrl)) {
      setFormError('URL tujuan tidak valid.');
      return;
    }
    if (shortDesc.trim().length < 10 || captionPrompt.trim().length < 8 || imagePrompt.trim().length < 8) {
      setFormError('Lengkapi deskripsi, caption prompt, dan image prompt.');
      return;
    }

    const newOrder: CampaignOrder = {
      id: `ORD-${Date.now()}`,
      orderCode: `EDK-2026-00${orders.length + 1}`,
      buyerName: session.name,
      productName: productName.trim(),
      category,
      marketRegion,
      currency: marketRegion === 'ID' ? 'IDR' : 'USD',
      priceAmount: marketRegion === 'ID' ? selectedPkg.priceIdr : selectedPkg.priceUsd,
      targetValidQty: selectedPkg.targetValidQty,
      receivedCount: 0,
      pendingAuditCount: 0,
      inRevisionCount: 0,
      approvedCount: 0,
      rejectedCount: 0,
      status: 'PENDING_PAYMENT',
      destinationUrl: destinationUrl.trim(),
      shortDescription: shortDesc.trim(),
      sellingPoints: sellingPoints.split('\n').map((s) => s.trim()).filter(Boolean),
      captionPrompt: captionPrompt.trim(),
      imagePrompt: imagePrompt.trim(),
      distributionInstructions: instructions.trim() || 'Gunakan akun whitelist publik.',
      photos:
        uploadedPreviews.length > 0
          ? uploadedPreviews.map((url, idx) => ({ id: `UP-${idx}`, url, label: `Foto ${idx + 1}` }))
          : [{ id: `PH-${Date.now()}`, url: PHOTO_KOPI, label: 'Pratinjau Produk' }],
      policyVersionCode: 'v1.1',
      createdAt: new Date().toLocaleDateString('id-ID', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }),
    };

    onCreateOrder(newOrder, initialPaymentNote.trim() || undefined);
    setSelectedOrderId(newOrder.id);
    setProductName('');
    setDestinationUrl('');
    setShortDesc('');
    setSellingPoints('');
    setCaptionPrompt('');
    setImagePrompt('');
    setInstructions('');
    setPhotoUrlInput('');
    setInitialPaymentNote('');
    setUploadedPreviews([]);
    setFormSuccess(`Pesanan ${newOrder.orderCode} dibuat. Lakukan transfer sesuai instruksi lalu tunggu verifikasi Admin.`);
  };

  const handleCopyLinks = async () => {
    try {
      await navigator.clipboard.writeText(approvedLinks.map((s) => s.normalizedPostUrl).join('\n'));
    } catch {
      // Ignore clipboard restriction
    }
    setCopiedReport(true);
    window.setTimeout(() => setCopiedReport(false), 1600);
  };

  const handleExportCsv = () => {
    const header = 'Kode Kiriman,Kode Pesanan,Platform,Handle,URL Postingan,Tanggal';
    const sanitizeCell = (raw: unknown) => {
      const str = String(raw ?? '');
      const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const rows = approvedLinks.map((s) =>
      [s.submissionCode, s.orderCode, s.platformName, s.accountHandle, s.normalizedPostUrl, s.submittedAt]
        .map(sanitizeCell)
        .join(',')
    );
    const csv = [header, ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `edarkit-laporan-${activeOrder?.orderCode ?? 'valid'}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleGenerateBrief = async () => {
    setAiBriefError('');
    if (productName.trim().length < 3 || shortDesc.trim().length < 5) {
      setAiBriefError('Isi nama produk dan deskripsi singkat terlebih dahulu.');
      return;
    }
    setAiBriefLoading(true);
    try {
      const res = await apiGenerateBuyerBrief({
        productName: productName.trim(),
        category: category.trim(),
        shortDescription: shortDesc.trim(),
      });
      if (res.error) {
        setAiBriefError(res.error);
        return;
      }
      if (res.sellingPoints?.length) setSellingPoints(res.sellingPoints.join('\n'));
      if (res.captionPrompt) setCaptionPrompt(res.captionPrompt);
      if (res.imagePrompt) setImagePrompt(res.imagePrompt);
      if (res.distributionInstructions) setInstructions(res.distributionInstructions);
    } catch {
      setAiBriefError('Gagal menghubungi asisten brief AI.');
    } finally {
      setAiBriefLoading(false);
    }
  };

  const navItems: NavItem[] = [
    { id: 'progres', label: 'Progres', icon: <Home className="h-4 w-4" /> },
    { id: 'buat', label: 'Buat Pesanan', shortLabel: 'Pesan', icon: <PlusCircle className="h-4 w-4" /> },
    { id: 'laporan', label: 'Laporan Valid', shortLabel: 'Laporan', icon: <FileCheck2 className="h-4 w-4" /> },
  ];

  const titles: Record<string, string> = {
    progres: 'Progres Kampanye',
    buat: 'Buat Pesanan',
    laporan: 'Laporan Valid',
  };

  return (
    <DashboardShell
      session={session}
      roleTitle="Buyer"
      sectionTitle={titles[activeTab] ?? 'Buyer'}
      navItems={navItems}
      activeTab={activeTab}
      onTabChange={setActiveTab}
      onSwitchRole={onSwitchRole}
      onBackHome={onBackHome}
      onLogout={onLogout}
      topAction={
        <button
          type="button"
          onClick={() => setActiveTab('buat')}
          className="px-4 py-1.5 text-xs font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full whitespace-nowrap"
        >
          Pesan Paket
        </button>
      }
    >
      {activeTab === 'progres' && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <select
              aria-label="Pilih kampanye"
              value={activeOrder?.id ?? ''}
              onChange={(e) => setSelectedOrderId(e.target.value)}
              className="w-full sm:max-w-[460px] truncate text-sm font-semibold text-[#0D1B36] bg-white border border-[#DCE3EE] rounded-2xl px-4 py-2.5"
            >
              {orders.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.orderCode} — {o.productName}
                </option>
              ))}
            </select>
            {activeOrder && (
              <p className="text-xs text-[#64748B] font-mono tabular-nums">
                <span
                  className={
                    activeOrder.status === 'ACTIVE' || activeOrder.status === 'COMPLETED'
                      ? 'text-[#15803D] font-semibold'
                      : 'text-[#B45309] font-semibold'
                  }
                >
                  {activeOrder.status === 'ACTIVE'
                    ? 'Aktif'
                    : activeOrder.status === 'COMPLETED'
                    ? 'Selesai'
                    : 'Menunggu Bayar'}
                </span>{' '}
                · {activeOrder.currency === 'IDR' ? formatIdr(activeOrder.priceAmount) : formatUsd(activeOrder.priceAmount)}
              </p>
            )}
          </div>

          {activeOrder && (
            <>
              <div className="bg-white border border-[#EAEFF6] rounded-3xl p-6 sm:p-8">
                <div className="flex items-end justify-between gap-4">
                  <div>
                    <p className="text-xs text-[#64748B]">Distribusi Valid (APPROVED)</p>
                    <p className="mt-1 font-mono text-4xl font-bold text-[#0D1B36] tabular-nums">
                      {activeOrder.approvedCount}
                      <span className="text-xl text-[#94A3B8] font-medium">
                        /{activeOrder.targetValidQty}
                      </span>
                    </p>
                  </div>
                  <p className="text-xs font-mono text-[#64748B] tabular-nums">
                    Sisa {Math.max(0, activeOrder.targetValidQty - activeOrder.approvedCount)}
                  </p>
                </div>
                <div className="mt-5 h-2.5 bg-[#EEF3FB] rounded-full overflow-hidden">
                  <div
                    className="h-full bg-[#1253E0] origin-left rounded-full"
                    style={{
                      transform: `scaleX(${Math.max(
                        0.02,
                        Math.min(1, activeOrder.approvedCount / activeOrder.targetValidQty)
                      )})`,
                    }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-5">
                {[
                  { label: 'Diterima', value: activeOrder.receivedCount },
                  { label: 'Menunggu Audit', value: activeOrder.pendingAuditCount },
                  { label: 'Revisi', value: activeOrder.inRevisionCount },
                  { label: 'Ditolak', value: activeOrder.rejectedCount },
                ].map((s) => (
                  <div key={s.label} className="bg-white border border-[#EAEFF6] rounded-2xl p-4 sm:p-5">
                    <p className="text-xs text-[#64748B]">{s.label}</p>
                    <p className="mt-1 font-mono text-2xl font-bold text-[#0D1B36] tabular-nums">
                      {s.value}
                    </p>
                  </div>
                ))}
              </div>

              <div className="bg-white border border-[#EAEFF6] rounded-2xl p-5 flex items-center gap-4">
                <div className="w-20 h-16 rounded-xl overflow-hidden bg-[#EEF3FB] shrink-0">
                  <SafeImage
                    src={activeOrder.photos[0]?.url ?? ''}
                    alt={activeOrder.productName}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-[#0D1B36] truncate">{activeOrder.productName}</p>
                  <p className="text-xs font-mono text-[#1253E0] truncate">{activeOrder.destinationUrl}</p>
                </div>
              </div>

              {activeOrder.status === 'PENDING_PAYMENT' && (
                <div className="bg-[#FFFBEB] border border-[#FDE68A] rounded-2xl p-5 space-y-3 text-xs">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-bold text-[#92400E]">Instruksi Pembayaran Paket</p>
                    <span className="font-mono font-bold text-[#92400E]">
                      {activeOrder.currency === 'IDR'
                        ? formatIdr(activeOrder.priceAmount)
                        : formatUsd(activeOrder.priceAmount)}
                    </span>
                  </div>
                  <p className="text-[#78350F] leading-relaxed">
                    {activeOrder.currency === 'IDR'
                      ? 'Transfer ke BCA 8810-4421-90 (a.n. EdarKit Operasional) atau QRIS resmi EdarKit, lalu catat nama pengirim / nomor referensi transfer agar Admin dapat memverifikasi.'
                      : 'Transfer ke PayPal payments@edarkit.id sesuai nominal paket, lalu cantumkan email/ID transaksi PayPal Anda di bawah.'}
                  </p>
                  {activeOrderPayment?.paymentNote && (
                    <p className="font-mono text-[#0D1B36] bg-white/80 px-3 py-2 rounded-xl border border-[#FDE68A]">
                      Referensi tercatat: {activeOrderPayment.paymentNote}
                    </p>
                  )}
                  {activeOrderPayment && activeOrderPayment.status === 'PENDING' && (
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        aria-label="Referensi atau nama pengirim transfer"
                        value={transferNoteInput}
                        onChange={(e) => setTransferNoteInput(e.target.value)}
                        placeholder="Contoh: Transfer BCA a.n. Budi - Ref 918273"
                        className="flex-1 px-3 py-2 bg-white border border-[#FCD34D] rounded-xl text-xs"
                      />
                      <button
                        type="button"
                        onClick={async () => {
                          if (transferNoteInput.trim().length < 4) return;
                          await onUpdatePaymentNote(activeOrderPayment.id, transferNoteInput.trim());
                          setTransferNoteInput('');
                          setTransferSavedMsg('Referensi transfer dikirim ke Admin.');
                        }}
                        className="px-4 py-2 font-semibold text-white bg-[#0D1B36] hover:bg-[#1E293B] rounded-xl whitespace-nowrap"
                      >
                        Kirim Bukti Referensi
                      </button>
                    </div>
                  )}
                  {transferSavedMsg && <p className="font-semibold text-[#15803D]">{transferSavedMsg}</p>}
                </div>
              )}
            </>
          )}
        </div>
      )}

      {activeTab === 'buat' && (
        <form
          onSubmit={handleCreateSubmit}
          className="bg-white border border-[#EAEFF6] rounded-3xl p-6 sm:p-8 space-y-4 max-w-2xl"
          noValidate
        >
          <div className="flex items-center justify-between pb-3 border-b border-[#F1F5F9]">
            <h2 className="text-base font-bold text-[#0D1B36]">
              Paket {selectedPkg.targetValidQty} Distribusi Valid
            </h2>
            <span className="font-mono text-sm font-bold text-[#1253E0] tabular-nums">
              {marketRegion === 'ID' ? formatIdr(selectedPkg.priceIdr) : formatUsd(selectedPkg.priceUsd)}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {BUYER_PACKAGES.map((pkg) => (
              <button
                key={pkg.id}
                type="button"
                onClick={() => setSelectedPkgId(pkg.id)}
                className={`p-3 rounded-xl border text-left transition-colors ${
                  selectedPkgId === pkg.id
                    ? 'border-[#1253E0] bg-[#EEF4FF]'
                    : 'border-[#DCE3EE] bg-white hover:bg-[#F8FAFD]'
                }`}
              >
                <p className="text-xs font-bold text-[#0D1B36]">{pkg.targetValidQty} Valid</p>
                <p className="mt-0.5 text-[11px] font-mono text-[#64748B]">
                  {marketRegion === 'ID' ? formatIdr(pkg.priceIdr) : formatUsd(pkg.priceUsd)}
                </p>
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <select
              aria-label="Wilayah pasar"
              value={marketRegion}
              onChange={(e) => setMarketRegion(e.target.value as MarketRegion)}
              className="px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl bg-white"
            >
              <option value="ID">Indonesia — {formatIdr(selectedPkg.priceIdr)}</option>
              <option value="INTL">Internasional — {formatUsd(selectedPkg.priceUsd)}</option>
            </select>
            <input
              aria-label="Kategori"
              type="text"
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              placeholder="Kategori"
              className="px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              aria-label="Nama produk"
              type="text"
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
              placeholder="Nama produk / bisnis"
              className="px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
            />
            <input
              aria-label="URL tujuan"
              type="url"
              value={destinationUrl}
              onChange={(e) => setDestinationUrl(e.target.value)}
              placeholder="https://tokoanda.id/produk"
              className="px-3.5 py-2.5 text-sm font-mono border border-[#DCE3EE] rounded-xl"
            />
          </div>

          <div className="space-y-2">
            <label htmlFor="b-photos" className="block text-xs text-[#64748B]">
              Foto Produk (1–3 · unggah berkas atau tempel URL gambar HTTPS)
            </label>
            <input
              id="b-photos"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              multiple
              disabled={uploadingPhotos}
              onChange={(e) => {
                void handleFileChange(e.target.files);
              }}
              className="w-full text-xs text-[#475569] file:mr-3 file:py-2 file:px-3.5 file:rounded-xl file:border file:border-[#DCE3EE] file:bg-[#F8FAFD] file:text-xs file:font-medium"
            />
            <div className="flex gap-2">
              <input
                type="url"
                aria-label="URL gambar produk eksternal"
                value={photoUrlInput}
                onChange={(e) => setPhotoUrlInput(e.target.value)}
                placeholder="Atau tempel URL foto https://..."
                className="flex-1 px-3 py-2 text-xs font-mono border border-[#DCE3EE] rounded-xl"
              />
              <button
                type="button"
                onClick={() => {
                  if (!isValidHttpUrl(photoUrlInput)) return;
                  const clean = photoUrlInput.trim();
                  setUploadedPreviews((prev) => [...prev, clean].slice(0, 3));
                  setPhotoUrlInput('');
                }}
                className="px-3.5 py-2 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl whitespace-nowrap"
              >
                Tambah URL
              </button>
            </div>
            {uploadingPhotos && (
              <p className="text-xs text-[#1253E0]">Mengunggah foto ke penyimpanan server...</p>
            )}
            {uploadedPreviews.length > 0 && (
              <div className="mt-2 grid grid-cols-3 gap-2">
                {uploadedPreviews.map((u, i) => (
                  <div key={`${u}-${i}`} className="relative">
                    <SafeImage
                      src={u}
                      alt={`Foto ${i + 1}`}
                      className="aspect-[4/3] w-full object-cover rounded-xl"
                    />
                    <button
                      type="button"
                      onClick={() => setUploadedPreviews((prev) => prev.filter((_, idx) => idx !== i))}
                      className="mt-1 text-[11px] font-medium text-[#B91C1C] hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <textarea
            aria-label="Deskripsi singkat"
            rows={2}
            value={shortDesc}
            onChange={(e) => setShortDesc(e.target.value)}
            placeholder="Deskripsi singkat produk"
            className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
          />

          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                void handleGenerateBrief();
              }}
              disabled={aiBriefLoading}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#1253E0] bg-[#EEF4FF] hover:bg-[#E0ECFF] disabled:opacity-60 rounded-xl transition-colors"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {aiBriefLoading ? 'Menyusun Brief AI...' : 'Susun Brief & Prompt AI'}
            </button>
            {aiBriefError && <p className="text-xs text-[#B91C1C]">{aiBriefError}</p>}
          </div>
          <textarea
            aria-label="Selling points"
            rows={2}
            value={sellingPoints}
            onChange={(e) => setSellingPoints(e.target.value)}
            placeholder="Selling points (1 per baris)"
            className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
          />
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <textarea
              aria-label="Caption prompt"
              rows={2}
              value={captionPrompt}
              onChange={(e) => setCaptionPrompt(e.target.value)}
              placeholder="Caption prompt"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
            />
            <textarea
              aria-label="Image prompt"
              rows={2}
              value={imagePrompt}
              onChange={(e) => setImagePrompt(e.target.value)}
              placeholder="Image prompt"
              className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
            />
          </div>
          <input
            aria-label="Instruksi tambahan"
            type="text"
            value={instructions}
            onChange={(e) => setInstructions(e.target.value)}
            placeholder="Instruksi distribusi (opsional)"
            className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
          />

          <input
            aria-label="Catatan transfer awal"
            type="text"
            value={initialPaymentNote}
            onChange={(e) => setInitialPaymentNote(e.target.value)}
            placeholder="Nama pengirim / referensi transfer (opsional, bisa diisi setelah buat pesanan)"
            className="w-full px-3.5 py-2.5 text-sm border border-[#DCE3EE] rounded-xl"
          />

          {formError && <p className="text-xs font-medium text-[#B91C1C]">{formError}</p>}
          {formSuccess && <p className="text-xs font-medium text-[#15803D]">{formSuccess}</p>}

          <button
            type="submit"
            disabled={uploadingPhotos}
            className="w-full sm:w-auto px-6 py-2.5 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] disabled:opacity-60 rounded-full"
          >
            Simpan Pesanan
          </button>
        </form>
      )}

      {activeTab === 'laporan' && (
        <div className="bg-white border border-[#EAEFF6] rounded-2xl overflow-hidden">
          <div className="p-4 border-b border-[#F1F5F9] flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="h-4 w-4 text-[#94A3B8] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                aria-label="Cari tautan"
                value={reportQuery}
                onChange={(e) => setReportQuery(e.target.value)}
                placeholder="Cari URL atau platform..."
                className="w-full pl-9 pr-3 py-2 text-sm border border-[#DCE3EE] rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={handleCopyLinks}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#0D1B36] bg-[#F4F7FC] hover:bg-[#E7EEF9] rounded-xl whitespace-nowrap shrink-0"
            >
              {copiedReport ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedReport ? 'Tersalin' : 'Salin'}
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={approvedLinks.length === 0}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#1253E0] bg-[#EEF4FF] hover:bg-[#E0ECFF] disabled:opacity-50 rounded-xl whitespace-nowrap shrink-0"
            >
              <Download className="h-3.5 w-3.5" />
              CSV
            </button>
          </div>
          <div className="divide-y divide-[#F1F5F9]">
            {approvedLinks.length === 0 && (
              <p className="px-5 py-10 text-center text-xs text-[#64748B]">Belum ada tautan valid.</p>
            )}
            {approvedLinks.map((s) => (
              <div key={s.id} className="px-5 py-3.5 flex items-center justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-xs text-[#64748B] font-mono">
                    {s.submissionCode} · {s.platformName}
                  </p>
                  <a
                    href={isValidHttpUrl(s.normalizedPostUrl) ? normalizeUrl(s.normalizedPostUrl) : '#'}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-mono text-[#1253E0] hover:underline truncate max-w-full"
                  >
                    {s.normalizedPostUrl}
                    <ExternalLink className="h-3 w-3 shrink-0" />
                  </a>
                </div>
                <span className="text-xs font-semibold text-[#15803D] shrink-0">Valid</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </DashboardShell>
  );
}
