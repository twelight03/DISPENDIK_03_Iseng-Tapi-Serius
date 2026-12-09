import * as XLSX from 'xlsx';
import { CHANNELS } from '../data/referenceData';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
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
    aliases: ['channel', 'kanal', 'kanalsumber', 'sumber', 'sumberkanal', 'platform'],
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
      'isi',
      'deskripsi',
      'uraian',
      'pesan',
      'keluhan',
      'laporan',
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
    aliases: ['sourcecategory', 'kategori', 'kategoriasal', 'kategorilaporan', 'topik'],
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
    aliases: ['schoolname', 'namasekolah', 'sekolah', 'satuanpendidikan'],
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

export function detectColumnMapping(headers) {
  const matched = [];
  const unmapped = [];
  const canonicalKeysFound = new Set();

  headers.forEach((originalHeader) => {
    const norm = normalizeHeaderKey(originalHeader);
    const hit = ALIAS_LOOKUP.get(norm);
    if (hit) {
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

  return { matched, unmapped, canonicalKeysFound };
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
    throw new Error('Ukuran berkas melebihi batas maksimal 5 MB.');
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
  const mapping = detectColumnMapping(headers);

  const missingRequired = [];
  if (!mapping.canonicalKeysFound.has('reportedAt')) {
    missingRequired.push('Tanggal laporan (reportedAt / tgl_lapor)');
  }
  if (!mapping.canonicalKeysFound.has('rawText')) {
    missingRequired.push('Isi laporan (rawText / isi_laporan)');
  }
  if (!mapping.canonicalKeysFound.has('channel') && fallbackChannel === 'auto') {
    missingRequired.push('Kanal sumber (channel / pilih Kanal sumber berkas di atas)');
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
  const columnMapping = detectColumnMapping(headers);
  const validRows = [];
  const invalidRows = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2;
    const mapped = {};
    const extraPayload = {};

    Object.entries(raw).forEach(([origKey, val]) => {
      const hit = ALIAS_LOOKUP.get(normalizeHeaderKey(origKey));
      if (hit && mapped[hit.canonicalKey] === undefined) {
        mapped[hit.canonicalKey] = val;
      } else if (String(val ?? '').trim() !== '') {
        extraPayload[origKey] = val;
      }
    });

    const errors = [];
    const matchedChannel =
      normalizeChannelName(mapped.channel) ||
      (fallbackChannel !== 'auto' ? fallbackChannel : null);

    if (!matchedChannel) {
      errors.push(`Kanal "${mapped.channel || '-'}" tidak termasuk 4 kanal resmi`);
    }

    const reportedAt = normalizeDateInput(mapped.reportedAt);
    if (!reportedAt) {
      errors.push('Format Tanggal laporan (reportedAt) tidak valid');
    }

    const rawText = String(mapped.rawText || '').trim();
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
