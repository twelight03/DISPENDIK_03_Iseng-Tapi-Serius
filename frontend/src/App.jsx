import { useCallback, useEffect, useMemo, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { RoleProvider, useRole } from './context/RoleContext';
import { CATEGORY_TAXONOMY, SCHOOL_REFERENCES, SURABAYA_KECAMATAN } from './data/referenceData';
import { RESPONSIBLE_UNITS } from './utils/statusTransition';
import {
  createMasterCategory,
  createMasterDistrict,
  createMasterUnit,
  deleteMasterCategory,
  deleteMasterDistrict,
  deleteMasterUnit,
  getComplaints,
  getEvaluationSummary,
  getMasterCategories,
  getMasterDistricts,
  getMasterUnits,
  getSchools,
  isApiConfigured,
  updateMasterDistrict,
  updateMasterUnit,
} from './services/lenteraApi';
import { AppShell } from './components/layout/AppShell';
import { ComplaintDetailDialog } from './components/ComplaintDetailDialog';
import { AllComplaintsPage } from './pages/AllComplaintsPage';
import { AuditLogPage } from './pages/AuditLogPage';
import { ClassificationPage } from './pages/ClassificationPage';
import { DashboardPage } from './pages/DashboardPage';
import { EvaluationPage } from './pages/EvaluationPage';
import { IngestionPage } from './pages/IngestionPage';
import { MapPage } from './pages/MapPage';
import { MasterDataPage } from './pages/MasterDataPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { PriorityPage } from './pages/PriorityPage';

const OPERATOR_ONLY_ROUTES = ['/data-aduan', '/klasifikasi', '/prioritas'];
const PIMPINAN_ONLY_ROUTES = ['/data-master', '/log-aktivitas', '/semua-aduan'];

const UNITS_STORAGE_KEY = 'lentera_master_units_v1';
const KECAMATAN_STORAGE_KEY = 'lentera_master_kecamatan_v1';

function loadStoredList(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    return fallback;
  } catch {
    return fallback;
  }
}

function LenteraRoutes() {
  const { role } = useRole();
  const navigate = useNavigate();
  const location = useLocation();
  const [complaints, setComplaints] = useState([]);

  // Arahkan aman ke Dashboard jika peran berubah dan rute aktif tidak sesuai peran baru
  useEffect(() => {
    if (role === 'pimpinan' && OPERATOR_ONLY_ROUTES.includes(location.pathname)) {
      navigate('/', { replace: true });
    } else if (role === 'operator' && PIMPINAN_ONLY_ROUTES.includes(location.pathname)) {
      navigate('/', { replace: true });
    }
  }, [role, location.pathname, navigate]);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedComplaint, setSelectedComplaint] = useState(null);

  const [unitRecords, setUnitRecords] = useState(() =>
    loadStoredList(UNITS_STORAGE_KEY, RESPONSIBLE_UNITS).map((name, idx) => ({ id: idx + 1, name }))
  );
  const [districtRecords, setDistrictRecords] = useState(() =>
    loadStoredList(KECAMATAN_STORAGE_KEY, SURABAYA_KECAMATAN).map((name, idx) => ({
      id: idx + 1,
      name,
      hasGeojson: true,
    }))
  );
  const [categoryRecords, setCategoryRecords] = useState(() =>
    Object.entries(CATEGORY_TAXONOMY).map(([name, subcategories], idx) => ({
      id: idx + 1,
      name,
      subcategories,
      isDefault: true,
    }))
  );
  const [schoolsList, setSchoolsList] = useState(SCHOOL_REFERENCES);

  const responsibleUnits = useMemo(() => unitRecords.map((u) => u.name), [unitRecords]);
  const kecamatanList = useMemo(() => districtRecords.map((d) => d.name), [districtRecords]);
  const categoryTaxonomy = useMemo(() => {
    const map = {};
    categoryRecords.forEach((c) => {
      map[c.name] = Array.isArray(c.subcategories) && c.subcategories.length > 0 ? c.subcategories : ['Umum'];
    });
    return map;
  }, [categoryRecords]);

  useEffect(() => {
    if (isApiConfigured()) return;
    try {
      window.localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(responsibleUnits));
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }, [responsibleUnits]);

  useEffect(() => {
    if (isApiConfigured()) return;
    try {
      window.localStorage.setItem(KECAMATAN_STORAGE_KEY, JSON.stringify(kecamatanList));
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }, [kecamatanList]);

  const loadData = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const [complaintsRes, evalRes, unitsRes, districtsRes, catsRes, schoolsRes] = await Promise.all([
        getComplaints(),
        getEvaluationSummary('2026'),
        getMasterUnits().catch(() => null),
        getMasterDistricts().catch(() => null),
        getMasterCategories().catch(() => null),
        getSchools({ limit: 2000 }).catch(() => null),
      ]);
      setComplaints(complaintsRes.data || []);
      setMonthlyTrend(evalRes.data?.monthlyTrend || []);
      if (Array.isArray(unitsRes?.data) && unitsRes.data.length > 0) {
        setUnitRecords(unitsRes.data);
      }
      if (Array.isArray(districtsRes?.data) && districtsRes.data.length > 0) {
        setDistrictRecords(districtsRes.data);
      }
      if (Array.isArray(catsRes?.data) && catsRes.data.length > 0) {
        setCategoryRecords(catsRes.data);
      }
      if (Array.isArray(schoolsRes?.data) && schoolsRes.data.length > 0) {
        setSchoolsList(schoolsRes.data);
      }
    } catch (err) {
      setError(err?.message || 'Gagal memuat data aduan dari layanan.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleAddComplaints = useCallback((newItems) => {
    if (!Array.isArray(newItems) || newItems.length === 0) return;
    setComplaints((prev) => [...newItems, ...prev]);
  }, []);

  const handleUpdateComplaint = useCallback((updatedItem) => {
    if (!updatedItem?.id) return;
    setComplaints((prev) =>
      prev.map((item) => (item.id === updatedItem.id ? updatedItem : item))
    );
    setSelectedComplaint((prev) => (prev?.id === updatedItem.id ? updatedItem : prev));
  }, []);

  const handleAddUnit = useCallback(async (name) => {
    const res = await createMasterUnit(name);
    if (res?.data) {
      setUnitRecords((prev) => [...prev, res.data].sort((a, b) => a.name.localeCompare(b.name, 'id')));
    }
  }, []);

  const handleEditUnit = useCallback(
    async (idx, name) => {
      const target = unitRecords[idx];
      if (!target) return;
      const res = await updateMasterUnit(target.id, name);
      if (res?.data) {
        setUnitRecords((prev) => prev.map((u, i) => (i === idx ? res.data : u)));
      }
    },
    [unitRecords]
  );

  const handleDeleteUnit = useCallback(
    async (idx) => {
      const target = unitRecords[idx];
      if (!target) return;
      await deleteMasterUnit(target.id);
      setUnitRecords((prev) => prev.filter((_, i) => i !== idx));
    },
    [unitRecords]
  );

  const handleAddKecamatan = useCallback(async (name) => {
    const res = await createMasterDistrict({ name });
    if (res?.data) {
      setDistrictRecords((prev) => [...prev, res.data].sort((a, b) => a.name.localeCompare(b.name, 'id')));
    }
  }, []);

  const handleEditKecamatan = useCallback(
    async (idx, name) => {
      const target = districtRecords[idx];
      if (!target) return;
      const res = await updateMasterDistrict(target.id, { name });
      if (res?.data) {
        setDistrictRecords((prev) =>
          prev.map((k, i) => (i === idx ? res.data : k)).sort((a, b) => a.name.localeCompare(b.name, 'id'))
        );
      }
    },
    [districtRecords]
  );

  const handleDeleteKecamatan = useCallback(
    async (idx) => {
      const target = districtRecords[idx];
      if (!target) return;
      await deleteMasterDistrict(target.id);
      setDistrictRecords((prev) => prev.filter((_, i) => i !== idx));
    },
    [districtRecords]
  );

  const handleAddCategory = useCallback(async (payload) => {
    const res = await createMasterCategory(payload);
    if (res?.data) {
      setCategoryRecords((prev) => [...prev, res.data]);
    }
  }, []);

  const handleDeleteCategory = useCallback(async (catId) => {
    await deleteMasterCategory(catId);
    setCategoryRecords((prev) => prev.filter((c) => c.id !== catId));
  }, []);

  return (
    <AppShell complaints={complaints} onSelectComplaint={setSelectedComplaint}>
      <Routes>
        <Route
          path="/"
          element={
            <DashboardPage
              complaints={complaints}
              monthlyTrend={monthlyTrend}
              isLoading={isLoading}
              error={error}
              onRetry={loadData}
              onSelectComplaint={setSelectedComplaint}
            />
          }
        />
        <Route
          path="/data-aduan"
          element={
            <IngestionPage
              complaints={complaints}
              onAddComplaints={handleAddComplaints}
              onSelectComplaint={setSelectedComplaint}
            />
          }
        />
        <Route
          path="/klasifikasi"
          element={
            <ClassificationPage
              complaints={complaints}
              schoolsList={schoolsList}
              categoryTaxonomy={categoryTaxonomy}
              onUpdateComplaint={handleUpdateComplaint}
            />
          }
        />
        <Route
          path="/pemetaan"
          element={
            <MapPage
              complaints={complaints}
              kecamatanList={kecamatanList}
              schoolsList={schoolsList}
              isLoading={isLoading}
              error={error}
              onRetry={loadData}
              onSelectComplaint={setSelectedComplaint}
            />
          }
        />
        <Route
          path="/prioritas"
          element={
            <PriorityPage
              complaints={complaints}
              onUpdateComplaint={handleUpdateComplaint}
            />
          }
        />
        <Route
          path="/monitoring"
          element={
            <MonitoringPage
              complaints={complaints}
              responsibleUnits={responsibleUnits}
              onUpdateComplaint={handleUpdateComplaint}
              onOpenDetail={setSelectedComplaint}
            />
          }
        />
        <Route
          path="/evaluasi"
          element={
            <EvaluationPage
              complaints={complaints}
              onSelectComplaint={setSelectedComplaint}
            />
          }
        />
        <Route
          path="/data-master"
          element={
            role === 'pimpinan' ? (
              <MasterDataPage
                responsibleUnits={responsibleUnits}
                kecamatanList={kecamatanList}
                categoryRecords={categoryRecords}
                onAddUnit={handleAddUnit}
                onEditUnit={handleEditUnit}
                onDeleteUnit={handleDeleteUnit}
                onAddKecamatan={handleAddKecamatan}
                onEditKecamatan={handleEditKecamatan}
                onDeleteKecamatan={handleDeleteKecamatan}
                onAddCategory={handleAddCategory}
                onDeleteCategory={handleDeleteCategory}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/semua-aduan"
          element={
            role === 'pimpinan' ? (
              <AllComplaintsPage
                complaints={complaints}
                categoryTaxonomy={categoryTaxonomy}
                onOpenDetail={setSelectedComplaint}
                onRefreshComplaints={loadData}
              />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route
          path="/log-aktivitas"
          element={
            role === 'pimpinan' ? (
              <AuditLogPage complaints={complaints} onSelectComplaint={setSelectedComplaint} />
            ) : (
              <Navigate to="/" replace />
            )
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ComplaintDetailDialog
        complaint={selectedComplaint}
        allComplaints={complaints}
        onSelectComplaint={setSelectedComplaint}
        onClose={() => setSelectedComplaint(null)}
        onGoToMonitoring={
          location.pathname !== '/monitoring'
            ? (id) => navigate(`/monitoring?id=${encodeURIComponent(id)}`)
            : undefined
        }
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <RoleProvider>
      <BrowserRouter>
        <LenteraRoutes />
      </BrowserRouter>
    </RoleProvider>
  );
}
