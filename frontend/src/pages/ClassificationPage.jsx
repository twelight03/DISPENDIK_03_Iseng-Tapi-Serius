import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import {
  CATEGORY_TAXONOMY,
  OBJECT_SCOPES,
  SCHOOL_REFERENCES,
} from '../data/referenceData';
import { verifyClassification } from '../services/lenteraApi';
import { formatDateTimeId } from '../utils/formatters';
import {
  ConfidenceTierBadge,
  SimulationBadge,
} from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';
import { DuplicateComparisonBox } from '../components/DuplicateComparisonBox';
import { BlurredPiiText } from '../components/BlurredPiiText';
import { NlpDisclosurePanel } from '../components/nlp/NlpDisclosurePanel';

const VERIFICATION_STYLES = {
  'Terverifikasi Operator': 'border-[#A7F3D0] bg-[#ECFDF5] text-[#0E6245]',
  'Perlu Tinjauan': 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
  'Menunggu Verifikasi': 'border-[#FDE68A] bg-[#FEF9EC] text-[#92400E]',
};

function getVerificationReasons(complaint) {
  if (!complaint || complaint.verificationStatus === 'Terverifikasi Operator') return [];
  const reasons = [];

  if (typeof complaint.confidenceScore === 'number' && complaint.confidenceScore < 0.8) {
    const pct = `${(complaint.confidenceScore * 100).toFixed(1).replace('.', ',')}%`;
    reasons.push(
      complaint.confidenceScore < 0.6
        ? `Keyakinan klasifikasi rendah (${pct}), perlu dipastikan kategori dan subkategorinya.`
        : `Keyakinan klasifikasi sedang (${pct}, di bawah 80%), perlu konfirmasi kategori.`
    );
  }

  if (complaint.potentialDuplicateOf) {
    reasons.push(
      `Diduga mirip dengan laporan ${complaint.potentialDuplicateOf} (perlu pengecekan manual, tidak digabung otomatis).`
    );
  }

  if (
    (complaint.objectScope === 'Sekolah Spesifik' && !complaint.npsn) ||
    (complaint.npsn && complaint.coordinateStatus && complaint.coordinateStatus !== 'Terverifikasi')
  ) {
    reasons.push(
      'Identitas NPSN atau koordinat satuan pendidikan belum terverifikasi di referensi Kemendikdasmen.'
    );
  }

  if (complaint.verificationStatus === 'Perlu Tinjauan') {
    reasons.push('Ditandai perlu tinjauan ulang sebelum diteruskan ke tahap tindak lanjut.');
  }

  if (reasons.length === 0) {
    reasons.push(
      `Laporan baru dari kanal ${complaint.channel}, menunggu konfirmasi akhir operator sebelum diteruskan.`
    );
  }

  return reasons;
}

export function ClassificationPage({
  complaints,
  schoolsList = SCHOOL_REFERENCES,
  categoryTaxonomy = CATEGORY_TAXONOMY,
  onUpdateComplaint,
}) {
  const { isOperator } = useRole();
  const [queueTab, setQueueTab] = useState('unverified');
  const [dupCategoryFilter, setDupCategoryFilter] = useState('all');
  const [queueSort, setQueueSort] = useState('confidence-asc');
  const [selectedId, setSelectedId] = useState(null);
  const [schoolFilterText, setSchoolFilterText] = useState('');

  // Draft form state for the selected complaint
  const [draftCategory, setDraftCategory] = useState('');
  const [draftSubcategory, setDraftSubcategory] = useState('');
  const [draftScope, setDraftScope] = useState('');
  const [draftNpsn, setDraftNpsn] = useState('');

  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const duplicateLinkedIds = useMemo(() => {
    const set = new Set();
    complaints.forEach((c) => {
      if (c.potentialDuplicateOf) {
        set.add(c.id);
        set.add(c.potentialDuplicateOf);
      }
    });
    return set;
  }, [complaints]);

  const complaintById = useMemo(() => {
    const map = new Map();
    complaints.forEach((c) => map.set(c.id, c));
    return map;
  }, [complaints]);

  const duplicateCategories = useMemo(() => {
    const cats = new Set();
    complaints.forEach((c) => {
      if (duplicateLinkedIds.has(c.id) && c.category) {
        cats.add(c.category);
      }
    });
    return Array.from(cats).sort();
  }, [complaints, duplicateLinkedIds]);

  const counts = useMemo(() => {
    const unverified = complaints.filter(
      (c) => c.verificationStatus === 'Perlu Tinjauan' && c.status !== 'Selesai'
    ).length;
    const lowMedium = complaints.filter(
      (c) =>
        c.confidenceScore < 0.8 &&
        c.verificationStatus !== 'Terverifikasi Operator' &&
        c.status !== 'Selesai'
    ).length;
    const duplicates = complaints.filter((c) => duplicateLinkedIds.has(c.id)).length;
    return { unverified, lowMedium, duplicates, all: complaints.length };
  }, [complaints, duplicateLinkedIds]);

  const queueItems = useMemo(() => {
    let list = [...complaints];
    if (queueTab === 'unverified') {
      list = list.filter(
        (c) => c.verificationStatus === 'Perlu Tinjauan' && c.status !== 'Selesai'
      );
    } else if (queueTab === 'lowMedium') {
      list = list.filter(
        (c) =>
          c.confidenceScore < 0.8 &&
          c.verificationStatus !== 'Terverifikasi Operator' &&
          c.status !== 'Selesai'
      );
    } else if (queueTab === 'duplicates') {
      list = list.filter((c) => duplicateLinkedIds.has(c.id));
      if (dupCategoryFilter !== 'all') {
        list = list.filter((c) => c.category === dupCategoryFilter);
      }
    }
    if (queueSort === 'priority-desc') {
      return list.sort((a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0));
    }
    if (queueSort === 'priority-asc') {
      return list.sort((a, b) => (a.priorityScore ?? 0) - (b.priorityScore ?? 0));
    }
    // Urutkan keyakinan terendah di atas agar kasus yang paling butuh koreksi tampil pertama
    return list.sort((a, b) => a.confidenceScore - b.confidenceScore);
  }, [complaints, queueTab, dupCategoryFilter, queueSort, duplicateLinkedIds]);

  const queuePagination = usePagination(queueItems, 10);

  // Pastikan selalu ada item terpilih jika antrean tidak kosong
  useEffect(() => {
    if (queueItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !queueItems.some((item) => item.id === selectedId)) {
      setSelectedId(queueItems[0].id);
    }
  }, [queueItems, selectedId]);

  const selectedComplaint = useMemo(
    () => complaints.find((c) => c.id === selectedId) || null,
    [complaints, selectedId]
  );

  const verificationReasons = useMemo(
    () => getVerificationReasons(selectedComplaint),
    [selectedComplaint]
  );

  // Sinkronkan draft kontrol setiap kali aduan terpilih berubah
  useEffect(() => {
    if (!selectedComplaint) return;
    setDraftCategory(selectedComplaint.category);
    setDraftSubcategory(selectedComplaint.subcategory);
    setDraftScope(selectedComplaint.objectScope);
    setDraftNpsn(selectedComplaint.npsn || '');
    setSchoolFilterText('');
    setSaveError(null);
  }, [selectedComplaint]);

  const subcategoryOptions = useMemo(() => {
    return categoryTaxonomy[draftCategory] || ['Umum'];
  }, [categoryTaxonomy, draftCategory]);

  const filteredSchools = useMemo(() => {
    const q = schoolFilterText.trim().toLowerCase();
    const base = q
      ? schoolsList.filter(
          (s) =>
            (s.schoolName || '').toLowerCase().includes(q) ||
            (s.npsn || '').includes(q) ||
            (s.kecamatan || '').toLowerCase().includes(q)
        )
      : schoolsList;
    const sliced = base.slice(0, 150);
    if (draftNpsn && !sliced.some((s) => s.npsn === draftNpsn)) {
      const selected = schoolsList.find((s) => s.npsn === draftNpsn);
      if (selected) return [selected, ...sliced];
    }
    return sliced;
  }, [schoolsList, schoolFilterText, draftNpsn]);

  const hasChanges = useMemo(() => {
    if (!selectedComplaint) return false;
    return (
      draftCategory !== selectedComplaint.category ||
      draftSubcategory !== selectedComplaint.subcategory ||
      draftScope !== selectedComplaint.objectScope ||
      (draftScope === 'Sekolah Spesifik' ? draftNpsn : '') !== (selectedComplaint.npsn || '')
    );
  }, [selectedComplaint, draftCategory, draftSubcategory, draftScope, draftNpsn]);

  const handleCategoryChange = (nextCategory) => {
    setDraftCategory(nextCategory);
    const nextSubs = categoryTaxonomy[nextCategory] || ['Umum'];
    setDraftSubcategory(nextSubs[0] || '');
  };

  const handleSave = async (targetStatus) => {
    if (!isOperator || !selectedComplaint) return;

    if (draftScope === 'Sekolah Spesifik' && !draftNpsn) {
      setSaveError('Pilih satuan pendidikan (NPSN) yang sesuai atau ubah cakupan objek.');
      return;
    }

    setSaveError(null);
    setSaveMessage(null);
    setIsSaving(true);

    try {
      const res = await verifyClassification(
        selectedComplaint.id,
        {
          category: draftCategory,
          subcategory: draftSubcategory,
          objectScope: draftScope,
          npsn: draftScope === 'Sekolah Spesifik' ? draftNpsn : null,
          verificationStatus: targetStatus,
        },
        selectedComplaint
      );

      if (res?.data) {
        onUpdateComplaint(res.data);
        setSaveMessage(
          targetStatus === 'Terverifikasi Operator'
            ? `Klasifikasi ${res.data.id} berhasil dikonfirmasi dan tercatat di riwayat.`
            : `Aduan ${res.data.id} ditandai perlu tinjauan lanjutan.`
        );
      }
    } catch (err) {
      setSaveError(err?.message || 'Gagal menyimpan hasil verifikasi klasifikasi.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
            Klasifikasi Aduan &amp; Verifikasi NLP
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Verifikasi atau koreksi kategori, subkategori, cakupan objek, dan pencocokan NPSN
            dengan fokus pada hasil berkeyakinan sedang dan rendah.
          </p>
        </div>
        <SimulationBadge label="DATA SIMULASI" />
      </div>

      {!isOperator && (
        <div
          role="status"
          className="rounded-[8px] border border-[#FDE68A] bg-[#FEF9EC] px-4 py-3 text-[13px] text-[#92400E]"
        >
          <strong>Mode tinjauan pimpinan:</strong> Perubahan dan konfirmasi klasifikasi dilakukan
          oleh <strong>Operator Dispendik</strong>. Anda tetap dapat meninjau jejak pemrosesan NLP.
        </div>
      )}

      {saveMessage && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-[13px] font-medium text-[#0E6245]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{saveMessage}</span>
        </div>
      )}

      {/* Master-Detail Triage Workbench */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {/* Left Rail: Triage Queue (4/12) */}
        <aside
          aria-label="Antrean verifikasi klasifikasi"
          className="lentera-panel flex flex-col overflow-hidden lg:col-span-4"
        >
          <div
            role="tablist"
            aria-label="Filter antrean klasifikasi"
            className="grid grid-cols-2 gap-1 border-b border-[#E5EAF0] bg-[#F8FAFC] p-1 sm:grid-cols-4 lg:grid-cols-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === 'unverified'}
              onClick={() => setQueueTab('unverified')}
              className={`min-h-[34px] rounded-[6px] px-2 text-[11px] font-medium transition-colors duration-150 ${
                queueTab === 'unverified'
                  ? 'bg-white text-[#163A5F] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Perlu tinjauan ({counts.unverified})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === 'lowMedium'}
              onClick={() => setQueueTab('lowMedium')}
              className={`min-h-[34px] rounded-[6px] px-2 text-[11px] font-medium transition-colors duration-150 ${
                queueTab === 'lowMedium'
                  ? 'bg-white text-[#92400E] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Rendah/Sedang ({counts.lowMedium})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === 'duplicates'}
              onClick={() => {
                setQueueTab('duplicates');
                setDupCategoryFilter('all');
              }}
              className={`min-h-[34px] rounded-[6px] px-2 text-[11px] font-medium transition-colors duration-150 ${
                queueTab === 'duplicates'
                  ? 'bg-[#FEF9EC] text-[#92400E] shadow-xs ring-1 ring-[#FDE68A]'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Duplikat ({counts.duplicates})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={queueTab === 'all'}
              onClick={() => setQueueTab('all')}
              className={`min-h-[34px] rounded-[6px] px-2 text-[11px] font-medium transition-colors duration-150 ${
                queueTab === 'all'
                  ? 'bg-white text-[#163A5F] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Semua ({counts.all})
            </button>
          </div>

          {queueTab === 'duplicates' && duplicateCategories.length > 1 && (
            <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E5EAF0] bg-[#FEFCE8]/60 px-3 py-2">
              <span className="text-[10px] font-semibold text-[#92400E]">Kategori:</span>
              <button
                type="button"
                onClick={() => setDupCategoryFilter('all')}
                className={`rounded-[4px] px-2 py-0.5 text-[10px] font-medium ${
                  dupCategoryFilter === 'all'
                    ? 'bg-[#92400E] text-white'
                    : 'border border-[#FDE68A] bg-white text-[#92400E]'
                }`}
              >
                Semua
              </button>
              {duplicateCategories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setDupCategoryFilter(cat)}
                  className={`rounded-[4px] px-2 py-0.5 text-[10px] font-medium ${
                    dupCategoryFilter === cat
                      ? 'bg-[#163A5F] text-white'
                      : 'border border-[#D9E0E8] bg-white text-[#334155]'
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between gap-2 border-b border-[#E5EAF0] bg-white px-3 py-2">
            <label
              htmlFor="cls-queue-sort"
              className="text-[11px] font-medium text-[#596370]"
            >
              Urutkan:
            </label>
            <select
              id="cls-queue-sort"
              value={queueSort}
              onChange={(e) => setQueueSort(e.target.value)}
              className="min-h-[28px] rounded-[5px] border border-[#CBD5E1] bg-white px-2 text-[11px] font-medium text-[#111827]"
            >
              <option value="confidence-asc">Keyakinan terendah</option>
              <option value="priority-desc">Prioritas: Tinggi → Rendah</option>
              <option value="priority-asc">Prioritas: Rendah → Tinggi</option>
            </select>
          </div>

          {queueItems.length === 0 ? (
            <div className="p-6 text-center">
              <p className="text-[13px] font-medium text-[#111827]">
                Seluruh aduan pada filter ini telah diverifikasi.
              </p>
              <p className="mt-1 text-[12px] text-[#596370]">
                Anda dapat meninjau ulang hasil klasifikasi pada tab Semua.
              </p>
              <button
                type="button"
                onClick={() => setQueueTab('all')}
                className="mt-3 min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
              >
                Lihat semua aduan terklasifikasi
              </button>
            </div>
          ) : (
            <>
              <ul className="max-h-[600px] divide-y divide-[#EEF2F6] overflow-y-auto">
                {queuePagination.paginatedItems.map((item) => {
                const active = item.id === selectedId;
                return (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setSaveMessage(null);
                      }}
                      className={`w-full p-3.5 text-left transition-colors duration-150 ${
                        active
                          ? 'bg-[#EBF1F7]/70 ring-1 ring-inset ring-[#163A5F]/25'
                          : 'bg-white hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-code text-[12px] font-semibold text-[#163A5F]">
                          {item.id}
                        </span>
                        <ConfidenceTierBadge
                          tier={item.confidenceTier}
                          score={item.confidenceScore}
                        />
                      </div>
                      <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-[#596370]">
                        <span className="truncate font-medium text-[#111827]">{item.category}</span>
                        <span className="shrink-0">{item.channel}</span>
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#4B5563]">
                        {item.rawText}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] font-medium ${
                            VERIFICATION_STYLES[item.verificationStatus] ||
                            'border-[#D9E0E8] bg-[#F4F6F9] text-[#4B5563]'
                          }`}
                        >
                          {item.verificationStatus}
                        </span>
                        {duplicateLinkedIds.has(item.id) && (() => {
                          const partner = item.potentialDuplicateOf
                            ? complaintById.get(item.potentialDuplicateOf)
                            : complaints.find((c) => c.potentialDuplicateOf === item.id);
                          const isDiffCat = partner && partner.category !== item.category;
                          return (
                            <span
                              className={`inline-flex items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${
                                isDiffCat
                                  ? 'border-[#C7D2FE] bg-[#EEF2FF] text-[#3730A3]'
                                  : 'border-[#FDE68A] bg-[#FEF9EC] text-[#92400E]'
                              }`}
                            >
                              {isDiffCat
                                ? `Mirip (Beda kategori)`
                                : `Mirip ${item.potentialDuplicateOf || 'aduan lain'}`}
                            </span>
                          );
                        })()}
                      </div>
                    </button>
                  </li>
                );
              })}
              </ul>
              <Pagination
                page={queuePagination.page}
                totalPages={queuePagination.totalPages}
                totalItems={queuePagination.totalItems}
                startIndex={queuePagination.startIndex}
                endIndex={queuePagination.endIndex}
                onPageChange={queuePagination.setPage}
                itemLabel="aduan"
                compact
              />
            </>
          )}
        </aside>

        {/* Right Inspector: Verification Workbench (8/12) */}
        <section
          aria-label="Inspektor verifikasi klasifikasi"
          className="lentera-panel overflow-hidden lg:col-span-8"
        >
          {!selectedComplaint ? (
            <div className="p-8 text-center text-[13px] text-[#4B5563]">
              Pilih salah satu aduan dari antrean di sebelah kiri untuk memeriksa dan memverifikasi
              hasil klasifikasi.
            </div>
          ) : (
            <div className="flex flex-col">
              {/* Case Header */}
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono-code text-[16px] font-semibold text-[#111827]">
                      {selectedComplaint.id}
                    </h2>
                    <ConfidenceTierBadge
                      tier={selectedComplaint.confidenceTier}
                      score={selectedComplaint.confidenceScore}
                    />
                    <span
                      className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                        VERIFICATION_STYLES[selectedComplaint.verificationStatus] ||
                        'border-[#D9E0E8] bg-[#F4F6F9] text-[#4B5563]'
                      }`}
                    >
                      {selectedComplaint.verificationStatus}
                    </span>
                  </div>
                  <p className="mt-1 text-[12px] text-[#596370]">
                    Kanal {selectedComplaint.channel} · Dilaporkan{' '}
                    {formatDateTimeId(selectedComplaint.reportedAt)}
                  </p>
                </div>
              </div>

              {/* Inspector Body */}
              <div className="space-y-5 p-5">
                {saveError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[12px] text-[#B42318]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{saveError}</span>
                  </div>
                )}

                <DuplicateComparisonBox
                  complaint={selectedComplaint}
                  allComplaints={complaints}
                  onOpenComplaint={(target) => {
                    if (!queueItems.some((item) => item.id === target.id)) {
                      setQueueTab('all');
                    }
                    setSelectedId(target.id);
                    setSaveMessage(null);
                  }}
                />

                {verificationReasons.length > 0 && (
                  <div
                    className={`rounded-[8px] border px-3.5 py-3 text-[12px] ${
                      selectedComplaint.confidenceScore < 0.6 ||
                      selectedComplaint.verificationStatus === 'Perlu Tinjauan'
                        ? 'border-[#FECDCA] bg-[#FEF3F2] text-[#7A271A]'
                        : 'border-[#FDE68A] bg-[#FEF9EC] text-[#92400E]'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 font-semibold">
                      <AlertCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Alasan perlu verifikasi</span>
                    </div>
                    {verificationReasons.length === 1 ? (
                      <p className="mt-1 leading-relaxed">{verificationReasons[0]}</p>
                    ) : (
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 leading-relaxed">
                        {verificationReasons.map((reason) => (
                          <li key={reason}>{reason}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}

                <div>
                  <div className="text-[12px] font-semibold text-[#4B5563]">
                    Teks aduan asli pelapor (read-only)
                  </div>
                  <p className="mt-1.5 max-w-[72ch] rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-3.5 text-[13px] leading-relaxed text-[#111827]">
                    &ldquo;
                    <BlurredPiiText
                      key={selectedComplaint.id}
                      text={selectedComplaint.rawText}
                      complaintId={selectedComplaint.id}
                    />
                    &rdquo;
                  </p>
                </div>

                {/* Editable Classification Controls */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cls-category"
                      className="block text-[12px] font-semibold text-[#111827]"
                    >
                      Kategori Utama (9 Taksonomi)
                    </label>
                    <select
                      id="cls-category"
                      value={draftCategory}
                      disabled={!isOperator}
                      onChange={(e) => handleCategoryChange(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] disabled:bg-[#F4F6F9]"
                    >
                      {Object.keys(categoryTaxonomy).map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cls-subcategory"
                      className="block text-[12px] font-semibold text-[#111827]"
                    >
                      Subkategori
                    </label>
                    <select
                      id="cls-subcategory"
                      value={draftSubcategory}
                      disabled={!isOperator}
                      onChange={(e) => setDraftSubcategory(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] disabled:bg-[#F4F6F9]"
                    >
                      {subcategoryOptions.map((sub) => (
                        <option key={sub} value={sub}>
                          {sub}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cls-scope"
                      className="block text-[12px] font-semibold text-[#111827]"
                    >
                      Cakupan Objek Aduan (6 Cakupan)
                    </label>
                    <select
                      id="cls-scope"
                      value={draftScope}
                      disabled={!isOperator}
                      onChange={(e) => {
                        setDraftScope(e.target.value);
                        if (e.target.value !== 'Sekolah Spesifik') {
                          setDraftNpsn('');
                        }
                      }}
                      className="mt-1.5 min-h-[40px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] disabled:bg-[#F4F6F9]"
                    >
                      {OBJECT_SCOPES.map((scope) => (
                        <option key={scope} value={scope}>
                          {scope}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="cls-school"
                      className="block text-[12px] font-semibold text-[#111827]"
                    >
                      Sekolah &amp; NPSN ({schoolsList.length.toLocaleString('id-ID')} Referensi)
                    </label>
                    {draftScope === 'Sekolah Spesifik' && schoolsList.length > 20 && (
                      <input
                        type="search"
                        value={schoolFilterText}
                        disabled={!isOperator}
                        onChange={(e) => setSchoolFilterText(e.target.value)}
                        placeholder="Filter nama sekolah, NPSN, atau kecamatan..."
                        className="mt-1.5 min-h-[34px] w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 text-[12px] text-[#111827]"
                      />
                    )}
                    <select
                      id="cls-school"
                      value={draftScope === 'Sekolah Spesifik' ? draftNpsn : ''}
                      disabled={!isOperator || draftScope !== 'Sekolah Spesifik'}
                      onChange={(e) => setDraftNpsn(e.target.value)}
                      className="mt-1.5 min-h-[40px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] disabled:bg-[#F4F6F9] disabled:text-[#596370]"
                    >
                      <option value="">
                        {draftScope === 'Sekolah Spesifik'
                          ? '-- Pilih satuan pendidikan --'
                          : 'Tidak memerlukan NPSN (masuk belum terpetakan)'}
                      </option>
                      {filteredSchools.map((school) => (
                        <option key={school.npsn} value={school.npsn}>
                          {school.schoolName} ({school.npsn} · Kec. {school.kecamatan})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Collapsible 4-Layer NLP Technical Disclosure (collapsed by default) */}
                <NlpDisclosurePanel
                  nlpTrace={selectedComplaint.nlpTrace}
                  schoolName={selectedComplaint.schoolName}
                  npsn={selectedComplaint.npsn}
                />
              </div>

              {/* Sticky-style Action Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF0] bg-[#FAFBFC] px-5 py-3.5">
                <p className="text-[12px] text-[#596370]">
                  Perubahan kategori atau NPSN oleh operator otomatis tercatat di riwayat audit.
                </p>
                <button
                  type="button"
                  disabled={!isOperator || isSaving}
                  onClick={() => handleSave('Terverifikasi Operator')}
                  className="min-h-[40px] rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47] disabled:opacity-55"
                >
                  {isSaving
                    ? 'Menyimpan...'
                    : hasChanges
                      ? 'Simpan koreksi & konfirmasi'
                      : 'Konfirmasi hasil'}
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
