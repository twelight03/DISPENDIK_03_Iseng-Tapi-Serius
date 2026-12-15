import { ArrowUpRight, Copy, Layers } from 'lucide-react';
import { formatDateTimeId } from '../utils/formatters';
import { BlurredPiiText } from './BlurredPiiText';

/**
 * Kotak perbandingan langsung laporan yang terindikasi mirip / duplikat (2 arah).
 * Membedakan secara eksplisit pasangan dengan KATEGORI SAMA vs KATEGORI BERBEDA
 * sehingga operator dapat menilai tanpa mencari manual.
 */
export function DuplicateComparisonBox({ complaint, allComplaints = [], onOpenComplaint }) {
  if (!complaint) return null;

  const related = [];
  const seenIds = new Set([complaint.id]);

  // 1. Arah induk: aduan ini merujuk ke potentialDuplicateOf
  if (complaint.potentialDuplicateOf) {
    const parent = allComplaints.find((c) => c.id === complaint.potentialDuplicateOf);
    if (parent && !seenIds.has(parent.id)) {
      seenIds.add(parent.id);
      related.push({ relation: 'referensi', item: parent });
    } else if (!parent) {
      related.push({
        relation: 'referensi',
        missingId: complaint.potentialDuplicateOf,
        item: null,
      });
    }
  }

  // 2. Arah balik: aduan lain yang menunjuk ke aduan ini sebagai potentialDuplicateOf
  allComplaints.forEach((c) => {
    if (c.potentialDuplicateOf === complaint.id && !seenIds.has(c.id)) {
      seenIds.add(c.id);
      related.push({ relation: 'terkait', item: c });
    }
  });

  if (related.length === 0) return null;

  return (
    <div className="rounded-[8px] border border-[#FDE68A] bg-[#FEF9EC] p-3.5 text-[12px]">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 font-semibold text-[#92400E]">
          <Copy className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span>
            Indikasi Laporan Mirip / Duplikat ({related.length} pembanding ditemukan)
          </span>
        </div>
        <span className="text-[11px] font-medium text-[#92400E]/85">
          Tidak digabung otomatis · tinjau sebelum verifikasi
        </span>
      </div>

      <div className="mt-2.5 space-y-2.5">
        {related.map((entry, idx) => {
          if (!entry.item) {
            return (
              <div
                key={entry.missingId || idx}
                className="rounded-[6px] border border-[#FDE68A] bg-white px-3 py-2 text-[#4B5563]"
              >
                Merujuk ke <span className="font-mono-code font-semibold">{entry.missingId}</span>{' '}
                (data pembanding sudah diarsipkan atau dihapus).
              </div>
            );
          }

          const partner = entry.item;
          const sameCategory = partner.category === complaint.category;
          const sameSchool =
            Boolean(partner.npsn && complaint.npsn && partner.npsn === complaint.npsn) ||
            Boolean(
              partner.schoolName &&
                complaint.schoolName &&
                partner.schoolName.toLowerCase() === complaint.schoolName.toLowerCase()
            );

          return (
            <div
              key={partner.id}
              className={`rounded-[6px] border bg-white p-3 ${
                sameCategory ? 'border-[#F59E0B]/60' : 'border-[#818CF8]/60'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono-code text-[12px] font-semibold text-[#163A5F]">
                    {partner.id}
                  </span>
                  <span className="rounded-[4px] border border-[#D9E0E8] bg-[#F8FAFC] px-1.5 py-0.5 text-[10px] font-medium text-[#4B5563]">
                    {entry.relation === 'referensi' ? 'Aduan acuan' : 'Aduan lain yang mirip'}
                  </span>
                  {sameCategory ? (
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      Kategori Sama · {partner.category}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 rounded-[4px] border border-[#C7D2FE] bg-[#EEF2FF] px-2 py-0.5 text-[10px] font-semibold text-[#3730A3]">
                      <Layers className="h-3 w-3" aria-hidden="true" />
                      Kategori Berbeda · {partner.category}
                    </span>
                  )}
                  {sameSchool && (
                    <span className="rounded-[4px] border border-[#CBD5E1] bg-[#F1F5F9] px-1.5 py-0.5 text-[10px] font-medium text-[#334155]">
                      Sekolah sama
                    </span>
                  )}
                </div>

                {onOpenComplaint && (
                  <button
                    type="button"
                    onClick={() => onOpenComplaint(partner)}
                    className="inline-flex items-center gap-1 rounded-[5px] border border-[#CBD5E1] bg-white px-2 py-1 text-[11px] font-semibold text-[#163A5F] hover:bg-[#EBF1F7]"
                  >
                    <span>Buka {partner.id}</span>
                    <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#596370]">
                <span className="font-medium text-[#111827]">{partner.channel}</span>
                <span>·</span>
                <span>{formatDateTimeId(partner.reportedAt)}</span>
                <span>·</span>
                <span>{partner.schoolName || partner.objectScope}</span>
                <span>·</span>
                <span className="font-medium text-[#334155]">{partner.status}</span>
              </div>

              <p className="mt-1.5 rounded-[5px] border border-[#EEF2F6] bg-[#FAFBFC] px-2.5 py-2 text-[12px] leading-relaxed text-[#334155]">
                “
                <BlurredPiiText
                  key={partner.id}
                  text={partner.rawText}
                  complaintId={partner.id}
                />
                ”
              </p>

              {!sameCategory && (
                <p className="mt-1.5 text-[11px] font-medium text-[#3730A3]">
                  Catatan: Aduan ini berkategori <strong>{complaint.category}</strong>, sedangkan{' '}
                  <span className="font-mono-code">{partner.id}</span> berkategori{' '}
                  <strong>{partner.category}</strong> — periksa apakah ini dua isu berbeda di
                  sekolah yang sama.
                </p>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
