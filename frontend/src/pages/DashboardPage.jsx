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
import {
  ArrowRight,
  ChevronRight,
  FileBarChart2,
  ListChecks,
  MapPin,
  Plus,
} from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { CHANNELS } from '../data/referenceData';
import { formatDateShortId } from '../utils/formatters';
import { StatusBadge } from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';
import { SurabayaMiniMap } from '../components/map/SurabayaMiniMap';

function getSchoolLevelTag(item) {
  const name = (item.schoolName || '').toUpperCase();
  if (name.startsWith('SMP')) {
    return { label: 'SMP', classes: 'bg-[#EBF1F7] text-[#163A5F] border-[#C7D8EA]' };
  }
  if (name.startsWith('SD')) {
    return { label: 'SD', classes: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]' };
  }
  if (name.startsWith('SMA')) {
    return { label: 'SMA', classes: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]' };
  }
  if (name.startsWith('SMK')) {
    return { label: 'SMK', classes: 'bg-[#FEF9EC] text-[#92400E] border-[#FDE68A]' };
  }
  return { label: 'Wilayah', classes: 'bg-[#F4F6F9] text-[#4B5563] border-[#D9E0E8]' };
}

function TrendTooltip({ active, payload, label }) {
  if (!active || !payload || !payload.length) return null;
  const totalPoint = payload.find((p) => p.dataKey === 'total');
  const resolvedPoint = payload.find((p) => p.dataKey === 'resolved');
  const totalVal = totalPoint?.value ?? 0;
  const resolvedVal = resolvedPoint?.value ?? 0;
  const rate = totalVal > 0 ? Math.round((resolvedVal / totalVal) * 100) : 0;

  return (
    <div className="rounded-[10px] border border-[#D9E0E8] bg-white px-3.5 py-2.5 text-[12px] shadow-md">
      <div className="font-display font-semibold text-[#111827]">{label} 2026</div>
      <div className="mt-1.5 space-y-1">
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[#4B5563]">
            <span className="h-2 w-2 rounded-full bg-[#163A5F]" aria-hidden="true" />
            Aduan masuk
          </span>
          <span className="font-mono-code font-semibold text-[#111827]">{totalVal}</span>
        </div>
        <div className="flex items-center justify-between gap-5">
          <span className="flex items-center gap-1.5 text-[#4B5563]">
            <span className="h-2 w-2 rounded-full bg-[#6482A3]" aria-hidden="true" />
            Selesai
          </span>
          <span className="font-mono-code font-semibold text-[#0E6245]">
            {resolvedVal} ({rate}%)
          </span>
        </div>
      </div>
      <div className="mt-1.5 border-t border-[#EEF2F6] pt-1 text-[10px] text-[#596370]">
        Data simulasi bulanan
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="space-y-6" role="status" aria-live="polite">
      <p className="text-[13px] font-medium text-[#4B5563]">
        Memuat ringkasan aduan pendidikan Surabaya...
      </p>
      <div className="lentera-panel grid grid-cols-1 divide-y divide-[#E5EAF0] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x">
        {[1, 2, 3, 4].map((idx) => (
          <div key={idx} className="space-y-2.5 p-5">
            <div className="h-3 w-28 rounded bg-[#EBF1F7]" />
            <div className="h-9 w-16 rounded bg-[#EBF1F7]" />
            <div className="h-3 w-36 rounded bg-[#F4F6F9]" />
          </div>
        ))}
      </div>
      <div className="grid grid-cols-1 gap-5 xl:grid-cols-12">
        <div className="lentera-panel h-[360px] p-5 xl:col-span-7" />
        <div className="lentera-panel h-[360px] p-5 xl:col-span-5" />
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
  const [tableSort, setTableSort] = useState('default');
  const [selectedChannel, setSelectedChannel] = useState('Semua');

  useEffect(() => {
    setTableTab(isOperator ? 'urgent' : 'all');
  }, [isOperator]);

  const metrics = useMemo(() => {
    const total = complaints.length;
    const unhandled = complaints.filter((c) => c.status === 'Belum Ditindaklanjuti').length;
    const unverified = complaints.filter(
      (c) => c.verificationStatus === 'Perlu Tinjauan' && c.status !== 'Selesai'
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

  const liveMonthlyTrend = useMemo(() => {
    const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    if (complaints.length === 0) return monthlyTrend;
    const buckets = MONTH_LABELS.map((month) => ({ month, total: 0, resolved: 0 }));
    complaints.forEach((c) => {
      if (!c.reportedAt) return;
      const d = new Date(c.reportedAt);
      if (Number.isNaN(d.getTime())) return;
      const idx = d.getMonth();
      if (idx >= 0 && idx < 12) {
        buckets[idx].total += 1;
        if (c.status === 'Selesai') {
          buckets[idx].resolved += 1;
        }
      }
    });
    const hasAny = buckets.some((b) => b.total > 0);
    return hasAny ? buckets : monthlyTrend;
  }, [complaints, monthlyTrend]);

  const peakMonth = useMemo(() => {
    if (!liveMonthlyTrend.length) return null;
    const best = liveMonthlyTrend.reduce(
      (acc, cur) => (cur.total > acc.total ? cur : acc),
      liveMonthlyTrend[0]
    );
    return best.total > 0 ? best : null;
  }, [liveMonthlyTrend]);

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
    const filtered =
      selectedChannel === 'Semua'
        ? base
        : base.filter((item) => item.channel === selectedChannel);

    if (tableSort === 'priority-desc') {
      return [...filtered].sort((a, b) => (b.priorityScore ?? 0) - (a.priorityScore ?? 0));
    }
    if (tableSort === 'priority-asc') {
      return [...filtered].sort((a, b) => (a.priorityScore ?? 0) - (b.priorityScore ?? 0));
    }
    return filtered;
  }, [tableTab, tableSort, selectedChannel, urgentComplaints, unverifiedComplaints, allRecentComplaints]);

  const tablePagination = usePagination(displayedTableRows, 10);

  const handleChannelClick = (channel) => {
    if (selectedChannel === channel) {
      setSelectedChannel('Semua');
      return;
    }
    setSelectedChannel(channel);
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

  const focusTableWithTab = (nextTab) => {
    setSelectedChannel('Semua');
    setTableTab(nextTab);
    const el = document.getElementById('daftar-aduan-section');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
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
    const total = complaints.length || 1;
    return rows.map((row) => ({
      ...row,
      pct: Math.round((row.count / maxCount) * 100),
      sharePct: Math.round((row.count / total) * 100),
    }));
  }, [complaints]);

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-[12px] border border-[#FECDCA] bg-[#FEF3F2] p-5 text-[#B42318]"
      >
        <h1 className="font-display text-[16px] font-semibold">Gagal memuat data dashboard</h1>
        <p className="mt-1 text-[13px]">{error}</p>
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 min-h-[40px] rounded-[8px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47]"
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
          Belum ada aduan masuk
        </h1>
        <p className="mx-auto mt-1.5 max-w-[54ch] text-[13px] text-[#4B5563]">
          Tambahkan laporan manual atau unggah berkas CSV/Excel di menu Data Aduan untuk mulai
          memantau klasifikasi dan sebaran sekolah.
        </p>
        <div className="mt-5">
          <Link
            to="/data-aduan"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[8px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47]"
          >
            Input atau impor data aduan
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Editorial Civic Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5EAF0] pb-5 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.06em] text-[#596370]">
            <span>Dinas Pendidikan Kota Surabaya</span>
            <span className="text-[#CBD5E1]" aria-hidden="true">
              /
            </span>
            <span className="text-[#163A5F]">
              {isOperator ? 'Meja Operasional' : 'Ringkasan Pimpinan'}
            </span>
          </div>
          <h1 className="font-display text-[24px] font-bold leading-tight tracking-[-0.025em] text-[#111827]">
            {isOperator
              ? 'Pantauan Aduan Pendidikan'
              : 'Ringkasan Eksekutif Aduan Pendidikan'}
          </h1>
          <p className="max-w-[64ch] text-[13px] leading-relaxed text-[#4B5563]">
            {isOperator
              ? 'Sebaran sekolah berbasis NPSN, tren laporan 2026, dan antrean prioritas lintas 4 kanal resmi.'
              : 'Gambaran pola wilayah, lonjakan bulanan, dan tingkat penyelesaian aduan lintas kanal.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {isOperator ? (
            <>
              <Link
                to="/prioritas"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] border border-[#CBD5E1] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
              >
                <ListChecks className="h-4 w-4 text-[#163A5F]" aria-hidden="true" />
                <span>Antrean prioritas</span>
              </Link>
              <Link
                to="/data-aduan"
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0F2A47]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Input aduan</span>
              </Link>
            </>
          ) : (
            <Link
              to="/evaluasi"
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-[8px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white shadow-xs transition-colors hover:bg-[#0F2A47]"
            >
              <FileBarChart2 className="h-4 w-4" aria-hidden="true" />
              <span>Buka evaluasi &amp; laporan</span>
            </Link>
          )}
        </div>
      </div>

      {/* Row 1: Unified 4-Column KPI Strip with Interactive Focus */}
      <section
        aria-label="Ringkasan indikator aduan"
        className="lentera-panel grid grid-cols-1 divide-y divide-[#E5EAF0] overflow-hidden sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
      >
        <button
          type="button"
          onClick={() => focusTableWithTab('all')}
          className="lentera-kpi-cell group p-5 text-left"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
              Total aduan
            </span>
            <span className="font-mono-code text-[11px] text-[#596370]">4 kanal</span>
          </div>
          <div className="font-display tabular-nums mt-2 text-[34px] font-bold leading-none tracking-[-0.03em] text-[#111827]">
            {metrics.total}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#596370]">
            <span>Data simulasi terhimpun</span>
            <ArrowRight
              className="h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#163A5F]"
              aria-hidden="true"
            />
          </div>
        </button>

        <button
          type="button"
          onClick={() => focusTableWithTab('urgent')}
          className="group relative border-t border-[#E5EAF0] bg-[#FEF6F5] p-5 text-left transition-colors hover:bg-[#FEECEB] sm:border-t-0 sm:border-l lg:border-l-0"
        >
          <div className="absolute inset-x-0 top-0 h-[3px] bg-[#B42318]" aria-hidden="true" />
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#B42318]">
              Belum ditindaklanjuti
            </span>
            {urgentComplaints.length > 0 && (
              <span className="rounded-[4px] bg-[#FEE4E2] px-1.5 py-0.5 font-mono-code text-[10px] font-semibold text-[#B42318]">
                {urgentComplaints.length} mendesak
              </span>
            )}
          </div>
          <div className="font-display tabular-nums mt-2 text-[34px] font-bold leading-none tracking-[-0.03em] text-[#B42318]">
            {metrics.unhandled}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#7A271A]">
            <span>{metrics.unverified} menunggu verifikasi NLP</span>
            <ArrowRight
              className="h-3.5 w-3.5 text-[#B42318] transition-transform duration-150 group-hover:translate-x-0.5"
              aria-hidden="true"
            />
          </div>
        </button>

        <Link
          to="/monitoring"
          className="lentera-kpi-cell group block border-t border-[#E5EAF0] p-5 text-left lg:border-t-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
              Dalam proses
            </span>
            <span className="font-mono-code text-[11px] text-[#1D4ED8]">{metrics.inProgressPct}%</span>
          </div>
          <div className="font-display tabular-nums mt-2 text-[34px] font-bold leading-none tracking-[-0.03em] text-[#1D4ED8]">
            {metrics.inProgress}
          </div>
          <div className="mt-2.5 flex items-center justify-between text-[12px] text-[#596370]">
            <span>Termasuk menunggu konfirmasi</span>
            <ArrowRight
              className="h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#1D4ED8]"
              aria-hidden="true"
            />
          </div>
        </Link>

        <Link
          to={isOperator ? '/monitoring' : '/evaluasi'}
          className="lentera-kpi-cell group block border-t border-[#E5EAF0] p-5 text-left sm:border-l lg:border-t-0 lg:border-l-0"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
              Selesai terverifikasi
            </span>
            <span className="font-mono-code rounded-[4px] border border-[#A7F3D0] bg-[#ECFDF5] px-1.5 py-0.5 text-[11px] font-semibold text-[#0E6245]">
              {metrics.resolvedPct}%
            </span>
          </div>
          <div className="font-display tabular-nums mt-2 text-[34px] font-bold leading-none tracking-[-0.03em] text-[#0E6245]">
            {metrics.resolved}
          </div>
          <div className="mt-3 space-y-1.5">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#E5EAF0]">
              <div
                className="h-full rounded-full bg-[#0E6245] transition-[width] duration-300"
                style={{ width: `${metrics.resolvedPct}%` }}
              />
            </div>
            <div className="flex items-center justify-between text-[11px] text-[#596370]">
              <span>Terverifikasi catatan hasil</span>
              <ArrowRight
                className="h-3.5 w-3.5 text-[#94A3B8] transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-[#0E6245]"
                aria-hidden="true"
              />
            </div>
          </div>
        </Link>
      </section>

      {/* Row 2: Balanced Visual Row (Monochrome Map 7/12 + Storytelling Chart 5/12) */}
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
                Koordinat sekolah mengacu pada referensi NPSN Kemendikdasmen
              </p>
            </div>
            <Link
              to="/pemetaan"
              className="inline-flex min-h-[34px] items-center gap-1.5 rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-1 text-[12px] font-medium text-[#111827] transition-colors hover:border-[#94A3B8] hover:bg-[#F8FAFC]"
            >
              <MapPin className="h-3.5 w-3.5 text-[#163A5F]" aria-hidden="true" />
              <span>Buka peta penuh</span>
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
                    ? 'Lonjakan aduan bulanan 2026'
                    : 'Kategori aduan terbanyak'}
                </h2>
                <p className="mt-0.5 text-[12px] text-[#596370]">
                  {analyticsTab === 'trend'
                    ? 'Puncak laporan terjadi saat masa SPMB (Juni dan Juli)'
                    : `Sebaran dari 9 taksonomi aduan pendidikan (n=${metrics.total})`}
                </p>
              </div>
            </div>

            <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Pilih tampilan grafik"
                className="inline-flex rounded-[7px] border border-[#D9E0E8] bg-[#F4F6F9] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={analyticsTab === 'trend'}
                  onClick={() => setAnalyticsTab('trend')}
                  className={`min-h-[32px] rounded-[5px] px-3 text-[12px] font-medium transition-colors duration-150 ${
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
                  className={`min-h-[32px] rounded-[5px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                    analyticsTab === 'category'
                      ? 'bg-white text-[#163A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Kategori
                </button>
              </div>

              {analyticsTab === 'trend' && peakMonth && (
                <span className="inline-flex items-center gap-1.5 rounded-[6px] border border-[#FDE68A] bg-[#FEF9EC] px-2.5 py-1 text-[11px] font-medium text-[#92400E]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#D97706]" aria-hidden="true" />
                  Puncak SPMB:{' '}
                  <strong className="font-mono-code">
                    {peakMonth.month} ({peakMonth.total})
                  </strong>
                </span>
              )}
            </div>

            {analyticsTab === 'trend' ? (
              <div className="mt-4 h-[230px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={liveMonthlyTrend}
                    margin={{ top: 14, right: 12, left: -18, bottom: 0 }}
                  >
                    <defs>
                      <linearGradient id="lenteraTrendFill" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#163A5F" stopOpacity={0.2} />
                        <stop offset="95%" stopColor="#163A5F" stopOpacity={0.01} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#EEF2F6" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="month"
                      tick={{ fill: '#596370', fontSize: 11 }}
                      axisLine={{ stroke: '#E2E8F0' }}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fill: '#596370', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip content={<TrendTooltip />} />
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
                      name="Total aduan"
                      stroke="#163A5F"
                      strokeWidth={2.25}
                      fill="url(#lenteraTrendFill)"
                      isAnimationActive={false}
                      activeDot={{ r: 4, fill: '#163A5F', stroke: '#FFFFFF', strokeWidth: 2 }}
                    />
                    <Area
                      type="monotone"
                      dataKey="resolved"
                      name="Selesai"
                      stroke="#6482A3"
                      strokeWidth={1.5}
                      strokeDasharray="4 3"
                      fill="none"
                      isAnimationActive={false}
                      activeDot={{ r: 3.5, fill: '#6482A3', stroke: '#FFFFFF', strokeWidth: 1.5 }}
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
                {categoryCounts.slice(0, 6).map((row, idx) => (
                  <li key={row.category} className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-[12px]">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-mono-code w-5 shrink-0 text-[11px] text-[#94A3B8]">
                          0{idx + 1}
                        </span>
                        <span className="truncate font-medium text-[#111827]">{row.category}</span>
                      </div>
                      <div className="flex shrink-0 items-baseline gap-1.5">
                        <span className="font-mono-code font-semibold text-[#163A5F]">
                          {row.count}
                        </span>
                        <span className="font-mono-code text-[11px] text-[#596370]">
                          ({row.sharePct}%)
                        </span>
                      </div>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-[#EBF1F7]">
                      <div
                        className="h-full rounded-full bg-[#163A5F] transition-[width] duration-300"
                        style={{ width: `${row.pct}%` }}
                      />
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Alur & Tindak Lanjut bar */}
          <div className="mt-5 border-t border-[#EEF2F6] pt-3.5">
            <div className="flex items-center justify-between text-[12px]">
              <span className="font-semibold text-[#111827]">Status tindak lanjut</span>
              <span className="font-mono-code text-[11px] text-[#596370]">
                {metrics.resolved}/{metrics.total} selesai
              </span>
            </div>
            <div className="mt-2 flex h-2.5 w-full overflow-hidden rounded-full bg-[#EBF1F7]">
              <div
                style={{ width: `${metrics.unhandledPct}%` }}
                className="bg-[#B42318] transition-[width] duration-300"
                title={`Belum ditindaklanjuti: ${metrics.unhandled}`}
              />
              <div
                style={{ width: `${metrics.inProgressPct}%` }}
                className="bg-[#1D4ED8] transition-[width] duration-300"
                title={`Dalam proses / menunggu konfirmasi: ${metrics.inProgress}`}
              />
              <div
                style={{ width: `${metrics.resolvedPct}%` }}
                className="bg-[#0E6245] transition-[width] duration-300"
                title={`Selesai: ${metrics.resolved}`}
              />
            </div>
            <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#4B5563]">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#B42318]" aria-hidden="true" />
                Belum ditindaklanjuti ({metrics.unhandled})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#1D4ED8]" aria-hidden="true" />
                Proses ({metrics.inProgress})
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2 w-2 rounded-full bg-[#0E6245]" aria-hidden="true" />
                Selesai ({metrics.resolved})
              </span>
            </div>
          </div>
        </section>
      </div>

      {/* Row 3: Full-Width Unified Complaints Table with 4-Channel Summary Strip */}
      <section
        id="daftar-aduan-section"
        aria-labelledby="unified-complaints-heading"
        className="lentera-panel overflow-hidden scroll-mt-4"
      >
        <div className="flex flex-col gap-3 border-b border-[#E5EAF0] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="unified-complaints-heading"
              className="font-display text-[15px] font-semibold text-[#111827]"
            >
              Daftar aduan lintas 4 kanal
            </h2>
            <p className="mt-0.5 text-[12px] text-[#596370]">
              Pilih kanal di bawah untuk menyaring, atau klik baris laporan untuk detail lengkap
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Urutkan prioritas daftar aduan"
              value={tableSort}
              onChange={(e) => setTableSort(e.target.value)}
              className="min-h-[36px] rounded-[7px] border border-[#D9E0E8] bg-white px-2.5 text-[12px] font-medium text-[#111827]"
            >
              <option value="default">Urutan bawaan</option>
              <option value="priority-desc">Prioritas: Tinggi → Rendah</option>
              <option value="priority-asc">Prioritas: Rendah → Tinggi</option>
            </select>

            <div
              role="tablist"
              aria-label="Filter tab daftar aduan"
              className="inline-flex flex-wrap rounded-[7px] border border-[#D9E0E8] bg-[#F4F6F9] p-0.5"
            >
            <button
              type="button"
              role="tab"
              aria-selected={tableTab === 'urgent'}
              onClick={() => setTableTab('urgent')}
              className={`min-h-[34px] rounded-[5px] px-3 text-[12px] font-medium transition-colors duration-150 ${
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
              className={`min-h-[34px] rounded-[5px] px-3 text-[12px] font-medium transition-colors duration-150 ${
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
              className={`min-h-[34px] rounded-[5px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                tableTab === 'all'
                  ? 'bg-white text-[#163A5F] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Semua terbaru ({allRecentComplaints.length})
            </button>
            </div>
          </div>
        </div>

        {/* Ringkasan 4 Kanal Pengaduan (klik untuk menyaring tabel) */}
        <div
          aria-label="Ringkasan aduan per kanal pengaduan"
          className="grid grid-cols-1 divide-y divide-[#E5EAF0] border-b border-[#E5EAF0] bg-[#F8FAFC] sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-4 lg:divide-x"
        >
          {channelSummary.map((ch) => {
            const isActive = selectedChannel === ch.channel;
            return (
              <button
                key={ch.channel}
                type="button"
                aria-pressed={isActive}
                onClick={() => handleChannelClick(ch.channel)}
                className={`relative p-4 text-left transition-colors duration-150 ${
                  isActive ? 'bg-white' : 'hover:bg-[#F1F5F9]'
                }`}
              >
                {isActive && (
                  <span
                    className="absolute inset-x-0 top-0 h-[3px]"
                    style={{ backgroundColor: ch.color }}
                    aria-hidden="true"
                  />
                )}
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`truncate text-[12px] ${
                      isActive ? 'font-semibold text-[#111827]' : 'font-medium text-[#4B5563]'
                    }`}
                  >
                    {ch.channel}
                  </span>
                  <span className="font-mono-code shrink-0 text-[11px] text-[#596370]">
                    {ch.pct}%
                  </span>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1.5">
                  <span className="font-display tabular-nums text-[22px] font-bold leading-none text-[#111827]">
                    {ch.count}
                  </span>
                  <span className="text-[11px] text-[#596370]">laporan</span>
                </div>
                <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-full transition-[width] duration-300"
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
          {displayedTableRows.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-[13px] font-medium text-[#111827]">
                Tidak ada laporan pada kombinasi filter ini.
              </p>
              <p className="mt-1 text-[12px] text-[#596370]">
                Coba tampilkan semua kanal atau pindah ke tab Semua terbaru.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSelectedChannel('Semua');
                  setTableTab('all');
                }}
                className="mt-3 inline-flex min-h-[36px] items-center rounded-[7px] border border-[#CBD5E1] bg-white px-3 py-1.5 text-[12px] font-medium text-[#163A5F] hover:bg-[#F4F6F9]"
              >
                Tampilkan semua laporan
              </button>
            </div>
          ) : (
            <table className="w-full min-w-[680px] border-collapse text-left">
              <thead>
                <tr className="border-b border-[#E5EAF0] bg-[#F8FAFC] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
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
                {tablePagination.paginatedItems.map((item) => {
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
                      <td className="px-4 py-3.5 whitespace-nowrap text-[#374151]">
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
                          {typeof item.priorityScore === 'number' && (
                            <span className="font-mono-code text-[11px] font-normal text-[#596370]">
                              · {item.priorityScore.toFixed(1).replace('.', ',')}
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 whitespace-nowrap">
                        <div className="flex items-center justify-between gap-3">
                          <StatusBadge status={item.status} />
                          <ChevronRight
                            className="h-4 w-4 shrink-0 text-[#94A3B8] transition-all duration-150 group-hover:translate-x-0.5 group-hover:text-[#163A5F]"
                            aria-hidden="true"
                          />
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E5EAF0] bg-[#FAFBFC] px-5 py-3 text-[12px] text-[#596370]">
          <div className="flex flex-wrap items-center gap-2.5">
            <Pagination
              page={tablePagination.page}
              totalPages={tablePagination.totalPages}
              totalItems={tablePagination.totalItems}
              startIndex={tablePagination.startIndex}
              endIndex={tablePagination.endIndex}
              onPageChange={tablePagination.setPage}
              itemLabel="aduan"
            />
            {selectedChannel !== 'Semua' && (
              <button
                type="button"
                onClick={() => setSelectedChannel('Semua')}
                className="rounded-[5px] border border-[#CBD5E1] bg-white px-2 py-0.5 text-[11px] font-medium text-[#163A5F] hover:bg-[#EBF1F7]"
              >
                Kanal: {selectedChannel} ×
              </button>
            )}
          </div>
          <Link
            to={isOperator ? '/data-aduan' : '/evaluasi'}
            className="inline-flex items-center gap-1 font-medium text-[#163A5F] underline-offset-2 hover:underline"
          >
            <span>{isOperator ? 'Kelola semua di Data Aduan' : 'Buka Evaluasi & Laporan'}</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </Link>
        </div>
      </section>
    </div>
  );
}
