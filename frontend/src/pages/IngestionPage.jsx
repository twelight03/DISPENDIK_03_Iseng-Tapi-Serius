import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  FileSpreadsheet,
  Upload,
} from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { CHANNELS } from '../data/referenceData';
import { createComplaint, importComplaintsBatch } from '../services/lenteraApi';
import {
  extractAndValidateSheet,
  readSpreadsheetWorkbook,
} from '../utils/spreadsheetParser';
import {
  ConfidenceTierBadge,
  PriorityBadge,
} from '../components/badges/StatusBadges';
import { AllComplaintsTab } from '../components/ingestion/AllComplaintsTab';
import { BlurredPiiText } from '../components/BlurredPiiText';

const DEFAULT_DATETIME = '2026-12-08T10:30';

export function IngestionPage({ complaints, onAddComplaints, onSelectComplaint }) {
  const { isOperator } = useRole();
  const [pageTab, setPageTab] = useState('input');
  const [mode, setMode] = useState('manual');

  // Manual form state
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
  const [importProgress, setImportProgress] = useState(null);
  const [importSuccess, setImportSuccess] = useState(null);

  const handleResetManual = () => {
    setChannel('WargaKu');
    setReportedAt(DEFAULT_DATETIME);
    setOriginalChannelId('');
    setRawText('');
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

  const handleConfirmImport = async () => {
    if (!isOperator || !importValidation?.validRows?.length) return;
    const allRows = importValidation.validRows;
    const total = allRows.length;
    const chunkSize = total <= 100 ? 20 : total <= 500 ? 25 : Math.ceil(total / 25);

    setIsImporting(true);
    setImportError(null);
    setImportProgress({ processed: 0, total, percent: 0 });

    const createdAll = [];
    let runningPool = [...complaints];

    try {
      for (let start = 0; start < total; start += chunkSize) {
        const chunk = allRows.slice(start, start + chunkSize);
        const res = await importComplaintsBatch(chunk, runningPool);
        if (res?.data?.length) {
          createdAll.push(...res.data);
          runningPool = [...res.data, ...runningPool];
        }
        const processed = Math.min(start + chunk.length, total);
        setImportProgress({
          processed,
          total,
          percent: Math.round((processed / total) * 100),
        });
      }

      if (createdAll.length > 0) {
        onAddComplaints(createdAll);
        setImportSuccess({
          count: createdAll.length,
          firstId: createdAll[0].id,
          duplicateFlags: createdAll.filter((r) => Boolean(r.potentialDuplicateOf)).length,
        });
        setImportValidation(null);
        setFileName('');
        setSheetNames([]);
        setSelectedSheet('');
      }
    } catch (err) {
      if (createdAll.length > 0) {
        onAddComplaints(createdAll);
      }
      setImportError(
        createdAll.length > 0
          ? `${createdAll.length} dari ${total} baris sempat tersimpan sebelum gagal: ${
              err?.message || 'Terjadi kesalahan saat mengimpor.'
            }`
          : err?.message || 'Gagal mengimpor baris data ke sistem.'
      );
    } finally {
      setIsImporting(false);
      setImportProgress(null);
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

          {/* Single Focused Input / Import Panel */}
          <section
            aria-label="Formulir penghimpunan data aduan"
            className="lentera-panel overflow-hidden"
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
            </div>

            {mode === 'manual' ? (
              <form onSubmit={handleManualSubmit} noValidate className="space-y-4 p-5">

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

                    <div className="mt-2.5 rounded-[6px] border border-[#D9E0E8] bg-white/95 px-3 py-2 text-[12px] leading-relaxed text-[#111827]">
                      <div className="mb-1 text-[11px] font-semibold text-[#4B5563]">
                        Pratinjau teks tersimpan (No. HP &amp; NIK otomatis diburamkan — klik untuk melihat)
                      </div>
                      <BlurredPiiText
                        key={lastCreated.id}
                        text={lastCreated.rawText}
                        complaintId={lastCreated.id}
                      />
                    </div>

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
                <p className="mx-auto mt-1 text-[12px] text-[#4B5563]">
                  Ukuran berkas maksimal <strong className="text-[#111827]">10 MB</strong>.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                  <label
                    className={`inline-flex min-h-[40px] cursor-pointer items-center gap-2 rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47] ${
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
                      untuk ditinjau operator pada halaman{' '}
                      <Link to="/klasifikasi" className="font-semibold underline">
                        Klasifikasi Aduan
                      </Link>
                      .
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
                        ? `Mengimpor... ${importProgress?.percent ?? 0}%`
                        : `Impor ${importValidation.validRows.length} baris valid`}
                    </button>
                  </div>

                  {isImporting && importProgress && (
                    <div
                      role="progressbar"
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={importProgress.percent}
                      aria-label="Progres impor data aduan"
                      className="rounded-[6px] border border-[#C7D8EA] bg-[#F4F8FC] p-3"
                    >
                      <div className="flex items-center justify-between gap-2 text-[12px]">
                        <span className="font-medium text-[#163A5F]">
                          Memproses klasifikasi NLP &amp; menyimpan ke database...
                        </span>
                        <span className="font-mono-code font-semibold text-[#163A5F]">
                          {importProgress.processed} / {importProgress.total} baris (
                          {importProgress.percent}%)
                        </span>
                      </div>
                      <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCE7F3]">
                        <div
                          className="h-full rounded-full bg-[#163A5F] transition-[width] duration-200 ease-out"
                          style={{ width: `${Math.max(4, importProgress.percent)}%` }}
                        />
                      </div>
                    </div>
                  )}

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
        </>
      )}
    </div>
  );
}
