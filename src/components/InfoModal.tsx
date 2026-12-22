import { useState } from 'react';
import { ChevronDown, X } from 'lucide-react';

interface FaqModalProps {
  open: boolean;
  onClose: () => void;
}

const FAQ_ITEMS = [
  {
    q: 'Apakah EdarKit menggantikan iklan resmi seperti Meta/TikTok/Shopee Ads?',
    a: 'Tidak. EdarKit adalah perantara distribusi konten berbasis jaringan Member dan tidak menjanjikan penjualan, ROAS, atau jumlah pengunjung.',
  },
  {
    q: 'Bagaimana aturan kuota dan pengiriman bukti?',
    a: 'Member bebas mengakses materi tanpa reservasi slot. Kapasitas diperiksa saat bukti dikirim; jika penuh, bukti ditolak tanpa kompensasi dan postingan tidak wajib dihapus.',
  },
  {
    q: 'Bagaimana cara kerja timer 5 menit?',
    a: 'Dimulai saat menekan "Mulai Pengiriman Bukti" berbasis waktu server. Tidak bisa dijeda, di-reset, atau diperpanjang. Jika EXPIRED, boleh langsung mulai sesi baru tanpa masa tunggu.',
  },
  {
    q: 'Apa saja kode penolakan audit (R-01 s.d. R-06)?',
    a: 'R-01 luar whitelist, R-02 akun/post privat, R-03 tautan mati, R-04 URL duplikat, R-05 tidak sesuai brief, R-06 spam/pola mencurigakan. Masa revisi 3 × 24 jam.',
  },
  {
    q: 'Bagaimana saldo, aktivasi, dan penarikan Member?',
    a: 'Imbalan USD 0,03 per bukti disetujui (buku besar permanen). Min. penarikan USD 15 (500 valid) via Bank/e-Wallet (IDR) atau PayPal (USD), target 2 × 24 jam kerja. Biaya aktivasi terpisah: Rp50.000 / USD 3.',
  },
  {
    q: 'Bagian aturan mana yang masih PENDING?',
    a: 'Kurs internal USD–IDR, mekanisme buffer kuota, batas final trial (25–50), metode audit (penuh/sampling), dan metode pembayaran awal masih menunggu penetapan resmi.',
  },
];

export function FaqModal({ open, onClose }: FaqModalProps) {
  const [openIdx, setOpenIdx] = useState<number | null>(0);
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D1B36]/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="faq-modal-title"
    >
      <div className="w-full sm:max-w-xl max-h-[85vh] flex flex-col bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF2F7]">
          <h2 id="faq-modal-title" className="text-base font-bold text-[#0D1B36]">
            Pertanyaan Umum & Aturan Ringkas
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup FAQ"
            className="p-1.5 text-[#64748B] hover:text-[#0D1B36] rounded-lg"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-2 divide-y divide-[#EEF2F7]">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIdx === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIdx(isOpen ? null : idx)}
                  className="w-full py-4 flex items-center justify-between gap-4 text-left"
                >
                  <span className="text-sm font-semibold text-[#0D1B36]">{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 text-[#64748B] shrink-0 transition-transform ${
                      isOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="pb-4 text-sm leading-relaxed text-[#475569]">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-6 py-3.5 bg-[#F8FAFD] border-t border-[#EEF2F7] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors"
          >
            Mengerti
          </button>
        </div>
      </div>
    </div>
  );
}

interface InfoModalProps {
  title: string | null;
  items: string[];
  onClose: () => void;
}

export function InfoModal({ title, items, onClose }: InfoModalProps) {
  if (!title) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#0D1B36]/40 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="info-modal-title"
    >
      <div className="w-full sm:max-w-md bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#EEF2F7]">
          <h2 id="info-modal-title" className="text-base font-bold text-[#0D1B36]">
            {title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup informasi"
            className="p-1.5 text-[#64748B] hover:text-[#0D1B36] rounded-lg"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        <ul className="px-6 py-5 space-y-2.5 text-sm leading-relaxed text-[#475569] list-disc pl-10">
          {items.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <div className="px-6 py-3.5 bg-[#F8FAFD] border-t border-[#EEF2F7] flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm font-semibold text-white bg-[#1253E0] hover:bg-[#0E43B8] rounded-full transition-colors"
          >
            Tutup
          </button>
        </div>
      </div>
    </div>
  );
}
