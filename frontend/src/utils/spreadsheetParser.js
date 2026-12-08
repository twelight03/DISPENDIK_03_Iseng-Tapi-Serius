import * as XLSX from 'xlsx';
import { CHANNELS } from '../data/referenceData';

export const MAX_IMPORT_BYTES = 5 * 1024 * 1024; // 5 MB
export const MAX_IMPORT_ROWS = 2000;
const REQUIRED_HEADERS = ['channel', 'reportedat', 'rawtext'];

export const SAMPLE_IMPORT_ROWS = [
  {
    channel: 'WargaKu',
    reportedAt: '2026-12-08T11:10:00+07:00',
    rawText:
      'Kran air di toilet lantai 1 SMP Negeri 2 Surabaya rusak dan bocor sejak kemarin, mohon segera diperbaiki.',
    originalChannelId: 'WG-2026-0925',
    schoolName: 'SMP Negeri 2 Surabaya',
    npsn: '20532559',
  },
  {
    channel: 'SP4N-LAPOR!',
    reportedAt: '2026-12-08T11:25:00+07:00',
    rawText:
      'Siswa kelas 5 SDN Kertajaya mengeluhkan kipas angin ruang kelas mati semua sehingga ruang belajar sangat panas.',
    originalChannelId: 'LP-2026-88501',
    schoolName: 'SDN Kertajaya',
    npsn: '20533605',
  },
  {
    channel: 'Hotline Lapor Cak Eri',
    reportedAt: '2026-12-08T11:40:00+07:00',
    rawText:
      'Mohon informasi jadwal pendaftaran ulang jalur afirmasi SPMB tingkat kota Surabaya agar wali murid bisa menyiapkan berkas.',
    originalChannelId: 'CE-2026-1210',
    schoolName: '',
    npsn: '',
  },
];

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

export function extractAndValidateSheet(workbook, sheetName) {
  const sheet = workbook.Sheets[sheetName];
  if (!sheet) {
    throw new Error(`Sheet "${sheetName}" tidak ditemukan.`);
  }

  const rawRows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
  if (rawRows.length === 0) {
    throw new Error(`Sheet "${sheetName}" kosong dan tidak memiliki baris data.`);
  }
  if (rawRows.length > MAX_IMPORT_ROWS) {
    throw new Error(`Jumlah baris (${rawRows.length}) melebihi batas maksimal ${MAX_IMPORT_ROWS} baris per impor.`);
  }

  const firstRowKeys = Object.keys(rawRows[0]).map((k) => k.trim().toLowerCase());
  const missingHeaders = REQUIRED_HEADERS.filter((req) => !firstRowKeys.includes(req));
  if (missingHeaders.length > 0) {
    throw new Error(
      `Kolom wajib tidak ditemukan pada sheet "${sheetName}": ${missingHeaders.join(', ')}. Pastikan header memuat channel, reportedAt, dan rawText.`
    );
  }

  return validateImportRows(rawRows);
}

export function validateImportRows(rawRows) {
  const validRows = [];
  const invalidRows = [];

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2; // baris 1 adalah header
    const mapped = {};
    Object.entries(raw).forEach(([k, v]) => {
      mapped[k.trim().toLowerCase()] = v;
    });

    const errors = [];
    const channelRaw = String(mapped.channel || '').trim();
    const matchedChannel = CHANNELS.find(
      (c) => c.toLowerCase() === channelRaw.toLowerCase()
    );
    if (!matchedChannel) {
      errors.push(`Kanal "${channelRaw || '-'}" tidak termasuk 4 kanal resmi`);
    }

    const reportedAt = normalizeDateInput(mapped.reportedat);
    if (!reportedAt) {
      errors.push('Format tanggal reportedAt tidak valid');
    }

    const rawText = String(mapped.rawtext || '').trim();
    if (rawText.length < 10) {
      errors.push('Isi aduan rawText minimal 10 karakter');
    }

    if (errors.length > 0) {
      invalidRows.push({ rowNumber, errors, rawText });
    } else {
      validRows.push({
        channel: matchedChannel,
        reportedAt,
        rawText,
        originalChannelId: String(mapped.originalchannelid || '').trim() || null,
        schoolName: String(mapped.schoolname || '').trim() || null,
        npsn: String(mapped.npsn || '').trim() || null,
      });
    }
  });

  return { validRows, invalidRows };
}
