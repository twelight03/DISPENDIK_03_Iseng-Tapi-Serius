import { useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { CHANNELS } from '../data/referenceData';
import { createComplaint, importComplaintsBatch } from '../services/lenteraApi';
import {
  buildSampleCsvContent,
  extractAndValidateSheet,
  readSpreadsheetWorkbook,
  SAMPLE_IMPORT_ROWS,
  validateImportRows,
} from '../utils/spreadsheetParser';
import { formatDateTimeId } from '../utils/formatters';
import {
  ConfidenceTierBadge,
  PriorityBadge,
  SimulationBadge,
} from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';
import { AllComplaintsTab } from '../components/ingestion/AllComplaintsTab';

const DEFAULT_DATETIME = '2026-12-08T10:30';

const DEMO_SCENARIOS = [
  {
    id: 'mudah',
    label: 'Kasus Mudah',
    badge: 'Jelas & spesifik',
    badgeClass: 'border-[#A7F3D0] bg-[#ECFDF5] text-[#0E6245]',
    activeClass: 'border-[#163A5F] bg-[#EBF1F7]/70 ring-1 ring-inset ring-[#163A5F]/20',
    description: 'Aduan memiliki informasi yang jelas, spesifik, dan mudah diidentifikasi.',
    channel: 'WargaKu',
    originalChannelId: 'WG-2026-0921',
    rawText:
      'Saya ingin melaporkan kondisi toilet siswa di SMP Negeri 2 Surabaya yang rusak. Beberapa pintu toilet tidak dapat dikunci, saluran air tersumbat, dan kebersihannya kurang terjaga. Mohon pihak sekolah dan Dinas Pendidikan segera melakukan perbaikan karena kondisi tersebut mengganggu kenyamanan siswa.',
  },
  {
    id: 'sulit',
    label: 'Kasus Sulit',
    badge: 'Ambigu / multi-isu',
    badgeClass: 'border-[#FDE68A] bg-[#FEF9EC] text-[#92400E]',
    activeClass: 'border-[#B45309] bg-[#FEF9EC]/75 ring-1 ring-inset ring-[#B45309]/20',
    description:
      'Aduan memiliki informasi ambigu, konteks kurang lengkap, atau melibatkan lebih dari satu permasalahan.',
    channel: 'Hotline Lapor Cak Eri',
    originalChannelId: '',
    rawText:
      'Saya merasa kegiatan belajar di sekolah semakin tidak nyaman. Beberapa guru sering mengubah jadwal secara mendadak, sementara ada juga guru yang jarang masuk kelas. Ketika siswa mencoba menyampaikan keluhan, tidak ada kejelasan tindak lanjut dari pihak sekolah. Saya juga mendengar beberapa siswa mengalami hal serupa, tetapi belum tahu apakah masalah ini berkaitan dengan kebijakan sekolah atau pihak lain.',
  },
];

export function IngestionPage({ complaints, onAddComplaints, onSelectComplaint }) {
  const { isOperator } = useRole();
  const [pageTab, setPageTab] = useState('input');
  const [mode, setMode] = useState('manual');

  // Manual form state
  const [selectedScenario, setSelectedScenario] = useState(null);
  const [channel, setChannel] = useState('WargaKu');
  const [reportedAt, setReportedAt] = useState(DEFAULT_DATETIME);
  const [originalChannelId, setOriginalChannelId] = useState('');
  const [rawText, setRawText] = useState('');
  const [fieldErrors, setFieldErrors] = useState({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);
  const [lastCreated, setLastCreated] = useState(null);
  const rawTextRef = useRef(null);

  // Import CSV/XLSX state
  const [workbookRef, setWorkbookRef] = useState(null);
  const [fileName, setFileName] = useState('');
  const [sheetNames, setSheetNames] = useState([]);
  const [selectedSheet, setSelectedSheet] = useState('');
  const [fallbackChannel, setFallbackChannel] = useState('auto');
  const [importValidation, setImportValidation] = useState(null);
  const [importError, setImportError] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState(null);

  // Queue filter & sort state
  const [queueFilter, setQueueFilter] = useState('all');
  const [queueSort, setQueueSort] = useState('newest');

  const duplicateCount = useMemo(
    () => complaints.filter((c) => Boolean(c.potentialDuplicateOf)).length,
    [complaints]
  );

  const queueItems = useMemo(() => {
    const base =
      queueFilter === 'duplicates'
        ? complaints.filter((c) => Boolean(c.potentialDuplicateOf))
        : [...complaints];

    return base.sort((a, b) => {
      if (queueSort === 'priority-desc') {
        return (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
      }
      if (queueSort === 'priority-asc') {
        return (a.priorityScore ?? 0) - (b.priorityScore ?? 0);
      }
      return new Date(b.reportedAt) - new Date(a.reportedAt);
    });
  }, [complaints, queueFilter, queueSort]);

  const queuePagination = usePagination(queueItems, 10);

  const handleResetManual = () => {
    setSelectedScenario(null);
    setChannel('WargaKu');
    setReportedAt(DEFAULT_DATETIME);
    setOriginalChannelId('');
    setRawText('');
    setFieldErrors({});
    setSubmitError(null);
  };

  const handleSelectScenario = (scenario) => {
    if (!isOperator) return;
    setSelectedScenario(scenario.id);
    setChannel(scenario.channel);
    setOriginalChannelId(scenario.originalChannelId);
    setRawText(scenario.rawText);
    setFieldErrors({});
    setSubmitError(null);
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    if (!isOperator) return;

    const errors = {};
    if (!reportedAt) {
      errors.reportedAt = 'Tanggal dan waktu laporan wajib diisi.';
    }
    if (rawText.trim().length < 10) {
      errors.rawText = 'Isi laporan warga wajib diisi minimal 10 karakter sebelum diproses.';
    }

    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.rawText) rawTextRef.current?.focus();
      return;
    }

    setFieldErrors({});
    setSubmitError(null);
    setIsSubmitting(true);

    try {
      const isoDate = reportedAt.length === 16 ? `${reportedAt}:00+07:00` : reportedAt;
      const res = await createComplaint(
        {
          channel,
          reportedAt: isoDate,
          originalChannelId: originalChannelId.trim() || null,
          rawText: rawText.trim(),
        },
        complaints
      );
      if (res?.data) {
        onAddComplaints([res.data]);
        setLastCreated(res.data);
        setOriginalChannelId('');
        setRawText('');
      }
    } catch (err) {
      setSubmitError(err?.message || 'Gagal menyimpan dan mengklasifikasikan laporan.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleFileChange = async (event) => {
    const file = event.target.files?.[0];
    setImportError(null);
    setImportSuccess(null);
    setImportValidation(null);
    setWorkbookRef(null);
    setSheetNames([]);
    setSelectedSheet('');

    if (!file) return;
    setFileName(file.name);

    try {
      const parsed = await readSpreadsheetWorkbook(file);
      setWorkbookRef(parsed.workbook);
      setSheetNames(parsed.sheetNames);
      setSelectedSheet(parsed.defaultSheet);

      const validation = extractAndValidateSheet(
        parsed.workbook,
        parsed.defaultSheet,
        fallbackChannel
      );
      setImportValidation(validation);
    } catch (err) {
      setImportError(err?.message || 'Gagal membaca berkas CSV/Excel.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSheetChange = (nextSheet) => {
    setSelectedSheet(nextSheet);
    setImportError(null);
    setImportSuccess(null);
    if (!workbookRef) return;
    try {
      const validation = extractAndValidateSheet(workbookRef, nextSheet, fallbackChannel);
      setImportValidation(validation);
    } catch (err) {
      setImportValidation(null);
      setImportError(err?.message || 'Gagal membaca sheet yang dipilih.');
    }
  };

  const handleFallbackChannelChange = (nextChannel) => {
    setFallbackChannel(nextChannel);
    if (!workbookRef || !selectedSheet) return;
    setImportError(null);
    try {
      const validation = extractAndValidateSheet(workbookRef, selectedSheet, nextChannel);
      setImportValidation(validation);
    } catch (err) {
      setImportValidation(null);
      setImportError(err?.message || 'Gagal memvalidasi ulang dengan kanal terpilih.');
    }
  };

  const handleDownloadTemplateCsv = () => {
    const csv = buildSampleCsvContent();
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'template-impor-aduan-lentera.csv';
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const handleLoadSampleBatch = () => {
    setImportError(null);
    setImportSuccess(null);
    setWorkbookRef(null);
    setSheetNames([]);
    setSelectedSheet('');
    setFileName('contoh-aduan-4-kanal-simulasi.xlsx (Simulasi)');
    setImportValidation(validateImportRows(SAMPLE_IMPORT_ROWS, fallbackChannel));
  };

  const handleConfirmImport = async () => {
    if (!isOperator || !importValidation?.validRows?.length) return;
    setIsImporting(true);
    setImportError(null);
    try {
      const res = await importComplaintsBatch(importValidation.validRows, complaints);
      if (res?.data?.length) {
        onAddComplaints(res.data);
        setImportSuccess({
          count: res.data.length,
          firstId: res.data[0].id,
          duplicateFlags: res.data.filter((r) => Boolean(r.potentialDuplicateOf)).length,
        });
        setImportValidation(null);
        setFileName('');
        setSheetNames([]);
        setSelectedSheet('');
      }
    } catch (err) {
      setImportError(err?.message || 'Gagal mengimpor baris data ke sistem.');
    } finally {
      setIsImporting(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 border-b border-[#E5EAF0] pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
            Data Aduan &amp; Penghimpunan Lintas Kanal
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Himpun laporan dari 4 kanal resmi atau jelajahi seluruh arsip aduan hingga subkategori
            dengan filter checkbox.
          </p>
        </div>

        <div
          role="tablist"
          aria-label="Pilih tampilan Data Aduan"
          className="inline-flex rounded-[8px] border border-[#D9E0E8] bg-[#F4F6F9] p-1"
        >
          <button
            type="button"
            role="tab"
            aria-selected={pageTab === 'input'}
            onClick={() => setPageTab('input')}
            className={`min-h-[36px] rounded-[6px] px-3.5 text-[12px] font-medium transition-colors ${
              pageTab === 'input'
                ? 'bg-white text-[#163A5F] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Input &amp; Impor
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={pageTab === 'all'}
            onClick={() => setPageTab('all')}
            className={`min-h-[36px] rounded-[6px] px-3.5 text-[12px] font-medium transition-colors ${
              pageTab === 'all'
                ? 'bg-white text-[#163A5F] shadow-xs'
                : 'text-[#4B5563] hover:text-[#111827]'
            }`}
          >
            Semua Data Aduan ({complaints.length})
          </button>
        </div>
      </div>

      {pageTab === 'all' ? (
        <AllComplaintsTab complaints={complaints} onSelectComplaint={onSelectComplaint} />
      ) : (
        <>
          {!isOperator && (
            <div
              role="status"
              className="rounded-[8px] border border-[#FDE68A] bg-[#FEF9EC] px-4 py-3 text-[13px] text-[#92400E]"
            >
              <strong>Mode tinjauan pimpinan:</strong> Penambahan atau impor data aduan hanya dapat
              dilakukan oleh <strong>Operator Dispendik</strong>. Beralih ke peran Operator di topbar
              untuk mencoba input.
            </div>
          )}

          {/* 2-Column Split Workspace (7fr : 5fr) */}
          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Left 7 cols: Input Manual / Import CSV-XLSX */}
        <section
          aria-label="Formulir penghimpunan data aduan"
          className="lentera-panel overflow-hidden xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
            <div
              role="tablist"
              aria-label="Pilih metode input data"
              className="inline-flex rounded-[6px] border border-[#D9E0E8] bg-white p-0.5"
            >
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'manual'}
                onClick={() => setMode('manual')}
                className={`min-h-[34px] rounded-[4px] px-3.5 text-[12px] font-medium transition-colors duration-150 ${
                  mode === 'manual'
                    ? 'bg-[#163A5F] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Input manual
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mode === 'import'}
                onClick={() => setMode('import')}
                className={`min-h-[34px] rounded-[4px] px-3.5 text-[12px] font-medium transition-colors duration-150 ${
                  mode === 'import'
                    ? 'bg-[#163A5F] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Impor CSV / Excel
              </button>
            </div>

            {mode === 'manual' && (
              <span className="text-[11px] font-medium text-[#596370]">
                Pilih skenario demo di bawah atau isi manual
              </span>
            )}
          </div>

          {mode === 'manual' ? (
            <form onSubmit={handleManualSubmit} noValidate className="space-y-4 p-5">
              {/* Pilihan Skenario Aduan (Kasus Mudah vs Kasus Sulit) */}
              <div className="rounded-[8px] border border-[#E2E8F0] bg-[#F8FAFC] p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-display text-[13px] font-semibold text-[#111827]">
                      Pilihan Skenario Aduan (Simulasi Demo)
                    </h2>
                    <p className="text-[11px] text-[#596370]">
                      Pilih salah satu skenario untuk mengisi teks aduan otomatis. Teks tetap dapat
                      diedit sebelum diproses.
                    </p>
                  </div>
                  {selectedScenario && (
                    <button
                      type="button"
                      disabled={!isOperator}
                      onClick={handleResetManual}
                      className="text-[11px] font-medium text-[#4B5563] underline-offset-2 hover:text-[#111827] hover:underline disabled:opacity-50"
                    >
                      Kosongkan
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {DEMO_SCENARIOS.map((scenario) => {
                    const isActive = selectedScenario === scenario.id;
                    return (
                      <button
                        key={scenario.id}
                        type="button"
                        disabled={!isOperator}
                        aria-pressed={isActive}
                        onClick={() => handleSelectScenario(scenario)}
                        className={`flex flex-col rounded-[8px] border p-3 text-left transition-colors duration-150 disabled:opacity-60 ${
                          isActive
                            ? scenario.activeClass
                            : 'border-[#D9E0E8] bg-white hover:border-[#94A3B8] hover:bg-[#FAFBFC]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-display text-[13px] font-semibold text-[#111827]">
                            {scenario.label}
                          </span>
                          <span
                            className={`rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold ${scenario.badgeClass}`}
                          >
                            {scenario.badge}
                          </span>
                        </div>
                        <p className="mt-1.5 text-[11px] leading-relaxed text-[#4B5563]">
                          {scenario.description}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {submitError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[12px] text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{submitError}</span>
                </div>
              )}

              {lastCreated && (() => {
                const needsReview =
                  lastCreated.verificationStatus === 'Perlu Tinjauan' ||
                  lastCreated.confidenceScore < 0.8 ||
                  !lastCreated.npsn;
                return (
                  <div
                    role="status"
                    aria-live="polite"
                    className={`rounded-[8px] border p-3.5 text-[12px] ${
                      needsReview
                        ? 'border-[#FDE68A] bg-[#FEF9EC] text-[#92400E]'
                        : 'border-[#A7F3D0] bg-[#ECFDF5] text-[#0E6245]'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 font-semibold">
                        {needsReview ? (
                          <AlertTriangle className="h-4 w-4 shrink-0 text-[#B45309]" aria-hidden="true" />
                        ) : (
                          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                        )}
                        <span>
                          Aduan <span className="font-mono-code">{lastCreated.id}</span> berhasil
                          disimpan dan diklasifikasikan
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onSelectComplaint(lastCreated)}
                          className="rounded-[5px] border border-[#CBD5E1] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#111827] hover:bg-[#F8FAFC]"
                        >
                          Lihat detail hasil
                        </button>
                        {needsReview && (
                          <Link
                            to="/klasifikasi"
                            className="inline-flex items-center gap-1 rounded-[5px] bg-[#163A5F] px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-[#0F2A47]"
                          >
                            <span>Periksa di Klasifikasi</span>
                            <ArrowRight className="h-3 w-3" aria-hidden="true" />
                          </Link>
                        )}
                      </div>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <ConfidenceTierBadge
                        tier={lastCreated.confidenceTier}
                        score={lastCreated.confidenceScore}
                      />
                      <PriorityBadge priority={lastCreated.priority} />
                      <span
                        className={`inline-flex items-center rounded-[4px] border px-2 py-0.5 text-[11px] font-medium ${
                          needsReview
                            ? 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]'
                            : 'border-[#A7F3D0] bg-white text-[#0E6245]'
                        }`}
                      >
                        {lastCreated.verificationStatus}
                      </span>
                    </div>

                    <p className="mt-2 leading-relaxed text-[#111827]">
                      Kategori: <strong>{lastCreated.category}</strong> ({lastCreated.subcategory}) ·
                      Objek: <strong>{lastCreated.schoolName || lastCreated.objectScope}</strong>
                      {lastCreated.npsn ? ` (NPSN ${lastCreated.npsn})` : ''} · Kewenangan:{' '}
                      <strong>{lastCreated.priorityBreakdown?.authorityLabel}</strong>
                      {lastCreated.potentialDuplicateOf
                        ? ` · Ditandai diduga mirip ${lastCreated.potentialDuplicateOf}`
                        : ''}
                    </p>

                    {needsReview && (
                      <div className="mt-2 rounded-[6px] border border-[#FDE68A] bg-white/80 px-3 py-2 text-[11px] leading-relaxed text-[#7A271A]">
                        <strong>Membutuhkan verifikasi / pemeriksaan operator:</strong>{' '}
                        {!lastCreated.npsn
                          ? 'Lokasi sekolah belum teridentifikasi, terdapat indikasi lebih dari satu permasalahan, atau kewenangan penanganan belum dapat dipastikan.'
                          : 'Keyakinan klasifikasi di bawah ambang tinggi sehingga perlu konfirmasi kategori oleh operator.'}
                      </div>
                    )}
                  </div>
                );
              })()}

              <fieldset>
                <legend className="text-[12px] font-semibold text-[#111827]">
                  Kanal sumber pengaduan <span className="text-[#B42318]">*</span>
                </legend>
                <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {CHANNELS.map((ch) => {
                    const checked = channel === ch;
                    return (
                      <label
                        key={ch}
                        className={`flex min-h-[42px] items-center gap-2.5 rounded-[6px] border px-3 py-2 text-[13px] transition-colors duration-150 ${
                          checked
                            ? 'border-[#163A5F] bg-[#EBF1F7]/65 font-semibold text-[#163A5F]'
                            : 'border-[#D9E0E8] bg-white font-medium text-[#111827] hover:bg-[#F8FAFC]'
                        }`}
                      >
                        <input
                          type="radio"
                          name="channel"
                          value={ch}
                          checked={checked}
                          disabled={!isOperator}
                          onChange={() => setChannel(ch)}
                          className="h-4 w-4 accent-[#163A5F]"
                        />
                        <span className="truncate">{ch}</span>
                      </label>
                    );
                  })}
                </div>
              </fieldset>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="manual-reported-at"
                    className="block text-[12px] font-semibold text-[#111827]"
                  >
                    Tanggal &amp; waktu laporan <span className="text-[#B42318]">*</span>
                  </label>
                  <input
                    id="manual-reported-at"
                    type="datetime-local"
                    value={reportedAt}
                    disabled={!isOperator}
                    onChange={(e) => {
                      setReportedAt(e.target.value);
                      setFieldErrors((prev) => ({ ...prev, reportedAt: undefined }));
                    }}
                    className={`mt-1.5 min-h-[40px] w-full rounded-[6px] border bg-white px-3 text-[13px] text-[#111827] ${
                      fieldErrors.reportedAt ? 'border-[#B42318]' : 'border-[#758394]'
                    }`}
                  />
                  {fieldErrors.reportedAt && (
                    <p className="mt-1 text-[12px] text-[#B42318]">{fieldErrors.reportedAt}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="manual-original-id"
                    className="block text-[12px] font-semibold text-[#111827]"
                  >
                    ID laporan kanal asli <span className="font-normal text-[#596370]">(opsional)</span>
                  </label>
                  <input
                    id="manual-original-id"
                    type="text"
                    value={originalChannelId}
                    disabled={!isOperator}
                    onChange={(e) => setOriginalChannelId(e.target.value)}
                    placeholder="Contoh: WG-2026-0921"
                    className="font-mono-code mt-1.5 min-h-[40px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] placeholder:font-sans placeholder:text-[#596370]"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <label
                    htmlFor="manual-raw-text"
                    className="block text-[12px] font-semibold text-[#111827]"
                  >
                    Isi laporan warga (teks bebas) <span className="text-[#B42318]">*</span>
                  </label>
                  <span className="font-mono-code text-[11px] text-[#596370]">
                    {rawText.trim().length} karakter
                  </span>
                </div>
                <textarea
                  ref={rawTextRef}
                  id="manual-raw-text"
                  rows={4}
                  value={rawText}
                  disabled={!isOperator}
                  onChange={(e) => {
                    setRawText(e.target.value);
                    setFieldErrors((prev) => ({ ...prev, rawText: undefined }));
                  }}
                  placeholder="Tuliskan atau tempel isi pengaduan warga apa adanya (misalnya menyebut nama sekolah, fasilitas, pungutan, atau perundungan)..."
                  className={`mt-1.5 w-full rounded-[6px] border bg-white p-3 text-[13px] leading-relaxed text-[#111827] placeholder:text-[#596370] ${
                    fieldErrors.rawText ? 'border-[#B42318]' : 'border-[#758394]'
                  }`}
                />
                {fieldErrors.rawText ? (
                  <p className="mt-1 text-[12px] text-[#B42318]">{fieldErrors.rawText}</p>
                ) : (
                  <p className="mt-1 text-[12px] text-[#596370]">
                    Teks asli pelapor selalu disimpan utuh sebagai sumber informasi dan tidak
                    ditimpa oleh hasil preprocessing NLP.
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#E5EAF0] pt-4">
                <button
                  type="button"
                  disabled={!isOperator || isSubmitting}
                  onClick={handleResetManual}
                  className="min-h-[40px] rounded-[6px] border border-[#758394] bg-white px-4 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F4F6F9] disabled:opacity-55"
                >
                  Reset formulir
                </button>
                <button
                  type="submit"
                  disabled={!isOperator || isSubmitting}
                  className="min-h-[40px] rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47] disabled:opacity-55"
                >
                  {isSubmitting ? 'Memproses klasifikasi...' : 'Simpan dan klasifikasikan'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-4 p-5">
              {/* Kanal default berkas (untuk file ekspor tunggal tanpa kolom kanal) */}
              <div className="rounded-[8px] border border-[#E5EAF0] bg-[#F8FAFC] p-3.5">
                <label
                  htmlFor="import-fallback-channel"
                  className="block text-[12px] font-semibold text-[#111827]"
                >
                  Sumber kanal berkas (Normalisasi lintas 4 platform)
                </label>
                <div className="mt-1.5 flex flex-col gap-2 sm:flex-row sm:items-center">
                  <select
                    id="import-fallback-channel"
                    value={fallbackChannel}
                    disabled={!isOperator}
                    onChange={(e) => handleFallbackChannelChange(e.target.value)}
                    className="min-h-[38px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[12px] text-[#111827] sm:max-w-[280px]"
                  >
                    <option value="auto">Deteksi otomatis dari kolom kanal</option>
                    {CHANNELS.map((ch) => (
                      <option key={ch} value={ch}>
                        Tetapkan semua baris sebagai: {ch}
                      </option>
                    ))}
                  </select>
                  <span className="text-[11px] text-[#596370]">
                    Pilih kanal jika berkas ekspor berasal dari 1 platform tanpa kolom kanal.
                  </span>
                </div>
              </div>

              <div className="rounded-[8px] border border-dashed border-[#758394] bg-[#FAFBFC] p-5 text-center">
                <FileSpreadsheet
                  className="mx-auto h-7 w-7 text-[#163A5F]"
                  aria-hidden="true"
                />
                <p className="mt-2 text-[13px] font-semibold text-[#111827]">
                  Unggah berkas laporan (.csv atau .xlsx)
                </p>
                <p className="mx-auto mt-1 max-w-[60ch] text-[12px] text-[#4B5563]">
                  Otomatis mengenali 10 variabel lintas kanal (<strong>Tanggal laporan</strong>,{' '}
                  <strong>Isi laporan</strong>, ID tiket, Nama pelapor, Kategori, Lokasi kejadian,
                  OPD/Instansi tujuan, Lampiran, Status, dan Riwayat). Maksimal{' '}
                  <strong className="text-[#111827]">5 MB</strong> dan{' '}
                  <strong className="text-[#111827]">2.000 baris</strong>.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <label
                    className={`inline-flex min-h-[40px] items-center gap-2 rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47] ${
                      !isOperator ? 'pointer-events-none opacity-55' : ''
                    }`}
                  >
                    <Upload className="h-4 w-4" aria-hidden="true" />
                    <span>Pilih berkas .csv / .xlsx</span>
                    <input
                      type="file"
                      accept=".csv,.xlsx"
                      disabled={!isOperator}
                      onChange={handleFileChange}
                      className="sr-only"
                    />
                  </label>

                  <button
                    type="button"
                    disabled={!isOperator}
                    onClick={handleLoadSampleBatch}
                    className="min-h-[40px] rounded-[6px] border border-[#758394] bg-white px-3.5 py-2 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9] disabled:opacity-55"
                  >
                    Muat contoh 4 kanal
                  </button>

                  <button
                    type="button"
                    onClick={handleDownloadTemplateCsv}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border border-[#D9E0E8] bg-white px-3.5 py-2 text-[12px] font-medium text-[#163A5F] hover:bg-[#EBF1F7]"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Unduh template CSV</span>
                  </button>
                </div>
              </div>

              {importError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3.5 py-2.5 text-[12px] text-[#B42318]"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{importError}</span>
                </div>
              )}

              {importSuccess && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-[12px] text-[#0E6245]"
                >
                  <div className="flex items-center gap-2 font-semibold">
                    <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      {importSuccess.count} baris laporan berhasil diimpor dan diklasifikasikan
                      (mulai <span className="font-mono-code">{importSuccess.firstId}</span>).
                    </span>
                  </div>
                  {importSuccess.duplicateFlags > 0 && (
                    <p className="mt-1 text-[#065F46]">
                      {importSuccess.duplicateFlags} laporan ditandai memiliki indikasi kemiripan
                      untuk ditinjau operator pada Antrean Validasi Masuk.
                    </p>
                  )}
                </div>
              )}

              {sheetNames.length > 1 && (
                <div className="rounded-[6px] border border-[#D9E0E8] bg-white p-3.5">
                  <label
                    htmlFor="xlsx-sheet-selector"
                    className="block text-[12px] font-semibold text-[#111827]"
                  >
                    Berkas Excel memiliki {sheetNames.length} sheet. Pilih sheet target:
                  </label>
                  <select
                    id="xlsx-sheet-selector"
                    value={selectedSheet}
                    onChange={(e) => handleSheetChange(e.target.value)}
                    className="mt-1.5 min-h-[38px] w-full max-w-[320px] rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827]"
                  >
                    {sheetNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {importValidation && (
                <div className="space-y-3 rounded-[8px] border border-[#D9E0E8] bg-white p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="text-[13px] font-semibold text-[#111827]">{fileName}</div>
                      <div className="mt-0.5 text-[12px] text-[#4B5563]">
                        <strong className="font-mono-code text-[#0E6245]">
                          {importValidation.validRows.length}
                        </strong>{' '}
                        baris valid ·{' '}
                        <strong className="font-mono-code text-[#B42318]">
                          {importValidation.invalidRows.length}
                        </strong>{' '}
                        baris bermasalah
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        !isOperator || isImporting || importValidation.validRows.length === 0
                      }
                      onClick={handleConfirmImport}
                      className="min-h-[38px] rounded-[6px] bg-[#163A5F] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0F2A47] disabled:opacity-55"
                    >
                      {isImporting
                        ? 'Mengimpor...'
                        : `Impor ${importValidation.validRows.length} baris valid`}
                    </button>
                  </div>

                  {/* Pemetaan kolom otomatis lintas 4 kanal */}
                  {importValidation.columnMapping?.matched?.length > 0 && (
                    <div className="rounded-[6px] border border-[#E5EAF0] bg-[#FAFBFC] p-3 text-[11px]">
                      <div className="font-semibold text-[#111827]">
                        Kolom terdeteksi &amp; dinormalisasi otomatis (
                        {importValidation.columnMapping.matched.length} variabel):
                      </div>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {importValidation.columnMapping.matched.map((m) => (
                          <span
                            key={`${m.originalHeader}-${m.canonicalKey}`}
                            className="inline-flex items-center gap-1 rounded-[4px] border border-[#D9E0E8] bg-white px-2 py-0.5 text-[#4B5563]"
                          >
                            <span className="font-medium text-[#111827]">{m.originalHeader}</span>
                            <span className="text-[#596370]">→</span>
                            <span className="font-mono-code text-[#163A5F]">{m.canonicalKey}</span>
                          </span>
                        ))}
                      </div>
                      {importValidation.columnMapping.unmapped?.length > 0 && (
                        <p className="mt-1.5 text-[#596370]">
                          Kolom spesifik kanal lain tersimpan utuh di{' '}
                          <span className="font-mono-code">rawPayload</span>:{' '}
                          {importValidation.columnMapping.unmapped.join(', ')}
                        </p>
                      )}
                    </div>
                  )}

                  {importValidation.invalidRows.length > 0 && (
                    <div className="rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] p-3 text-[12px] text-[#B42318]">
                      <div className="font-semibold">
                        Baris bermasalah (dilewati otomatis agar tidak memblokir baris valid):
                      </div>
                      <ul className="mt-1.5 list-disc space-y-1 pl-4">
                        {importValidation.invalidRows.slice(0, 5).map((row) => (
                          <li key={row.rowNumber}>
                            Baris {row.rowNumber}: {row.errors.join('; ')}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {importValidation.validRows.length > 0 && (
                    <div className="overflow-x-auto rounded-[6px] border border-[#E5EAF0]">
                      <table className="w-full min-w-[460px] border-collapse text-left text-[12px]">
                        <thead>
                          <tr className="border-b border-[#E5EAF0] bg-[#F8FAFC] font-semibold text-[#4B5563]">
                            <th scope="col" className="px-3 py-2">
                              Kanal
                            </th>
                            <th scope="col" className="px-3 py-2">
                              Sekolah / NPSN
                            </th>
                            <th scope="col" className="px-3 py-2">
                              Isi Laporan
                            </th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EEF2F6]">
                          {importValidation.validRows.slice(0, 5).map((row, idx) => (
                            <tr key={`${row.channel}-${idx}`} className="bg-white">
                              <td className="px-3 py-2 font-medium whitespace-nowrap text-[#111827]">
                                {row.channel}
                              </td>
                              <td className="px-3 py-2 whitespace-nowrap text-[#4B5563]">
                                {row.schoolName || '-'}
                              </td>
                              <td className="max-w-[260px] truncate px-3 py-2 text-[#4B5563]">
                                {row.rawText}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>

        {/* Right 5 cols: Antrean Validasi Masuk */}
        <aside
          aria-labelledby="validation-queue-heading"
          className="lentera-panel flex flex-col overflow-hidden xl:col-span-5"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF0] bg-[#F8FAFC] px-4 py-3.5">
            <div>
              <h2
                id="validation-queue-heading"
                className="font-display text-[14px] font-semibold text-[#111827]"
              >
                Antrean Validasi Masuk
              </h2>
              <p className="text-[11px] text-[#596370]">
                Penandaan ID internal &amp; indikasi laporan ganda tanpa penggabungan otomatis
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF0] bg-white px-4 py-2.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                aria-pressed={queueFilter === 'all'}
                onClick={() => setQueueFilter('all')}
                className={`min-h-[30px] rounded-[4px] px-2.5 text-[12px] font-medium ${
                  queueFilter === 'all'
                    ? 'bg-[#EBF1F7] text-[#163A5F]'
                    : 'text-[#4B5563] hover:bg-[#F4F6F9]'
                }`}
              >
                Semua ({complaints.length})
              </button>
              <button
                type="button"
                aria-pressed={queueFilter === 'duplicates'}
                onClick={() => setQueueFilter('duplicates')}
                className={`min-h-[30px] rounded-[4px] px-2.5 text-[12px] font-medium ${
                  queueFilter === 'duplicates'
                    ? 'bg-[#FEF9EC] text-[#92400E]'
                    : 'text-[#4B5563] hover:bg-[#F4F6F9]'
                }`}
              >
                Duplikat ({duplicateCount})
              </button>
            </div>
            <select
              aria-label="Urutkan antrean masuk"
              value={queueSort}
              onChange={(e) => setQueueSort(e.target.value)}
              className="min-h-[30px] rounded-[5px] border border-[#CBD5E1] bg-white px-2 text-[11px] font-medium text-[#111827]"
            >
              <option value="newest">Terbaru</option>
              <option value="priority-desc">Prioritas: Tinggi → Rendah</option>
              <option value="priority-asc">Prioritas: Rendah → Tinggi</option>
            </select>
          </div>

          {queueItems.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-[#4B5563]">
              Tidak ada laporan pada filter antrean ini.
            </div>
          ) : (
            <>
              <ul className="max-h-[540px] divide-y divide-[#EEF2F6] overflow-y-auto">
                {queuePagination.paginatedItems.map((item) => (
                <li key={item.id} className="p-4 hover:bg-[#F8FAFC]">
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectComplaint(item)}
                      className="font-mono-code text-[12px] font-semibold text-[#163A5F] underline-offset-2 hover:underline"
                    >
                      {item.id}
                    </button>
                    <span className="text-[11px] text-[#596370]">
                      {formatDateTimeId(item.reportedAt)}
                    </span>
                  </div>

                  <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-[#4B5563]">
                    <span className="font-medium text-[#111827]">{item.channel}</span>
                    <span>·</span>
                    <span>{item.schoolName || item.objectScope}</span>
                  </div>

                  <p className="mt-1.5 line-clamp-2 text-[12px] leading-relaxed text-[#4B5563]">
                    {item.rawText}
                  </p>

                  {item.potentialDuplicateOf && (
                    <div className="mt-2 rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-2 py-1 text-[11px] font-medium text-[#92400E]">
                      Diduga mirip <span className="font-mono-code">{item.potentialDuplicateOf}</span>{' '}
                      (perlu tinjauan operator, tidak digabung otomatis)
                    </div>
                  )}

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <ConfidenceTierBadge
                        tier={item.confidenceTier}
                        score={item.confidenceScore}
                      />
                      <PriorityBadge priority={item.priority} />
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectComplaint(item)}
                      className="text-[12px] font-medium text-[#163A5F] underline-offset-2 hover:underline"
                    >
                      Tinjau
                    </button>
                  </div>
                </li>
              ))}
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
          </div>
        </>
      )}
    </div>
  );
}
