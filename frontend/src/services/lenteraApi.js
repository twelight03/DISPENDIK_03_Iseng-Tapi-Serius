import { MOCK_COMPLAINTS } from '../data/mockComplaints';
import {
  CATEGORY_TAXONOMY,
  MONTHLY_TREND_2026_SIMULATION,
  SCHOOL_REFERENCES,
  SURABAYA_KECAMATAN,
} from '../data/referenceData';
import { processComplaintLocal } from '../utils/lenteraEngine';
import { RESPONSIBLE_UNITS, validateStatusTransition } from '../utils/statusTransition';

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '';

export function isApiConfigured() {
  return Boolean(API_BASE_URL);
}

export function resolveEvidencePhotoUrl(photoUrl) {
  if (!photoUrl) return '';
  if (/^(https?:|data:|blob:)/i.test(photoUrl)) return photoUrl;
  if (!API_BASE_URL) return photoUrl;
  try {
    const origin = new URL(API_BASE_URL, window.location.origin).origin;
    return `${origin}${photoUrl.startsWith('/') ? photoUrl : `/${photoUrl}`}`;
  } catch {
    return photoUrl;
  }
}

export function getStoredToken() {
  try {
    return window.sessionStorage.getItem('lentera_token') || '';
  } catch {
    return '';
  }
}

export function getStoredUser() {
  try {
    const raw = window.sessionStorage.getItem('lentera_user');
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function clearAuthSession() {
  try {
    window.sessionStorage.removeItem('lentera_token');
    window.sessionStorage.removeItem('lentera_user');
  } catch {
    // Abaikan jika sessionStorage tidak tersedia
  }
}

function getActiveRoleHeader() {
  try {
    return window.sessionStorage.getItem('lentera_role') || 'operator';
  } catch {
    return 'operator';
  }
}

function buildAuthHeaders(extraHeaders = {}) {
  const token = getStoredToken();
  const headers = {
    'X-Lentera-Role': getActiveRoleHeader(),
    ...extraHeaders,
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

async function fetchJson(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...buildAuthHeaders(options.headers || {}),
    },
  });

  if (!response.ok) {
    let message = `Permintaan gagal dengan status HTTP ${response.status}`;
    try {
      const errBody = await response.json();
      message = errBody?.error?.message || errBody?.detail || message;
    } catch {
      // Abaikan jika body bukan JSON
    }
    const err = new Error(message);
    err.status = response.status;
    throw err;
  }

  return response.json();
}

export async function login(username, password) {
  if (!API_BASE_URL) {
    const normalized = String(username || '').trim().toLowerCase();
    const role = normalized === 'pimpinan' ? 'Pimpinan' : 'Operator';
    const fakeUser = {
      id: role === 'Pimpinan' ? 2 : 1,
      username: normalized || 'operator',
      fullName:
        role === 'Pimpinan'
          ? 'Pimpinan Dinas Pendidikan Surabaya'
          : 'Operator Layanan Dispendik',
      role,
    };
    try {
      window.sessionStorage.setItem('lentera_token', 'sim-token');
      window.sessionStorage.setItem('lentera_user', JSON.stringify(fakeUser));
      window.sessionStorage.setItem('lentera_role', role.toLowerCase());
    } catch {
      // Abaikan
    }
    return { data: { accessToken: 'sim-token', user: fakeUser }, meta: { isSimulation: true }, error: null };
  }

  const res = await fetchJson('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ username, password }),
  });
  const token = res?.data?.accessToken;
  const user = res?.data?.user;
  if (token && user) {
    try {
      window.sessionStorage.setItem('lentera_token', token);
      window.sessionStorage.setItem('lentera_user', JSON.stringify(user));
      window.sessionStorage.setItem('lentera_role', String(user.role || 'operator').toLowerCase());
    } catch {
      // Abaikan
    }
  }
  return res;
}

export async function fetchCurrentUser() {
  if (!API_BASE_URL) {
    return { data: getStoredUser(), meta: { isSimulation: true }, error: null };
  }
  return fetchJson('/auth/me');
}

export async function downloadExportFile(url, fallbackFilename) {
  if (!url) return;
  const response = await fetch(url, {
    headers: buildAuthHeaders(),
  });
  if (!response.ok) {
    let message = `Gagal mengunduh file (HTTP ${response.status})`;
    try {
      const errBody = await response.json();
      message = errBody?.error?.message || errBody?.detail || message;
    } catch {
      // Abaikan
    }
    throw new Error(message);
  }
  const blob = await response.blob();
  const objectUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = fallbackFilename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(objectUrl);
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

export async function revealComplaintSensitiveText(id) {
  if (API_BASE_URL && id) {
    return fetchJson(`/complaints/${encodeURIComponent(id)}/sensitive-text`);
  }
  return { data: null, meta: { isSimulation: true }, error: null };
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

export async function uploadCompletionEvidence(id, file) {
  if (API_BASE_URL) {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${API_BASE_URL}/complaints/${encodeURIComponent(id)}/evidence`, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: form,
    });
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        body?.error?.message ||
        body?.detail ||
        `Gagal mengunggah foto bukti (HTTP ${res.status}).`;
      throw new Error(msg);
    }
    return body;
  }

  // Fallback simulasi lokal: ubah ke Data URL agar pratinjau foto langsung tampil
  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Gagal membaca file foto bukti.'));
    reader.readAsDataURL(file);
  });
  return {
    data: {
      photoUrl: dataUrl,
      filename: file.name,
      sizeBytes: file.size,
      contentType: file.type,
    },
    meta: { isSimulation: true },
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
      photoUrl: payload.completionPhotoUrl || payload.completionVerification?.photoUrl || null,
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

export async function getSchools(params = {}) {
  if (API_BASE_URL) {
    const qs = new URLSearchParams();
    qs.set('limit', String(params.limit || 2000));
    if (params.q) qs.set('q', params.q);
    if (params.kecamatan) qs.set('kecamatan', params.kecamatan);
    if (params.level) qs.set('level', params.level);
    return fetchJson(`/schools?${qs.toString()}`);
  }
  return {
    data: SCHOOL_REFERENCES,
    meta: { isSimulation: true, total: SCHOOL_REFERENCES.length },
    error: null,
  };
}

export async function getMasterUnits() {
  if (API_BASE_URL) {
    return fetchJson('/master/units');
  }
  return {
    data: RESPONSIBLE_UNITS.map((name, idx) => ({ id: idx + 1, name, isActive: true })),
    meta: { isSimulation: true },
    error: null,
  };
}

export async function createMasterUnit(name) {
  if (!API_BASE_URL) {
    return { data: { id: Date.now(), name, isActive: true }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson('/master/units', {
    method: 'POST',
    body: JSON.stringify({ name }),
  });
}

export async function updateMasterUnit(unitId, name) {
  if (!API_BASE_URL) {
    return { data: { id: unitId, name, isActive: true }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson(`/master/units/${encodeURIComponent(unitId)}`, {
    method: 'PATCH',
    body: JSON.stringify({ name }),
  });
}

export async function deleteMasterUnit(unitId) {
  if (!API_BASE_URL) {
    return { data: { deleted: true, id: unitId }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson(`/master/units/${encodeURIComponent(unitId)}`, {
    method: 'DELETE',
  });
}

export async function getMasterDistricts() {
  if (API_BASE_URL) {
    return fetchJson('/master/districts');
  }
  return {
    data: SURABAYA_KECAMATAN.map((name, idx) => ({ id: idx + 1, name, hasGeojson: true, isActive: true })),
    meta: { isSimulation: true },
    error: null,
  };
}

export async function createMasterDistrict(payload) {
  const body = typeof payload === 'string' ? { name: payload } : payload;
  if (!API_BASE_URL) {
    return { data: { id: Date.now(), name: body.name, hasGeojson: false, isActive: true }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson('/master/districts', {
    method: 'POST',
    body: JSON.stringify(body),
  });
}

export async function updateMasterDistrict(districtId, payload) {
  const body = typeof payload === 'string' ? { name: payload } : payload;
  if (!API_BASE_URL) {
    return { data: { id: districtId, name: body.name, isActive: true }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson(`/master/districts/${encodeURIComponent(districtId)}`, {
    method: 'PATCH',
    body: JSON.stringify(body),
  });
}

export async function deleteMasterDistrict(districtId) {
  if (!API_BASE_URL) {
    return { data: { deleted: true, id: districtId }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson(`/master/districts/${encodeURIComponent(districtId)}`, {
    method: 'DELETE',
  });
}

export async function getMasterCategories() {
  if (API_BASE_URL) {
    return fetchJson('/master/categories');
  }
  return {
    data: Object.entries(CATEGORY_TAXONOMY).map(([name, subcategories], idx) => ({
      id: idx + 1,
      name,
      subcategories,
      isDefault: true,
    })),
    meta: { isSimulation: true },
    error: null,
  };
}

export async function createMasterCategory(payload) {
  if (!API_BASE_URL) {
    return {
      data: { id: Date.now(), name: payload.name, subcategories: payload.subcategories || ['Umum'], isDefault: false },
      meta: { isSimulation: true },
      error: null,
    };
  }
  return fetchJson('/master/categories', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export async function deleteMasterCategory(categoryId) {
  if (!API_BASE_URL) {
    return { data: { deleted: true, id: categoryId }, meta: { isSimulation: true }, error: null };
  }
  return fetchJson(`/master/categories/${encodeURIComponent(categoryId)}`, {
    method: 'DELETE',
  });
}

export async function retrainModel(forcePromote = false) {
  if (!API_BASE_URL) {
    return {
      data: {
        promoted: false,
        reason: 'Mode simulasi lokal aktif; hubungkan Backend API untuk melatih ulang model ML.',
      },
      meta: { isSimulation: true },
      error: null,
    };
  }
  return fetchJson('/evaluation/retrain', {
    method: 'POST',
    body: JSON.stringify({ forcePromote }),
  });
}
