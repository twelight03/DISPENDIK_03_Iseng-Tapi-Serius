import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';
import { formatDateTimeId } from '../utils/formatters';
import {
  ConfidenceTierBadge,
  PriorityBadge,
  SimulationBadge,
  StatusBadge,
} from './badges/StatusBadges';
import { NlpDisclosurePanel } from './nlp/NlpDisclosurePanel';

const FACTOR_LABELS = {
  urgensi: 'Urgensi (35%)',
  dampak: 'Dampak (30%)',
  frekuensi: 'Frekuensi (20%)',
  kewenangan: 'Kewenangan (15%)',
};

export function ComplaintDetailDialog({ complaint, onClose, onGoToMonitoring }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (complaint) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [complaint]);

  // Fallback light-dismiss untuk browser tanpa dukungan closedby="any" (mis. Safari)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog || 'closedBy' in HTMLDialogElement.prototype) return;

    let pressedOutside = false;
    const isOutside = (event) => {
      const rect = dialog.getBoundingClientRect();
      return (
        event.clientX < rect.left ||
        event.clientX > rect.right ||
        event.clientY < rect.top ||
        event.clientY > rect.bottom
      );
    };

    const handlePointerDown = (event) => {
      pressedOutside = isOutside(event);
    };
    const handlePointerUp = (event) => {
      if (pressedOutside && isOutside(event)) {
        dialog.close();
      }
    };

    dialog.addEventListener('pointerdown', handlePointerDown);
    dialog.addEventListener('pointerup', handlePointerUp);
    return () => {
      dialog.removeEventListener('pointerdown', handlePointerDown);
      dialog.removeEventListener('pointerup', handlePointerUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      closedby="any"
      aria-labelledby="complaint-dialog-title"
      onClose={() => {
        if (dialogRef.current) dialogRef.current.returnValue = '';
        onClose();
      }}
      className="lentera-dialog"
    >
      {complaint && (
        <div className="flex max-h-[calc(100dvh-32px)] flex-col">
          <div className="flex items-start justify-between gap-4 border-b border-[#D9E0E8] px-5 py-4">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1
                  id="complaint-dialog-title"
                  className="font-mono-code text-[16px] font-semibold text-[#111827]"
                >
                  {complaint.id}
                </h1>
                <PriorityBadge priority={complaint.priority} />
                <StatusBadge status={complaint.status} />
                <SimulationBadge label="Data simulasi" />
              </div>
              <p className="mt-1 text-[12px] text-[#4B5563]">
                Kanal {complaint.channel}
                {complaint.originalChannelId ? ` (${complaint.originalChannelId})` : ''} · Dilaporkan{' '}
                {formatDateTimeId(complaint.reportedAt)}
              </p>
            </div>
            <button
              type="button"
              autoFocus
              onClick={() => dialogRef.current?.close()}
              aria-label="Tutup detail aduan"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-[6px] border border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="space-y-5 overflow-y-auto px-5 py-4">
            {complaint.potentialDuplicateOf && (
              <div className="rounded-[6px] border border-[#FDE68A] bg-[#FEF9EC] px-3.5 py-2.5 text-[12px] text-[#92400E]">
                <strong>Indikasi laporan berkaitan:</strong> Diduga mirip dengan{' '}
                <span className="font-mono-code font-semibold">{complaint.potentialDuplicateOf}</span>.
                Sistem tidak menggabungkan otomatis, harap ditinjau operator.
              </div>
            )}

            <section aria-labelledby="dialog-raw-text-heading">
              <h2
                id="dialog-raw-text-heading"
                className="text-[12px] font-semibold text-[#4B5563]"
              >
                Teks aduan asli pelapor (disimpan utuh)
              </h2>
              <p className="mt-1.5 max-w-[70ch] rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-3.5 text-[13px] leading-relaxed text-[#111827]">
                &ldquo;{complaint.rawText}&rdquo;
              </p>
            </section>

            <section
              aria-labelledby="dialog-classification-heading"
              className="grid gap-3 rounded-[8px] border border-[#D9E0E8] bg-white p-3.5 sm:grid-cols-2"
            >
              <div>
                <h2
                  id="dialog-classification-heading"
                  className="text-[12px] font-semibold text-[#4B5563]"
                >
                  Kategori &amp; Subkategori
                </h2>
                <p className="mt-1 text-[13px] font-medium text-[#111827]">
                  {complaint.category} · {complaint.subcategory}
                </p>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <ConfidenceTierBadge
                    tier={complaint.confidenceTier}
                    score={complaint.confidenceScore}
                  />
                  <span className="text-[12px] text-[#596370]">{complaint.verificationStatus}</span>
                </div>
              </div>

              <div>
                <h2 className="text-[12px] font-semibold text-[#4B5563]">
                  Objek Aduan &amp; Satuan Pendidikan
                </h2>
                <p className="mt-1 text-[13px] font-medium text-[#111827]">
                  {complaint.schoolName || complaint.objectScope}
                </p>
                <p className="mt-0.5 text-[12px] text-[#4B5563]">
                  {complaint.npsn ? (
                    <>
                      NPSN <span className="font-mono-code text-[#111827]">{complaint.npsn}</span> ·
                      Kec. {complaint.kecamatan}
                    </>
                  ) : (
                    <>Cakupan: {complaint.objectScope} (belum terpetakan ke titik sekolah)</>
                  )}
                </p>
              </div>
            </section>

            <NlpDisclosurePanel
              nlpTrace={complaint.nlpTrace}
              schoolName={complaint.schoolName}
              npsn={complaint.npsn}
            />

            {complaint.priorityBreakdown && (
              <section
                aria-labelledby="dialog-priority-heading"
                className="rounded-[8px] border border-[#D9E0E8] bg-white p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2
                    id="dialog-priority-heading"
                    className="text-[13px] font-semibold text-[#111827]"
                  >
                    Rincian rekomendasi prioritas
                  </h2>
                  <span className="font-mono-code text-[13px] font-semibold text-[#163A5F]">
                    Skor {complaint.priorityScore.toFixed(1)}
                  </span>
                </div>
                <p className="font-mono-code mt-1 text-[11px] text-[#596370]">
                  {complaint.priorityBreakdown.formula}
                </p>
                <p className="mt-1 text-[12px] text-[#4B5563]">
                  Kewenangan: <strong className="text-[#111827]">{complaint.priorityBreakdown.authorityLabel}</strong>
                  {complaint.priorityBreakdown.crossAgency
                    ? ' (Perlu koordinasi lintas instansi)'
                    : ''}
                </p>
                <ul className="mt-3 space-y-2.5">
                  {complaint.priorityBreakdown.factors.map((factor) => (
                    <li key={factor.key} className="text-[12px]">
                      <div className="flex items-center justify-between">
                        <span className="font-medium text-[#111827]">
                          {FACTOR_LABELS[factor.key] || factor.key}
                        </span>
                        <span className="font-mono-code font-medium text-[#111827]">
                          {factor.score}/100
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EBF1F7]">
                        <div
                          className="h-full bg-[#163A5F]"
                          style={{ width: `${factor.score}%` }}
                        />
                      </div>
                      <p className="mt-0.5 text-[#596370]">{factor.reason}</p>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby="dialog-history-heading">
              <h2
                id="dialog-history-heading"
                className="text-[13px] font-semibold text-[#111827]"
              >
                Riwayat penanganan
              </h2>
              <ol className="mt-2 space-y-2 border-l border-[#D9E0E8] pl-3.5">
                {complaint.history.map((entry, idx) => (
                  <li key={`${entry.time}-${idx}`} className="text-[12px]">
                    <p className="font-medium text-[#111827]">{entry.action}</p>
                    <p className="text-[#596370]">
                      {entry.actor} · {formatDateTimeId(entry.time)}
                    </p>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#D9E0E8] bg-[#FAFBFC] px-5 py-3">
            <p className="text-[12px] text-[#596370]">
              Keputusan akhir tetap berada pada petugas atau pimpinan Dinas Pendidikan.
            </p>
            <div className="flex items-center gap-2">
              {onGoToMonitoring && (
                <button
                  type="button"
                  onClick={() => {
                    const id = complaint.id;
                    dialogRef.current?.close();
                    onGoToMonitoring(id);
                  }}
                  className="min-h-[38px] rounded-[6px] border border-[#758394] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
                >
                  Tindak lanjuti di Monitoring
                </button>
              )}
              <button
                type="button"
                onClick={() => dialogRef.current?.close()}
                className="min-h-[38px] rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47]"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}
    </dialog>
  );
}
