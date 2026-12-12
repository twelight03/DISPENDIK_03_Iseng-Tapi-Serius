import { useMemo, useState } from 'react';
import { Crosshair, Eye, EyeOff, RotateCcw, SlidersHorizontal, X } from 'lucide-react';
import { SCHOOL_REFERENCES, SURABAYA_KECAMATAN } from '../data/referenceData';
import { formatDateShortId } from '../utils/formatters';
import {
  PriorityBadge,
  SimulationBadge,
  StatusBadge,
} from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';
import { SurabayaFullMap } from '../components/map/SurabayaFullMap';

// Tanggal acuan dataset simulasi agar filter periode 7/30 hari bekerja deterministik
const SIMULATION_NOW = new Date('2026-12-08T23:59:59+07:00').getTime();

function getSchoolLevel(schoolName, refLevel) {
  if (refLevel) return refLevel;
  const name = (schoolName || '').toUpperCase();
  if (name.startsWith('SMP')) return 'SMP';
  if (name.startsWith('SD')) return 'SD';
  if (name.startsWith('SMA') || name.startsWith('SMK')) return 'SMA/SMK';
  return null;
}

function getSchoolLevelTag(schoolName) {
  const name = (schoolName || '').toUpperCase();
  if (name.startsWith('SMP')) {
    return { label: 'SMP', classes: 'bg-[#EBF1F7] text-[#163A5F] border-[#C7D8EA]' };
  }
  if (name.startsWith('SD')) {
    return { label: 'SD', classes: 'bg-[#F0FDFA] text-[#0F766E] border-[#99F6E4]' };
  }
  if (name.startsWith('SMA') || name.startsWith('SMK')) {
    return { label: 'SMA/SMK', classes: 'bg-[#FEF9EC] text-[#92400E] border-[#FDE68A]' };
  }
  return { label: 'Sekolah', classes: 'bg-[#F4F6F9] text-[#4B5563] border-[#D9E0E8]' };
}

export function MapPage({
  complaints,
  kecamatanList = SURABAYA_KECAMATAN,
  schoolsList = SCHOOL_REFERENCES,
  isLoading,
  error,
  onRetry,
  onSelectComplaint,
}) {
  const [selectedCategory, setSelectedCategory] = useState('Semua');
  const [selectedKecamatan, setSelectedKecamatan] = useState('Semua');
  const [selectedLevel, setSelectedLevel] = useState('Semua');
  const [selectedPriority, setSelectedPriority] = useState('Semua');
  const [selectedPeriod, setSelectedPeriod] = useState('all');
  const [onlyRecurring, setOnlyRecurring] = useState(false);
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [showMarkers, setShowMarkers] = useState(true);
  const [showBoundaries, setShowBoundaries] = useState(true);
  const [mapMode, setMapMode] = useState('schools');
  const [resetZoomTick, setResetZoomTick] = useState(0);
  const [inspectorTab, setInspectorTab] = useState('mapped');
  const [selectedNpsn, setSelectedNpsn] = useState(null);

  const schoolRefMap = useMemo(() => {
    const map = new Map();
    schoolsList.forEach((ref) => map.set(ref.npsn, ref));
    return map;
  }, [schoolsList]);

  const availableCategories = useMemo(() => {
    const set = new Set();
    complaints.forEach((c) => {
      if (c.category) set.add(c.category);
    });
    return Array.from(set).sort();
  }, [complaints]);

  const kecamatanCounts = useMemo(() => {
    const map = new Map();
    complaints.forEach((c) => {
      if (c.kecamatan) map.set(c.kecamatan, (map.get(c.kecamatan) || 0) + 1);
    });
    return map;
  }, [complaints]);

  const availableKecamatan = useMemo(() => {
    const set = new Set(kecamatanList);
    complaints.forEach((c) => {
      if (c.kecamatan) set.add(c.kecamatan);
    });
    return Array.from(set).sort();
  }, [complaints, kecamatanList]);

  const filteredComplaints = useMemo(() => {
    return complaints.filter((item) => {
      if (selectedCategory !== 'Semua' && item.category !== selectedCategory) return false;
      if (selectedKecamatan !== 'Semua' && item.kecamatan !== selectedKecamatan) return false;
      if (selectedLevel !== 'Semua') {
        const ref = item.npsn ? schoolRefMap.get(item.npsn) : null;
        const itemLevel = getSchoolLevel(item.schoolName, ref?.level);
        if (itemLevel !== selectedLevel) return false;
      }
      if (selectedPriority !== 'Semua' && item.priority !== selectedPriority) return false;
      if (selectedPeriod !== 'all') {
        const days = selectedPeriod === '7d' ? 7 : 30;
        const refNow = Math.max(Date.now(), SIMULATION_NOW);
        const diffDays = (refNow - new Date(item.reportedAt).getTime()) / (1000 * 60 * 60 * 24);
        if (diffDays > days) return false;
      }
      return true;
    });
  }, [
    complaints,
    selectedCategory,
    selectedKecamatan,
    selectedLevel,
    selectedPriority,
    selectedPeriod,
    schoolRefMap,
  ]);

  const mappedSchools = useMemo(() => {
    const map = new Map();
    filteredComplaints.forEach((item) => {
      if (!item.npsn || typeof item.lat !== 'number' || typeof item.lng !== 'number') return;
      const existing = map.get(item.npsn);
      if (!existing) {
        const ref = schoolRefMap.get(item.npsn);
        map.set(item.npsn, {
          npsn: item.npsn,
          schoolName: item.schoolName,
          level: ref?.level || (item.schoolName?.startsWith('SMP') ? 'SMP' : 'SD'),
          address: ref?.address || '',
          kecamatan: item.kecamatan,
          kelurahan: item.kelurahan,
          lat: item.lat,
          lng: item.lng,
          coordinateStatus: ref?.verificationStatus || 'Terverifikasi',
          count: 1,
          highestPriority: item.priority,
          latestComplaint: item,
          complaints: [item],
        });
      } else {
        existing.count += 1;
        existing.complaints.push(item);
        if (item.priority === 'Tinggi') existing.highestPriority = 'Tinggi';
        else if (item.priority === 'Sedang' && existing.highestPriority === 'Rendah') {
          existing.highestPriority = 'Sedang';
        }
        if (new Date(item.reportedAt) > new Date(existing.latestComplaint.reportedAt)) {
          existing.latestComplaint = item;
        }
      }
    });

    let list = Array.from(map.values())
      .map((s) => ({
        ...s,
        complaints: [...s.complaints].sort(
          (a, b) => new Date(b.reportedAt) - new Date(a.reportedAt)
        ),
      }))
      .sort((a, b) => b.count - a.count);

    if (onlyRecurring) {
      list = list.filter((s) => s.count >= 2);
    }
    return list;
  }, [filteredComplaints, onlyRecurring, schoolRefMap]);

  const districtClusters = useMemo(() => {
    const map = new Map();
    mappedSchools.forEach((school) => {
      if (!school.kecamatan) return;
      const existing = map.get(school.kecamatan);
      const highInSchool = school.complaints.filter((c) => c.priority === 'Tinggi').length;
      if (!existing) {
        map.set(school.kecamatan, {
          district: school.kecamatan,
          latSum: school.lat,
          lngSum: school.lng,
          schoolCount: 1,
          count: school.count,
          highCount: highInSchool,
        });
      } else {
        existing.latSum += school.lat;
        existing.lngSum += school.lng;
        existing.schoolCount += 1;
        existing.count += school.count;
        existing.highCount += highInSchool;
      }
    });
    return Array.from(map.values()).map((c) => ({
      district: c.district,
      lat: c.latSum / c.schoolCount,
      lng: c.lngSum / c.schoolCount,
      schoolCount: c.schoolCount,
      count: c.count,
      highCount: c.highCount,
    }));
  }, [mappedSchools]);

  const unmappedComplaints = useMemo(() => {
    return filteredComplaints
      .filter((item) => !item.npsn || item.lat == null || item.lng == null)
      .sort((a, b) => new Date(b.reportedAt) - new Date(a.reportedAt));
  }, [filteredComplaints]);

  const mappedSchoolsPagination = usePagination(mappedSchools, 10);
  const unmappedPagination = usePagination(unmappedComplaints, 10);

  const districtDistribution = useMemo(() => {
    const counts = new Map();
    filteredComplaints.forEach((item) => {
      const key = item.kecamatan || 'Tingkat Kota';
      counts.set(key, (counts.get(key) || 0) + 1);
    });
    const rows = Array.from(counts.entries())
      .map(([district, count]) => ({
        district,
        count,
        isFilterable: district !== 'Tingkat Kota',
      }))
      .sort((a, b) => b.count - a.count);
    const max = rows[0]?.count || 1;
    return rows.map((row) => ({ ...row, pct: Math.round((row.count / max) * 100) }));
  }, [filteredComplaints]);

  const recurringSchoolCount = useMemo(
    () => mappedSchools.filter((s) => s.count >= 2).length,
    [mappedSchools]
  );

  const topDistrict = useMemo(
    () => districtDistribution.find((d) => d.isFilterable) || null,
    [districtDistribution]
  );

  const selectedSchool = useMemo(
    () => mappedSchools.find((s) => s.npsn === selectedNpsn) || null,
    [mappedSchools, selectedNpsn]
  );

  const advancedFilterCount =
    (selectedPriority !== 'Semua' ? 1 : 0) +
    (selectedPeriod !== 'all' ? 1 : 0) +
    (onlyRecurring ? 1 : 0);

  const hasActiveFilter =
    selectedCategory !== 'Semua' ||
    selectedKecamatan !== 'Semua' ||
    selectedLevel !== 'Semua' ||
    advancedFilterCount > 0;

  const resetFilters = () => {
    setSelectedCategory('Semua');
    setSelectedKecamatan('Semua');
    setSelectedLevel('Semua');
    setSelectedPriority('Semua');
    setSelectedPeriod('all');
    setOnlyRecurring(false);
    setSelectedNpsn(null);
  };

  if (isLoading) {
    return (
      <div className="space-y-4" role="status" aria-live="polite">
        <p className="text-[13px] font-medium text-[#4B5563]">
          Memuat data pemetaan geospasial satuan pendidikan...
        </p>
        <div className="lentera-panel h-[520px] p-5" />
      </div>
    );
  }

  if (error) {
    return (
      <div
        role="alert"
        className="rounded-[10px] border border-[#FECDCA] bg-[#FEF3F2] p-5 text-[#B42318]"
      >
        <h1 className="font-display text-[16px] font-semibold">Gagal memuat data pemetaan</h1>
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

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
            Pemetaan Aduan Satuan Pendidikan
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Identifikasi konsentrasi aduan, pola berulang per NPSN/kecamatan, serta pantau laporan
            belum terpetakan secara terpisah.
          </p>
        </div>
        <SimulationBadge label="DATA SIMULASI" />
      </div>

      {/* Spatial Summary Mini Strip (4 quick hotspots) */}
      <section
        aria-label="Ringkasan spasial"
        className="lentera-panel grid grid-cols-2 divide-y divide-[#E5EAF0] overflow-hidden lg:grid-cols-4 lg:divide-y-0 lg:divide-x"
      >
        <div className="p-3.5 sm:px-4">
          <div className="text-[11px] font-medium text-[#596370]">Sekolah terdampak</div>
          <div className="font-display tabular-nums mt-0.5 text-[22px] font-bold text-[#111827]">
            {mappedSchools.length}
          </div>
        </div>
        <div className="border-l border-[#E5EAF0] p-3.5 sm:px-4 lg:border-l-0">
          <div className="text-[11px] font-medium text-[#596370]">Pola berulang (&gt;= 2)</div>
          <div className="font-display tabular-nums mt-0.5 text-[22px] font-bold text-[#B42318]">
            {recurringSchoolCount}
          </div>
        </div>
        <div className="p-3.5 sm:px-4">
          <div className="text-[11px] font-medium text-[#596370]">Kecamatan tertinggi</div>
          <div className="mt-0.5 truncate text-[15px] font-bold text-[#163A5F]">
            {topDistrict ? `${topDistrict.district} (${topDistrict.count})` : '-'}
          </div>
        </div>
        <button
          type="button"
          onClick={() => setInspectorTab('unmapped')}
          className="border-l border-[#E5EAF0] p-3.5 text-left hover:bg-[#F8FAFC] sm:px-4 lg:border-l-0"
        >
          <div className="text-[11px] font-medium text-[#596370]">Belum terpetakan</div>
          <div className="font-display tabular-nums mt-0.5 text-[22px] font-bold text-[#92400E]">
            {unmappedComplaints.length}
          </div>
        </button>
      </section>

      {/* Compact Filter Bar: 3 Primary Filters + Collapsible Filter Lainnya */}
      <section aria-label="Filter pemetaan aduan" className="lentera-panel p-3.5 sm:px-4">
        <div className="flex flex-wrap items-center gap-2">
          <div>
            <label htmlFor="fullmap-filter-kecamatan" className="sr-only">
              Filter kecamatan
            </label>
            <select
              id="fullmap-filter-kecamatan"
              value={selectedKecamatan}
              onChange={(e) => setSelectedKecamatan(e.target.value)}
              className="min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
            >
              <option value="Semua">Semua kecamatan</option>
              {availableKecamatan.map((kec) => {
                const count = kecamatanCounts.get(kec) || 0;
                return (
                  <option key={kec} value={kec}>
                    Kec. {kec}
                    {count > 0 ? ` (${count})` : ''}
                  </option>
                );
              })}
            </select>
          </div>

          <div>
            <label htmlFor="fullmap-filter-category" className="sr-only">
              Filter kategori
            </label>
            <select
              id="fullmap-filter-category"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
            >
              <option value="Semua">Semua kategori</option>
              {availableCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="fullmap-filter-level" className="sr-only">
              Filter jenjang sekolah
            </label>
            <select
              id="fullmap-filter-level"
              value={selectedLevel}
              onChange={(e) => setSelectedLevel(e.target.value)}
              className="min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
            >
              <option value="Semua">Semua jenjang</option>
              <option value="SD">SD</option>
              <option value="SMP">SMP</option>
              <option value="SMA/SMK">SMA / SMK</option>
            </select>
          </div>

          <button
            type="button"
            aria-expanded={advancedOpen}
            onClick={() => setAdvancedOpen((prev) => !prev)}
            className={`inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 ${
              advancedOpen || advancedFilterCount > 0
                ? 'border-[#163A5F] bg-[#EBF1F7] text-[#163A5F]'
                : 'border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filter lainnya</span>
            {advancedFilterCount > 0 && (
              <span className="font-mono-code rounded-[4px] bg-[#163A5F] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                {advancedFilterCount}
              </span>
            )}
          </button>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="ml-auto inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[#D9E0E8] bg-[#F4F6F9] px-2.5 py-1 text-[12px] font-medium text-[#4B5563] hover:text-[#111827]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset filter</span>
            </button>
          )}
        </div>

        {advancedOpen && (
          <div className="mt-3 flex flex-wrap items-center gap-2 border-t border-[#E5EAF0] pt-3">
            <div>
              <label htmlFor="fullmap-filter-priority" className="sr-only">
                Filter prioritas
              </label>
              <select
                id="fullmap-filter-priority"
                value={selectedPriority}
                onChange={(e) => setSelectedPriority(e.target.value)}
                className="min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
              >
                <option value="Semua">Semua prioritas</option>
                <option value="Tinggi">Prioritas tinggi</option>
                <option value="Sedang">Prioritas sedang</option>
                <option value="Rendah">Prioritas rendah</option>
              </select>
            </div>

            <div>
              <label htmlFor="fullmap-filter-period" className="sr-only">
                Filter periode
              </label>
              <select
                id="fullmap-filter-period"
                value={selectedPeriod}
                onChange={(e) => setSelectedPeriod(e.target.value)}
                className="min-h-[36px] rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] text-[#111827]"
              >
                <option value="all">Semua periode</option>
                <option value="7d">7 hari terakhir</option>
                <option value="30d">30 hari terakhir</option>
              </select>
            </div>

            <button
              type="button"
              aria-pressed={onlyRecurring}
              onClick={() => setOnlyRecurring((prev) => !prev)}
              className={`min-h-[36px] rounded-[6px] border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 ${
                onlyRecurring
                  ? 'border-[#163A5F] bg-[#163A5F] text-white'
                  : 'border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]'
              }`}
            >
              Hanya pola berulang (&gt;= 2 kasus)
            </button>
          </div>
        )}
      </section>

      {/* Main Split: Cartographic Map (8/12) + Docked Spatial Inspector (4/12) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        <div className="space-y-4 xl:col-span-8">
          <section aria-label="Peta sebaran sekolah Surabaya" className="lentera-panel space-y-3 p-4 sm:p-5">
            {/* Map mode switch & Reset Zoom Surabaya */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div
                role="tablist"
                aria-label="Mode tampilan peta"
                className="inline-flex rounded-[6px] border border-[#D9E0E8] bg-[#F4F6F9] p-0.5"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mapMode === 'schools'}
                  onClick={() => setMapMode('schools')}
                  className={`min-h-[32px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                    mapMode === 'schools'
                      ? 'bg-white text-[#163A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Titik Sekolah
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mapMode === 'districts'}
                  onClick={() => setMapMode('districts')}
                  className={`min-h-[32px] rounded-[4px] px-3 text-[12px] font-medium transition-colors duration-150 ${
                    mapMode === 'districts'
                      ? 'bg-white text-[#163A5F] shadow-xs'
                      : 'text-[#4B5563] hover:text-[#111827]'
                  }`}
                >
                  Kepadatan Kecamatan
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  aria-pressed={!showMarkers}
                  onClick={() => setShowMarkers((prev) => !prev)}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 ${
                    showMarkers
                      ? 'border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]'
                      : 'border-[#163A5F] bg-[#EBF1F7] text-[#163A5F]'
                  }`}
                >
                  {showMarkers ? (
                    <>
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Sembunyikan titik</span>
                    </>
                  ) : (
                    <>
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Tampilkan titik</span>
                    </>
                  )}
                </button>

                <button
                  type="button"
                  aria-pressed={showBoundaries}
                  onClick={() => setShowBoundaries((prev) => !prev)}
                  className={`inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border px-2.5 py-1 text-[12px] font-medium transition-colors duration-150 ${
                    showBoundaries
                      ? 'border-[#163A5F] bg-[#EBF1F7] text-[#163A5F]'
                      : 'border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]'
                  }`}
                >
                  <span>Batas wilayah</span>
                </button>

                <button
                  type="button"
                  onClick={() => setResetZoomTick((t) => t + 1)}
                  className="inline-flex min-h-[32px] items-center gap-1.5 rounded-[6px] border border-[#758394] bg-white px-2.5 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
                >
                  <Crosshair className="h-3.5 w-3.5 text-[#163A5F]" aria-hidden="true" />
                  <span>Reset zoom</span>
                </button>
              </div>
            </div>

            <SurabayaFullMap
              schools={mappedSchools}
              districtClusters={districtClusters}
              selectedKecamatan={selectedKecamatan}
              mapMode={mapMode}
              showMarkers={showMarkers}
              showBoundaries={showBoundaries}
              selectedNpsn={selectedNpsn}
              resetZoomTick={resetZoomTick}
              onSelectSchool={setSelectedNpsn}
              onSelectDistrict={(kec) => {
                setSelectedKecamatan((prev) => (prev === kec ? 'Semua' : kec));
                setMapMode('schools');
              }}
              onOpenComplaint={onSelectComplaint}
            />

            <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-[#4B5563]">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] font-semibold text-[#111827]">Prioritas:</span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#B42318]" aria-hidden="true" />
                    Tinggi
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#B45309]" aria-hidden="true" />
                    Sedang
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#0E6245]" aria-hidden="true" />
                    Rendah
                  </span>
                </div>
                <span className="hidden text-[#CBD5E1] sm:inline" aria-hidden="true">|</span>
                <div className="flex flex-wrap items-center gap-3">
                  <span className="text-[11px] font-semibold text-[#111827]">Jenjang:</span>
                  <span className="inline-flex items-center gap-1.5">
                    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                      <circle cx="6" cy="6" r="4.5" fill="#475569" />
                    </svg>
                    SD
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <svg width="11" height="11" viewBox="0 0 12 12" aria-hidden="true">
                      <rect x="1.5" y="1.5" width="9" height="9" rx="2" fill="#475569" />
                    </svg>
                    SMP
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                      <polygon points="6,1 11,10.5 1,10.5" fill="#475569" />
                    </svg>
                    SMA/SMK
                  </span>
                </div>
              </div>
              <span>
                Menampilkan{' '}
                <strong className="font-mono-code text-[#111827]">{mappedSchools.length}</strong>{' '}
                sekolah terpetakan ·{' '}
                <strong className="font-mono-code text-[#111827]">
                  {unmappedComplaints.length}
                </strong>{' '}
                belum terpetakan
              </span>
            </div>
          </section>

          {/* Selected School Complete Complaint List */}
          {selectedSchool && (
            <section
              aria-labelledby="selected-school-cases-heading"
              className="lentera-panel overflow-hidden"
            >
              <div className="flex items-start justify-between gap-3 border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="selected-school-cases-heading"
                      className="font-display text-[15px] font-semibold text-[#111827]"
                    >
                      Daftar aduan: {selectedSchool.schoolName}
                    </h2>
                    <span className="font-mono-code rounded-[4px] bg-[#EBF1F7] px-1.5 py-0.5 text-[11px] font-semibold text-[#163A5F]">
                      NPSN {selectedSchool.npsn}
                    </span>
                    {selectedSchool.coordinateStatus !== 'Terverifikasi' && (
                      <span className="rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                        {selectedSchool.coordinateStatus}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-[12px] text-[#596370]">
                    {selectedSchool.address ? `${selectedSchool.address}, ` : ''}Kec.{' '}
                    {selectedSchool.kecamatan} · Total{' '}
                    <strong className="text-[#111827]">{selectedSchool.count} aduan</strong>
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedNpsn(null)}
                  aria-label="Tutup daftar kasus sekolah terpilih"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] border border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <ul className="divide-y divide-[#EEF2F6]">
                {selectedSchool.complaints.map((item) => (
                  <li
                    key={item.id}
                    className="flex flex-col gap-2.5 px-5 py-3.5 hover:bg-[#F8FAFC] sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-code text-[12px] font-semibold text-[#163A5F]">
                          {item.id}
                        </span>
                        <span className="text-[12px] font-medium text-[#111827]">
                          {item.category} ({item.subcategory})
                        </span>
                        <PriorityBadge priority={item.priority} />
                        <StatusBadge status={item.status} />
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px] text-[#4B5563]">
                        {item.rawText}
                      </p>
                      <div className="mt-1 text-[11px] text-[#596370]">
                        {item.channel} · {formatDateShortId(item.reportedAt)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSelectComplaint(item)}
                      className="min-h-[34px] shrink-0 rounded-[6px] border border-[#758394] bg-white px-3 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
                    >
                      Detail kasus
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>

        {/* Right Docked Spatial Inspector (4/12) */}
        <aside
          aria-label="Inspektor spasial dan aduan belum terpetakan"
          className="lentera-panel flex flex-col overflow-hidden xl:col-span-4"
        >
          <div
            role="tablist"
            aria-label="Tab inspektor pemetaan"
            className="grid grid-cols-2 border-b border-[#E5EAF0] bg-[#F8FAFC] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'mapped'}
              onClick={() => setInspectorTab('mapped')}
              className={`min-h-[38px] rounded-[6px] px-2.5 text-[12px] font-medium transition-colors duration-150 ${
                inspectorTab === 'mapped'
                  ? 'bg-white text-[#163A5F] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Terpetakan ({mappedSchools.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={inspectorTab === 'unmapped'}
              onClick={() => setInspectorTab('unmapped')}
              className={`min-h-[38px] rounded-[6px] px-2.5 text-[12px] font-medium transition-colors duration-150 ${
                inspectorTab === 'unmapped'
                  ? 'bg-white text-[#163A5F] shadow-xs'
                  : 'text-[#4B5563] hover:text-[#111827]'
              }`}
            >
              Belum terpetakan ({unmappedComplaints.length})
            </button>
          </div>

          {inspectorTab === 'mapped' ? (
            <div className="divide-y divide-[#EEF2F6]">
              <div className="p-4">
                <h2 className="font-display text-[13px] font-semibold text-[#111827]">
                  Sekolah &amp; pola berulang
                </h2>
                <p className="mt-0.5 text-[11px] text-[#596370]">
                  Klik sekolah untuk sorot peta dan lihat seluruh aduannya
                </p>

                {mappedSchools.length === 0 ? (
                  <div className="mt-4 rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-4 text-center">
                    <p className="text-[12px] text-[#4B5563]">
                      Tidak ada satuan pendidikan yang sesuai dengan filter aktif.
                    </p>
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="mt-3 min-h-[34px] rounded-[6px] bg-[#163A5F] px-3 py-1 text-[12px] font-medium text-white hover:bg-[#0F2A47]"
                    >
                      Tampilkan semua sekolah
                    </button>
                  </div>
                ) : (
                  <>
                    <ul className="mt-3 max-h-[320px] space-y-2 overflow-y-auto pr-0.5">
                      {mappedSchoolsPagination.paginatedItems.map((school) => {
                      const levelTag = getSchoolLevelTag(school.schoolName);
                      const isSelected = selectedNpsn === school.npsn;
                      return (
                        <li
                          key={school.npsn}
                          className={`rounded-[6px] border p-3 transition-colors duration-150 ${
                            isSelected
                              ? 'border-[#163A5F] bg-[#EBF1F7]/50'
                              : 'border-[#E5EAF0] bg-white hover:bg-[#F8FAFC]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => {
                                setSelectedNpsn(school.npsn);
                                setMapMode('schools');
                              }}
                              className="min-w-0 flex-1 text-left"
                            >
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`inline-flex shrink-0 rounded-[4px] border px-1.5 py-0.5 text-[10px] font-semibold leading-3.5 ${levelTag.classes}`}
                                >
                                  {levelTag.label}
                                </span>
                                <span className="truncate text-[13px] font-semibold text-[#111827]">
                                  {school.schoolName}
                                </span>
                              </div>
                              <div className="font-mono-code mt-1 text-[11px] text-[#596370]">
                                NPSN {school.npsn} · Kec. {school.kecamatan}
                              </div>
                            </button>
                            <span className="font-mono-code shrink-0 rounded-[4px] bg-[#F4F6F9] px-2 py-0.5 text-[12px] font-semibold text-[#163A5F]">
                              {school.count}
                            </span>
                          </div>

                          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <PriorityBadge priority={school.highestPriority} />
                              {school.count >= 2 && (
                                <span className="rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[11px] font-medium text-[#92400E]">
                                  Pola berulang
                                </span>
                              )}
                              {school.coordinateStatus !== 'Terverifikasi' && (
                                <span className="rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-1.5 py-0.5 text-[10px] font-medium text-[#92400E]">
                                  Perlu verifikasi koordinat
                                </span>
                              )}
                            </div>
                            <button
                              type="button"
                              onClick={() => onSelectComplaint(school.latestComplaint)}
                              className="text-[12px] font-medium text-[#163A5F] underline-offset-2 hover:underline"
                            >
                              Detail terbaru
                            </button>
                          </div>
                        </li>
                      );
                      })}
                    </ul>
                    <Pagination
                      page={mappedSchoolsPagination.page}
                      totalPages={mappedSchoolsPagination.totalPages}
                      totalItems={mappedSchoolsPagination.totalItems}
                      startIndex={mappedSchoolsPagination.startIndex}
                      endIndex={mappedSchoolsPagination.endIndex}
                      onPageChange={mappedSchoolsPagination.setPage}
                      itemLabel="sekolah"
                      compact
                      className="mt-2 rounded-[6px] border border-[#E5EAF0]"
                    />
                  </>
                )}
              </div>

              <div className="p-4">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-[13px] font-semibold text-[#111827]">
                    Sebaran per kecamatan
                  </h2>
                  <span className="text-[11px] text-[#596370]">Klik untuk filter</span>
                </div>
                <ul className="mt-3 space-y-1.5">
                  {districtDistribution.map((row) => {
                    const isActive = selectedKecamatan === row.district;
                    return (
                      <li key={row.district}>
                        <button
                          type="button"
                          disabled={!row.isFilterable}
                          onClick={() =>
                            setSelectedKecamatan((prev) =>
                              prev === row.district ? 'Semua' : row.district
                            )
                          }
                          className={`w-full rounded-[6px] p-1.5 text-left transition-colors duration-150 ${
                            isActive
                              ? 'bg-[#EBF1F7]'
                              : row.isFilterable
                                ? 'hover:bg-[#F8FAFC]'
                                : ''
                          }`}
                        >
                          <div className="flex items-center justify-between text-[12px]">
                            <span
                              className={`truncate font-medium ${
                                isActive ? 'text-[#163A5F]' : 'text-[#111827]'
                              }`}
                            >
                              {row.district}
                            </span>
                            <span className="font-mono-code font-semibold text-[#163A5F]">
                              {row.count}
                            </span>
                          </div>
                          <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EBF1F7]">
                            <div
                              className="h-full bg-[#163A5F]"
                              style={{ width: `${row.pct}%` }}
                            />
                          </div>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>
            </div>
          ) : (
            <div className="p-4">
              <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-3 text-[12px] leading-relaxed text-[#4B5563]">
                Aduan tanpa identitas sekolah atau NPSN tetap ditampilkan di sini agar dapat
                dianalisis berdasarkan kategori dan wilayah tanpa memaksakan titik koordinat.
              </div>

              {unmappedComplaints.length === 0 ? (
                <div className="mt-4 rounded-[6px] border border-[#D9E0E8] bg-white p-4 text-center">
                  <p className="text-[12px] text-[#4B5563]">
                    Seluruh aduan pada filter ini sudah terpetakan ke satuan pendidikan.
                  </p>
                  <button
                    type="button"
                    onClick={() => setInspectorTab('mapped')}
                    className="mt-3 min-h-[34px] rounded-[6px] border border-[#758394] bg-white px-3 py-1 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
                  >
                    Kembali ke daftar terpetakan
                  </button>
                </div>
              ) : (
                <>
                  <ul className="mt-3 space-y-2.5">
                    {unmappedPagination.paginatedItems.map((item) => (
                    <li
                      key={item.id}
                      className="rounded-[6px] border border-[#E5EAF0] bg-white p-3 hover:bg-[#F8FAFC]"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-mono-code text-[12px] font-semibold text-[#163A5F]">
                          {item.id}
                        </span>
                        <span className="text-[11px] text-[#596370]">
                          {formatDateShortId(item.reportedAt)}
                        </span>
                      </div>
                      <div className="mt-1 text-[12px] font-semibold text-[#111827]">
                        {item.objectScope}
                        {item.kecamatan ? ` · Kec. ${item.kecamatan}` : ''}
                      </div>
                      <p className="mt-1 line-clamp-2 text-[12px] leading-relaxed text-[#4B5563]">
                        {item.rawText}
                      </p>
                      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <PriorityBadge priority={item.priority} />
                          <StatusBadge status={item.status} />
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectComplaint(item)}
                          className="text-[12px] font-medium text-[#163A5F] underline-offset-2 hover:underline"
                        >
                          Detail
                        </button>
                      </div>
                    </li>
                    ))}
                  </ul>
                  <Pagination
                    page={unmappedPagination.page}
                    totalPages={unmappedPagination.totalPages}
                    totalItems={unmappedPagination.totalItems}
                    startIndex={unmappedPagination.startIndex}
                    endIndex={unmappedPagination.endIndex}
                    onPageChange={unmappedPagination.setPage}
                    itemLabel="aduan"
                    compact
                    className="mt-3 rounded-[6px] border border-[#E5EAF0]"
                  />
                </>
              )}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
