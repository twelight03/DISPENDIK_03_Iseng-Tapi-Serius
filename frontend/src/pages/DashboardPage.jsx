import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ReferenceDot,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ChevronRight, MapPin, Plus } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { CHANNELS } from '../data/referenceData';
import { formatDateShortId } from '../utils/formatters';
import {
  SimulationBadge,
  StatusBadge,
} from '../components/badges/StatusBadges';
import { SurabayaMiniMap } from '../components/map/SurabayaMiniMap';

function getSchoolLevelTag(item) {
  const name = (item.schoolName || '').toUpperCase();
  if (name.startsWith('SMP')) {
    return { label: 'SMP', classes: 'bg-[#EBF1F7] text-[#163A5F] border-[#C7D8EA]' };
  }
  if (name.startsWith('SD')) {
    return { label: 'SD', classes: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]' };
  }
  return { label: 'Wilayah', classes: 'bg-[#F4F6F9] text-[#4B5563] border-[#D9E0E8]' };
}

function DashboardSkeleton() {
  return (
    <div className="space-y-5" role="status" aria-live="polite">
      <p className="text-[13px] font-medium text-[#4B5563]">
        Memuat ringkasan aduan pendidikan Surabaya...
      </p>
      <div className="lentera-panel grid grid-cols-1 divide-y divide-[#E5EAF0] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="space-y-2 p-5">
            <div className="h-3.5 w-28 rounded bg-[#EBF1F7]" />
            <div className="h-8 w-16 rounded bg-[#EBF1F7]" />
            <div className="h-3 w-36 rounded bg-[#F4F6F9]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="lentera-panel h-[340px] p-5 xl:col-span-7" />
        <div className="lentera-panel h-[340px] p-5 xl:col-span-5" />
      </div>
    </div>
  );
}

export function DashboardPage({
  complaints,
  monthlyTrend,
  isLoading,
  error,
  onRetry,
  onSelectComplaint,
}) {
  const { isOperator } = useRole();
  const [analyticsTab, setAnalyticsTab] = useState('trend');
  const [tableTab, setTableTab] = useState(isOperator ? 'urgent' : 'all');
  const [selectedChannel, setSelectedChannel] = useState('Semua');

  useEffect(() => {
    setTableTab(isOperator ? 'urgent' : 'all');
  }, [isOperator]);

  const metrics = useMemo(() => {
    const total = complaints.length;
    const unhandled = complaints.filter((c) => c.status === 'Belum Ditindaklanjuti').length;
    const unverified = complaints.filter(
      (c) => c.verificationStatus !== 'Terverifikasi Operator'
    ).length;
    const inProgress = complaints.filter(
      (c) => c.status === 'Dalam Proses' || c.status === 'Menunggu Konfirmasi'
    ).length;
    const resolved = complaints.filter((c) => c.status === 'Selesai').length;
    const resolvedPct = total > 0 ? Math.round((resolved / total) * 100) : 0;
    const unhandledPct = total > 0 ? Math.round((unhandled / total) * 100) : 0;
    const inProgressPct = total > 0 ? Math.round((inProgress / total) * 100) : 0;

    return {
      total,
      unhandled,
      unverified,
      inProgress,
      resolved,
      resolvedPct,
      unhandledPct,
      inProgressPct,
    };
  }, [complaints]);

  const peakMonth = useMemo(() => {
    if (!monthlyTrend.length) return null;
    return monthlyTrend.reduce((best, cur) => (cur.total > best.total ? cur : best), monthlyTrend[0]);
  }, [monthlyTrend]);

  const urgentComplaints = useMemo(() => {
    return complaints
      .filter(
        (c) =>
          c.status === 'Belum Ditindaklanjuti' &&
          (c.priority === 'Tinggi' ||
            c.category === 'Kekerasan dan Perundungan' ||
            c.category === 'Pungutan Pendidikan')
      )
      .sort((a, b) => b.priorityScore - a.priorityScore);
  }, [complaints]);

  const unverifiedComplaints = useMemo(
    () =>
      complaints
        .filter((c) => c.verificationStatus !== 'Terverifikasi Operator')
        .sort((a, b) => a.confidenceScore - b.confidenceScore),
    [complaints]
  );

  const allRecentComplaints = useMemo(
    () => [...complaints].sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt)),
    [complaints]
  );

  const channelSummary = useMemo(() => {
    const total = complaints.length || 1;
    const barColors = {
      WargaKu: '#163A5F',
      'SP4N-LAPOR!': '#2B5B84',
      'Hotline Lapor Cak Eri': '#0F766E',
      'Pengaduan Sahabat Dispendik': '#B45309',
    };
    return CHANNELS.map((channel) => {
      const count = complaints.filter((c) => c.channel === channel).length;
      const pct = Math.round((count / total) * 100);
      return {
        channel,
        count,
        pct,
        color: barColors[channel] || '#163A5F',
      };
    });
  }, [complaints]);

  const displayedTableRows = useMemo(() => {
    const base =
      tableTab === 'urgent'
        ? urgentComplaints
        : tableTab === 'unverified'
          ? unverifiedComplaints
          : allRecentComplaints;
    if (selectedChannel === 'Semua') return base;
    return base.filter((item) => item.channel === selectedChannel);
  }, [tableTab, selectedChannel, urgentComplaints, unverifiedComplaints, allRecentComplaints]);

  const handleChannelClick = (channel) => {
    if (selectedChannel === channel) {
      setSelectedChannel('Semua');
      return;
    }
    setSelectedChannel(channel);
    // Jika tab aktif tidak punya baris untuk kanal ini, arahkan ke Semua terbaru agar hasil langsung terlihat
    const currentBase =
      tableTab === 'urgent'
        ? urgentComplaints
        : tableTab === 'unverified'
          ? unverifiedComplaints
          : allRecentComplaints;
    if (!currentBase.some((item) => item.channel === channel)) {
      setTableTab('all');
    }
  };

  const categoryCounts = useMemo(() => {
    const counts = new Map();
    complaints.forEach((c) => {
      counts.set(c.category, (counts.get(c.category) || 0) + 1);
    });
    const rows = Array.from(counts.entries())
      .map(([category, count]) => ({ category, count }))
      .sort((a, b) => b.count - a.count);
    const maxCount = rows[0]?.count || 1;
    return rows.map((row) => ({
      ...row,
      pct: Math.round((row.count / maxCount) * 100),
    }));
  }, [complaints]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-[10px] border border-[#FECDCA] bg-[#FEF3F2] p-5 text-[#B42318]"
      >
        <h1 className="font-display text-[16px] font-semibold">Gagal memuat data dashboard</h1>
        <p className="mt-1 text-[13px]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 min-h-[40px] rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47]"
        >
          Coba lagi
        </button>
      </div>
    );
  }

  if (complaints.length === 0) {
    return (
      <div className="lentera-panel p-8 text-center">
        <h1 className="font-display text-[18px] font-semibold text-[#111827]">
          Belum ada aduan yang terhimpun dalam sistem
        </h1>
        <p className="mx-auto mt-1.5 max-w-[60ch] text-[13px] text-[#4B5563]">
          Tambahkan laporan secara manual atau impor berkas CSV/Excel melalui modul Data Aduan untuk
          mulai melihat ringkasan klasifikasi dan pemetaan sekolah.
        </p>
        <div className="mt-5">
          <Link
            to="/data-aduan"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47]"
          >
            Input atau impor data aduan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
            {isOperator
              ? 'Dashboard Operasional Aduan Pendidikan'
              : 'Ringkasan Eksekutif Pengelolaan Aduan Pendidikan'}
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            {isOperator
              ? 'Pantau sebaran sekolah NPSN, tren laporan 2026, dan antrean aduan prioritas lintas 4 kanal.'
              : 'Mode tinjauan pimpinan untuk memantau pola wilayah, tren bulanan, dan efektivitas penanganan.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isOperator && (
            <Link
              to="/data-aduan"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white shadow-xs hover:bg-[#0F2A47]"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Input aduan</span>
            </Link>
          )}
          <Link
            to="/pemetaan"
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[6px] border border-[#758394] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
          >
            <MapPin className="h-4 w-4 text-[#163A5F]" aria-hidden="true" />
            <span>Buka peta penuh</span>
          </Link>
        </div>
      </div>

      {/* Row 1: Unified 4-Column KPI Strip with Urgent Spotlight */}
      <section
        aria-label="Ringkasan indikator aduan"
        className="lentera-panel grid grid-cols-1 divide-y divide-[#E5EAF0] overflow-hidden sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <div className="p-5">
          <div className="text-[12px] font-medium text-[#4B5563]">Total aduan terhimpun</div>
          <div className="font-display tabular-nums mt-1.5 text-[30px] font-bold leading-none text-[#111827]">
            {metrics.total}
          </div>
          <div className="mt-2 text-[12px] text-[#596370]">Data simulasi lintas 4 kanal resmi</div>
        </div>

        <div className="relative border-t border-[#E5EAF0] bg-[#FEF6F5] p-5 sm:border-t-0 sm:border-l lg:border-l-0">
          <div className="absolute inset-x-0 top-0 h-[3px] bg-[#B42318]" aria-hidden="true" />
          <div className="text-[12px] font-semibold text-[#B42318]">Belum ditindaklanjuti</div>
          <div className="font-display tabular-nums mt-1.5 text-[30px] font-bold leading-none text-[#B42318]">
            {metrics.unhandled}
          </div>
          <div className="mt-2 text-[12px] text-[#7A271A]">
            {metrics.unverified} kasus menunggu verifikasi klasifikasi
          </div>
        </div>

        <div className="border-t border-[#E5EAF0] p-5 lg:border-t-0">
          <div className="text-[12px] font-medium text-[#4B5563]">Dalam proses</div>
          <div className="font-display tabular-nums mt-1.5 text-[30px] font-bold leading-none text-[#1D4ED8]">
            {metrics.inProgress}
          </div>
          <div className="mt-2 text-[12px] text-[#596370]">Termasuk tahap menunggu konfirmasi</div>
        </div>

        <div className="border-t border-[#E5EAF0] p-5 sm:border-l lg:border-t-0 lg:border-l-0">
          <div className="text-[12px] font-medium text-[#4B5563]">Selesai terverifikasi</div>
          <div className="flex items-baseline gap-2 mt-1.5">
            <span className="font-display tabular-nums text-[30px] font-bold leading-none text-[#0E6245]">
              {metrics.resolved}
            </span>
            <span className="font-mono-code rounded-[4px] border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[11px] font-semibold text-[#0E6245]">
              {metrics.resolvedPct}%
            </span>
          </div>
          <div className="mt-2 text-[12px] text-[#596370]">
            Persentase penyelesaian terverifikasi
          </div>
        </div>
      </section>

      {/* Row 2: Balanced Visual Row (Positron Map 7/12 + Storytelling Chart 5/12) */}
      <div className="grid grid-cols-1 items-stretch gap-5 xl:grid-cols-12">
        <section
          aria-labelledby="map-summary-heading"
          className="lentera-panel flex flex-col p-5 xl:col-span-7"
        >
          <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2
                id="map-summary-heading"
                className="font-display text-[15px] font-semibold text-[#111827]"
              >
                Sebaran aduan satuan pendidikan Surabaya
              </h2>
              <p className="mt-0.5 text-[12px] text-[#596370]">
                Titik lokasi berbasis referensi NPSN Kemendikdasmen (Data simulasi)
              </p>
            </div>
            <Link
              to="/pemetaan"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#163A5F]" aria-hidden="true" />
              <span>Peta penuh</span>
            </Link>
          </div>

          <div className="flex-1">
            <SurabayaMiniMap complaints={complaints} onSelectComplaint={onSelectComplaint} />
          </div>
        </section>

        <section
          aria-labelledby="analytics-panel-heading"
          className="lentera-panel flex flex-col justify-between p-5 xl:col-span-5"
        >
          <div>
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2
                  id="analytics-panel-heading"
                  className="font-display text-[15px] font-semibold text-[#111827]"
                >
                  {analyticsTab === 'trend'
                    ? 'Lonjakan aduan bulanan sepanjang 2026'
                    : 'Kategori aduan terbanyak'}
                </h2>
                <p className="mt-0.5 text-[12px] text-[#596370]">
                  {analyticsTab === 'trend'
                    ? 'Lonjakan tertinggi terjadi pada periode SPMB (Juni dan Juli)'
                    : `Distribusi dari 9 taksonomi aduan pendidikan (n=${metrics.total})`}
                </p>
              </div>
              <SimulationBadge label="DATA SIMULASI" />
            </div>

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Pilih tampilan grafik"
                className="inline-flex rounded-[6px] border border-[#D9E0E8] bg-[#F4F6F9] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={analyticsTab === 'trend'}
                  onClick={() => setAnalyticsTab('trend')}
                  className={`min-h-[32px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                    analyticsTab === 'trend'
                      ? 'bg-white text-[#163A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Tren 2026
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={analyticsTab === 'category'}
                  onClick={() => setAnalyticsTab('category')}
                  className={`min-h-[32px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                    analyticsTab === 'category'
                      ? 'bg-white text-[#163A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Kategori terbanyak
                </button>
              </div>

              {analyticsTab === 'trend' && peakMonth && (
                <span className="inline-flex items-center gap-1.5 rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-2 py-1 text-[11px] font-medium text-[#92400E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" aria-hidden="true" />
                  Puncak SPMB: <strong className="font-mono-code">{peakMonth.month} ({peakMonth.total})</strong>
                </span>
              )}
            </div>

            {analyticsTab === 'trend' ? (
              <div className="mt-4 h-[224px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={monthlyTrend}
                    margin={{ top: 14, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="lenteraTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#163A5F" stopOpacity={0.22} />
                        <stop offset="95%" stopColor="#163A5F" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#E5EAF0" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#4B5563', fontSize: 11 }}
                      axisLine={{ stroke: '#D9E0E8' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#4B5563', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: '1px solid #D9E0E8',
                        boxShadow: '0 6px 16px rgba(15, 23, 42, 0.08)',
                        fontSize: '12px',
                        color: '#111827',
                      }}
                    />
                    {peakMonth && (
                      <ReferenceLine
                        x={peakMonth.month}
                        stroke="#D97706"
                        strokeDasharray="3 3"
                        strokeOpacity={0.75}
                      />
                    )}
                    <Area
                      type="monotone"
                      dataKey="total"
                      name="Total aduan (simulasi)"
                      stroke="#163A5F"
                      strokeWidth={2.25}
                      fill="url(#lenteraTrendFill)"
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Selesai (simulasi)"
                      stroke="#6482A3"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      fill="none"
                    />
                    {peakMonth && (
                      <ReferenceDot
                        x={peakMonth.month}
                        y={peakMonth.total}
                        r={5}
                        fill="#D97706"
                        stroke="#FFFFFF"
                        strokeWidth={2}
                      />
                    )}
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <ul className="mt-4 space-y-3">
                {categoryCounts.slice(0, 6).map((row) => (
                  <li key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <span className="truncate font-medium text-[#111827]">{row.category}</span>
                      <span className="font-mono-code shrink-0 font-semibold text-[#163A5F]">
                        {row.count}
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-[3px] bg-[#EBF1F7]">
                      <div className="h-full rounded-[3px] bg-[#163A5F]" style={{ width: `${row.pct}%` }} />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Alur & Tindak Lanjut bar */}
          <div className="mt-5 border-t border-[#E5EAF0] pt-3.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-[#111827]">Alur &amp; status tindak lanjut</span>
              <span className="font-mono-code text-[11px] text-[#596370]">
                {metrics.resolved}/{metrics.total} selesai
              </span>
            </div>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-[4px] bg-[#EBF1F7]">
              <div
                style={{ width: `${metrics.unhandledPct}%` }}
                className="bg-[#B42318]"
                title={`Belum ditindaklanjuti: ${metrics.unhandled}`}
              />
              <div
                style={{ width: `${metrics.inProgressPct}%` }}
                className="bg-[#1D4ED8]"
                title={`Dalam proses / menunggu konfirmasi: ${metrics.inProgress}`}
              />
              <div
                style={{ width: `${metrics.resolvedPct}%` }}
                className="bg-[#0E6245]"
                title={`Selesai: ${metrics.resolved}`}
              />
            </div>
            <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5563]">
              <span>Belum ditindaklanjuti ({metrics.unhandled})</span>
              <span>Dalam proses ({metrics.inProgress})</span>
              <span>Selesai ({metrics.resolved})</span>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Full-Width Unified Complaints Table with Instant-Scan Level Badges */}
      <section aria-labelledby="unified-complaints-heading" className="lentera-panel overflow-hidden">
        <div className="flex flex-col gap-3 border-b border-[#E5EAF0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="unified-complaints-heading"
              className="font-display text-[15px] font-semibold text-[#111827]"
            >
              Daftar aduan pendidikan lintas 4 kanal
            </h2>
            <p className="mt-0.5 text-[12px] text-[#596370]">
              Klik baris laporan untuk membuka teks asli, NPSN, jejak NLP, dan riwayat penanganan
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Filter tab daftar aduan"
            className="inline-flex flex-wrap rounded-[6px] border border-[#D9E0E8] bg-[#F4F6F9] p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={tableTab === 'urgent'}
              onClick={() => setTableTab('urgent')}
              className={`min-h-[34px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                tableTab === 'urgent'
                  ? 'bg-white text-[#B42318] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Mendesak ({urgentComplaints.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tableTab === 'unverified'}
              onClick={() => setTableTab('unverified')}
              className={`min-h-[34px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                tableTab === 'unverified'
                  ? 'bg-white text-[#92400E] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Perlu verifikasi ({unverifiedComplaints.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tableTab === 'all'}
              onClick={() => setTableTab('all')}
              className={`min-h-[34px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                tableTab === 'all'
                  ? 'bg-white text-[#163A5F] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Semua terbaru ({allRecentComplaints.length})
            </button>
          </div>
        </div>

        {/* Ringkasan 4 Kanal Pengaduan (klik untuk menyaring tabel) */}
        <div
          aria-label="Ringkasan aduan per kanal pengaduan"
          className="grid grid-cols-1 divide-y divide-[#E5EAF0] border-b border-[#E5EAF0] bg-[#FAFBFC] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
        >
          {channelSummary.map((ch) => {
            const isActive = selectedChannel === ch.channel;
            return (
              <button
                key={ch.channel}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleChannelClick(ch.channel)}
                className={`p-3.5 text-left transition-colors duration-150 sm:px-4 ${
                  isActive ? 'bg-[#EBF1F7]' : 'hover:bg-[#F1F5F9]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`truncate text-[12px] font-medium ${
                      isActive ? 'text-[#163A5F] font-semibold' : 'text-[#4B5563]'
                    }`}
                  >
                    {ch.channel}
                  </span>
                  <span className="font-mono-code shrink-0 text-[11px] text-[#596370]">
                    {ch.pct}%
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-display tabular-nums text-[20px] font-bold leading-none text-[#111827]">
                    {ch.count}
                  </span>
                  <span className="text-[11px] text-[#596370]">laporan</span>
                </div>
                <div className="mt-2 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-[2px]"
                    style={{ width: `${ch.pct}%`, backgroundColor: ch.color }}
                  />
                </div>
              </button>
            );
          })}
        </div>

        <div
          tabIndex={0}
          role="region"
          aria-labelledby="unified-complaints-heading"
          className="overflow-x-auto"
        >
          <table className="w-full min-w-[680px] border-collapse text-left">
            <thead>
              <tr className="border-b border-[#E5EAF0] bg-[#F8FAFC] text-[12px] font-semibold text-[#4B5563]">
                <th scope="col" className="px-5 py-3">
                  ID Aduan
                </th>
                <th scope="col" className="px-4 py-3">
                  Sekolah
                </th>
                <th scope="col" className="px-4 py-3">
                  Kategori
                </th>
                <th scope="col" className="px-4 py-3">
                  Prioritas
                </th>
                <th scope="col" className="px-5 py-3">
                  Status
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EEF2F6] text-[13px]">
              {displayedTableRows.map((item) => {
                const levelTag = getSchoolLevelTag(item);
                return (
                  <tr
                    key={item.id}
                    onClick={() => onSelectComplaint(item)}
                    className="group cursor-pointer bg-white transition-colors duration-150 hover:bg-[#F4F7FB]"
                  >
                    <th scope="row" className="px-5 py-3.5 font-normal whitespace-nowrap">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectComplaint(item);
                        }}
                        className="font-mono-code text-[12px] font-semibold text-[#163A5F] underline-offset-2 group-hover:underline"
                      >
                        {item.id}
                      </button>
                      <span className="ml-2 text-[11px] text-[#596370]">
                        {formatDateShortId(item.reportedAt)}
                      </span>
                    </th>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <div className="flex items-center gap-2">
                        <span
                          className={`inline-flex shrink-0 items-center rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold leading-3.5 ${levelTag.classes}`}
                        >
                          {levelTag.label}
                        </span>
                        <span className="font-medium text-[#111827]">
                          {item.schoolName || item.objectScope}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap text-[#111827]">
                      {item.category}
                    </td>
                    <td className="px-4 py-3.5 whitespace-nowrap">
                      <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold">
                        <span
                          className={`h-2 w-2 rounded-full ${
                            item.priority === 'Tinggi'
                              ? 'bg-[#B42318]'
                              : item.priority === 'Sedang'
                                ? 'bg-[#92400E]'
                                : 'bg-[#596370]'
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={
                            item.priority === 'Tinggi'
                              ? 'text-[#B42318]'
                              : item.priority === 'Sedang'
                                ? 'text-[#92400E]'
                                : 'text-[#4B5563]'
                          }
                        >
                          {item.priority}
                        </span>
                      </span>
                    </td>
                    <td className="px-5 py-3.5 whitespace-nowrap">
                      <div className="flex items-center justify-between gap-3">
                        <StatusBadge status={item.status} />
                        <ChevronRight
                          className="h-4 w-4 shrink-0 text-[#94A3B8] transition-colors duration-150 group-hover:text-[#163A5F]"
                          aria-hidden="true"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5EAF0] bg-[#FAFBFC] px-5 py-3 text-[12px] text-[#596370]">
          <div className="flex flex-wrap items-center gap-2">
            <span>
              Menampilkan <strong className="font-mono-code text-[#111827]">{displayedTableRows.length}</strong> dari{' '}
              <strong className="font-mono-code text-[#111827]">{complaints.length}</strong> aduan (Data simulasi)
            </span>
            {selectedChannel !== 'Semua' && (
              <button
                type="button"
                onClick={() => setSelectedChannel('Semua')}
                className="rounded-[4px] border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#163A5F] hover:bg-[#EBF1F7]"
              >
                Kanal: {selectedChannel} ×
              </button>
            )}
          </div>
          <Link
            to={isOperator ? '/data-aduan' : '/evaluasi'}
            className="font-medium text-[#163A5F] underline-offset-2 hover:underline"
          >
            {isOperator ? 'Kelola semua di Data Aduan' : 'Buka Evaluasi & Laporan'}
          </Link>
        </div>
      </section>
    </div>
  );
}
