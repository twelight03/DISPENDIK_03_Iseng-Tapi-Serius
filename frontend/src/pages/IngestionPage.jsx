import { useMemo, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, FileSpreadsheet, Upload } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { CHANNELS } from '../data/referenceData';
import { createComplaint, importComplaintsBatch } from '../services/lenteraApi';
import {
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

const DEFAULT_DATETIME = '2026-12-08T10:30';

export function IngestionPage({ complaints, onAddComplaints, onSelectComplaint }) {
  const { isOperator } = useRole();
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
  const [importValidation, setImportValidation] = useState(null);
  const [importError, setImportError] = useState(null);
  const [isImporting, setIsImporting] = useState(false);
  const [importSuccess, setImportSuccess] = useState(null);

  // Queue filter state
  const [queueFilter, setQueueFilter] = useState('all');

  const duplicateCount = useMemo(
    () => complaints.filter((c) => Boolean(c.potentialDuplicateOf)).length,
    [complaints]
  );

  const queueItems = useMemo(() => {
    const sorted = [...complaints].sort(
      (a, b) => new Date(b.reportedAt) - new Date(a.reportedAt)
    );
    if (queueFilter === 'duplicates') {
      return sorted.filter((c) => Boolean(c.potentialDuplicateOf));
    }
    return sorted;
  }, [complaints, queueFilter]);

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

      const validation = extractAndValidateSheet(parsed.workbook, parsed.defaultSheet);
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
      const validation = extractAndValidateSheet(workbookRef, nextSheet);
      setImportValidation(validation);
    } catch (err) {
      setImportValidation(null);
      setImportError(err?.message || 'Gagal membaca sheet yang dipilih.');
    }
  };

  const handleLoadSampleBatch = () => {
    setImportError(null);
    setImportSuccess(null);
    setWorkbookRef(null);
    setSheetNames([]);
    setSelectedSheet('');
    setFileName('contoh-aduan-simulasi-2026.xlsx (Simulasi)');
    setImportValidation(validateImportRows(SAMPLE_IMPORT_ROWS));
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
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
            Data Aduan &amp; Penghimpunan Lintas Kanal
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Himpun laporan dari 4 kanal resmi melalui input manual atau impor CSV/Excel, validasi
            format, dan tandai indikasi laporan ganda sebelum klasifikasi.
          </p>
        </div>
        <SimulationBadge label="DATA SIMULASI" />
      </div>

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
              <button
                type="button"
                disabled={!isOperator}
                onClick={() => {
                  setChannel('WargaKu');
                  setOriginalChannelId('WG-2026-0921');
                  setRawText(
                    'Toilet siswa di SMP Negeri 2 Surabaya kembali bocor dan air bersih tidak mengalir sejak pagi, mohon pengecekan Bidang Sarpras.'
                  );
                  setFieldErrors({});
                }}
                className="text-[12px] font-medium text-[#163A5F] underline-offset-2 hover:underline disabled:opacity-50"
              >
                Isi contoh laporan
              </button>
            )}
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

              {lastCreated && (
                <div
                  role="status"
                  aria-live="polite"
                  className="rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] p-3.5 text-[12px] text-[#0E6245]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold">
                      <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>
                        Aduan <span className="font-mono-code">{lastCreated.id}</span> berhasil
                        disimpan dan diklasifikasikan
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectComplaint(lastCreated)}
                      className="rounded-[4px] border border-[#0E6245]/30 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#0E6245] hover:bg-[#F0FDF4]"
                    >
                      Lihat detail hasil
                    </button>
                  </div>
                  <p className="mt-1.5 text-[#065F46]">
                    Kategori: <strong>{lastCreated.category}</strong> ({lastCreated.subcategory}) ·
                    Objek: <strong>{lastCreated.schoolName || lastCreated.objectScope}</strong>
                    {lastCreated.npsn ? ` (NPSN ${lastCreated.npsn})` : ''}
                    {lastCreated.potentialDuplicateOf
                      ? ` · Ditandai diduga mirip ${lastCreated.potentialDuplicateOf}`
                      : ''}
                  </p>
                </div>
              )}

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
              <div className="rounded-[8px] border border-dashed border-[#758394] bg-[#FAFBFC] p-5 text-center">
                <FileSpreadsheet
                  className="mx-auto h-7 w-7 text-[#163A5F]"
                  aria-hidden="true"
                />
                <p className="mt-2 text-[13px] font-semibold text-[#111827]">
                  Unggah berkas laporan (.csv atau .xlsx)
                </p>
                <p className="mx-auto mt-1 max-w-[54ch] text-[12px] text-[#4B5563]">
                  Kolom wajib:{' '}
                  <span className="font-mono-code text-[#111827]">channel</span>,{' '}
                  <span className="font-mono-code text-[#111827]">reportedAt</span>,{' '}
                  <span className="font-mono-code text-[#111827]">rawText</span>. Maksimal{' '}
                  <strong className="text-[#111827]">5 MB</strong> dan{' '}
                  <strong className="text-[#111827]">2.000 baris</strong> per impor.
                </p>

                <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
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
                    className="min-h-[40px] rounded-[6px] border border-[#758394] bg-white px-4 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F4F6F9] disabled:opacity-55"
                  >
                    Muat contoh data simulasi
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

          <div className="flex items-center gap-1.5 border-b border-[#E5EAF0] bg-white px-4 py-2.5">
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
              Indikasi duplikat ({duplicateCount})
            </button>
          </div>

          {queueItems.length === 0 ? (
            <div className="p-6 text-center text-[12px] text-[#4B5563]">
              Tidak ada laporan pada filter antrean ini.
            </div>
          ) : (
            <ul className="max-h-[540px] divide-y divide-[#EEF2F6] overflow-y-auto">
              {queueItems.map((item) => (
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
          )}
        </aside>
      </div>
    </div>
  );
}
