import * as XLSX from 'xlsx';
import { CHANNELS } from '../data/referenceData';

export const MAX_IMPORT_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_IMPORT_ROWS = 2000;

function normalizeHeaderKey(header) {
  return String(header || '')
    .trim()
    .toLowerCase()
    .replace(/[_\-/\s]+/g, '');
}

// Kamus alias header lintas 4 kanal (Bahasa Indonesia & Inggris)
const FIELD_ALIAS_CONFIG = [
  {
    canonicalKey: 'channel',
    label: 'Kanal sumber',
    aliases: [
      'channel',
      'kanal',
      'kanalsumber',
      'kanalsimulasi',
      'kanalasli',
      'sumber',
      'sumberkanal',
      'sumberaduan',
      'platform',
    ],
  },
  {
    canonicalKey: 'reportedAt',
    label: 'Tanggal laporan',
    aliases: [
      'reportedat',
      'tanggallaporan',
      'tgllapor',
      'tanggal',
      'tgl',
      'waktupelaporan',
      'waktulaporan',
      'waktupesan',
      'pesanwa',
      'createdat',
    ],
  },
  {
    canonicalKey: 'rawText',
    label: 'Isi laporan',
    aliases: [
      'rawtext',
      'isilaporan',
      'isiaduan',
      'teksaduan',
      'teks',
      'aduan',
      'text',
      'isi',
      'deskripsi',
      'uraian',
      'pesan',
      'keluhan',
      'laporan',
      'narasi',
    ],
  },
  {
    canonicalKey: 'originalChannelId',
    label: 'ID laporan/tiket',
    aliases: [
      'originalchannelid',
      'idlaporan',
      'idtiket',
      'idlaporantiket',
      'notiket',
      'nomortiket',
      'trackingid',
      'kodelaporan',
      'id',
      'iddata',
    ],
  },
  {
    canonicalKey: 'reporterName',
    label: 'Nama pelapor',
    aliases: ['reportername', 'namapelapor', 'pelapor', 'profilwa', 'namapengirim', 'pengirim'],
  },
  {
    canonicalKey: 'sourceCategory',
    label: 'Kategori asal',
    aliases: [
      'sourcecategory',
      'kategori',
      'kategoriasal',
      'kategorilaporan',
      'kategoriutamadiharapkan',
      'kategoridiharapkan',
      'kategoriutama',
      'topik',
    ],
  },
  {
    canonicalKey: 'sourceLocationText',
    label: 'Lokasi kejadian',
    aliases: ['sourcelocationtext', 'lokasikejadian', 'lokasi', 'alamatkejadian', 'wilayah'],
  },
  {
    canonicalKey: 'sourceTargetAgency',
    label: 'Instansi tujuan',
    aliases: ['sourcetargetagency', 'instansitujuan', 'opdtujuan', 'opd', 'instansi', 'tujuan'],
  },
  {
    canonicalKey: 'attachments',
    label: 'Lampiran',
    aliases: ['attachments', 'lampiran', 'foto', 'fotolampiran', 'bukti', 'filelampiran'],
  },
  {
    canonicalKey: 'sourceStatus',
    label: 'Status penanganan asal',
    aliases: ['sourcestatus', 'statuspenanganan', 'statusasal', 'statuskanal', 'status'],
  },
  {
    canonicalKey: 'sourceHistory',
    label: 'Riwayat / percakapan asal',
    aliases: ['sourcehistory', 'riwayattindaklanjut', 'riwayat', 'percakapan', 'catatanasal'],
  },
  {
    canonicalKey: 'schoolName',
    label: 'Nama sekolah',
    aliases: [
      'schoolname',
      'namasekolah',
      'namasekolahdisebut',
      'sekolahdisebut',
      'sekolah',
      'satuanpendidikan',
    ],
  },
  {
    canonicalKey: 'npsn',
    label: 'NPSN',
    aliases: ['npsn', 'kodesekolah'],
  },
];

const ALIAS_LOOKUP = new Map();
FIELD_ALIAS_CONFIG.forEach((cfg) => {
  cfg.aliases.forEach((alias) => {
    ALIAS_LOOKUP.set(alias, { canonicalKey: cfg.canonicalKey, label: cfg.label });
  });
});

export const SAMPLE_IMPORT_ROWS = [
  {
    'Kanal sumber': 'WargaKu',
    'ID laporan/tiket': 'WG-2026-0925',
    'Nama pelapor': 'Wali Murid (Disamarkan)',
    'Tanggal laporan': '2026-12-08T11:10:00+07:00',
    'Isi laporan':
      'Kran air di toilet lantai 1 SMP Negeri 2 Surabaya rusak dan bocor sejak kemarin, mohon segera diperbaiki.',
    Kategori: 'Fasilitas Pendidikan',
    'Lokasi kejadian': 'SMP Negeri 2 Surabaya, Krembangan',
    'Instansi tujuan': 'Dinas Pendidikan Kota Surabaya',
    Lampiran: 'foto_toilet_lantai1.jpg',
    'Status penanganan': 'Baru',
  },
  {
    'Kanal sumber': 'SP4N-LAPOR!',
    'ID laporan/tiket': 'LP-2026-88501',
    'Nama pelapor': 'Anonim',
    'Tanggal laporan': '2026-12-08T11:25:00+07:00',
    'Isi laporan':
      'Siswa kelas 5 SDN Kertajaya mengeluhkan kipas angin ruang kelas mati semua sehingga ruang belajar sangat panas.',
    Kategori: 'Pendidikan',
    'Lokasi kejadian': 'SDN Kertajaya, Gubeng',
    'Instansi tujuan': 'Pemerintah Kota Surabaya',
    Lampiran: 'foto_kelas5.jpg',
    'Status penanganan': 'Terverifikasi',
  },
  {
    'Kanal sumber': 'Hotline Lapor Cak Eri',
    'ID laporan/tiket': '',
    'Nama pelapor': 'Profil WA - Orang Tua Siswa',
    'Tanggal laporan': '2026-12-08T11:40:00+07:00',
    'Isi laporan':
      'Mohon informasi jadwal pendaftaran ulang jalur afirmasi SPMB tingkat kota Surabaya agar wali murid bisa menyiapkan berkas.',
    Kategori: '',
    'Lokasi kejadian': 'Kota Surabaya',
    'Instansi tujuan': '',
    Lampiran: '',
    'Status penanganan': '',
  },
];

export function buildSampleCsvContent() {
  const headers = [
    'Kanal sumber',
    'ID laporan/tiket',
    'Nama pelapor',
    'Tanggal laporan',
    'Isi laporan',
    'Kategori',
    'Lokasi kejadian',
    'Instansi tujuan',
    'Lampiran',
    'Status penanganan',
  ];
  const escapeCell = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const lines = [
    headers.map(escapeCell).join(','),
    ...SAMPLE_IMPORT_ROWS.map((row) => headers.map((h) => escapeCell(row[h])).join(',')),
  ];
  return lines.join('\n');
}

function normalizeChannelName(rawChannel) {
  const val = String(rawChannel || '').trim().toLowerCase();
  if (!val) return null;
  if (val.includes('wargaku')) return 'WargaKu';
  if (val.includes('sp4n') || val.includes('lapor!')) return 'SP4N-LAPOR!';
  if (val.includes('cak eri') || val.includes('hotline') || val.includes('whatsapp') || val === 'wa') {
    return 'Hotline Lapor Cak Eri';
  }
  if (val.includes('sahabat') || val.includes('dispendik')) return 'Pengaduan Sahabat Dispendik';
  return CHANNELS.find((c) => c.toLowerCase() === val) || null;
}

function normalizeDateInput(val) {
  if (!val) return null;
  if (val instanceof Date && !Number.isNaN(val.getTime())) {
    return val.toISOString();
  }
  const str = String(val).trim();
  if (!str) return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(str)) {
    return `${str}T00:00:00+07:00`;
  }
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString();
}

const METADATA_HEADER_FRAGMENTS = [
  'catatanqa',
  'splituji',
  'jenisuji',
  'fokuspengujian',
  'statusdata',
  'ekspektasi',
  'tingkatperhatian',
  'statusidentifikasi',
  'gayabahasa',
  'diharapkan',
  'expected',
  'groundtruth',
  'goldlabel',
  'uuid',
  'updatedat',
];

function isMetadataHeader(originalHeader) {
  const norm = normalizeHeaderKey(originalHeader);
  if (!norm) return true;
  if (norm === 'no' || norm === 'nomor' || norm === 'index' || norm === 'label') return true;
  return METADATA_HEADER_FRAGMENTS.some((frag) => norm.includes(frag));
}

const PARTIAL_HEADER_RULES = [
  {
    canonicalKey: 'rawText',
    label: 'Isi laporan (deteksi header)',
    keywords: ['aduan', 'keluh', 'komplain', 'kronologi', 'narasi', 'deskripsi', 'uraian', 'cerita', 'permasalahan'],
  },
  {
    canonicalKey: 'channel',
    label: 'Kanal sumber (deteksi header)',
    keywords: ['kanal', 'channel', 'platform', 'sumber', 'media'],
  },
  {
    canonicalKey: 'reportedAt',
    label: 'Tanggal laporan (deteksi header)',
    keywords: ['tanggal', 'tgl', 'waktu', 'date', 'time'],
  },
  {
    canonicalKey: 'npsn',
    label: 'NPSN (deteksi header)',
    keywords: ['npsn'],
  },
  {
    canonicalKey: 'schoolName',
    label: 'Nama sekolah (deteksi header)',
    keywords: ['sekolah', 'school', 'satuanpendidikan'],
  },
  {
    canonicalKey: 'sourceLocationText',
    label: 'Lokasi kejadian (deteksi header)',
    keywords: ['lokasi', 'alamat', 'kecamatan', 'kelurahan', 'wilayah', 'tempat'],
  },
  {
    canonicalKey: 'reporterName',
    label: 'Nama pelapor (deteksi header)',
    keywords: ['pelapor', 'pengirim', 'reporter'],
  },
];

function looksLikeDateValue(val) {
  if (val instanceof Date && !Number.isNaN(val.getTime())) return true;
  const s = String(val ?? '').trim();
  if (!s || /^\d{5,}$/.test(s)) return false;
  if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(s) || /^\d{1,2}[-/]\d{1,2}[-/]\d{2,4}/.test(s)) {
    return normalizeDateInput(s) !== null;
  }
  return false;
}

function looksLikeNpsnValue(val) {
  const s = String(val ?? '').trim();
  return /^\d{8}$/.test(s);
}

function looksLikeSchoolValue(val) {
  const s = String(val ?? '').trim();
  if (!s || s.length > 75) return false;
  return /\b(sdn|sd\s+negeri|smpn|smp\s+negeri|sman|sma\s+negeri|smkn|smk\s+negeri|tk\s+negeri|paud|sd\s+\w+|smp\s+\w+|sma\s+\w+|smk\s+\w+|mts|mi\s+\w+|ma\s+\w+)\b/i.test(
    s
  );
}

function composeParagraphFromRow(raw, mapped, unmappedHeaders) {
  const parts = [];
  const seen = new Set();

  const pushPart = (val) => {
    const clean = String(val ?? '').trim().replace(/\s+/g, ' ');
    if (!clean || clean.length < 2) return;
    // Skip pure numbers, booleans, or placeholder dashes
    if (/^[\d.,\-/\\:;]+$/.test(clean)) return;
    if (/^(true|false|null|none|nan|n\/a|-)$/i.test(clean)) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    parts.push(clean.replace(/[.!?]+$/, ''));
  };

  if (mapped.schoolName) pushPart(mapped.schoolName);
  if (mapped.sourceLocationText) pushPart(mapped.sourceLocationText);
  if (mapped.sourceCategory) pushPart(mapped.sourceCategory);

  unmappedHeaders.forEach((col) => {
    if (isMetadataHeader(col)) return;
    pushPart(raw[col]);
  });

  if (parts.length === 0) return '';
  return `${parts.join('. ')}.`;
}

export function detectColumnMapping(headers, sampleRows = []) {
  const matched = [];
  const unmapped = [];
  const canonicalKeysFound = new Set();

  // Lapisan 1A: Exact alias match
  headers.forEach((originalHeader) => {
    const norm = normalizeHeaderKey(originalHeader);
    const hit = ALIAS_LOOKUP.get(norm);
    if (hit && !canonicalKeysFound.has(hit.canonicalKey)) {
      matched.push({
        originalHeader,
        canonicalKey: hit.canonicalKey,
        label: hit.label,
      });
      canonicalKeysFound.add(hit.canonicalKey);
    } else if (String(originalHeader || '').trim()) {
      unmapped.push(originalHeader);
    }
  });

  // Lapisan 1B: Partial keyword match pada header yang belum terdaftar
  for (let i = unmapped.length - 1; i >= 0; i -= 1) {
    const header = unmapped[i];
    if (isMetadataHeader(header)) continue;
    const norm = normalizeHeaderKey(header);
    const rule = PARTIAL_HEADER_RULES.find(
      (r) => !canonicalKeysFound.has(r.canonicalKey) && r.keywords.some((kw) => norm.includes(kw))
    );
    if (rule) {
      matched.push({
        originalHeader: header,
        canonicalKey: rule.canonicalKey,
        label: rule.label,
      });
      canonicalKeysFound.add(rule.canonicalKey);
      unmapped.splice(i, 1);
    }
  }

  // Lapisan 2: Content sniffing dari 25 baris pertama untuk header acak (misal col_1, kolom_a)
  const sample = sampleRows.slice(0, 25);
  if (sample.length > 0 && unmapped.length > 0) {
    const sniffAndClaim = (canonicalKey, label, matcherFn, minRatio) => {
      if (canonicalKeysFound.has(canonicalKey)) return;
      for (let i = 0; i < unmapped.length; i += 1) {
        const col = unmapped[i];
        if (isMetadataHeader(col)) continue;
        const vals = sample.map((r) => r[col]).filter((v) => String(v ?? '').trim() !== '');
        if (vals.length === 0) continue;
        const hits = vals.filter(matcherFn).length;
        if (hits / vals.length >= minRatio) {
          matched.push({ originalHeader: col, canonicalKey, label });
          canonicalKeysFound.add(canonicalKey);
          unmapped.splice(i, 1);
          return;
        }
      }
    };

    sniffAndClaim('channel', 'Kanal sumber (deteksi isi)', (v) => normalizeChannelName(v) !== null, 0.5);
    sniffAndClaim('reportedAt', 'Tanggal laporan (deteksi isi)', looksLikeDateValue, 0.6);
    sniffAndClaim('npsn', 'NPSN (deteksi isi)', looksLikeNpsnValue, 0.6);
    sniffAndClaim('schoolName', 'Nama sekolah (deteksi isi)', looksLikeSchoolValue, 0.4);
  }

  // Lapisan 2B: Deteksi kolom narasi utama terpanjang jika rawText belum ditemukan
  let composedParagraphMode = false;
  if (!canonicalKeysFound.has('rawText') && sample.length > 0 && unmapped.length > 0) {
    let bestHeader = null;
    let bestAvgLen = 0;

    unmapped.forEach((col) => {
      if (isMetadataHeader(col)) return;
      const vals = sample.map((r) => String(r[col] ?? '').trim()).filter(Boolean);
      if (vals.length === 0) return;
      const nonNumericCount = vals.filter((v) => !/^[\d.,\-/\\:;]+$/.test(v)).length;
      if (nonNumericCount / vals.length < 0.6) return;
      const avg = vals.reduce((a, v) => a + v.length, 0) / vals.length;
      if (avg > bestAvgLen) {
        bestAvgLen = avg;
        bestHeader = col;
      }
    });

    if (bestHeader && bestAvgLen >= 25) {
      matched.push({
        originalHeader: bestHeader,
        canonicalKey: 'rawText',
        label: 'Isi laporan (deteksi isi)',
      });
      canonicalKeysFound.add('rawText');
      const idx = unmapped.indexOf(bestHeader);
      if (idx !== -1) unmapped.splice(idx, 1);
    }
  }

  // Lapisan 3: Smart Paragraph Composer jika semua kolom pendek / terpecah
  if (!canonicalKeysFound.has('rawText')) {
    const descriptiveCandidates = unmapped.filter((col) => !isMetadataHeader(col));
    if (
      descriptiveCandidates.length > 0 ||
      canonicalKeysFound.has('schoolName') ||
      canonicalKeysFound.has('sourceLocationText')
    ) {
      composedParagraphMode = true;
      matched.push({
        originalHeader: '(Gabungan otomatis kolom deskriptif)',
        canonicalKey: 'rawText',
        label: 'Isi laporan (disusun otomatis jadi 1 paragraf)',
      });
      canonicalKeysFound.add('rawText');
    }
  }

  return { matched, unmapped, canonicalKeysFound, composedParagraphMode };
}

export async function readSpreadsheetWorkbook(file) {
  if (!file) throw new Error('Berkas belum dipilih.');

  const nameLower = file.name.toLowerCase();
  if (nameLower.endsWith('.xls')) {
    throw new Error(
      'Format lama .xls tidak didukung. Silakan simpan ulang berkas sebagai .xlsx atau .csv (UTF-8).'
    );
  }
  if (!nameLower.endsWith('.csv') && !nameLower.endsWith('.xlsx')) {
    throw new Error('Format berkas tidak didukung. Gunakan berkas .csv atau .xlsx.');
  }
  if (file.size > MAX_IMPORT_BYTES) {
    throw new Error('Ukuran berkas melebihi batas maksimal 10 MB.');
  }

  const buffer = await file.arrayBuffer();
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true });
  if (!workbook.SheetNames || workbook.SheetNames.length === 0) {
    throw new Error('Berkas tidak memiliki sheet yang dapat dibaca.');
  }

  return {
    workbook,
    sheetNames: workbook.SheetNames,
    defaultSheet: workbook.SheetNames[0],
  };
}

export function extractAndValidateSheet(workbook, sheetName, fallbackChannel = 'auto') {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Sheet "${sheetName}" tidak ditemukan.`);
  }

  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error(`Sheet "${sheetName}" kosong dan tidak memiliki baris data.`);
  }
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new Error(
      `Jumlah baris (${rawRows.length}) melebihi batas maksimal ${MAX_IMPORT_ROWS} baris per impor.`
    );
  }

  const headers = Object.keys(rawRows[0]);
  const mapping = detectColumnMapping(headers, rawRows);

  const missingRequired = [];
  if (!mapping.canonicalKeysFound.has('rawText')) {
    missingRequired.push('Isi laporan (rawText / isi_laporan / teks_aduan)');
  }

  if (missingRequired.length > 0) {
    throw new Error(
      `Kolom wajib belum dikenali pada sheet "${sheetName}": ${missingRequired.join(', ')}.`
    );
  }

  return {
    ...validateImportRows(rawRows, fallbackChannel),
    columnMapping: mapping,
  };
}

export function validateImportRows(rawRows, fallbackChannel = 'auto') {
  const headers = rawRows.length > 0 ? Object.keys(rawRows[0]) : [];
  const columnMapping = detectColumnMapping(headers, rawRows);
  const headerToCanonical = new Map(
    columnMapping.matched.map((item) => [item.originalHeader, item.canonicalKey])
  );
  const validRows = [];
  const invalidRows = [];
  const defaultNowIso = new Date().toISOString();

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const mapped = {};
    const extraPayload = {};

    Object.entries(raw).forEach(([origKey, val]) => {
      const canonicalKey = headerToCanonical.get(origKey);
      if (canonicalKey && mapped[canonicalKey] === undefined) {
        mapped[canonicalKey] = val;
      } else if (String(val ?? '').trim() !== '') {
        extraPayload[origKey] = val;
      }
    });

    const errors = [];
    const matchedChannel =
      normalizeChannelName(mapped.channel) ||
      (fallbackChannel !== 'auto' ? fallbackChannel : 'WargaKu');

    const hasExplicitDate = mapped.reportedAt !== undefined && String(mapped.reportedAt).trim() !== '';
    const reportedAt = hasExplicitDate
      ? normalizeDateInput(mapped.reportedAt)
      : defaultNowIso;
    if (!reportedAt) {
      errors.push('Format Tanggal laporan (reportedAt) tidak valid');
    }

    let rawText = String(mapped.rawText || '').trim();
    if (!rawText && columnMapping.composedParagraphMode) {
      rawText = composeParagraphFromRow(raw, mapped, columnMapping.unmapped);
    }
    if (rawText.length < 10) {
      errors.push('Isi laporan minimal 10 karakter');
    }

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, errors, rawText });
    } else {
      const attachmentsRaw = String(mapped.attachments || '').trim();
      const attachments = attachmentsRaw
        ? attachmentsRaw
            .split(/[,;]+/)
            .map((s) => s.trim())
            .filter(Boolean)
        : [];

      validRows.push({
        channel: matchedChannel,
        reportedAt,
        rawText,
        originalChannelId: String(mapped.originalChannelId || '').trim() || null,
        reporterName: String(mapped.reporterName || '').trim() || null,
        sourceCategory: String(mapped.sourceCategory || '').trim() || null,
        sourceLocationText: String(mapped.sourceLocationText || '').trim() || null,
        sourceTargetAgency: String(mapped.sourceTargetAgency || '').trim() || null,
        attachments,
        sourceStatus: String(mapped.sourceStatus || '').trim() || null,
        schoolName: String(mapped.schoolName || '').trim() || null,
        npsn: String(mapped.npsn || '').trim() || null,
        rawPayload: {
          ...extraPayload,
          ...(mapped.sourceHistory ? { sourceHistory: String(mapped.sourceHistory).trim() } : {}),
        },
      });
    }
  });

  return { validRows, invalidRows, columnMapping };
}
