import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, Building2, CheckCircle2 } from 'lucide-react';
import { useRole } from '../context/RoleContext';
import { updatePriority } from '../services/lenteraApi';
import { formatDateShortId } from '../utils/formatters';
import { PriorityBadge, SimulationBadge } from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';

const FACTOR_LABELS = {
  urgensi: 'Urgensi (35%)',
  dampak: 'Dampak (30%)',
  frekuensi: 'Frekuensi (20%)',
  kewenangan: 'Kewenangan (15%)',
};

const PRIORITIES = ['Tinggi', 'Sedang', 'Rendah'];

function getSystemRecommendation(score) {
  if (score >= 82) return 'Tinggi';
  if (score >= 65) return 'Sedang';
  return 'Rendah';
}

export function PriorityPage({ complaints, onUpdateComplaint }) {
  const { isOperator } = useRole();
  const [filterTab, setFilterTab] = useState('active');
  const [sortDir, setSortDir] = useState('desc');
  const [selectedId, setSelectedId] = useState(null);
  const [draftPriority, setDraftPriority] = useState('Tinggi');
  const [overrideNote, setOverrideNote] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState(null);
  const [saveError, setSaveError] = useState(null);

  const activeComplaints = useMemo(
    () => complaints.filter((c) => c.status !== 'Selesai'),
    [complaints]
  );

  const counts = useMemo(() => {
    const high = activeComplaints.filter((c) => c.priority === 'Tinggi').length;
    const crossAgency = activeComplaints.filter((c) => c.priorityBreakdown?.crossAgency).length;
    return { active: activeComplaints.length, high, crossAgency, all: complaints.length };
  }, [activeComplaints, complaints.length]);

  const sortedItems = useMemo(() => {
    let list = filterTab === 'all' ? [...complaints] : [...activeComplaints];
    if (filterTab === 'high') {
      list = list.filter((c) => c.priority === 'Tinggi');
    } else if (filterTab === 'crossAgency') {
      list = list.filter((c) => c.priorityBreakdown?.crossAgency);
    }
    return list.sort((a, b) =>
      sortDir === 'asc'
        ? a.priorityScore - b.priorityScore
        : b.priorityScore - a.priorityScore
    );
  }, [complaints, activeComplaints, filterTab, sortDir]);

  const tablePagination = usePagination(sortedItems, 10);

  useEffect(() => {
    if (sortedItems.length === 0) {
      setSelectedId(null);
      return;
    }
    if (!selectedId || !sortedItems.some((c) => c.id === selectedId)) {
      setSelectedId(sortedItems[0].id);
    }
  }, [sortedItems, selectedId]);

  const selectedComplaint = useMemo(
    () => complaints.find((c) => c.id === selectedId) || null,
    [complaints, selectedId]
  );

  useEffect(() => {
    if (!selectedComplaint) return;
    setDraftPriority(selectedComplaint.priority);
    setOverrideNote('');
    setSaveError(null);
  }, [selectedComplaint]);

  const handleSavePriority = async () => {
    if (!isOperator || !selectedComplaint) return;
    setIsSaving(true);
    setSaveError(null);
    setSaveMessage(null);

    try {
      const res = await updatePriority(
        selectedComplaint.id,
        { priority: draftPriority, note: overrideNote },
        selectedComplaint
      );
      if (res?.data) {
        onUpdateComplaint(res.data);
        setSaveMessage(
          `Prioritas ${res.data.id} berhasil ditetapkan menjadi ${res.data.priority}.`
        );
        setOverrideNote('');
      }
    } catch (err) {
      setSaveError(err?.message || 'Gagal menyimpan penetapan prioritas.');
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
            Prioritas Penanganan &amp; Audit Skor
          </h1>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Tinjau rumus pembobotan 4 kriteria (Urgensi, Dampak, Frekuensi, Kewenangan), cek kasus
            lintas instansi, dan tetapkan tingkat prioritas final.
          </p>
        </div>
        <SimulationBadge label="DATA SIMULASI" />
      </div>

      {!isOperator && (
        <div
          role="status"
          className="rounded-[8px] border border-[#FDE68A] bg-[#FEF9EC] px-4 py-3 text-[13px] text-[#92400E]"
        >
          <strong>Mode tinjauan pimpinan:</strong> Penyesuaian dan penetapan prioritas final
          dilakukan oleh <strong>Operator Dispendik</strong>.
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

      {/* Split Queue (7/12) + Criteria Inspector (5/12) */}
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
        {/* Left: Sorted Priority Table */}
        <section
          aria-labelledby="priority-queue-heading"
          className="lentera-panel overflow-hidden xl:col-span-7"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#E5EAF0] bg-[#F8FAFC] px-4 py-3.5 sm:px-5">
            <h2
              id="priority-queue-heading"
              className="font-display text-[14px] font-semibold text-[#111827]"
            >
              Antrean terurut skor prioritas
            </h2>

            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Urutkan prioritas"
                value={sortDir}
                onChange={(e) => setSortDir(e.target.value)}
                className="min-h-[34px] rounded-[6px] border border-[#D9E0E8] bg-white px-2.5 text-[12px] font-medium text-[#111827]"
              >
                <option value="desc">Tinggi → Rendah</option>
                <option value="asc">Rendah → Tinggi</option>
              </select>

              <div
                role="tablist"
                aria-label="Filter antrean prioritas"
                className="inline-flex flex-wrap rounded-[6px] border border-[#D9E0E8] bg-white p-0.5"
              >
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'active'}
                onClick={() => setFilterTab('active')}
                className={`min-h-[32px] rounded-[4px] px-2.5 text-[12px] font-medium ${
                  filterTab === 'active'
                    ? 'bg-[#163A5F] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Aktif ({counts.active})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'high'}
                onClick={() => setFilterTab('high')}
                className={`min-h-[32px] rounded-[4px] px-2.5 text-[12px] font-medium ${
                  filterTab === 'high'
                    ? 'bg-[#B42318] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Prioritas tinggi ({counts.high})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'crossAgency'}
                onClick={() => setFilterTab('crossAgency')}
                className={`min-h-[32px] rounded-[4px] px-2.5 text-[12px] font-medium ${
                  filterTab === 'crossAgency'
                    ? 'bg-[#92400E] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Lintas instansi ({counts.crossAgency})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={filterTab === 'all'}
                onClick={() => setFilterTab('all')}
                className={`min-h-[32px] rounded-[4px] px-2.5 text-[12px] font-medium ${
                  filterTab === 'all'
                    ? 'bg-[#334155] text-white'
                    : 'text-[#4B5563] hover:text-[#111827]'
                }`}
              >
                Semua ({counts.all})
              </button>
              </div>
            </div>
          </div>

          {sortedItems.length === 0 ? (
            <div className="p-8 text-center text-[13px] text-[#4B5563]">
              {filterTab === 'active'
                ? 'Semua aduan sudah selesai ditindaklanjuti. Buka tab Semua untuk melihat arsip skor.'
                : 'Tidak ada aduan pada filter prioritas ini.'}
            </div>
          ) : (
            <>
              <div
                tabIndex={0}
                role="region"
                aria-labelledby="priority-queue-heading"
                className="overflow-x-auto"
              >
              <table className="w-full min-w-[600px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#E5EAF0] bg-[#FAFBFC] text-[12px] font-semibold text-[#4B5563]">
                    <th scope="col" className="px-4 py-2.5">
                      ID Aduan
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Sekolah / Cakupan
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Kategori
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Skor
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Prioritas
                    </th>
                    <th scope="col" className="px-4 py-2.5">
                      Kewenangan
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EEF2F6] text-[13px]">
                  {tablePagination.paginatedItems.map((item) => {
                    const isSelected = item.id === selectedId;
                    const isCross = Boolean(item.priorityBreakdown?.crossAgency);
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
                        <th scope="row" className="px-4 py-3 font-normal whitespace-nowrap">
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
                        <td className="px-4 py-3 font-medium whitespace-nowrap text-[#111827]">
                          {item.schoolName || item.objectScope}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap text-[12px] text-[#4B5563]">
                          {item.category}
                        </td>
                        <td className="font-mono-code px-4 py-3 font-semibold whitespace-nowrap text-[#163A5F]">
                          {item.priorityScore.toFixed(1).replace('.', ',')}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <PriorityBadge priority={item.priority} showLabel={false} />
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          {isCross ? (
                            <span className="inline-flex rounded-[4px] border border-[#FDE68A] bg-[#FEF9EC] px-2 py-0.5 text-[11px] font-medium text-[#92400E]">
                              Lintas instansi
                            </span>
                          ) : (
                            <span className="text-[12px] text-[#596370]">Dispendik</span>
                          )}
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

        {/* Right: Transparent Formula & 4-Factor Justification Inspector */}
        <aside
          aria-label="Audit rumus dan penetapan prioritas"
          className="lentera-panel overflow-hidden xl:col-span-5"
        >
          {!selectedComplaint ? (
            <div className="p-6 text-center text-[13px] text-[#4B5563]">
              Pilih salah satu aduan pada tabel untuk meninjau rincian skor prioritas.
            </div>
          ) : (
            <div>
              <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h2 className="font-mono-code text-[15px] font-semibold text-[#111827]">
                      {selectedComplaint.id}
                    </h2>
                    <PriorityBadge priority={selectedComplaint.priority} />
                  </div>
                  <span className="font-mono-code text-[15px] font-bold text-[#163A5F]">
                    Skor {selectedComplaint.priorityScore.toFixed(1).replace('.', ',')}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#4B5563]">
                  {selectedComplaint.schoolName || selectedComplaint.objectScope} ·{' '}
                  {selectedComplaint.category}
                </p>
              </div>

              <div className="space-y-4 p-5">
                {saveError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{saveError}</span>
                  </div>
                )}

                {/* Authority Banner */}
                {selectedComplaint.priorityBreakdown?.crossAgency ? (
                  <div className="flex items-start gap-2.5 rounded-[6px] border border-[#FDE68A] bg-[#FEF9EC] p-3 text-[12px] text-[#92400E]">
                    <Building2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                    <div>
                      <div className="font-semibold">Koordinasi Lintas Instansi</div>
                      <p className="mt-0.5">
                        {selectedComplaint.priorityBreakdown.authorityLabel}. Laporan perlu
                        dikoordinasikan dengan instansi terkait.
                      </p>
                    </div>
                  </div>
                ) : (
                  <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] px-3 py-2 text-[12px] text-[#4B5563]">
                    Kewenangan penuh:{' '}
                    <strong className="text-[#111827]">
                      {selectedComplaint.priorityBreakdown?.authorityLabel ||
                        'Dinas Pendidikan Kota Surabaya'}
                    </strong>
                  </div>
                )}

                {/* Transparent Weighted Formula Box */}
                <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-3">
                  <div className="text-[11px] font-semibold text-[#4B5563]">
                    Rumus Pembobotan Prioritas
                  </div>
                  <div className="font-mono-code mt-1 text-[11px] leading-relaxed text-[#163A5F]">
                    Skor = 0.35 × Urgensi + 0.30 × Dampak + 0.20 × Frekuensi + 0.15 × Kewenangan
                  </div>
                </div>

                {/* 4 Factor Breakdown */}
                <ul className="space-y-3">
                  {(selectedComplaint.priorityBreakdown?.factors || []).map((factor) => (
                    <li key={factor.key} className="text-[12px]">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold text-[#111827]">
                          {FACTOR_LABELS[factor.key] || factor.key}
                        </span>
                        <span className="font-mono-code font-semibold text-[#163A5F]">
                          {factor.score}/100
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EBF1F7]">
                        <div
                          className="h-full bg-[#163A5F]"
                          style={{ width: `${factor.score}%` }}
                        />
                      </div>
                      <p className="mt-1 text-[#596370]">{factor.reason}</p>
                    </li>
                  ))}
                </ul>

                {/* Operator Priority Override Controls */}
                <div className="space-y-3 border-t border-[#E5EAF0] pt-4">
                  <div className="flex items-center justify-between text-[12px]">
                    <span className="font-semibold text-[#111827]">Penetapan prioritas akhir</span>
                    <span className="text-[#596370]">
                      Rekomendasi sistem:{' '}
                      <strong className="text-[#111827]">
                        {getSystemRecommendation(selectedComplaint.priorityScore)}
                      </strong>
                    </span>
                  </div>

                  <div
                    role="group"
                    aria-label="Pilih tingkat prioritas akhir"
                    className="grid grid-cols-3 gap-2"
                  >
                    {PRIORITIES.map((p) => {
                      const active = draftPriority === p;
                      return (
                        <button
                          key={p}
                          type="button"
                          disabled={!isOperator}
                          aria-pressed={active}
                          onClick={() => setDraftPriority(p)}
                          className={`min-h-[38px] rounded-[6px] border text-[12px] font-semibold transition-colors duration-150 disabled:opacity-55 ${
                            active
                              ? 'border-[#163A5F] bg-[#163A5F] text-white'
                              : 'border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9]'
                          }`}
                        >
                          {p}
                        </button>
                      );
                    })}
                  </div>

                  <div>
                    <label
                      htmlFor="priority-override-note"
                      className="block text-[12px] font-medium text-[#4B5563]"
                    >
                      Catatan penetapan <span className="text-[#596370]">(opsional)</span>
                    </label>
                    <input
                      id="priority-override-note"
                      type="text"
                      value={overrideNote}
                      disabled={!isOperator}
                      onChange={(e) => setOverrideNote(e.target.value)}
                      placeholder="Contoh: Ditingkatkan atas arahan kepala bidang..."
                      className="mt-1 min-h-[38px] w-full rounded-[6px] border border-[#758394] bg-white px-3 text-[12px] text-[#111827] placeholder:text-[#596370] disabled:bg-[#F4F6F9]"
                    />
                  </div>

                  <button
                    type="button"
                    disabled={!isOperator || isSaving}
                    onClick={handleSavePriority}
                    className="min-h-[40px] w-full rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47] disabled:opacity-55"
                  >
                    {isSaving ? 'Menyimpan...' : 'Simpan prioritas'}
                  </button>

                  <p className="text-[11px] text-[#596370]">
                    Keputusan akhir tingkat prioritas tetap berada pada petugas atau pejabat Dinas
                    Pendidikan Kota Surabaya.
                  </p>
                </div>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}
