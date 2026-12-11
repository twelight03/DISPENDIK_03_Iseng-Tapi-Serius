import { MOCK_COMPLAINTS } from '../data/mockComplaints';
import { MONTHLY_TREND_2026_SIMULATION, SCHOOL_REFERENCES } from '../data/referenceData';
import { processComplaintLocal } from '../utils/lenteraEngine';
import { validateStatusTransition } from '../utils/statusTransition';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

function getActiveRoleHeader() {
  try {
    return window.sessionStorage.getItem('lentera_role') || 'operator';
  } catch {
    return 'operator';
  }
}

async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      'X-Lentera-Role': getActiveRoleHeader(),
      ...(options.headers || {}),
    },
    ...options,
  });

  if (!response.ok) {
    throw new Error(`Permintaan gagal dengan status HTTP ${response.status}`);
  }

  return response.json();
}

export async function getComplaints(filters = {}) {
  if (API_BASE_URL) {
    const params = new URLSearchParams();
    params.set('limit', String(filters.limit || 2000));
    Object.entries(filters).forEach(([key, value]) => {
      if (value && key !== 'limit') params.set(key, value);
    });
    const query = params.toString();
    return fetchJson(`/complaints${query ? `?${query}` : ''}`);
  }

  // Simulasi jeda jaringan singkat agar loading skeleton terverifikasi dengan wajar
  await new Promise((resolve) => setTimeout(resolve, 180));

  let items = [...MOCK_COMPLAINTS];
  if (filters.q) {
    const needle = filters.q.toLowerCase();
    items = items.filter(
      (item) =>
        item.id.toLowerCase().includes(needle) ||
        (item.schoolName || '').toLowerCase().includes(needle) ||
        (item.npsn || '').includes(needle) ||
        item.category.toLowerCase().includes(needle) ||
        item.rawText.toLowerCase().includes(needle)
    );
  }

  if (filters.status && filters.status !== 'Semua') {
    items = items.filter((item) => item.status === filters.status);
  }

  return {
    data: items,
    meta: {
      isSimulation: true,
      total: items.length,
      generatedAt: '2026-12-08T10:30:00+07:00',
    },
    error: null,
  };
}

export async function createComplaint(payload, existingComplaints = []) {
  if (API_BASE_URL) {
    return fetchJson('/complaints', {
      method: 'POST',
      body: JSON.stringify(payload),
    });
  }

  await new Promise((resolve) => setTimeout(resolve, 220));
  const created = processComplaintLocal(payload, existingComplaints);
  return {
    data: created,
    meta: { isSimulation: true, generatedAt: new Date().toISOString() },
    error: null,
  };
}

export async function importComplaintsBatch(rows, existingComplaints = []) {
  if (API_BASE_URL) {
    return fetchJson('/complaints/import', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    });
  }

  await new Promise((resolve) => setTimeout(resolve, 260));
  const createdList = [];
  const runningPool = [...existingComplaints];

  rows.forEach((row) => {
    const created = processComplaintLocal(row, runningPool);
    createdList.push(created);
    runningPool.unshift(created);
  });

  return {
    data: createdList,
    meta: {
      isSimulation: true,
      importedCount: createdList.length,
      generatedAt: new Date().toISOString(),
    },
    error: null,
  };
}

export async function verifyClassification(id, patch, currentComplaint) {
  if (API_BASE_URL) {
    return fetchJson(`/complaints/${encodeURIComponent(id)}/classification`, {
      method: 'PATCH',
      body: JSON.stringify(patch),
    });
  }

  await new Promise((resolve) => setTimeout(resolve, 180));

  const schoolRef =
    patch.objectScope === 'Sekolah Spesifik' && patch.npsn
      ? SCHOOL_REFERENCES.find((s) => s.npsn === patch.npsn) || null
      : null;

  const isSchoolSpecific = patch.objectScope === 'Sekolah Spesifik' && Boolean(schoolRef);

  const updated = {
    ...currentComplaint,
    category: patch.category,
    subcategory: patch.subcategory,
    objectScope: patch.objectScope,
    schoolName: isSchoolSpecific ? schoolRef.schoolName : null,
    npsn: isSchoolSpecific ? schoolRef.npsn : null,
    kecamatan: isSchoolSpecific ? schoolRef.kecamatan : patch.kecamatan ?? currentComplaint.kecamatan,
    kelurahan: isSchoolSpecific ? schoolRef.kelurahan : null,
    lat: isSchoolSpecific ? schoolRef.lat : null,
    lng: isSchoolSpecific ? schoolRef.lng : null,
    verificationStatus: patch.verificationStatus,
    history: [
      ...(currentComplaint.history || []),
      {
        time: new Date().toISOString(),
        actor: 'Operator Dispendik (Simulasi)',
        action:
          patch.verificationStatus === 'Terverifikasi Operator'
            ? `Klasifikasi dikonfirmasi: ${patch.category} (${patch.subcategory}) · ${
                isSchoolSpecific ? `${schoolRef.schoolName} (NPSN ${schoolRef.npsn})` : patch.objectScope
              }.`
            : `Aduan ditandai perlu tinjauan lanjutan oleh operator.`,
      },
    ],
  };

  return {
    data: updated,
    meta: { isSimulation: true, generatedAt: new Date().toISOString() },
    error: null,
  };
}

export async function updatePriority(id, payload, currentComplaint) {
  if (API_BASE_URL) {
    return fetchJson(`/complaints/${encodeURIComponent(id)}/priority`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  await new Promise((resolve) => setTimeout(resolve, 180));

  const updated = {
    ...currentComplaint,
    priority: payload.priority,
    history: [
      ...(currentComplaint.history || []),
      {
        time: new Date().toISOString(),
        actor: 'Operator Dispendik (Simulasi)',
        action: payload.note?.trim()
          ? `Prioritas ditetapkan menjadi ${payload.priority} (${payload.note.trim()}).`
          : `Prioritas ditetapkan menjadi ${payload.priority} oleh operator.`,
      },
    ],
  };

  return {
    data: updated,
    meta: { isSimulation: true, generatedAt: new Date().toISOString() },
    error: null,
  };
}

export async function updateStatus(id, payload, currentComplaint) {
  if (API_BASE_URL) {
    return fetchJson(`/complaints/${encodeURIComponent(id)}/status`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    });
  }

  await new Promise((resolve) => setTimeout(resolve, 180));

  const check = validateStatusTransition({
    currentStatus: currentComplaint.status,
    targetStatus: payload.status,
    assignedUnit: payload.assignedUnit,
    progressNote: payload.progressNote,
    returnReason: payload.returnReason,
    completionNote: payload.completionVerification?.note,
    completionVerified: payload.completionVerification?.verified,
  });

  if (!check.valid) {
    const error = new Error(check.message);
    error.code = check.code;
    throw error;
  }

  const nowIso = new Date().toISOString();
  let actionText = '';
  let nextResponseHours = currentComplaint.responseHours;
  let nextCompletion = currentComplaint.completionVerification;

  if (currentComplaint.status === 'Belum Ditindaklanjuti' && payload.status === 'Dalam Proses') {
    if (nextResponseHours == null) {
      const diffHours = Math.max(
        0.5,
        (Date.now() - new Date(currentComplaint.reportedAt).getTime()) / (1000 * 60 * 60)
      );
      nextResponseHours = Number(Math.min(72, diffHours).toFixed(1));
    }
    actionText = payload.progressNote?.trim()
      ? `Ditugaskan ke ${payload.assignedUnit} (Dalam Proses): ${payload.progressNote.trim()}`
      : `Ditugaskan ke ${payload.assignedUnit} dan masuk tahap Dalam Proses.`;
  } else if (currentComplaint.status === 'Dalam Proses' && payload.status === 'Menunggu Konfirmasi') {
    actionText = `Perkembangan penanganan dicatat (${payload.assignedUnit}): ${payload.progressNote.trim()}`;
  } else if (currentComplaint.status === 'Menunggu Konfirmasi' && payload.status === 'Dalam Proses') {
    actionText = `Dikembalikan ke Dalam Proses untuk perbaikan: ${payload.returnReason.trim()}`;
  } else if (currentComplaint.status === 'Menunggu Konfirmasi' && payload.status === 'Selesai') {
    nextCompletion = {
      verified: true,
      note: payload.completionVerification.note.trim(),
      verifiedBy: 'Operator Dispendik (Simulasi)',
      verifiedAt: nowIso,
    };
    actionText = `Verifikasi penyelesaian tercatat (Selesai): ${nextCompletion.note}`;
  }

  const updated = {
    ...currentComplaint,
    assignedUnit: payload.assignedUnit || currentComplaint.assignedUnit,
    status: payload.status,
    responseHours: nextResponseHours,
    completionVerification: nextCompletion,
    history: [
      ...(currentComplaint.history || []),
      {
        time: nowIso,
        actor: 'Operator Dispendik (Simulasi)',
        action: actionText,
      },
    ],
  };

  return {
    data: updated,
    meta: { isSimulation: true, generatedAt: nowIso },
    error: null,
  };
}

export async function getEvaluationSummary(period = '2026') {
  if (API_BASE_URL) {
    return fetchJson(`/evaluation?period=${encodeURIComponent(period)}`);
  }

  await new Promise((resolve) => setTimeout(resolve, 120));

  return {
    data: {
      period,
      monthlyTrend: MONTHLY_TREND_2026_SIMULATION,
      schoolReferences: SCHOOL_REFERENCES,
    },
    meta: {
      isSimulation: true,
      generatedAt: '2026-12-08T10:30:00+07:00',
    },
    error: null,
  };
}

export async function getLatestModelEvaluation() {
  if (API_BASE_URL) {
    return fetchJson('/evaluation/latest');
  }
  return { data: null, meta: {}, error: null };
}

export async function getModelFeedback() {
  if (API_BASE_URL) {
    return fetchJson('/evaluation/feedback');
  }
  return { data: [], meta: { pendingRetrainCount: 0 }, error: null };
}

export async function getAuditLogs(params = {}) {
  if (API_BASE_URL) {
    const qs = new URLSearchParams();
    Object.entries(params).forEach(([k, v]) => {
      if (v !== undefined && v !== null && String(v).trim() !== '') {
        qs.set(k, String(v));
      }
    });
    const query = qs.toString();
    return fetchJson(`/audit/logs${query ? `?${query}` : ''}`);
  }
  return { data: [], meta: { page: 1, limit: 25, total: 0 }, error: null };
}

export function getAuditLogsCsvUrl(params = {}) {
  if (!API_BASE_URL) return '';
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v));
    }
  });
  const query = qs.toString();
  return `${API_BASE_URL}/audit/logs/export/csv${query ? `?${query}` : ''}`;
}

export function getComplaintsExportUrl(format = 'csv', params = {}) {
  if (!API_BASE_URL) return '';
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (Array.isArray(v) && v.length > 0) {
      qs.set(k, v.join(','));
    } else if (v !== undefined && v !== null && String(v).trim() !== '') {
      qs.set(k, String(v));
    }
  });
  const query = qs.toString();
  const ext = format === 'xlsx' ? 'xlsx' : 'csv';
  return `${API_BASE_URL}/complaints/export/${ext}${query ? `?${query}` : ''}`;
}

export async function purgeCompletedComplaints(payload = {}) {
  if (!API_BASE_URL) return { data: { deletedCount: 0 }, meta: {}, error: null };
  return fetchJson('/complaints/purge', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function purgeAuditLogs(payload) {
  if (!API_BASE_URL) return { data: { deletedCount: 0 }, meta: {}, error: null };
  return fetchJson('/audit/logs/purge', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
