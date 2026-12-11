import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { RoleProvider, useRole } from './context/RoleContext';
import { SURABAYA_KECAMATAN } from './data/referenceData';
import { RESPONSIBLE_UNITS } from './utils/statusTransition';
import { getComplaints, getEvaluationSummary } from './services/lenteraApi';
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

  const [responsibleUnits, setResponsibleUnits] = useState(() =>
    loadStoredList(UNITS_STORAGE_KEY, RESPONSIBLE_UNITS)
  );
  const [kecamatanList, setKecamatanList] = useState(() =>
    loadStoredList(KECAMATAN_STORAGE_KEY, SURABAYA_KECAMATAN)
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(UNITS_STORAGE_KEY, JSON.stringify(responsibleUnits));
    } catch {
      // Abaikan jika storage tidak tersedia
    }
  }, [responsibleUnits]);

  useEffect(() => {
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
      const [complaintsRes, evalRes] = await Promise.all([
        getComplaints(),
        getEvaluationSummary('2026'),
      ]);
      setComplaints(complaintsRes.data || []);
      setMonthlyTrend(evalRes.data?.monthlyTrend || []);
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
                onAddUnit={(name) => setResponsibleUnits((prev) => [...prev, name])}
                onEditUnit={(idx, name) =>
                  setResponsibleUnits((prev) => prev.map((u, i) => (i === idx ? name : u)))
                }
                onDeleteUnit={(idx) =>
                  setResponsibleUnits((prev) => prev.filter((_, i) => i !== idx))
                }
                onAddKecamatan={(name) => setKecamatanList((prev) => [...prev, name].sort())}
                onEditKecamatan={(idx, name) =>
                  setKecamatanList((prev) => prev.map((k, i) => (i === idx ? name : k)).sort())
                }
                onDeleteKecamatan={(idx) =>
                  setKecamatanList((prev) => prev.filter((_, i) => i !== idx))
                }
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
