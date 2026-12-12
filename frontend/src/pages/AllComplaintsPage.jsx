import { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { AllComplaintsTab } from '../components/ingestion/AllComplaintsTab';
import { CATEGORY_TAXONOMY, STATUSES } from '../data/referenceData';
import {
  downloadExportFile,
  getComplaintsExportUrl,
  purgeCompletedComplaints,
} from '../services/lenteraApi';

const EXPORT_COLUMNS = [
  { key: 'id', label: 'ID Aduan' },
  { key: 'kanal', label: 'Kanal' },
  { key: 'tanggal_lapor', label: 'Tanggal Lapor' },
  { key: 'teks_tersensor', label: 'Isi Aduan (Tersensor)' },
  { key: 'kategori', label: 'Kategori' },
  { key: 'subkategori', label: 'Subkategori' },
  { key: 'tingkat_keyakinan', label: 'Keyakinan ML' },
  { key: 'status_verifikasi', label: 'Status Verifikasi' },
  { key: 'npsn', label: 'NPSN' },
  { key: 'nama_sekolah', label: 'Nama Sekolah' },
  { key: 'kecamatan', label: 'Kecamatan' },
  { key: 'prioritas', label: 'Prioritas' },
  { key: 'status_tindak_lanjut', label: 'Status Tindak Lanjut' },
  { key: 'unit_penanggung_jawab', label: 'Unit Penanggung Jawab' },
  { key: 'catatan_penyelesaian', label: 'Catatan Penyelesaian' },
];

export function AllComplaintsPage({
  complaints = [],
  categoryTaxonomy = CATEGORY_TAXONOMY,
  onOpenDetail,
  onRefreshComplaints,
}) {
  const categories = useMemo(() => Object.keys(categoryTaxonomy), [categoryTaxonomy]);
  const [panelOpen, setPanelOpen] = useState(false);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [exportStatus, setExportStatus] = useState('');
  const [exportCategory, setExportCategory] = useState('');
  const [exportPriority, setExportPriority] = useState('');
  const [selectedCols, setSelectedCols] = useState(EXPORT_COLUMNS.map((c) => c.key));

  const [isPurging, setIsPurging] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const completedCount = useMemo(
    () => complaints.filter((c) => c.status === 'Selesai').length,
    [complaints]
  );

  const toggleCol = (key) => {
    setSelectedCols((prev) =>
      prev.includes(key) ? (prev.length > 1 ? prev.filter((k) => k !== key) : prev) : [...prev, key]
    );
  };

  const exportParams = {
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
    status: exportStatus || undefined,
    category: exportCategory || undefined,
    priority: exportPriority || undefined,
    columns: selectedCols,
  };

  const csvUrl = getComplaintsExportUrl('csv', exportParams);
  const xlsxUrl = getComplaintsExportUrl('xlsx', exportParams);

  const handlePurgeCompleted = async () => {
    const scopeText =
      dateFrom || dateTo
        ? `rentang ${dateFrom || 'awal'} s.d. ${dateTo || 'sekarang'}`
        : 'seluruh periode';
    const confirmed = window.confirm(
      `Hapus permanen aduan berstatus SELESAI (${scopeText})? Aduan yang masih aktif tidak akan terhapus. Pastikan Anda sudah mengunduh backup CSV/Excel terlebih dahulu.`
    );
    if (!confirmed) return;

    setIsPurging(true);
    setNotice(null);
    setError(null);
    try {
      const res = await purgeCompletedComplaints({
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        category: exportCategory || undefined,
      });
      const n = res?.data?.deletedCount ?? 0;
      setNotice(
        n > 0
          ? `${n} aduan berstatus Selesai berhasil dibersihkan dan tercatat di Log Aktivitas.`
          : 'Tidak ada aduan berstatus Selesai yang cocok dengan filter tersebut.'
      );
      if (onRefreshComplaints) await onRefreshComplaints();
    } catch (err) {
      setError(err?.message || 'Gagal membersihkan data aduan selesai.');
    } finally {
      setIsPurging(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <FileText className="h-5 w-5 text-[#163A5F]" aria-hidden="true" />
            <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
              Daftar Lengkap Aduan
            </h1>
          </div>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Pemantauan penuh seluruh aduan masuk, ekspor laporan kustom (CSV / Excel), dan pembersihan
            data yang sudah selesai ditindaklanjuti.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setPanelOpen((v) => !v)}
          className="inline-flex min-h-[38px] items-center gap-2 rounded-[6px] border border-[#163A5F] bg-white px-3.5 py-2 text-[12px] font-semibold text-[#163A5F] hover:bg-[#F1F5F9]"
        >
          <SlidersHorizontal className="h-4 w-4" aria-hidden="true" />
          <span>{panelOpen ? 'Tutup Panel Backup & Bersihkan' : 'Backup CSV/Excel & Bersihkan Data'}</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="flex items-center gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-[13px] font-medium text-[#0E6245]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-[8px] border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-[13px] text-[#B42318]">
          {error}
        </div>
      )}

      {panelOpen && (
        <section className="lentera-panel space-y-4 p-5">
          <div>
            <h2 className="text-[14px] font-semibold text-[#111827]">
              Filter Ekspor Backup / Laporan &amp; Pembersihan Aduan Selesai
            </h2>
            <p className="mt-0.5 text-[12px] text-[#596370]">
              Pilih rentang tanggal, kategori, status, dan kolom yang ingin dimasukkan ke file CSV atau
              Excel (.xlsx). Penghapusan hanya berlaku untuk aduan berstatus <strong>Selesai</strong>.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
            <div>
              <label className="block text-[11px] font-semibold text-[#475569]">Dari Tanggal</label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569]">Sampai Tanggal</label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569]">Status (Ekspor)</label>
              <select
                value={exportStatus}
                onChange={(e) => setExportStatus(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
              >
                <option value="">Semua Status</option>
                {STATUSES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569]">Kategori</label>
              <select
                value={exportCategory}
                onChange={(e) => setExportCategory(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
              >
                <option value="">Semua Kategori</option>
                {categories.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-semibold text-[#475569]">Prioritas</label>
              <select
                value={exportPriority}
                onChange={(e) => setExportPriority(e.target.value)}
                className="mt-1 w-full rounded-[6px] border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px]"
              >
                <option value="">Semua Prioritas</option>
                <option value="Tinggi">Tinggi</option>
                <option value="Sedang">Sedang</option>
                <option value="Rendah">Rendah</option>
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 text-[11px] font-semibold text-[#475569]">
              Kolom yang Dimasukkan ke File Ekspor ({selectedCols.length}/{EXPORT_COLUMNS.length}):
            </div>
            <div className="flex flex-wrap gap-2">
              {EXPORT_COLUMNS.map((col) => {
                const checked = selectedCols.includes(col.key);
                return (
                  <label
                    key={col.key}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium transition-colors ${
                      checked
                        ? 'border-[#163A5F] bg-[#EBF1F7] text-[#163A5F]'
                        : 'border-[#CBD5E1] bg-white text-[#64748B]'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleCol(col.key)}
                      className="sr-only"
                    />
                    <span>{col.label}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF0] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              {csvUrl && (
                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    try {
                      await downloadExportFile(csvUrl, 'lentera_aduan_export.csv');
                    } catch (err) {
                      setError(err?.message || 'Gagal mengunduh file CSV.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#163A5F] bg-white px-3 py-2 text-[12px] font-semibold text-[#163A5F] hover:bg-[#F1F5F9]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh CSV
                </button>
              )}
              {xlsxUrl && (
                <button
                  type="button"
                  onClick={async () => {
                    setError(null);
                    try {
                      await downloadExportFile(xlsxUrl, 'lentera_aduan_export.xlsx');
                    } catch (err) {
                      setError(err?.message || 'Gagal mengunduh file Excel.');
                    }
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[6px] bg-[#163A5F] px-3.5 py-2 text-[12px] font-semibold text-white hover:bg-[#1E4A76]"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  Unduh Excel (.xlsx)
                </button>
              )}
            </div>

            <button
              type="button"
              disabled={isPurging || completedCount === 0}
              onClick={handlePurgeCompleted}
              className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEE4E2] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isPurging
                ? 'Membersihkan...'
                : `Bersihkan Aduan Selesai (${completedCount})`}
            </button>
          </div>
        </section>
      )}

      <AllComplaintsTab
        complaints={complaints}
        categoryTaxonomy={categoryTaxonomy}
        onSelectComplaint={onOpenDetail}
      />
    </div>
  );
}
