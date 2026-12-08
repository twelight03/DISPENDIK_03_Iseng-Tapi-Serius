import { useCallback, useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { RoleProvider } from './context/RoleContext';
import { getComplaints, getEvaluationSummary } from './services/lenteraApi';
import { AppShell } from './components/layout/AppShell';
import { ComplaintDetailDialog } from './components/ComplaintDetailDialog';
import { ClassificationPage } from './pages/ClassificationPage';
import { DashboardPage } from './pages/DashboardPage';
import { IngestionPage } from './pages/IngestionPage';
import { MapPage } from './pages/MapPage';
import { ModulePlaceholderPage } from './pages/ModulePlaceholderPage';
import { PriorityPage } from './pages/PriorityPage';

function LenteraRoutes() {
  const [complaints, setComplaints] = useState([]);
  const [monthlyTrend, setMonthlyTrend] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);
  const [selectedComplaint, setSelectedComplaint] = useState(null);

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
            <ModulePlaceholderPage
              title="Monitoring Tindak Lanjut"
              description="Modul penugasan unit, transisi status terurut, Mandatory Completion Gate sebelum status Selesai, dan riwayat audit akan dibangun pada langkah berikutnya."
            />
          }
        />
        <Route
          path="/evaluasi"
          element={
            <ModulePlaceholderPage
              title="Evaluasi & Laporan"
              description="Modul 5 indikator kinerja layanan, pola masalah berulang, draf rekomendasi perbaikan, ekspor laporan, dan tab Kinerja Model NLP akan dibangun pada langkah berikutnya."
            />
          }
        />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      <ComplaintDetailDialog
        complaint={selectedComplaint}
        onClose={() => setSelectedComplaint(null)}
      />
    </AppShell>
  );
}

export default function App() {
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
    <RoleProvider>
      <BrowserRouter>
        <LenteraRoutes />
      </BrowserRouter>
    </RoleProvider>
  );
}
