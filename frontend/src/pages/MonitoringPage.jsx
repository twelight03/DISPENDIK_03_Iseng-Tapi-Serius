import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AlertCircle, Camera, CheckCircle2, Clock, ExternalLink, Lock, ShieldCheck, Trash2 } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { STATUSES } from '../data/referenceData';
import {
  resolveEvidencePhotoUrl,
  updateStatus,
  uploadCompletionEvidence,
} from '../services/lenteraApi';
import {
  getAllowedNextStatuses,
  isTransitionAllowed,
  RESPONSIBLE_UNITS,
  validateStatusTransition,
} from '../utils/statusTransition';
import { formatDateShortId, formatDateTimeId } from '../utils/formatters';
import {
  PriorityBadge,
  SimulationBadge,
  StatusBadge,
} from '../components/badges/StatusBadges';
import { BlurredPiiText } from '../components/BlurredPiiText';
import { Pagination, usePagination } from '../components/common/Pagination';

const TAB_LIST = [
  'Belum Ditindaklanjuti',
  'Dalam Proses',
  'Menunggu Konfirmasi',
  'Selesai',
  'Semua',
];

function formatResponseHours(hours) {
  if (typeof hours !== 'number' || Number.isNaN(hours)) return 'Belum direspons';
  return `${hours.toFixed(1).replace('.', ',')} jam`;
}

export function MonitoringPage({
  complaints,
  responsibleUnits = RESPONSIBLE_UNITS,
  onUpdateComplaint,
  onOpenDetail,
}) {
  const { isOperator } = useRole();
  const [searchParams, setSearchParams] = useSearchParams();
  const requestedId = searchParams.get('id');

  const [statusTab, setStatusTab] = useState('Belum Ditindaklanjuti');
  const [sortBy, setSortBy] = useState('priority-desc');
  const [selectedId, setSelectedId] = useState(null);

  // Action inspector draft state
  const [draftUnit, setDraftUnit] = useState('');
  const [targetStatus, setTargetStatus] = useState('');
  const [progressNote, setProgressNote] = useState('');
  const [returnReason, setReturnReason] = useState('');
  const [completionNote, setCompletionNote] = useState('');
  const [completionVerified, setCompletionVerified] = useState(false);
  const [completionPhotoFile, setCompletionPhotoFile] = useState(null);
  const [completionPhotoPreview, setCompletionPhotoPreview] = useState('');
  const [completionPhotoError, setCompletionPhotoError] = useState('');
  const photoInputRef = useRef(null);

  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  // Jika dibuka lewat pintasan /monitoring?id=AD-2026-xxxx, langsung pilih tab dan kasus tersebut
  useEffect(() => {
    if (!requestedId || complaints.length === 0) return;
    const found = complaints.find((c) => c.id === requestedId);
    if (found) {
      setStatusTab(found.status);
      setSelectedId(found.id);
      setSearchParams({}, { replace: true });
    }
  }, [requestedId, complaints, setSearchParams]);

  const tabCounts = useMemo(() => {
    const map = { Semua: complaints.length };
    STATUSES.forEach((st) => {
      map[st] = complaints.filter((c) => c.status === st).length;
    });
    return map;
  }, [complaints]);

  const visibleItems = useMemo(() => {
    const base =
      statusTab === 'Semua'
        ? [...complaints]
        : complaints.filter((c) => c.status === statusTab);
    return base.sort((a, b) => {
      if (sortBy === 'priority-asc') {
        return (a.priorityScore ?? 0) - (b.priorityScore ?? 0);
      }
      if (sortBy === 'newest') {
        return new Date(b.reportedAt) - new Date(a.reportedAt);
      }
      return (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
    });
  }, [complaints, statusTab, sortBy]);

  const tablePagination = usePagination(visibleItems, 10);

  useEffect(() => {
    if (visibleItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !visibleItems.some((c) => c.id === selectedId)) {
      setSelectedId(visibleItems[0].id);
    }
  }, [visibleItems, selectedId]);

  const selectedComplaint = useMemo(
    () => complaints.find((c) => c.id === selectedId) || null,
    [complaints, selectedId]
  );

  // Reset form saat kasus terpilih berubah
  useEffect(() => {
    if (!selectedComplaint) return;
    const allowed = getAllowedNextStatuses(selectedComplaint.status);
    setDraftUnit(selectedComplaint.assignedUnit || responsibleUnits[0] || '');
    setTargetStatus(allowed[0] || '');
    setProgressNote('');
    setReturnReason('');
    setCompletionNote('');
    setCompletionVerified(false);
    setCompletionPhotoFile(null);
    setCompletionPhotoPreview('');
    setCompletionPhotoError('');
    if (photoInputRef.current) photoInputRef.current.value = '';
    setSaveError(null);
  }, [selectedComplaint, responsibleUnits]);

  useEffect(() => {
    return () => {
      if (completionPhotoPreview && completionPhotoPreview.startsWith('blob:')) {
        URL.revokeObjectURL(completionPhotoPreview);
      }
    };
  }, [completionPhotoPreview]);

  const handlePhotoSelect = (event) => {
    const file = event.target.files?.[0];
    setCompletionPhotoError('');
    if (!file) return;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp'];
    if (!allowedTypes.includes(file.type)) {
      setCompletionPhotoError('Format foto harus JPG, PNG, atau WEBP.');
      event.target.value = '';
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      setCompletionPhotoError('Ukuran foto bukti maksimal 5 MB.');
      event.target.value = '';
      return;
    }
    if (completionPhotoPreview && completionPhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(completionPhotoPreview);
    }
    setCompletionPhotoFile(file);
    setCompletionPhotoPreview(URL.createObjectURL(file));
  };

  const handleRemovePhoto = () => {
    if (completionPhotoPreview && completionPhotoPreview.startsWith('blob:')) {
      URL.revokeObjectURL(completionPhotoPreview);
    }
    setCompletionPhotoFile(null);
    setCompletionPhotoPreview('');
    setCompletionPhotoError('');
    if (photoInputRef.current) photoInputRef.current.value = '';
  };

  const unitOptions = useMemo(() => {
    const set = new Set(responsibleUnits);
    if (selectedComplaint?.assignedUnit) set.add(selectedComplaint.assignedUnit);
    return Array.from(set);
  }, [selectedComplaint, responsibleUnits]);

  const validationCheck = useMemo(() => {
    if (!selectedComplaint) return { valid: false, message: '' };
    return validateStatusTransition({
      currentStatus: selectedComplaint.status,
      targetStatus,
      assignedUnit: draftUnit,
      progressNote,
      returnReason,
      completionNote,
      completionVerified,
      hasCompletionPhoto: Boolean(completionPhotoFile),
    });
  }, [
    selectedComplaint,
    targetStatus,
    draftUnit,
    progressNote,
    returnReason,
    completionNote,
    completionVerified,
    completionPhotoFile,
  ]);

  const handleSaveStatus = async (e) => {
    e.preventDefault();
    if (!isOperator || !selectedComplaint || !validationCheck.valid) return;

    setIsSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      let uploadedPhotoUrl = null;
      if (targetStatus === 'Selesai' && completionPhotoFile) {
        const upRes = await uploadCompletionEvidence(selectedComplaint.id, completionPhotoFile);
        uploadedPhotoUrl = upRes?.data?.photoUrl || null;
      }

      const res = await updateStatus(
        selectedComplaint.id,
        {
          status: targetStatus,
          assignedUnit: draftUnit,
          progressNote,
          returnReason,
          completionPhotoUrl: uploadedPhotoUrl || undefined,
          completionVerification:
            targetStatus === 'Selesai'
              ? {
                  verified: completionVerified,
                  note: completionNote,
                  photoUrl: uploadedPhotoUrl || undefined,
                }
              : undefined,
        },
        selectedComplaint
      );

      if (res?.data) {
        onUpdateComplaint(res.data);
        setSaveMessage(
          `Status ${res.data.id} berhasil diperbarui menjadi "${res.data.status}".`
        );
        // Pindahkan ke tab status tujuan agar operator langsung melihat hasil terbarunya
        if (statusTab !== 'Semua') {
          setStatusTab(res.data.status);
        }
        setSelectedId(res.data.id);
      }
    } catch (err) {
      setSaveError(err?.message || 'Gagal menyimpan pembaruan status penanganan.');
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
            Monitoring Tindak Lanjut &amp; Verifikasi Penyelesaian
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Tetapkan unit penanggung jawab, perbarui tahapan penanganan secara berurutan, pantau
            waktu respons, dan pastikan setiap kasus Selesai melewati verifikasi wajib.
          </p>
        </div>
        <SimulationBadge label="DATA SIMULASI" />
      </div>

      {!isOperator && (
        <div
          role="status"
          className="rounded-[8px] border border-[#FDE68A] bg-[#FEF9EC] px-4 py-3 text-[13px] text-[#92400E]"
        >
          <strong>Mode tinjauan pimpinan:</strong> Perubahan unit penanggung jawab dan status
          penanganan dilakukan oleh <strong>Operator Dispendik</strong>. Anda dapat memantau waktu
          respons dan riwayat audit setiap kasus.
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

      {/* Status Filter Tabs + Priority Sort */}
      <div className="lentera-panel flex flex-wrap items-center justify-between gap-2 p-2">
        <div
          role="tablist"
          aria-label="Filter status tindak lanjut"
          className="flex flex-wrap gap-1.5"
        >
          {TAB_LIST.map((tab) => {
            const active = statusTab === tab;
            return (
              <button
                key={tab}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => {
                  setStatusTab(tab);
                  setSaveMessage(null);
                }}
                className={`min-h-[38px] rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors duration-150 ${
                  active
                    ? 'bg-[#163A5F] text-white'
                    : 'text-[#4B5563] hover:bg-[#F4F6F9] hover:text-[#111827]'
                }`}
              >
                <span>{tab}</span>{' '}
                <span
                  className={`font-mono-code ml-1 rounded-[4px] px-1.5 py-0.5 text-[11px] ${
                    active ? 'bg-white/20 text-white' : 'bg-[#F4F6F9] text-[#596370]'
                  }`}
                >
                  {tabCounts[tab] ?? 0}
                </span>
              </button>
            );
          })}
        </div>

        <select
          aria-label="Urutkan prioritas monitoring"
          value={sortBy}
          onChange={(e) => setSortBy(e.target.value)}
          className="min-h-[36px] rounded-[6px] border border-[#D9E0E8] bg-white px-2.5 text-[12px] font-medium text-[#111827]"
        >
          <option value="priority-desc">Prioritas: Tinggi → Rendah</option>
          <option value="priority-asc">Prioritas: Rendah → Tinggi</option>
          <option value="newest">Terbaru</option>
        </select>
      </div>

      {/* Split Workspace: Tracking Table (7/12) + Side Action Inspector (5/12) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Left: Operational Tracking Table */}
        <section
          aria-labelledby="monitoring-table-heading"
          className="lentera-panel overflow-hidden xl:col-span-7"
        >
          <div className="flex items-center justify-between gap-2 border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
            <h2
              id="monitoring-table-heading"
              className="font-display text-[14px] font-semibold text-[#111827]"
            >
              Daftar pelacakan tindak lanjut ({visibleItems.length})
            </h2>
            <span className="text-[11px] text-[#596370]">Klik baris untuk membuka panel aksi</span>
          </div>

          {visibleItems.length === 0 ? (
            <div className="p-8 text-center">
              <p className="text-[13px] font-medium text-[#111827]">
                Tidak ada aduan pada status &ldquo;{statusTab}&rdquo;.
              </p>
              <button
                type="button"
                onClick={() => setStatusTab('Semua')}
                className="mt-3 min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
              >
                Tampilkan semua aduan
              </button>
            </div>
          ) : (
            <>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="monitoring-table-heading"
                className="overflow-x-auto"
              >
              <table className="w-full min-w-[620px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5EAF0] bg-[#FAFBFC] text-[12px] font-semibold text-[#4B5563]">
                    <th scope="col" className="px-4 py-2.5">
                      ID Aduan
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Sekolah / Objek
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Unit Penanggung Jawab
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Waktu Respons
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Status
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6] text-[13px]">
                  {tablePagination.paginatedItems.map((item) => {
                    const isSelected = item.id === selectedId;
                    return (
                      <tr
                        key={item.id}
                        onClick={() => {
                          setSelectedId(item.id);
                          setSaveMessage(null);
                        }}
                        className={`cursor-pointer transition-colors duration-150 ${
                          isSelected ? 'bg-[#EBF1F7]/75' : 'bg-white hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <th scope="row" className="px-4 py-3.5 font-normal whitespace-nowrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedId(item.id);
                              setSaveMessage(null);
                            }}
                            className="font-mono-code text-[12px] font-semibold text-[#163A5F] underline-offset-2 hover:underline"
                          >
                            {item.id}
                          </button>
                          <div className="text-[11px] text-[#596370]">
                            {formatDateShortId(item.reportedAt)}
                          </div>
                        </th>
                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[#111827]">
                            {item.schoolName || item.objectScope}
                          </div>
                          <div className="text-[11px] text-[#596370]">{item.category}</div>
                        </td>
                        <td className="px-4 py-3.5 text-[12px] text-[#4B5563]">
                          {item.assignedUnit || 'Belum ditugaskan'}
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap text-[12px] text-[#4B5563]">
                          <span className="inline-flex items-center gap-1 font-mono-code text-[11px]">
                            <Clock className="h-3.5 w-3.5 text-[#596370]" aria-hidden="true" />
                            {formatResponseHours(item.responseHours)}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <StatusBadge status={item.status} />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              </div>
              <Pagination
                page={tablePagination.page}
                totalPages={tablePagination.totalPages}
                totalItems={tablePagination.totalItems}
                startIndex={tablePagination.startIndex}
                endIndex={tablePagination.endIndex}
                onPageChange={tablePagination.setPage}
                itemLabel="aduan"
                className="border-t border-[#E5EAF0] bg-[#FAFBFC] px-4 py-3"
              />
            </>
          )}
        </section>

        {/* Right: Side Action Inspector */}
        <aside
          aria-label="Panel aksi tindak lanjut"
          className="lentera-panel overflow-hidden xl:col-span-5"
        >
          {!selectedComplaint ? (
            <div className="p-6 text-center text-[13px] text-[#4B5563]">
              Pilih salah satu aduan pada tabel untuk memperbarui tindak lanjut dan melihat riwayat
              penanganan.
            </div>
          ) : (
            <div>
              {/* Case Header */}
              <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="font-mono-code text-[15px] font-semibold text-[#111827]">
                      {selectedComplaint.id}
                    </h2>
                    <PriorityBadge priority={selectedComplaint.priority} />
                    <StatusBadge status={selectedComplaint.status} />
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenDetail(selectedComplaint)}
                    className="text-[12px] font-medium text-[#163A5F] underline-offset-2 hover:underline"
                  >
                    Lihat detail penuh
                  </button>
                </div>
                <p className="mt-1 text-[12px] text-[#4B5563]">
                  {selectedComplaint.schoolName || selectedComplaint.objectScope} ·{' '}
                  {selectedComplaint.category}
                </p>
                <div className="mt-2 rounded-[6px] border border-[#E5EAF0] bg-white px-3 py-2.5 text-[12px] leading-relaxed text-[#4B5563]">
                  &ldquo;
                  <BlurredPiiText
                    key={selectedComplaint.id}
                    text={selectedComplaint.rawText}
                    complaintId={selectedComplaint.id}
                  />
                  &rdquo;
                </div>
              </div>

              <div className="space-y-5 p-5">
                {saveError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2.5 text-[12px] text-[#B42318]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{saveError}</span>
                  </div>
                )}

                {selectedComplaint.status === 'Selesai' ? (
                  <div className="space-y-3 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] p-4 text-[12px] text-[#0E6245]">
                    <div className="flex items-center gap-2 font-semibold">
                      <Lock className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>Kasus Selesai &amp; Terverifikasi (Status Final)</span>
                    </div>
                    {selectedComplaint.completionVerification?.note && (
                      <p className="rounded-[6px] border border-[#A7F3D0] bg-white p-2.5 text-[#111827]">
                        {selectedComplaint.completionVerification.note}
                      </p>
                    )}
                    {(selectedComplaint.completionPhotoUrl ||
                      selectedComplaint.completionVerification?.photoUrl) && (
                      <div className="rounded-[6px] border border-[#A7F3D0] bg-white p-2.5">
                        <div className="mb-1.5 flex items-center justify-between gap-2 text-[11px] font-semibold text-[#065F46]">
                          <span className="inline-flex items-center gap-1.5">
                            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Foto bukti penyelesaian</span>
                          </span>
                          <a
                            href={resolveEvidencePhotoUrl(
                              selectedComplaint.completionPhotoUrl ||
                                selectedComplaint.completionVerification?.photoUrl
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[#163A5F] hover:underline"
                          >
                            <span>Buka penuh</span>
                            <ExternalLink className="h-3 w-3" aria-hidden="true" />
                          </a>
                        </div>
                        <img
                          src={resolveEvidencePhotoUrl(
                            selectedComplaint.completionPhotoUrl ||
                              selectedComplaint.completionVerification?.photoUrl
                          )}
                          alt={`Bukti penyelesaian ${selectedComplaint.id}`}
                          className="max-h-48 w-full rounded-[5px] border border-[#D9E0E8] object-cover"
                        />
                      </div>
                    )}
                    <p className="text-[#065F46]">
                      Diverifikasi oleh{' '}
                      <strong>
                        {selectedComplaint.completionVerification?.verifiedBy ||
                          'Operator Dispendik'}
                      </strong>
                      {selectedComplaint.completionVerification?.verifiedAt
                        ? ` pada ${formatDateTimeId(
                            selectedComplaint.completionVerification.verifiedAt
                          )}`
                        : ''}
                      . Status final dikunci pada alur normal; jika masalah terulang di masa depan,
                      catat sebagai aduan baru agar pola berulang akurat.
                    </p>
                  </div>
                ) : (
                  <form onSubmit={handleSaveStatus} className="space-y-4">
                    {/* Responsible Unit */}
                    <div>
                      <label
                        htmlFor="monitoring-unit"
                        className="block text-[12px] font-semibold text-[#111827]"
                      >
                        Unit Penanggung Jawab
                      </label>
                      <select
                        id="monitoring-unit"
                        value={draftUnit}
                        disabled={!isOperator}
                        onChange={(e) => setDraftUnit(e.target.value)}
                        className="mt-1.5 min-h-[40px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] disabled:bg-[#F4F6F9]"
                      >
                        {unitOptions.map((unit) => (
                          <option key={unit} value={unit}>
                            {unit}
                          </option>
                        ))}
                      </select>
                    </div>

                    {/* State-Machine Status Transition Selector */}
                    <fieldset>
                      <legend className="text-[12px] font-semibold text-[#111827]">
                        Perbarui status sesuai urutan alur
                      </legend>
                      <p className="mt-0.5 text-[11px] text-[#596370]">
                        Transisi yang melompati tahapan otomatis dinonaktifkan untuk menjaga jejak
                        audit.
                      </p>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        {STATUSES.map((st) => {
                          const isCurrent = selectedComplaint.status === st;
                          const allowed = isTransitionAllowed(selectedComplaint.status, st);
                          const isSelectedTarget = targetStatus === st;

                          return (
                            <button
                              key={st}
                              type="button"
                              disabled={!isOperator || !allowed}
                              aria-pressed={isSelectedTarget}
                              onClick={() => setTargetStatus(st)}
                              title={
                                isCurrent
                                  ? 'Status saat ini'
                                  : !allowed
                                    ? `Tidak dapat berpindah langsung dari ${selectedComplaint.status} ke ${st}`
                                    : `Pindahkan ke ${st}`
                              }
                              className={`min-h-[40px] rounded-[6px] border px-2.5 py-1.5 text-left text-[12px] font-medium transition-colors duration-150 ${
                                isSelectedTarget
                                  ? 'border-[#163A5F] bg-[#163A5F] text-white'
                                  : isCurrent
                                    ? 'border-[#D9E0E8] bg-[#F4F6F9] text-[#596370] opacity-75'
                                    : allowed
                                      ? 'border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]'
                                      : 'border-[#E5EAF0] bg-[#FAFBFC] text-[#94A3B8] opacity-60'
                              }`}
                            >
                              <div className="truncate">{st}</div>
                              <div
                                className={`text-[10px] ${
                                  isSelectedTarget ? 'text-[#CBD5E1]' : 'text-[#596370]'
                                }`}
                              >
                                {isCurrent
                                  ? 'Status aktif'
                                  : allowed
                                    ? selectedComplaint.status === 'Menunggu Konfirmasi' &&
                                      st === 'Dalam Proses'
                                      ? 'Pengembalian / perbaikan'
                                      : 'Tahap berikutnya'
                                    : 'Terkunci urutan'}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </fieldset>

                    {/* Contextual inputs per valid transition */}
                    {selectedComplaint.status === 'Belum Ditindaklanjuti' &&
                      targetStatus === 'Dalam Proses' && (
                        <div>
                          <label
                            htmlFor="monitoring-assign-note"
                            className="block text-[12px] font-semibold text-[#111827]"
                          >
                            Catatan penugasan awal{' '}
                            <span className="font-normal text-[#596370]">(opsional)</span>
                          </label>
                          <textarea
                            id="monitoring-assign-note"
                            rows={2}
                            value={progressNote}
                            disabled={!isOperator}
                            onChange={(e) => setProgressNote(e.target.value)}
                            placeholder="Contoh: Jadwalkan survei lapangan dan koordinasi dengan kepala sekolah..."
                            className="mt-1.5 w-full rounded-[6px] border border-[#758394] bg-white p-2.5 text-[12px] text-[#111827] placeholder:text-[#596370] disabled:bg-[#F4F6F9]"
                          />
                        </div>
                      )}

                    {selectedComplaint.status === 'Dalam Proses' &&
                      targetStatus === 'Menunggu Konfirmasi' && (
                        <div>
                          <label
                            htmlFor="monitoring-progress-note"
                            className="block text-[12px] font-semibold text-[#111827]"
                          >
                            Catatan perkembangan penanganan{' '}
                            <span className="text-[#B42318]">*</span>
                          </label>
                          <textarea
                            id="monitoring-progress-note"
                            rows={3}
                            value={progressNote}
                            disabled={!isOperator}
                            onChange={(e) => setProgressNote(e.target.value)}
                            placeholder="Jelaskan tindakan lapangan yang telah dilakukan sebelum tahap konfirmasi..."
                            className="mt-1.5 w-full rounded-[6px] border border-[#758394] bg-white p-2.5 text-[12px] text-[#111827] placeholder:text-[#596370] disabled:bg-[#F4F6F9]"
                          />
                        </div>
                      )}

                    {selectedComplaint.status === 'Menunggu Konfirmasi' &&
                      targetStatus === 'Dalam Proses' && (
                        <div>
                          <label
                            htmlFor="monitoring-return-reason"
                            className="block text-[12px] font-semibold text-[#111827]"
                          >
                            Alasan pengembalian untuk perbaikan{' '}
                            <span className="text-[#B42318]">*</span>
                          </label>
                          <textarea
                            id="monitoring-return-reason"
                            rows={3}
                            value={returnReason}
                            disabled={!isOperator}
                            onChange={(e) => setReturnReason(e.target.value)}
                            placeholder="Jelaskan bagian tindak lanjut yang belum memadai sehingga perlu dikembalikan..."
                            className="mt-1.5 w-full rounded-[6px] border border-[#758394] bg-white p-2.5 text-[12px] text-[#111827] placeholder:text-[#596370] disabled:bg-[#F4F6F9]"
                          />
                        </div>
                      )}

                    {/* MANDATORY COMPLETION GATE for Selesai */}
                    {selectedComplaint.status === 'Menunggu Konfirmasi' &&
                      targetStatus === 'Selesai' && (
                        <div className="space-y-3 rounded-[8px] border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3.5">
                          <div className="flex items-center gap-2 text-[12px] font-semibold text-[#163A5F]">
                            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                            <span>Verifikasi Penyelesaian Wajib (Completion Gate)</span>
                          </div>

                          <div>
                            <label
                              htmlFor="monitoring-completion-photo"
                              className="block text-[12px] font-semibold text-[#111827]"
                            >
                              Foto bukti penyelesaian <span className="text-[#B42318]">*</span>
                            </label>
                            <input
                              ref={photoInputRef}
                              id="monitoring-completion-photo"
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              disabled={!isOperator}
                              onChange={handlePhotoSelect}
                              className="sr-only"
                            />
                            {!completionPhotoPreview ? (
                              <label
                                htmlFor="monitoring-completion-photo"
                                className={`mt-1.5 flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-[6px] border border-dashed border-[#758394] bg-white px-3 py-4 text-center transition-colors hover:border-[#163A5F] hover:bg-[#F8FAFC] ${
                                  !isOperator ? 'pointer-events-none opacity-60' : ''
                                }`}
                              >
                                <Camera className="h-5 w-5 text-[#163A5F]" aria-hidden="true" />
                                <span className="text-[12px] font-medium text-[#111827]">
                                  Klik untuk unggah foto bukti lapangan
                                </span>
                                <span className="text-[11px] text-[#596370]">
                                  Format JPG, PNG, atau WEBP · Maks. 5 MB
                                </span>
                              </label>
                            ) : (
                              <div className="mt-1.5 rounded-[6px] border border-[#CBD5E1] bg-white p-2.5">
                                <img
                                  src={completionPhotoPreview}
                                  alt="Pratinjau foto bukti penyelesaian"
                                  className="max-h-44 w-full rounded-[5px] border border-[#E5EAF0] object-cover"
                                />
                                <div className="mt-2 flex items-center justify-between gap-2 text-[11px]">
                                  <span className="truncate font-medium text-[#111827]">
                                    {completionPhotoFile?.name} (
                                    {Math.max(1, Math.round((completionPhotoFile?.size || 0) / 1024))}{' '}
                                    KB)
                                  </span>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <label
                                      htmlFor="monitoring-completion-photo"
                                      className="cursor-pointer rounded-[4px] border border-[#CBD5E1] bg-white px-2 py-1 font-medium text-[#163A5F] hover:bg-[#F4F6F9]"
                                    >
                                      Ganti
                                    </label>
                                    <button
                                      type="button"
                                      onClick={handleRemovePhoto}
                                      className="inline-flex items-center gap-1 rounded-[4px] border border-[#FECDCA] bg-[#FEF3F2] px-2 py-1 font-medium text-[#B42318] hover:bg-[#FEE4E2]"
                                    >
                                      <Trash2 className="h-3 w-3" aria-hidden="true" />
                                      <span>Hapus</span>
                                    </button>
                                  </div>
                                </div>
                              </div>
                            )}
                            {completionPhotoError && (
                              <p className="mt-1 text-[11px] font-medium text-[#B42318]">
                                {completionPhotoError}
                              </p>
                            )}
                          </div>

                          <div>
                            <label
                              htmlFor="monitoring-completion-note"
                              className="block text-[12px] font-semibold text-[#111827]"
                            >
                              Catatan hasil penanganan <span className="text-[#B42318]">*</span>
                            </label>
                            <textarea
                              id="monitoring-completion-note"
                              rows={3}
                              value={completionNote}
                              disabled={!isOperator}
                              onChange={(e) => setCompletionNote(e.target.value)}
                              placeholder="Tuliskan bukti atau ringkasan hasil penyelesaian di lapangan..."
                              className="mt-1.5 w-full rounded-[6px] border border-[#758394] bg-white p-2.5 text-[12px] text-[#111827] placeholder:text-[#596370] disabled:bg-[#F4F6F9]"
                            />
                          </div>

                          <label className="flex items-start gap-2.5 text-[12px] leading-snug text-[#111827]">
                            <input
                              type="checkbox"
                              checked={completionVerified}
                              disabled={!isOperator}
                              onChange={(e) => setCompletionVerified(e.target.checked)}
                              className="mt-0.5 h-4 w-4 shrink-0 accent-[#163A5F]"
                            />
                            <span>
                              Saya mengonfirmasi hasil penanganan telah diverifikasi sesuai laporan
                            </span>
                          </label>
                        </div>
                      )}

                    <div className="space-y-2">
                      <button
                        type="submit"
                        disabled={!isOperator || isSaving || !validationCheck.valid}
                        className="min-h-[40px] w-full rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47] disabled:opacity-55"
                      >
                        {isSaving ? 'Menyimpan pembaruan...' : 'Simpan pembaruan'}
                      </button>

                      {isOperator && !validationCheck.valid && validationCheck.message && (
                        <p className="text-[12px] text-[#92400E]">{validationCheck.message}</p>
                      )}
                    </div>
                  </form>
                )}

                {/* Chronological Audit History */}
                <div className="border-t border-[#E5EAF0] pt-4">
                  <h3 className="font-display text-[13px] font-semibold text-[#111827]">
                    Riwayat penanganan ({selectedComplaint.history?.length || 0})
                  </h3>
                  <ol className="mt-2.5 max-h-[220px] space-y-2.5 overflow-y-auto border-l border-[#D9E0E8] pl-3.5">
                    {[...(selectedComplaint.history || [])].reverse().map((entry, idx) => (
                      <li key={`${entry.time}-${idx}`} className="text-[12px]">
                        <p className="font-medium text-[#111827]">{entry.action}</p>
                        <p className="mt-0.5 text-[11px] text-[#596370]">
                          {entry.actor} · {formatDateTimeId(entry.time)}
                        </p>
                      </li>
                    ))}
                  </ol>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
