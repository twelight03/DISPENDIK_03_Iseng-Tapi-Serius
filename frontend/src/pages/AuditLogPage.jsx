import { useCallback, useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Download, History, Printer, RefreshCw, Search, Trash2 } from 'lucide-react';
import { Pagination } from '../components/common/Pagination';
import {
  downloadExportFile,
  getAuditLogs,
  getAuditLogsCsvUrl,
  purgeAuditLogs,
} from '../services/lenteraApi';
import { formatDateTimeId } from '../utils/formatters';

const ACTIVITY_LABELS = {
  BUAT_ADUAN: 'Input Aduan Baru',
  IMPOR_BATCH: 'Impor Massal',
  VERIFIKASI_OVERRIDE: 'Verifikasi & Koreksi',
  UBAH_PRIORITAS: 'Ubah Prioritas',
  TINDAK_LANJUT: 'Tindak Lanjut',
  SELESAIKAN_ADUAN: 'Selesaikan Aduan',
  EKSPOR_CSV: 'Ekspor Laporan',
  KELOLA_MASTER: 'Kelola Data Master',
  HAPUS_ADUAN: 'Hapus Aduan Selesai',
  ARSIP_HAPUS_LOG: 'Bersihkan Log Aktivitas',
  LOGIN: 'Login Pengguna',
};

const ACTIVITY_TYPES = [
  { value: '', label: 'Semua Aktivitas' },
  { value: 'BUAT_ADUAN', label: 'Input Aduan Baru' },
  { value: 'IMPOR_BATCH', label: 'Impor Massal CSV/XLSX' },
  { value: 'VERIFIKASI_OVERRIDE', label: 'Verifikasi & Koreksi' },
  { value: 'UBAH_PRIORITAS', label: 'Ubah Prioritas' },
  { value: 'TINDAK_LANJUT', label: 'Tindak Lanjut' },
  { value: 'SELESAIKAN_ADUAN', label: 'Selesaikan Aduan' },
  { value: 'EKSPOR_CSV', label: 'Ekspor Laporan' },
  { value: 'KELOLA_MASTER', label: 'Kelola Data Master' },
  { value: 'HAPUS_ADUAN', label: 'Hapus Aduan Selesai' },
  { value: 'ARSIP_HAPUS_LOG', label: 'Bersihkan Log Aktivitas' },
  { value: 'LOGIN', label: 'Login Pengguna' },
];

const BADGE_STYLES = {
  BUAT_ADUAN: 'bg-sky-50 text-sky-800 border-sky-200',
  IMPOR_BATCH: 'bg-indigo-50 text-indigo-800 border-indigo-200',
  VERIFIKASI_OVERRIDE: 'bg-amber-50 text-amber-800 border-amber-200',
  UBAH_PRIORITAS: 'bg-orange-50 text-orange-800 border-orange-200',
  TINDAK_LANJUT: 'bg-blue-50 text-blue-800 border-blue-200',
  SELESAIKAN_ADUAN: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  EKSPOR_CSV: 'bg-slate-100 text-slate-700 border-slate-200',
  KELOLA_MASTER: 'bg-purple-50 text-purple-800 border-purple-200',
  HAPUS_ADUAN: 'bg-rose-50 text-rose-800 border-rose-200',
  ARSIP_HAPUS_LOG: 'bg-rose-50 text-rose-800 border-rose-200',
  LOGIN: 'bg-slate-50 text-slate-600 border-slate-200',
};

const PAGE_SIZE = 10;

export function AuditLogPage({ complaints = [], onSelectComplaint }) {
  const [logs, setLogs] = useState([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [activityType, setActivityType] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [purging, setPurging] = useState(false);
  const [notice, setNotice] = useState(null);
  const [error, setError] = useState(null);

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getAuditLogs({
        page: 1,
        limit: 200,
        jenisAktivitas: activityType || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
      });
      setLogs(res.data || []);
      setTotal(res.meta?.total ?? (res.data || []).length);
    } catch (err) {
      setError(err?.message || 'Gagal memuat log aktivitas dari server.');
    } finally {
      setLoading(false);
    }
  }, [activityType, dateFrom, dateTo]);

  useEffect(() => {
    fetchLogs();
  }, [fetchLogs]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return logs;
    return logs.filter(
      (item) =>
        (item.actorName || '').toLowerCase().includes(q) ||
        (item.username || '').toLowerCase().includes(q) ||
        (item.targetId || '').toLowerCase().includes(q) ||
        (item.summary || '').toLowerCase().includes(q) ||
        (item.activityType || '').toLowerCase().includes(q)
    );
  }, [logs, search]);

  useEffect(() => {
    setPage(1);
  }, [search, activityType]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const pagedLogs = filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  const csvUrl = getAuditLogsCsvUrl({
    jenisAktivitas: activityType || undefined,
    dateFrom: dateFrom || undefined,
    dateTo: dateTo || undefined,
  });

  const handlePurgeLogs = async () => {
    if (!dateFrom || !dateTo) {
      setError('Pilih tanggal "Dari" dan "Sampai" terlebih dahulu sebelum membersihkan log.');
      return;
    }
    const ok = window.confirm(
      `Bersihkan seluruh catatan log aktivitas pada rentang ${dateFrom} s.d. ${dateTo}? Pastikan Anda sudah mengunduh backup CSV terlebih dahulu. Sistem akan menyimpan 1 catatan jejak pembersihan.`
    );
    if (!ok) return;
    setPurging(true);
    setNotice(null);
    setError(null);
    try {
      const res = await purgeAuditLogs({ dateFrom, dateTo });
      setNotice(
        `${res?.data?.deletedCount ?? 0} catatan log pada rentang ${dateFrom} s.d. ${dateTo} telah dibersihkan.`
      );
      await fetchLogs();
    } catch (err) {
      setError(err?.message || 'Gagal membersihkan log aktivitas.');
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <History className="h-5 w-5 text-[#163A5F]" aria-hidden="true" />
            <h1 className="text-[20px] font-bold tracking-tight text-[#0F172A]">
              Log Aktivitas Sistem
            </h1>
          </div>
          <p className="mt-1 text-[13px] text-[#475569]">
            Riwayat audit global (<em>append-only</em>) seluruh verifikasi, koreksi ML, tindak lanjut,
            ekspor laporan, dan pengelolaan data master.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 print:hidden">
          <button
            type="button"
            onClick={fetchLogs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] font-medium text-[#1E293B] hover:bg-[#F8FAFC]"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
          {csvUrl && (
            <button
              type="button"
              onClick={async () => {
                setError(null);
                try {
                  await downloadExportFile(csvUrl, 'lentera_log_aktivitas.csv');
                } catch (err) {
                  setError(err?.message || 'Gagal mengunduh CSV log aktivitas.');
                }
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#163A5F] bg-white px-3 py-2 text-[13px] font-semibold text-[#163A5F] hover:bg-[#F1F5F9]"
            >
              <Download className="h-4 w-4" />
              Unduh CSV
            </button>
          )}
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#163A5F] px-3.5 py-2 text-[13px] font-semibold text-white hover:bg-[#1E4A76]"
          >
            <Printer className="h-4 w-4" />
            Cetak / PDF
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="space-y-3 rounded-xl border border-[#E2E8F0] bg-white p-4 shadow-xs print:hidden">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="relative flex-1 max-w-md">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#94A3B8]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama operator, ID aduan (AD-2026-...), atau ringkasan..."
              className="w-full rounded-lg border border-[#CBD5E1] bg-[#F8FAFC] py-2 pl-9 pr-3 text-[13px] text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#163A5F] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <label htmlFor="audit-type-filter" className="text-[12px] font-medium text-[#475569]">
              Jenis:
            </label>
            <select
              id="audit-type-filter"
              value={activityType}
              onChange={(e) => setActivityType(e.target.value)}
              className="rounded-lg border border-[#CBD5E1] bg-white px-3 py-2 text-[13px] text-[#0F172A] focus:border-[#163A5F] focus:outline-none"
            >
              {ACTIVITY_TYPES.map((t) => (
                <option key={t.value || 'all'} value={t.value}>
                  {t.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F1F5F9] pt-3">
          <div className="flex flex-wrap items-center gap-2 text-[12px] text-[#475569]">
            <span className="font-medium">Rentang Waktu:</span>
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              aria-label="Dari tanggal"
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0F172A]"
            />
            <span>s.d.</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              aria-label="Sampai tanggal"
              className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-[12px] text-[#0F172A]"
            />
          </div>

          <button
            type="button"
            disabled={purging || !dateFrom || !dateTo}
            onClick={handlePurgeLogs}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#FECDCA] bg-[#FEF3F2] px-3 py-1.5 text-[12px] font-semibold text-[#B42318] hover:bg-[#FEE4E2] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Trash2 className="h-3.5 w-3.5" />
            {purging ? 'Membersihkan...' : 'Bersihkan Log Rentang Ini'}
          </button>
        </div>
      </div>

      {notice && (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-[13px] font-medium text-emerald-800">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {error && (
        <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-[13px] text-red-700">
          {error}
        </div>
      )}

      {/* Table Card */}
      <div className="overflow-hidden rounded-xl border border-[#E2E8F0] bg-white shadow-xs">
        <div className="flex items-center justify-between border-b border-[#E2E8F0] px-4 py-3">
          <span className="text-[13px] font-semibold text-[#0F172A]">
            Daftar Riwayat Aktivitas ({filtered.length} dari {total} catatan)
          </span>
          <span className="text-[12px] text-[#64748B]">
            Tercatat otomatis · tidak dapat diubah
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#E2E8F0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                <th className="px-4 py-3 whitespace-nowrap">Waktu</th>
                <th className="px-4 py-3 whitespace-nowrap">Pelaku &amp; Peran</th>
                <th className="px-4 py-3 whitespace-nowrap">Jenis Aktivitas</th>
                <th className="px-4 py-3 whitespace-nowrap">Target</th>
                <th className="px-4 py-3">Ringkasan Aktivitas</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F1F5F9]">
              {loading ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#64748B]">
                    Memuat log aktivitas...
                  </td>
                </tr>
              ) : pagedLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-4 py-10 text-center text-[#64748B]">
                    Belum ada catatan aktivitas yang sesuai filter. Aktivitas akan otomatis muncul saat
                    operator menginput, memverifikasi, menindaklanjuti, atau mengekspor aduan.
                  </td>
                </tr>
              ) : (
                pagedLogs.map((row) => (
                  <tr key={row.id} className="hover:bg-[#F8FAFC]/80">
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[12px] text-[#475569]">
                      {row.activityTime ? formatDateTimeId(row.activityTime) : '—'}
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-semibold text-[#0F172A]">{row.actorName}</div>
                      <div className="text-[11px] text-[#64748B]">
                        {row.actorRole}
                        {row.username ? ` · @${row.username}` : ''}
                      </div>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                          BADGE_STYLES[row.activityType] || 'bg-slate-50 text-slate-700 border-slate-200'
                        }`}
                      >
                        {ACTIVITY_LABELS[row.activityType] ||
                          (row.activityType || '').replace(/_/g, ' ')}
                      </span>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap font-mono text-[12px] text-[#163A5F]">
                      {row.targetEntity === 'aduan' && row.targetId && onSelectComplaint ? (
                        <button
                          type="button"
                          onClick={() => {
                            const found = complaints.find((c) => c.id === row.targetId);
                            if (found) onSelectComplaint(found);
                          }}
                          title="Lihat detail lengkap aduan"
                          className="cursor-pointer font-mono font-semibold text-[#163A5F] transition-colors hover:text-[#2563EB]"
                        >
                          {row.targetId}
                        </button>
                      ) : (
                        row.targetId || row.targetEntity
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#334155] leading-relaxed">{row.summary}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="border-t border-[#E2E8F0] bg-white px-4 py-3 print:hidden">
          <Pagination
            currentPage={page}
            totalPages={totalPages}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
            itemLabel="aktivitas"
          />
        </div>
      </div>
    </div>
  );
}
