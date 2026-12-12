import { useMemo, useState } from 'react';
import {
  ChevronRight,
  RotateCcw,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {
  CATEGORY_TAXONOMY,
  CHANNELS,
  STATUSES,
} from '../../data/referenceData';
import { formatDateShortId } from '../../utils/formatters';
import {
  ConfidenceTierBadge,
  PriorityBadge,
  StatusBadge,
} from '../badges/StatusBadges';
import { Pagination, usePagination } from '../common/Pagination';

const PRIORITIES = ['Tinggi', 'Sedang', 'Rendah'];

const PRIORITY_RANK = {
  Tinggi: 3,
  Sedang: 2,
  Rendah: 1,
};

const VERIFICATION_STYLES = {
  'Terverifikasi Operator': 'border-[#A7F3D0] bg-[#ECFDF5] text-[#0E6245]',
  'Perlu Tinjauan': 'border-[#FECDCA] bg-[#FEF3F2] text-[#B42318]',
  'Menunggu Verifikasi': 'border-[#FDE68A] bg-[#FEF9EC] text-[#92400E]',
};

function toggleInList(list, value) {
  return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
}

export function AllComplaintsTab({
  complaints,
  categoryTaxonomy = CATEGORY_TAXONOMY,
  onSelectComplaint,
}) {
  const [showFilters, setShowFilters] = useState(true);
  const [searchText, setSearchText] = useState('');
  const [sortBy, setSortBy] = useState('priority-desc');

  const [selectedCategories, setSelectedCategories] = useState([]);
  const [selectedSubcategories, setSelectedSubcategories] = useState([]);
  const [selectedChannels, setSelectedChannels] = useState([]);
  const [selectedPriorities, setSelectedPriorities] = useState([]);
  const [selectedSchoolMatch, setSelectedSchoolMatch] = useState([]);
  const [selectedStatuses, setSelectedStatuses] = useState([]);

  // Subkategori yang tersedia mengikuti kategori yang dicentang (atau semua subkategori yang ada di data)
  const availableSubcategories = useMemo(() => {
    const subs = new Set();
    if (selectedCategories.length > 0) {
      selectedCategories.forEach((cat) => {
        (categoryTaxonomy[cat] || []).forEach((s) => subs.add(s));
      });
    } else {
      complaints.forEach((c) => {
        if (c.subcategory) subs.add(c.subcategory);
      });
    }
    return Array.from(subs).sort((a, b) => a.localeCompare(b, 'id'));
  }, [selectedCategories, complaints, categoryTaxonomy]);

  const handleToggleCategory = (cat) => {
    setSelectedCategories((prev) => {
      const next = toggleInList(prev, cat);
      // Bersihkan subkategori yang sudah tidak termasuk kategori terpilih
      if (next.length > 0) {
        const allowed = new Set(next.flatMap((c) => categoryTaxonomy[c] || []));
        setSelectedSubcategories((subs) => subs.filter((s) => allowed.has(s)));
      }
      return next;
    });
  };

  const activeFilterCount =
    selectedCategories.length +
    selectedSubcategories.length +
    selectedChannels.length +
    selectedPriorities.length +
    selectedSchoolMatch.length +
    selectedStatuses.length +
    (searchText.trim() ? 1 : 0);

  const resetAllFilters = () => {
    setSearchText('');
    setSelectedCategories([]);
    setSelectedSubcategories([]);
    setSelectedChannels([]);
    setSelectedPriorities([]);
    setSelectedSchoolMatch([]);
    setSelectedStatuses([]);
  };

  const filteredAndSorted = useMemo(() => {
    const q = searchText.trim().toLowerCase();
    const list = complaints.filter((item) => {
      if (selectedCategories.length > 0 && !selectedCategories.includes(item.category)) {
        return false;
      }
      if (selectedSubcategories.length > 0 && !selectedSubcategories.includes(item.subcategory)) {
        return false;
      }
      if (selectedChannels.length > 0 && !selectedChannels.includes(item.channel)) {
        return false;
      }
      if (selectedPriorities.length > 0 && !selectedPriorities.includes(item.priority)) {
        return false;
      }
      if (selectedSchoolMatch.length > 0) {
        const isIdentified = Boolean(item.npsn || item.schoolName);
        if (isIdentified && !selectedSchoolMatch.includes('identified')) return false;
        if (!isIdentified && !selectedSchoolMatch.includes('unidentified')) return false;
      }
      if (selectedStatuses.length > 0 && !selectedStatuses.includes(item.status)) {
        return false;
      }
      if (q) {
        const haystack = [
          item.id,
          item.schoolName,
          item.npsn,
          item.kecamatan,
          item.category,
          item.subcategory,
          item.channel,
          item.rawText,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (sortBy === 'priority-desc') {
        const diff = (b.priorityScore ?? 0) - (a.priorityScore ?? 0);
        if (diff !== 0) return diff;
        return (PRIORITY_RANK[b.priority] || 0) - (PRIORITY_RANK[a.priority] || 0);
      }
      if (sortBy === 'priority-asc') {
        const diff = (a.priorityScore ?? 0) - (b.priorityScore ?? 0);
        if (diff !== 0) return diff;
        return (PRIORITY_RANK[a.priority] || 0) - (PRIORITY_RANK[b.priority] || 0);
      }
      if (sortBy === 'oldest') {
        return new Date(a.reportedAt) - new Date(b.reportedAt);
      }
      return new Date(b.reportedAt) - new Date(a.reportedAt);
    });
  }, [
    complaints,
    searchText,
    selectedCategories,
    selectedSubcategories,
    selectedChannels,
    selectedPriorities,
    selectedSchoolMatch,
    selectedStatuses,
    sortBy,
  ]);

  const pagination = usePagination(filteredAndSorted, 10);

  const categoryCounts = useMemo(() => {
    const map = {};
    complaints.forEach((c) => {
      map[c.category] = (map[c.category] || 0) + 1;
    });
    return map;
  }, [complaints]);

  return (
    <div className="space-y-4">
      {/* Top Search, Sort & Filter Toggle Toolbar */}
      <div className="lentera-panel flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-1 flex-wrap items-center gap-2.5">
          <button
            type="button"
            aria-expanded={showFilters}
            onClick={() => setShowFilters((v) => !v)}
            className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-[7px] border px-3 py-1.5 text-[12px] font-medium transition-colors ${
              showFilters || activeFilterCount > 0
                ? 'border-[#163A5F] bg-[#EBF1F7] text-[#163A5F]'
                : 'border-[#CBD5E1] bg-white text-[#111827] hover:bg-[#F8FAFC]'
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filter checkbox</span>
            {activeFilterCount > 0 && (
              <span className="font-mono-code rounded-full bg-[#163A5F] px-1.5 py-0.2 text-[10px] font-semibold text-white">
                {activeFilterCount}
              </span>
            )}
          </button>

          <div className="relative min-w-[220px] flex-1 sm:max-w-[360px]">
            <Search
              className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#596370]"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchText}
              onChange={(e) => setSearchText(e.target.value)}
              placeholder="Cari ID, sekolah, kategori, subkategori..."
              aria-label="Cari dalam semua data aduan"
              className="min-h-[38px] w-full rounded-[7px] border border-[#CBD5E1] bg-white py-1.5 pr-3 pl-9 text-[12px] text-[#111827] placeholder:text-[#596370]"
            />
          </div>

          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex min-h-[38px] items-center gap-1 rounded-[7px] border border-[#D9E0E8] bg-white px-2.5 text-[12px] font-medium text-[#4B5563] hover:bg-[#F4F6F9] hover:text-[#111827]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label
            htmlFor="all-complaints-sort"
            className="shrink-0 text-[12px] font-medium text-[#4B5563]"
          >
            Urutkan:
          </label>
          <select
            id="all-complaints-sort"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value)}
            className="min-h-[38px] rounded-[7px] border border-[#CBD5E1] bg-white px-3 text-[12px] font-medium text-[#111827]"
          >
            <option value="priority-desc">Prioritas: Tinggi ke Rendah</option>
            <option value="priority-asc">Prioritas: Rendah ke Tinggi</option>
            <option value="newest">Tanggal: Terbaru</option>
            <option value="oldest">Tanggal: Terlama</option>
          </select>
        </div>
      </div>

      {/* Main Split: Checkbox Filter Sidebar + Full Table */}
      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-12">
        {showFilters && (
          <aside
            aria-label="Filter checkbox data aduan"
            className="lentera-panel space-y-5 p-4 lg:col-span-3"
          >
            {/* Kategori */}
            <fieldset>
              <legend className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                Kategori (9 Taksonomi)
              </legend>
              <div className="mt-2 max-h-[210px] space-y-1.5 overflow-y-auto pr-1">
                {Object.keys(categoryTaxonomy).map((cat) => {
                  const checked = selectedCategories.includes(cat);
                  const count = categoryCounts[cat] || 0;
                  return (
                    <label
                      key={cat}
                      className="flex items-center justify-between gap-2 rounded-[5px] px-1.5 py-1 text-[12px] text-[#111827] hover:bg-[#F8FAFC]"
                    >
                      <span className="flex min-w-0 items-center gap-2">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => handleToggleCategory(cat)}
                          className="h-3.5 w-3.5 shrink-0 rounded border-[#758394] accent-[#163A5F]"
                        />
                        <span className="truncate">{cat}</span>
                      </span>
                      <span className="font-mono-code shrink-0 text-[11px] text-[#596370]">
                        {count}
                      </span>
                    </label>
                  );
                })}
              </div>
            </fieldset>

            {/* Subkategori */}
            <fieldset className="border-t border-[#EEF2F6] pt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                Subkategori{' '}
                {selectedCategories.length > 0 && (
                  <span className="font-normal normal-case text-[#163A5F]">
                    (sesuai kategori dipilih)
                  </span>
                )}
              </legend>
              <div className="mt-2 max-h-[180px] space-y-1.5 overflow-y-auto pr-1">
                {availableSubcategories.length === 0 ? (
                  <p className="text-[11px] text-[#596370]">Belum ada subkategori tersedia.</p>
                ) : (
                  availableSubcategories.map((sub) => {
                    const checked = selectedSubcategories.includes(sub);
                    return (
                      <label
                        key={sub}
                        className="flex items-center gap-2 rounded-[5px] px-1.5 py-1 text-[12px] text-[#111827] hover:bg-[#F8FAFC]"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() =>
                            setSelectedSubcategories((prev) => toggleInList(prev, sub))
                          }
                          className="h-3.5 w-3.5 shrink-0 rounded border-[#758394] accent-[#163A5F]"
                        />
                        <span className="truncate">{sub}</span>
                      </label>
                    );
                  })
                )}
              </div>
            </fieldset>

            {/* Prioritas */}
            <fieldset className="border-t border-[#EEF2F6] pt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                Prioritas
              </legend>
              <div className="mt-2 space-y-1.5">
                {PRIORITIES.map((prio) => (
                  <label
                    key={prio}
                    className="flex items-center gap-2 rounded-[5px] px-1.5 py-1 text-[12px] text-[#111827] hover:bg-[#F8FAFC]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPriorities.includes(prio)}
                      onChange={() =>
                        setSelectedPriorities((prev) => toggleInList(prev, prio))
                      }
                      className="h-3.5 w-3.5 shrink-0 rounded border-[#758394] accent-[#163A5F]"
                    />
                    <span>{prio}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Kanal */}
            <fieldset className="border-t border-[#EEF2F6] pt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                Kanal Pengaduan
              </legend>
              <div className="mt-2 space-y-1.5">
                {CHANNELS.map((ch) => (
                  <label
                    key={ch}
                    className="flex items-center gap-2 rounded-[5px] px-1.5 py-1 text-[12px] text-[#111827] hover:bg-[#F8FAFC]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedChannels.includes(ch)}
                      onChange={() => setSelectedChannels((prev) => toggleInList(prev, ch))}
                      className="h-3.5 w-3.5 shrink-0 rounded border-[#758394] accent-[#163A5F]"
                    />
                    <span className="truncate">{ch}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Identifikasi Sekolah (NPSN) */}
            <fieldset className="border-t border-[#EEF2F6] pt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                Identifikasi Sekolah
              </legend>
              <div className="mt-2 space-y-1.5">
                {[
                  {
                    key: 'identified',
                    label: 'Teridentifikasi (NPSN)',
                    count: complaints.filter((c) => Boolean(c.npsn || c.schoolName)).length,
                  },
                  {
                    key: 'unidentified',
                    label: 'Belum Teridentifikasi',
                    count: complaints.filter((c) => !c.npsn && !c.schoolName).length,
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-center justify-between gap-2 rounded-[5px] px-1.5 py-1 text-[12px] text-[#111827] hover:bg-[#F8FAFC]"
                  >
                    <span className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={selectedSchoolMatch.includes(opt.key)}
                        onChange={() =>
                          setSelectedSchoolMatch((prev) => toggleInList(prev, opt.key))
                        }
                        className="h-3.5 w-3.5 shrink-0 rounded border-[#758394] accent-[#163A5F]"
                      />
                      <span>{opt.label}</span>
                    </span>
                    <span className="font-mono-code text-[11px] text-[#596370]">{opt.count}</span>
                  </label>
                ))}
              </div>
            </fieldset>

            {/* Status */}
            <fieldset className="border-t border-[#EEF2F6] pt-4">
              <legend className="text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                Status Tindak Lanjut
              </legend>
              <div className="mt-2 space-y-1.5">
                {STATUSES.map((st) => (
                  <label
                    key={st}
                    className="flex items-center gap-2 rounded-[5px] px-1.5 py-1 text-[12px] text-[#111827] hover:bg-[#F8FAFC]"
                  >
                    <input
                      type="checkbox"
                      checked={selectedStatuses.includes(st)}
                      onChange={() => setSelectedStatuses((prev) => toggleInList(prev, st))}
                      className="h-3.5 w-3.5 shrink-0 rounded border-[#758394] accent-[#163A5F]"
                    />
                    <span>{st}</span>
                  </label>
                ))}
              </div>
            </fieldset>
          </aside>
        )}

        {/* Full Data Table */}
        <section
          aria-labelledby="all-complaints-table-heading"
          className={`lentera-panel overflow-hidden ${showFilters ? 'lg:col-span-9' : 'lg:col-span-12'}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
            <div>
              <h2
                id="all-complaints-table-heading"
                className="font-display text-[14px] font-semibold text-[#111827]"
              >
                Arsip Lengkap Data Aduan &amp; Subkategori
              </h2>
              <p className="text-[11px] text-[#596370]">
                Klik baris laporan untuk melihat teks asli, detail NLP, dan riwayat penanganan
              </p>
            </div>
            <span className="font-mono-code rounded-[5px] border border-[#D9E0E8] bg-white px-2.5 py-1 text-[11px] font-semibold text-[#163A5F]">
              {filteredAndSorted.length} / {complaints.length} aduan
            </span>
          </div>

          {filteredAndSorted.length === 0 ? (
            <div className="px-5 py-10 text-center">
              <p className="text-[13px] font-medium text-[#111827]">
                Tidak ada aduan yang cocok dengan kombinasi filter checkbox.
              </p>
              <button
                type="button"
                onClick={resetAllFilters}
                className="mt-3 inline-flex min-h-[36px] items-center rounded-[7px] border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-[12px] font-medium text-[#163A5F] hover:bg-[#F4F6F9]"
              >
                Reset semua filter
              </button>
            </div>
          ) : (
            <>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="all-complaints-table-heading"
                className="overflow-x-auto"
              >
                <table className="w-full min-w-[820px] border-collapse text-left">
                  <thead>
                    <tr className="border-b border-[#E5EAF0] bg-[#FAFBFC] text-[11px] font-semibold uppercase tracking-[0.04em] text-[#596370]">
                      <th scope="col" className="px-4 py-3">
                        ID &amp; Tanggal
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Sekolah &amp; Kanal
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Kategori &amp; Subkategori
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Keyakinan
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Prioritas
                      </th>
                      <th scope="col" className="px-4 py-3">
                        Status
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EEF2F6] text-[13px]">
                    {pagination.paginatedItems.map((item) => (
                      <tr
                        key={item.id}
                        onClick={() => onSelectComplaint(item)}
                        className="group cursor-pointer bg-white transition-colors hover:bg-[#F4F7FB]"
                      >
                        <th scope="row" className="px-4 py-3.5 font-normal whitespace-nowrap">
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
                          <div className="text-[11px] text-[#596370]">
                            {formatDateShortId(item.reportedAt)}
                          </div>
                        </th>

                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[#111827]">
                            {item.schoolName || item.objectScope}
                          </div>
                          <div className="text-[11px] text-[#596370]">
                            {item.channel}
                            {item.npsn ? ` · NPSN ${item.npsn}` : ''}
                          </div>
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="font-medium text-[#111827]">{item.category}</div>
                          <div className="mt-0.5 inline-flex rounded-[4px] border border-[#E2E8F0] bg-[#F8FAFC] px-1.5 py-0.5 text-[11px] text-[#4B5563]">
                            {item.subcategory || 'Umum'}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-1">
                            <ConfidenceTierBadge
                              tier={item.confidenceTier}
                              score={item.confidenceScore}
                            />
                            <span
                              className={`inline-flex rounded-[4px] border px-1.5 py-0.2 text-[10px] font-medium ${
                                VERIFICATION_STYLES[item.verificationStatus] ||
                                'border-[#D9E0E8] bg-[#F4F6F9] text-[#4B5563]'
                              }`}
                            >
                              {item.verificationStatus}
                            </span>
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex flex-col items-start gap-0.5">
                            <PriorityBadge priority={item.priority} showLabel={false} />
                            {typeof item.priorityScore === 'number' && (
                              <span className="font-mono-code text-[11px] text-[#596370]">
                                Skor {item.priorityScore.toFixed(1).replace('.', ',')}
                              </span>
                            )}
                          </div>
                        </td>

                        <td className="px-4 py-3.5 whitespace-nowrap">
                          <div className="flex items-center justify-between gap-2">
                            <StatusBadge status={item.status} />
                            <ChevronRight
                              className="h-4 w-4 shrink-0 text-[#94A3B8] transition-all group-hover:translate-x-0.5 group-hover:text-[#163A5F]"
                              aria-hidden="true"
                            />
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <Pagination
                page={pagination.page}
                totalPages={pagination.totalPages}
                totalItems={pagination.totalItems}
                startIndex={pagination.startIndex}
                endIndex={pagination.endIndex}
                onPageChange={pagination.setPage}
                itemLabel="aduan"
                className="border-t border-[#E5EAF0] bg-[#FAFBFC] px-4 py-3"
              />
            </>
          )}
        </section>
      </div>
    </div>
  );
}
