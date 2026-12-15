export const RESPONSIBLE_UNITS = [
  'Bidang Sarana dan Prasarana',
  'Tim SPMB Dispendik',
  'Bidang GTK Dispendik',
  'Bidang Kurikulum Dispendik',
  'Sekretariat & Layanan Umum',
  'Tim TPPK & Koordinasi DP3APPKB',
  'Bidang Pembinaan & Inspektorat',
  'Tim Bantuan Pendidikan & Dinsos',
];

export const ALLOWED_TRANSITIONS = {
  'Belum Ditindaklanjuti': ['Dalam Proses'],
  'Dalam Proses': ['Menunggu Konfirmasi'],
  'Menunggu Konfirmasi': ['Selesai', 'Dalam Proses'],
  Selesai: [],
};

export function getAllowedNextStatuses(currentStatus) {
  return ALLOWED_TRANSITIONS[currentStatus] || [];
}

export function isTransitionAllowed(currentStatus, targetStatus) {
  return getAllowedNextStatuses(currentStatus).includes(targetStatus);
}

export function validateStatusTransition({
  currentStatus,
  targetStatus,
  assignedUnit,
  progressNote,
  returnReason,
  completionNote,
  completionVerified,
  hasCompletionPhoto = true,
}) {
  if (!targetStatus) {
    return { valid: false, code: 'VALIDATION_ERROR', message: 'Pilih status tujuan terlebih dahulu.' };
  }

  if (currentStatus === 'Selesai') {
    return {
      valid: false,
      code: 'INVALID_STATUS_TRANSITION',
      message: 'Status Selesai bersifat final dan tidak dapat diubah mundur pada alur normal.',
    };
  }

  if (!isTransitionAllowed(currentStatus, targetStatus)) {
    return {
      valid: false,
      code: 'INVALID_STATUS_TRANSITION',
      message: `Perpindahan status dari "${currentStatus}" langsung ke "${targetStatus}" tidak diizinkan.`,
    };
  }

  if (currentStatus === 'Belum Ditindaklanjuti' && targetStatus === 'Dalam Proses') {
    if (!String(assignedUnit || '').trim()) {
      return {
        valid: false,
        code: 'VALIDATION_ERROR',
        message: 'Unit penanggung jawab wajib dipilih sebelum memproses aduan.',
      };
    }
  }

  if (currentStatus === 'Dalam Proses' && targetStatus === 'Menunggu Konfirmasi') {
    if (!String(progressNote || '').trim()) {
      return {
        valid: false,
        code: 'VALIDATION_ERROR',
        message: 'Catatan perkembangan penanganan wajib diisi sebelum masuk tahap Menunggu Konfirmasi.',
      };
    }
  }

  if (currentStatus === 'Menunggu Konfirmasi' && targetStatus === 'Dalam Proses') {
    if (!String(returnReason || '').trim()) {
      return {
        valid: false,
        code: 'VALIDATION_ERROR',
        message: 'Alasan pengembalian ke Dalam Proses wajib diisi untuk riwayat audit.',
      };
    }
  }

  if (currentStatus === 'Menunggu Konfirmasi' && targetStatus === 'Selesai') {
    const noteOk = String(completionNote || '').trim().length > 0;
    const verifiedOk = completionVerified === true;
    const photoOk = hasCompletionPhoto === true;
    if (!photoOk || !noteOk || !verifiedOk) {
      return {
        valid: false,
        code: 'VALIDATION_ERROR',
        message:
          'Unggah foto bukti penyelesaian, isi catatan hasil penanganan, dan centang konfirmasi verifikasi sebelum menutup kasus.',
      };
    }
  }

  return { valid: true, code: null, message: '' };
}
