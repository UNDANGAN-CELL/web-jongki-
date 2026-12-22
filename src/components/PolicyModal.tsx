import { X } from 'lucide-react';
import type { PolicyVersion } from '../types/platform';

interface PolicyModalProps {
  policy: PolicyVersion | null;
  onClose: () => void;
}

export function PolicyModal({ policy, onClose }: PolicyModalProps) {
  if (!policy) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="policy-modal-title"
    >
      <div className="w-full max-w-2xl max-h-[85vh] flex flex-col bg-white border border-[#E2E8F0] rounded-xl shadow-xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#E2E8F0]">
          <div>
            <p className="text-xs font-mono text-[#64748B] tabular-nums">
              Versi {policy.versionCode} · Berlaku {policy.effectiveDate}
            </p>
            <h2
              id="policy-modal-title"
              className="mt-1 text-lg font-semibold text-[#0F172A]"
            >
              {policy.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup dokumen kebijakan"
            className="p-2 text-[#64748B] hover:text-[#0F172A] hover:bg-[#F1F5F9] rounded-lg transition-colors"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-5">
          {policy.sections.map((section) => (
            <section key={section.heading} className="space-y-1.5">
              <h3 className="text-sm font-semibold text-[#0F172A]">{section.heading}</h3>
              <p className="text-sm leading-relaxed text-[#334155]">{section.body}</p>
            </section>
          ))}
        </div>

        <div className="flex items-center justify-end px-6 py-4 border-t border-[#E2E8F0] bg-[#F8FAFC]">
          <button
            type="button"
            onClick={onClose}
            className="px-5 py-2 text-sm font-medium text-white bg-[#0F172A] hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Tutup Dokumen
          </button>
        </div>
      </div>
    </div>
  );
}
