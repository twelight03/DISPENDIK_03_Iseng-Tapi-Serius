import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertCircle, CheckCircle2, Download, Printer, RefreshCw } from 'lucide-react';
import { SimulationBadge } from '../components/badges/StatusBadges';
import { useRole } from '../context/RoleContext';
import {
  getLatestModelEvaluation,
  getModelFeedback,
  isApiConfigured,
  retrainModel,
} from '../services/lenteraApi';

const FALLBACK_NLP_METRICS = {
  modelVersion: 'TF-IDF (Word 1-2 + Char 3-5) + CalibratedLinearSVC',
  trainSize: 3033,
  testSize: 9500,
  macroF1: 0.8949,
  accuracy: 0.9001,
  precision: 0.8947,
  recall: 0.8958,
  confusionPairs: [
    {
      actual: 'Pembelajaran',
      predicted: 'Tenaga Pendidik',
      count: 128,
      reason: 'Irisan konteks antara keluhan proses belajar/materi dengan peran kehadiran guru.',
    },
    {
      actual: 'Tenaga Pendidik',
      predicted: 'Pembelajaran',
      count: 105,
      reason: 'Laporan jadwal mengajar dan pendampingan belajar beririsan dengan bidang kurikulum.',
    },
    {
      actual: 'Lainnya',
      predicted: 'Bantuan Pendidikan',
      count: 70,
      reason: 'Pertanyaan informasi layanan umum sering menggunakan kosakata bantuan/persyaratan.',
    },
  ],
};

export function EvaluationPage({ complaints, onSelectComplaint }) {
  const { isPimpinan } = useRole();
  const [activeTab, setActiveTab] = useState('service');
  const [period, setPeriod] = useState('2026');
  const [statusNotice, setStatusNotice] = useState('');
  const [retrainError, setRetrainError] = useState('');
  const [isRetraining, setIsRetraining] = useState(false);
  const [nlpMetrics, setNlpMetrics] = useState(FALLBACK_NLP_METRICS);
  const [pendingFeedbackCount, setPendingFeedbackCount] = useState(0);
  const [metricsLive, setMetricsLive] = useState(false);

  const loadModelTelemetry = useCallback(async () => {
    const [evalRes, fbRes] = await Promise.all([
      getLatestModelEvaluation().catch(() => null),
      getModelFeedback().catch(() => null),
    ]);
    const ev = evalRes?.data;
    if (ev && typeof ev.macroF1 === 'number') {
      const topPairs = ev.confusionMatrix?.topConfusions;
      setNlpMetrics({
        modelVersion: ev.modelVersion || FALLBACK_NLP_METRICS.modelVersion,
        trainSize: ev.trainSize ?? FALLBACK_NLP_METRICS.trainSize,
        testSize: ev.testSize ?? FALLBACK_NLP_METRICS.testSize,
        macroF1: Number(ev.macroF1 ?? FALLBACK_NLP_METRICS.macroF1),
        accuracy: Number(ev.accuracy ?? FALLBACK_NLP_METRICS.accuracy),
        precision: Number(ev.precisionMacro ?? FALLBACK_NLP_METRICS.precision),
        recall: Number(ev.recallMacro ?? FALLBACK_NLP_METRICS.recall),
        confusionPairs:
          Array.isArray(topPairs) && topPairs.length > 0
            ? topPairs.slice(0, 4).map((p) => ({
                actual: p.true || p.actual,
                predicted: p.pred || p.predicted,
                count: p.count,
                reason:
                  p.reason ||
                  `Irisan kosakata operasional antara ${p.true || p.actual} dan ${p.pred || p.predicted} pada data uji.`,
              }))
            : FALLBACK_NLP_METRICS.confusionPairs,
      });
      setMetricsLive(true);
    }
    if (fbRes?.meta && typeof fbRes.meta.pendingRetrainCount === 'number') {
      setPendingFeedbackCount(fbRes.meta.pendingRetrainCount);
    }
  }, []);

  useEffect(() => {
    loadModelTelemetry();
  }, [complaints.length, loadModelTelemetry]);

  const handleRetrain = async () => {
    setRetrainError('');
    setStatusNotice('');
    setIsRetraining(true);
    try {
      const res = await retrainModel(false);
      const info = res?.data;
      await loadModelTelemetry();
      setStatusNotice(
        info?.reason || 'Proses latih ulang model selesai dijalankan.'
      );
    } catch (err) {
      setRetrainError(err?.message || 'Gagal menjalankan latih ulang model ML.');
    } finally {
      setIsRetraining(false);
    }
  };

  // 5 Indikator Kinerja Penanganan sesuai Proposal Hal. 18
  const kpi = useMemo(() => {
    const total = complaints.length;
    const handled = complaints.filter((c) => c.status !== 'Belum Ditindaklanjuti').length;
    const unresolved = complaints.filter((c) => c.status !== 'Selesai').length;
    const verifiedCompleted = complaints.filter(
      (c) => c.status === 'Selesai' && c.completionVerification?.verified
    ).length;
    const verifiedPct = total > 0 ? Math.round((verifiedCompleted / total) * 100) : 0;

    const responseSamples = complaints
      .map((c) => c.responseHours)
      .filter((h) => typeof h === 'number' && !Number.isNaN(h));
    const avgResponseHours =
      responseSamples.length > 0
        ? responseSamples.reduce((sum, v) => sum + v, 0) / responseSamples.length
        : 0;

    // Hitung jumlah aduan berulang (sekolah dengan >= 2 aduan)
    const schoolCounts = new Map();
    complaints.forEach((c) => {
      if (c.npsn) schoolCounts.set(c.npsn, (schoolCounts.get(c.npsn) || 0) + 1);
    });
    const recurringCases = complaints.filter(
      (c) => (c.npsn && (schoolCounts.get(c.npsn) || 0) >= 2) || Boolean(c.potentialDuplicateOf)
    ).length;

    const operatorVerifiedCls = complaints.filter(
      (c) => c.verificationStatus === 'Terverifikasi Operator'
    ).length;
    const operatorVerifiedPct = total > 0 ? Math.round((operatorVerifiedCls / total) * 100) : 0;

    return {
      total,
      handled,
      unresolved,
      avgResponseHours,
      recurringCases,
      verifiedCompleted,
      verifiedPct,
      operatorVerifiedCls,
      operatorVerifiedPct,
    };
  }, [complaints]);

  // Pola permasalahan berulang per sekolah/wilayah
  const recurringPatterns = useMemo(() => {
    const groups = new Map();
    complaints.forEach((c) => {
      const key = c.npsn ? `NPSN:${c.npsn}` : `SCOPE:${c.kecamatan || c.objectScope}`;
      const label = c.schoolName || (c.kecamatan ? `Wilayah Kec. ${c.kecamatan}` : c.objectScope);
      const existing = groups.get(key);
      if (!existing) {
        groups.set(key, {
          key,
          label,
          npsn: c.npsn,
          kecamatan: c.kecamatan || 'Tingkat Kota',
          items: [c],
          categories: { [c.category]: 1 },
        });
      } else {
        existing.items.push(c);
        existing.categories[c.category] = (existing.categories[c.category] || 0) + 1;
      }
    });

    return Array.from(groups.values())
      .filter((g) => g.items.length >= 2)
      .map((g) => {
        const topCategory = Object.entries(g.categories).sort((a, b) => b[1] - a[1])[0][0];
        const openCount = g.items.filter((i) => i.status !== 'Selesai').length;
        return {
          ...g,
          count: g.items.length,
          topCategory,
          openCount,
          latestComplaint: [...g.items].sort(
            (a, b) => new Date(b.reportedAt) - new Date(a.reportedAt)
          )[0],
        };
      })
      .sort((a, b) => b.count - a.count);
  }, [complaints]);

  // Draf rekomendasi perbaikan berbasis data nyata (simulasi)
  const recommendations = useMemo(() => {
    const list = [];

    const sarprasCount = complaints.filter((c) => c.category === 'Sarana dan Prasarana').length;
    if (sarprasCount > 0) {
      list.push({
        id: 'REC-01',
        category: 'Sarana dan Prasarana',
        scope: 'SMP Negeri 2 Surabaya & SDN Kertajaya',
        evidenceCount: sarprasCount,
        agency: 'Bidang Sarana dan Prasarana Dispendik',
        action:
          'Lakukan audit pemeliharaan sanitasi/toilet dan perbaikan plafon ruang kelas secara terjadwal pada sekolah dengan pengulangan laporan sebelum semester baru.',
      });
    }

    const bullyCount = complaints.filter((c) => c.category === 'Kekerasan dan Perundungan').length;
    if (bullyCount > 0) {
      list.push({
        id: 'REC-02',
        category: 'Kekerasan dan Perundungan',
        scope: 'Satuan Pendidikan SMP (Prioritas Tinggi)',
        evidenceCount: bullyCount,
        agency: 'Tim TPPK Dispendik & DP3APPKB',
        action:
          'Aktifkan pendampingan langsung Tim Pencegahan dan Penanganan Kekerasan (TPPK) serta jalur eskalasi cepat bersama DP3APPKB untuk setiap laporan perundungan aktif.',
      });
    }

    const pungutanCount = complaints.filter((c) => c.category === 'Pungutan Pendidikan').length;
    if (pungutanCount > 0) {
      list.push({
        id: 'REC-03',
        category: 'Pungutan Pendidikan',
        scope: 'Sekolah Negeri Terdampak',
        evidenceCount: pungutanCount,
        agency: 'Bidang Pembinaan & Inspektorat',
        action:
          'Terbitkan surat edaran penguatan transparansi pembiayaan sekolah dan lakukan pemeriksaan bersama Inspektorat terhadap iuran tanpa kesepakatan tertulis komite.',
      });
    }

    const unmappedCount = complaints.filter((c) => !c.npsn).length;
    if (unmappedCount > 0) {
      list.push({
        id: 'REC-04',
        category: 'Penerimaan Siswa & Bantuan Pendidikan',
        scope: 'Tingkat Wilayah & Kebijakan Kota (Belum Terpetakan)',
        evidenceCount: unmappedCount,
        agency: 'Tim SPMB & Tim Bantuan Pendidikan',
        action:
          'Perjelas sosialisasi kuota zonasi wilayah dan jadwal pencairan beasiswa tingkat kota di kanal publik agar laporan umum non-sekolah dapat ditekan.',
      });
    }

    return list;
  }, [complaints]);

  const handleExportCsv = () => {
    const escapeCell = (val) => {
      const raw = String(val ?? '');
      const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
      return `"${safe.replace(/"/g, '""')}"`;
    };
    const lines = [
      '# LAPORAN EVALUASI LENTERA - DATA SIMULASI (Bukan statistik aktual Pemkot Surabaya)',
      `# Periode: ${period} | Total Aduan: ${kpi.total} | Ditindaklanjuti: ${kpi.handled} | Belum Selesai: ${kpi.unresolved} | Rata-rata Respons: ${kpi.avgResponseHours.toFixed(1)} jam | Selesai Terverifikasi: ${kpi.verifiedPct}%`,
      '',
      [
        'ID Aduan',
        'Tanggal',
        'Kanal',
        'Sekolah / Cakupan',
        'NPSN',
        'Kecamatan',
        'Kategori',
        'Subkategori',
        'Prioritas',
        'Skor Prioritas',
        'Status',
        'Unit Penanggung Jawab',
        'Waktu Respons (Jam)',
        'Label Data',
      ]
        .map(escapeCell)
        .join(','),
      ...complaints.map((c) =>
        [
          c.id,
          c.reportedAt,
          c.channel,
          c.schoolName || c.objectScope,
          c.npsn || '-',
          c.kecamatan || '-',
          c.category,
          c.subcategory,
          c.priority,
          c.priorityScore,
          c.status,
          c.assignedUnit || '-',
          c.responseHours ?? '-',
          'DATA SIMULASI',
        ]
          .map(escapeCell)
          .join(',')
      ),
    ];

    const blob = new Blob([lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `lentera-evaluasi-${period}-simulasi.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    setStatusNotice(`Laporan CSV (${complaints.length} baris, berlabel DATA SIMULASI) berhasil diunduh.`);
  };

  return (
    <div className="space-y-5">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
              Evaluasi Kinerja &amp; Laporan Kebijakan
            </h1>
            <SimulationBadge label="DATA SIMULASI" />
          </div>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Ukur 5 indikator kinerja penanganan, telaah pola masalah berulang, susun rekomendasi
            perbaikan berbasis data, serta audit kinerja model NLP.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="eval-period" className="sr-only">
            Pilih periode evaluasi
          </label>
          <select
            id="eval-period"
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="min-h-[38px] rounded-[6px] border border-[#758394] bg-white px-3 text-[12px] text-[#111827]"
          >
            <option value="2026">Sepanjang 2026</option>
            <option value="q4-2026">Triwulan IV 2026</option>
            <option value="des-2026">Desember 2026</option>
          </select>

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] bg-[#163A5F] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0F2A47]"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Unduh laporan CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-[6px] border border-[#758394] bg-white px-3 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
          >
            <Printer className="h-3.5 w-3.5 text-[#163A5F]" aria-hidden="true" />
            <span>Cetak ringkasan</span>
          </button>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-[13px] font-medium text-[#0E6245]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {/* Executive Surface Tabs */}
      <div
        role="tablist"
        aria-label="Tab evaluasi dan pengelolaan master"
        className="lentera-panel inline-flex flex-wrap gap-1 p-1.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'service'}
          onClick={() => setActiveTab('service')}
          className={`min-h-[38px] rounded-[6px] px-3.5 text-[12px] font-medium transition-colors duration-150 ${
            activeTab === 'service'
              ? 'bg-[#163A5F] text-white'
              : 'text-[#4B5563] hover:bg-[#F4F6F9] hover:text-[#111827]'
          }`}
        >
          Kinerja Layanan &amp; Rekomendasi
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'model'}
          onClick={() => setActiveTab('model')}
          className={`min-h-[38px] rounded-[6px] px-3.5 text-[12px] font-medium transition-colors duration-150 ${
            activeTab === 'model'
              ? 'bg-[#163A5F] text-white'
              : 'text-[#4B5563] hover:bg-[#F4F6F9] hover:text-[#111827]'
          }`}
        >
          Kinerja Model NLP
        </button>
      </div>

      {/* TAB 1: Kinerja Layanan & Rekomendasi */}
      {activeTab === 'service' && (
        <div className="space-y-5">
          {/* Strip 5 Indikator Kinerja (Proposal hal. 18) */}
          <section
            aria-label="5 indikator kinerja penanganan"
            className="lentera-panel grid grid-cols-1 divide-y divide-[#E5EAF0] overflow-hidden sm:grid-cols-2 sm:divide-y-0 lg:grid-cols-5 lg:divide-x"
          >
            <div className="p-4">
              <div className="text-[12px] font-medium text-[#4B5563]">Aduan ditindaklanjuti</div>
              <div className="font-display tabular-nums mt-1 text-[26px] font-bold text-[#163A5F]">
                {kpi.handled}
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">Dari {kpi.total} total aduan</div>
            </div>

            <div className="p-4">
              <div className="text-[12px] font-medium text-[#4B5563]">Belum terselesaikan</div>
              <div className="font-display tabular-nums mt-1 text-[26px] font-bold text-[#B42318]">
                {kpi.unresolved}
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">Masih terbuka / diproses</div>
            </div>

            <div className="p-4">
              <div className="text-[12px] font-medium text-[#4B5563]">Rata-rata waktu respons</div>
              <div className="font-display font-mono-code mt-1 text-[24px] font-bold text-[#111827]">
                {kpi.avgResponseHours.toFixed(1).replace('.', ',')} jam
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">Berdasarkan kasus tertangani</div>
            </div>

            <div className="p-4">
              <div className="text-[12px] font-medium text-[#4B5563]">Jumlah aduan berulang</div>
              <div className="font-display tabular-nums mt-1 text-[26px] font-bold text-[#92400E]">
                {kpi.recurringCases}
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">Sekolah / pola berulang</div>
            </div>

            <div className="p-4">
              <div className="text-[12px] font-medium text-[#4B5563]">Penyelesaian terverifikasi</div>
              <div className="font-display tabular-nums mt-1 text-[26px] font-bold text-[#0E6245]">
                {kpi.verifiedPct}%
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">
                {kpi.verifiedCompleted} kasus selesai terverifikasi
              </div>
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            {/* Tabel Pola Permasalahan Berulang */}
            <section
              aria-labelledby="recurring-table-heading"
              className="lentera-panel overflow-hidden xl:col-span-6"
            >
              <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
                <h2
                  id="recurring-table-heading"
                  className="font-display text-[14px] font-semibold text-[#111827]"
                >
                  Pola permasalahan berulang (Sekolah &amp; Wilayah)
                </h2>
                <p className="mt-0.5 text-[12px] text-[#596370]">
                  Satuan pendidikan atau wilayah dengan 2 atau lebih laporan pada periode evaluasi
                </p>
              </div>

              {recurringPatterns.length === 0 ? (
                <div className="p-6 text-center text-[13px] text-[#4B5563]">
                  Belum terdeteksi pola pengulangan pada periode ini.
                </div>
              ) : (
                <div
                  tabIndex={0}
                  role="region"
                  aria-labelledby="recurring-table-heading"
                  className="overflow-x-auto"
                >
                  <table className="w-full min-w-[480px] border-collapse text-left">
                    <thead>
                      <tr className="border-b border-[#E5EAF0] bg-[#FAFBFC] text-[12px] font-semibold text-[#4B5563]">
                        <th scope="col" className="px-4 py-2.5">
                          Sekolah / Wilayah
                        </th>
                        <th scope="col" className="px-4 py-2.5">
                          Kategori Dominan
                        </th>
                        <th scope="col" className="px-4 py-2.5">
                          Jumlah
                        </th>
                        <th scope="col" className="px-4 py-2.5 text-right">
                          Status
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EEF2F6] text-[13px]">
                      {recurringPatterns.map((row) => (
                        <tr
                          key={row.key}
                          onClick={() => onSelectComplaint(row.latestComplaint)}
                          className="cursor-pointer bg-white hover:bg-[#F8FAFC]"
                        >
                          <th scope="row" className="px-4 py-3 font-normal">
                            <div className="font-semibold text-[#111827]">{row.label}</div>
                            <div className="font-mono-code text-[11px] text-[#596370]">
                              {row.npsn ? `NPSN ${row.npsn}` : row.kecamatan}
                            </div>
                          </th>
                          <td className="px-4 py-3 text-[12px] text-[#4B5563]">
                            {row.topCategory}
                          </td>
                          <td className="font-mono-code px-4 py-3 font-semibold text-[#163A5F]">
                            {row.count} kasus
                          </td>
                          <td className="px-4 py-3 text-right text-[12px]">
                            {row.openCount > 0 ? (
                              <span className="font-medium text-[#B42318]">
                                {row.openCount} belum selesai
                              </span>
                            ) : (
                              <span className="font-medium text-[#0E6245]">Semua selesai</span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Draf Rekomendasi Perbaikan Berbasis Data */}
            <section
              aria-labelledby="recommendations-heading"
              className="lentera-panel overflow-hidden xl:col-span-6"
            >
              <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
                <h2
                  id="recommendations-heading"
                  className="font-display text-[14px] font-semibold text-[#111827]"
                >
                  Draf rekomendasi perbaikan layanan berbasis data
                </h2>
                <p className="mt-0.5 text-[12px] text-[#596370]">
                  Disusun dari agregasi kategori, cakupan objek, dan riwayat tindak lanjut
                </p>
              </div>

              <ul className="divide-y divide-[#EEF2F6]">
                {recommendations.map((rec) => (
                  <li key={rec.id} className="space-y-1.5 p-4 sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[13px] text-[#111827]">
                        {rec.category}
                      </span>
                      <span className="font-mono-code rounded-[4px] bg-[#EBF1F7] px-2 py-0.5 text-[11px] font-semibold text-[#163A5F]">
                        Basis: {rec.evidenceCount} aduan
                      </span>
                    </div>
                    <p className="text-[12px] leading-relaxed text-[#4B5563]">{rec.action}</p>
                    <div className="text-[11px] text-[#596370]">
                      Cakupan: <strong className="text-[#111827]">{rec.scope}</strong> · Koordinasi:{' '}
                      <strong className="text-[#111827]">{rec.agency}</strong>
                    </div>
                  </li>
                ))}
              </ul>

              <div className="border-t border-[#E5EAF0] bg-[#FAFBFC] px-5 py-3 text-[11px] leading-relaxed text-[#596370]">
                <strong>Catatan Tata Kelola:</strong> Sistem LENTERA berfungsi sebagai instrumen
                bantu analisis dan rekomendasi data (<em>decision support</em>). Keputusan akhir,
                intervensi kebijakan, dan tindak lanjut tetap sepenuhnya menjadi kewenangan Dinas
                Pendidikan Kota Surabaya.
              </div>
            </section>
          </div>
        </div>
      )}

      {/* TAB 2: Kinerja Model NLP */}
      {activeTab === 'model' && (
        <div className="space-y-5">
          <div className="flex flex-col gap-3 rounded-[8px] border border-[#FDE68A] bg-[#FEF9EC] px-4 py-3 text-[12px] text-[#92400E] sm:flex-row sm:items-center sm:justify-between">
            <div>
              <strong className="font-semibold">
                {metricsLive ? 'Benchmark Uji Model Aktif (Tersinkron Backend):' : 'Catatan Evaluasi Model:'}
              </strong>{' '}
              Metrik di bawah adalah hasil pengujian independen model{' '}
              <span className="font-mono-code">TfidfVectorizer + CalibratedClassifierCV(LinearSVC)</span>{' '}
              pada {nlpMetrics.testSize.toLocaleString('id-ID')} data uji (nilai baru berubah saat
              model dilatih ulang), sedangkan panel kanan mencerminkan data aduan yang masuk secara
              real-time.
            </div>
            {isPimpinan && isApiConfigured() && (
              <button
                type="button"
                disabled={isRetraining}
                onClick={handleRetrain}
                className="inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-[6px] bg-[#163A5F] px-3.5 py-1.5 text-[12px] font-semibold text-white hover:bg-[#0F2A47] disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${isRetraining ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>
                  {isRetraining
                    ? 'Melatih ulang...'
                    : `Latih Ulang Model (${pendingFeedbackCount} feedback)`}
                </span>
              </button>
            )}
          </div>

          {retrainError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-[8px] border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-[13px] text-[#B42318]"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{retrainError}</span>
            </div>
          )}

          <section
            aria-label="Metrik evaluasi model NLP"
            className="lentera-panel grid grid-cols-2 divide-y divide-[#E5EAF0] overflow-hidden lg:grid-cols-4 lg:divide-y-0 lg:divide-x"
          >
            <div className="bg-[#EBF1F7]/45 p-5">
              <div className="text-[12px] font-semibold text-[#163A5F]">
                Macro F1-Score (Fokus Utama)
              </div>
              <div className="font-mono-code mt-1.5 text-[28px] font-bold text-[#163A5F]">
                {(nlpMetrics.macroF1 * 100).toFixed(2).replace('.', ',')}%
              </div>
              <div className="mt-1 text-[11px] text-[#4B5563]">
                Keseimbangan lintas 9 kategori (n={nlpMetrics.testSize.toLocaleString('id-ID')})
              </div>
            </div>

            <div className="border-l border-[#E5EAF0] p-5 lg:border-l-0">
              <div className="text-[12px] font-medium text-[#4B5563]">Accuracy</div>
              <div className="font-mono-code mt-1.5 text-[28px] font-bold text-[#111827]">
                {(nlpMetrics.accuracy * 100).toFixed(2).replace('.', ',')}%
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">
                {metricsLive ? 'Tersinkron otomatis dari backend' : 'Ketepatan prediksi keseluruhan'}
              </div>
            </div>

            <div className="p-5">
              <div className="text-[12px] font-medium text-[#4B5563]">Precision</div>
              <div className="font-mono-code mt-1.5 text-[28px] font-bold text-[#111827]">
                {(nlpMetrics.precision * 100).toFixed(2).replace('.', ',')}%
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">Ketepatan label positif model</div>
            </div>

            <div className="border-l border-[#E5EAF0] p-5 lg:border-l-0">
              <div className="text-[12px] font-medium text-[#4B5563]">Recall</div>
              <div className="font-mono-code mt-1.5 text-[28px] font-bold text-[#111827]">
                {(nlpMetrics.recall * 100).toFixed(2).replace('.', ',')}%
              </div>
              <div className="mt-1 text-[11px] text-[#596370]">Cakupan deteksi kasus per kelas</div>
            </div>
          </section>

          <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
            {/* Confusion Matrix Findings */}
            <section
              aria-labelledby="confusion-heading"
              className="lentera-panel overflow-hidden xl:col-span-7"
            >
              <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-3.5">
                <h2
                  id="confusion-heading"
                  className="font-display text-[14px] font-semibold text-[#111827]"
                >
                  Temuan Confusion Matrix (Pasangan Kategori Sering Tertukar)
                </h2>
                <p className="mt-0.5 text-[12px] text-[#596370]">
                  Analisis kesalahan klasifikasi untuk bahan penyeimbangan data latih iteratif
                </p>
              </div>
              <ul className="divide-y divide-[#EEF2F6]">
                {nlpMetrics.confusionPairs.map((pair) => (
                  <li key={`${pair.actual}-${pair.predicted}`} className="p-4 sm:px-5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-[13px] font-semibold text-[#111827]">
                        {pair.actual} <span className="text-[#596370]">↔</span> {pair.predicted}
                      </div>
                      <span className="font-mono-code rounded-[4px] border border-[#FECDCA] bg-[#FEF3F2] px-2 py-0.5 text-[11px] font-semibold text-[#B42318]">
                        {pair.count} kasus tertukar
                      </span>
                    </div>
                    <p className="mt-1 text-[12px] text-[#4B5563]">{pair.reason}</p>
                  </li>
                ))}
              </ul>
            </section>

            {/* Periodic Operator Audit Progress */}
            <section
              aria-labelledby="audit-sample-heading"
              className="lentera-panel p-5 xl:col-span-5"
            >
              <h2
                id="audit-sample-heading"
                className="font-display text-[14px] font-semibold text-[#111827]"
              >
                Progres Audit Sampel Berkala Operator
              </h2>
              <p className="mt-1 text-[12px] text-[#596370]">
                Memastikan hasil klasifikasi berkeyakinan tinggi maupun rendah tetap diawasi petugas
                Dispendik.
              </p>

              <div className="mt-4 rounded-[8px] border border-[#E5EAF0] bg-[#FAFBFC] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[12px] font-medium text-[#4B5563]">
                    Aduan terverifikasi operator
                  </span>
                  <span className="font-mono-code text-[20px] font-bold text-[#163A5F]">
                    {kpi.operatorVerifiedPct}%
                  </span>
                </div>
                <div className="mt-2 h-2.5 w-full overflow-hidden rounded-[4px] bg-[#E2E8F0]">
                  <div
                    className="h-full rounded-[4px] bg-[#0E6245]"
                    style={{ width: `${kpi.operatorVerifiedPct}%` }}
                  />
                </div>
                <p className="mt-2 text-[12px] text-[#596370]">
                  <strong className="font-mono-code text-[#111827]">
                    {kpi.operatorVerifiedCls}
                  </strong>{' '}
                  dari{' '}
                  <strong className="font-mono-code text-[#111827]">{kpi.total}</strong> aduan
                  telah dikonfirmasi oleh operator.
                </p>
              </div>

              <div className="mt-3 rounded-[8px] border border-[#E5EAF0] bg-[#FAFBFC] p-4">
                <div className="flex items-baseline justify-between">
                  <span className="text-[12px] font-medium text-[#4B5563]">
                    Kesepakatan operator vs prediksi AI
                  </span>
                  <span className="font-mono-code text-[18px] font-bold text-[#0E6245]">
                    {kpi.operatorVerifiedCls > 0
                      ? `${Math.max(
                          0,
                          Math.round(
                            ((kpi.operatorVerifiedCls - pendingFeedbackCount) /
                              kpi.operatorVerifiedCls) *
                              100
                          )
                        )}%`
                      : '—'}
                  </span>
                </div>
                <p className="mt-1 text-[12px] text-[#596370]">
                  Persentase aduan masuk yang hasil klasifikasi AI-nya disetujui operator tanpa koreksi
                  kategori ({pendingFeedbackCount} koreksi tercatat siap retrain).
                </p>
              </div>
            </section>
          </div>
        </div>
      )}
    </div>
  );
}
