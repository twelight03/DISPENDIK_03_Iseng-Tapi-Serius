import { useEffect, useMemo, useRef, useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  BarChart3,
  ClipboardCheck,
  Database,
  FileInput,
  FileText,
  History,
  LayoutDashboard,
  ListChecks,
  LogIn,
  LogOut,
  MapPin,
  Menu,
  Search,
  ShieldCheck,
  Tags,
  X,
} from 'lucide-react';
import { useRole } from '../../context/RoleContext';
import { isApiConfigured } from '../../services/lenteraApi';
import { PriorityBadge, SimulationBadge } from '../badges/StatusBadges';

const OPERATOR_NAV_GROUPS = [
  {
    label: 'Pemantauan',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, ready: true },
      { to: '/pemetaan', label: 'Pemetaan Aduan', icon: MapPin, ready: true },
    ],
  },
  {
    label: 'Pengelolaan Aduan',
    items: [
      { to: '/data-aduan', label: 'Data Aduan', icon: FileInput, ready: true },
      {
        to: '/klasifikasi',
        label: 'Klasifikasi Aduan',
        icon: Tags,
        ready: true,
        showUnverifiedBadge: true,
      },
    ],
  },
  {
    label: 'Tindak Lanjut & Evaluasi',
    items: [
      { to: '/prioritas', label: 'Prioritas Penanganan', icon: ListChecks, ready: true },
      { to: '/monitoring', label: 'Monitoring Tindak Lanjut', icon: ClipboardCheck, ready: true },
      { to: '/evaluasi', label: 'Evaluasi & Laporan', icon: BarChart3, ready: true },
    ],
  },
];

const PIMPINAN_NAV_GROUPS = [
  {
    label: 'Pemantauan Eksekutif',
    items: [
      { to: '/', label: 'Dashboard', icon: LayoutDashboard, ready: true },
      { to: '/pemetaan', label: 'Pemetaan Aduan', icon: MapPin, ready: true },
      { to: '/semua-aduan', label: 'Daftar Aduan', icon: FileText, ready: true },
    ],
  },
  {
    label: 'Kebijakan & Tata Kelola',
    items: [
      { to: '/monitoring', label: 'Monitoring Tindak Lanjut', icon: ClipboardCheck, ready: true },
      { to: '/evaluasi', label: 'Evaluasi & Laporan', icon: BarChart3, ready: true },
      { to: '/data-master', label: 'Data Master', icon: Database, ready: true },
      { to: '/log-aktivitas', label: 'Log Aktivitas', icon: History, ready: true },
    ],
  },
];

function LenteraMark() {
  return (
    <svg
      width="28"
      height="28"
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      <rect width="28" height="28" rx="6" fill="#FFFFFF" />
      <path d="M9 7.5H12V17.5H19V20.5H9V7.5Z" fill="#163A5F" />
      <rect x="15.5" y="7.5" width="3.5" height="6.5" rx="1" fill="#3B82F6" />
    </svg>
  );
}

function SidebarContent({
  role,
  unverifiedCount,
  collapsed = false,
  onToggleCollapse,
  onNavigate,
}) {
  const navGroups = role === 'pimpinan' ? PIMPINAN_NAV_GROUPS : OPERATOR_NAV_GROUPS;
  const brandInner = (
    <>
      <LenteraMark />
      {!collapsed && (
        <div className="min-w-0 text-left">
          <div className="text-[14px] font-bold tracking-tight text-white leading-tight">
            LENTERA
          </div>
          <div className="truncate text-[11px] font-medium text-[#CBD5E1]">
            {role === 'pimpinan' ? 'Mode Pimpinan' : 'Mode Operator'} · Surabaya
          </div>
        </div>
      )}
    </>
  );

  return (
    <div className="flex h-full flex-col bg-[#163A5F] text-white">
      {onToggleCollapse ? (
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={collapsed ? 'Bentangkan sidebar navigasi' : 'Ciutkan sidebar navigasi'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Bentangkan sidebar' : 'Ciutkan sidebar'}
          className={`flex h-[56px] w-full items-center border-b border-white/15 transition-colors duration-150 hover:bg-white/5 ${
            collapsed ? 'justify-center px-2' : 'gap-2.5 px-4'
          }`}
        >
          {brandInner}
        </button>
      ) : (
        <div className="flex h-[56px] items-center gap-2.5 border-b border-white/15 px-4">
          {brandInner}
        </div>
      )}

      <nav
        aria-label="Navigasi utama"
        className={`flex-1 overflow-y-auto py-4 ${collapsed ? 'space-y-3 px-2' : 'space-y-5 px-3'}`}
      >
        {navGroups.map((group, groupIdx) => (
          <div key={group.label}>
            {collapsed ? (
              groupIdx > 0 && <hr className="mx-2 mb-3 border-white/15" />
            ) : (
              <div className="px-2.5 pb-1.5 text-[11px] font-semibold text-[#94A3B8]">
                {group.label}
              </div>
            )}
            <ul className="space-y-1">
              {group.items.map((item) => {
                const Icon = item.icon;
                return (
                  <li key={item.to}>
                    <NavLink
                      to={item.to}
                      end={item.to === '/'}
                      onClick={onNavigate}
                      title={
                        collapsed
                          ? item.ready
                            ? item.label
                            : `${item.label} (Segera)`
                          : !item.ready
                            ? 'Akan dibangun pada tahap berikutnya'
                            : undefined
                      }
                      aria-label={collapsed ? item.label : undefined}
                      className={({ isActive }) =>
                        [
                          'group relative flex min-h-[44px] lg:min-h-[38px] items-center rounded-[6px] py-2 text-[13px] transition-colors duration-150',
                          collapsed ? 'justify-center px-0' : 'justify-between gap-2 px-3',
                          isActive
                            ? 'bg-white/14 font-semibold text-white before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-r before:bg-[#F59E0B]'
                            : item.ready
                              ? 'font-medium text-[#E2E8F0] hover:bg-white/8 hover:text-white'
                              : 'font-medium text-[#CBD5E1]/75 hover:bg-white/8 hover:text-white',
                        ].join(' ')
                      }
                    >
                      <span
                        className={`flex items-center ${collapsed ? 'justify-center' : 'min-w-0 gap-2.5'}`}
                      >
                        <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>

                      {collapsed ? (
                        item.showUnverifiedBadge && unverifiedCount > 0 ? (
                          <span
                            className="font-mono-code absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-[3px] bg-[#F59E0B] px-1 text-[10px] font-semibold text-[#111827]"
                            aria-hidden="true"
                          >
                            {unverifiedCount}
                          </span>
                        ) : null
                      ) : item.showUnverifiedBadge && unverifiedCount > 0 ? (
                        <span
                          className="font-mono-code shrink-0 rounded-[4px] bg-[#F59E0B] px-1.5 py-0.5 text-[11px] font-semibold text-[#111827]"
                          title={`${unverifiedCount} aduan menunggu verifikasi`}
                        >
                          {unverifiedCount}
                        </span>
                      ) : null}
                    </NavLink>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>

      <footer
        className={`border-t border-white/15 py-3 text-[11px] font-medium text-[#CBD5E1] ${
          collapsed ? 'px-2 text-center' : 'px-4'
        }`}
      >
        {collapsed ? (
          <div className="font-mono-code text-[10px] text-white" title="DISPENDIK-03 · Data Simulasi">
            D-03
          </div>
        ) : (
          <>
            <div className="font-mono-code text-white">DISPENDIK-03 · Data Simulasi</div>
            <div className="mt-0.5">Surabaya Innovathon 2026</div>
          </>
        )}
      </footer>
    </div>
  );
}

export function AppShell({ complaints = [], onSelectComplaint, children }) {
  const { role, setRole, user, isAuthenticated, loginUser, logoutUser } = useRole();
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [loginOpen, setLoginOpen] = useState(false);
  const [loginUsername, setLoginUsername] = useState('operator');
  const [loginPassword, setLoginPassword] = useState('operator123');
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => {
    try {
      return window.localStorage.getItem('lentera_sidebar_collapsed') === 'true';
    } catch {
      return false;
    }
  });
  const drawerRef = useRef(null);
  const searchBoxRef = useRef(null);

  const toggleDesktopSidebar = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('lentera_sidebar_collapsed', String(next));
      } catch {
        // Abaikan jika storage tidak tersedia
      }
      return next;
    });
  };

  const unverifiedCount = useMemo(
    () =>
      complaints.filter(
        (item) => item.verificationStatus === 'Perlu Tinjauan' && item.status !== 'Selesai'
      ).length,
    [complaints]
  );

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return complaints
      .filter(
        (item) =>
          item.id.toLowerCase().includes(q) ||
          (item.schoolName || '').toLowerCase().includes(q) ||
          (item.npsn || '').includes(q) ||
          item.category.toLowerCase().includes(q) ||
          item.rawText.toLowerCase().includes(q)
      )
      .slice(0, 6);
  }, [complaints, searchQuery]);

  useEffect(() => {
    const dialog = drawerRef.current;
    if (!dialog) return;
    if (drawerOpen) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  }, [drawerOpen]);

  useEffect(() => {
    const handleOutsideClick = (event) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  return (
    <div className="flex min-h-dvh bg-[#F4F6F9] text-[#111827]">
      {/* Desktop persistent collapsible Municipal Blue rail */}
      <aside
        className={`hidden lg:sticky lg:top-0 lg:flex lg:h-dvh lg:shrink-0 lg:flex-col transition-[width] duration-150 ${
          sidebarCollapsed ? 'lg:w-[72px]' : 'lg:w-[248px]'
        }`}
      >
        <SidebarContent
          role={role}
          unverifiedCount={unverifiedCount}
          collapsed={sidebarCollapsed}
          onToggleCollapse={toggleDesktopSidebar}
        />
      </aside>

      {/* Mobile native modal drawer */}
      <dialog
        ref={drawerRef}
        id="mobile-nav-drawer"
        closedby="any"
        aria-label="Menu navigasi LENTERA"
        onClose={() => setDrawerOpen(false)}
        className="lentera-drawer lg:hidden"
      >
        <div className="relative flex h-full flex-col">
          <button
            type="button"
            autoFocus
            onClick={() => setDrawerOpen(false)}
            aria-label="Tutup menu navigasi"
            className="absolute top-2 right-2 z-10 inline-flex h-10 w-10 items-center justify-center rounded-[6px] border border-white/25 bg-[#0F2A47] text-white hover:bg-white/15"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
          <SidebarContent
            role={role}
            unverifiedCount={unverifiedCount}
            onNavigate={() => setDrawerOpen(false)}
          />
        </div>
      </dialog>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Sticky Top Utility Bar (clean mobile spacing, zero overlap) */}
        <header className="sticky top-0 z-20 flex min-h-[56px] items-center justify-between gap-2.5 border-b border-[#D9E0E8] bg-white px-4 py-2 sm:px-6">
          <div className="flex min-w-0 flex-1 items-center gap-2">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Buka menu navigasi"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-[6px] border border-[#758394] bg-white text-[#111827] hover:bg-[#F4F6F9] lg:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>

            <div ref={searchBoxRef} className="relative min-w-0 flex-1 sm:max-w-[420px]">
              <label htmlFor="global-complaint-search" className="sr-only">
                Cari ID aduan, sekolah, NPSN, atau topik
              </label>
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-[#596370]"
                aria-hidden="true"
              />
              <input
                id="global-complaint-search"
                type="search"
                value={searchQuery}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSearchOpen(false);
                  }
                }}
                placeholder="Cari ID, sekolah, NPSN..."
                className="min-h-[38px] w-full rounded-[6px] border border-[#758394] bg-white pr-3 pl-9 text-[13px] text-[#111827] placeholder:text-[#596370]"
              />

              {searchOpen && searchQuery.trim().length > 0 && (
                <div
                  role="listbox"
                  aria-label="Hasil pencarian aduan"
                  className="absolute right-0 left-0 z-30 mt-1.5 overflow-hidden rounded-[8px] border border-[#D9E0E8] bg-white shadow-lg"
                >
                  {searchResults.length === 0 ? (
                    <div className="px-3.5 py-3 text-[12px] text-[#4B5563]">
                      Tidak ada aduan cocok dengan &ldquo;{searchQuery.trim()}&rdquo;.
                    </div>
                  ) : (
                    <ul className="divide-y divide-[#E5EAF0]">
                      {searchResults.map((item) => (
                        <li key={item.id}>
                          <button
                            type="button"
                            onClick={() => {
                              setSearchOpen(false);
                              onSelectComplaint(item);
                            }}
                            className="flex w-full items-start justify-between gap-3 px-3.5 py-2.5 text-left hover:bg-[#F8FAFC]"
                          >
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-mono-code text-[12px] font-semibold text-[#163A5F]">
                                  {item.id}
                                </span>
                                <span className="truncate text-[12px] font-medium text-[#111827]">
                                  {item.schoolName || item.objectScope}
                                </span>
                              </div>
                              <p className="mt-0.5 truncate text-[12px] text-[#4B5563]">
                                {item.category} · {item.rawText}
                              </p>
                            </div>
                            <PriorityBadge priority={item.priority} />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2.5">
            <div className="hidden md:block">
              <SimulationBadge label={isApiConfigured() ? 'TERHUBUNG API' : 'DATA SIMULASI'} />
            </div>

            {isAuthenticated ? (
              <div className="flex items-center gap-2">
                <span className="hidden sm:inline-flex items-center gap-1.5 rounded-[6px] border border-[#C7D8EA] bg-[#EBF1F7] px-2.5 py-1.5 text-[12px] font-medium text-[#163A5F]">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{user?.fullName || user?.username}</span>
                </span>
                <button
                  type="button"
                  onClick={logoutUser}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] border border-[#758394] bg-white px-2.5 py-1.5 text-[12px] font-medium text-[#111827] hover:bg-[#F4F6F9]"
                >
                  <LogOut className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Keluar</span>
                </button>
              </div>
            ) : (
              <>
                <div
                  role="group"
                  aria-label="Pilih peran tampilan"
                  className="inline-flex rounded-[6px] border border-[#758394] bg-[#F4F6F9] p-0.5"
                >
                  <button
                    type="button"
                    aria-pressed={role === 'operator'}
                    onClick={() => setRole('operator')}
                    className={`min-h-[34px] rounded-[4px] px-2.5 sm:px-3 text-[12px] font-medium transition-colors duration-150 ${
                      role === 'operator'
                        ? 'bg-[#163A5F] text-white'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    Operator
                  </button>
                  <button
                    type="button"
                    aria-pressed={role === 'pimpinan'}
                    onClick={() => setRole('pimpinan')}
                    className={`min-h-[34px] rounded-[4px] px-2.5 sm:px-3 text-[12px] font-medium transition-colors duration-150 ${
                      role === 'pimpinan'
                        ? 'bg-[#163A5F] text-white'
                        : 'text-[#4B5563] hover:text-[#111827]'
                    }`}
                  >
                    Pimpinan
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setLoginError('');
                    setLoginOpen(true);
                  }}
                  title="Masuk dengan akun JWT resmi"
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-[6px] bg-[#163A5F] px-2.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0F2A47]"
                >
                  <LogIn className="h-3.5 w-3.5" aria-hidden="true" />
                  <span className="hidden sm:inline">Masuk Akun</span>
                </button>
              </>
            )}
          </div>
        </header>

        <main className="w-full flex-1 px-4 py-4 sm:px-5 lg:px-6 lg:py-5">
          {children}
        </main>

        {loginOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="login-dialog-title"
            className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
          >
            <div className="w-full max-w-md rounded-[10px] border border-[#D9E0E8] bg-white p-5 shadow-xl">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h2 id="login-dialog-title" className="font-display text-[17px] font-bold text-[#111827]">
                    Masuk Akun LENTERA (JWT)
                  </h2>
                  <p className="mt-0.5 text-[12px] text-[#4B5563]">
                    Autentikasi resmi ke Backend FastAPI menggunakan token JWT.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setLoginOpen(false)}
                  aria-label="Tutup dialog masuk"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] text-[#4B5563] hover:bg-[#F4F6F9]"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>

              <form
                className="mt-4 space-y-3"
                onSubmit={async (e) => {
                  e.preventDefault();
                  setLoginLoading(true);
                  setLoginError('');
                  try {
                    await loginUser(loginUsername, loginPassword);
                    setLoginOpen(false);
                  } catch (err) {
                    setLoginError(err?.message || 'Gagal login ke server.');
                  } finally {
                    setLoginLoading(false);
                  }
                }}
              >
                <div>
                  <label htmlFor="lentera-username" className="block text-[12px] font-semibold text-[#111827]">
                    Username
                  </label>
                  <input
                    id="lentera-username"
                    type="text"
                    required
                    value={loginUsername}
                    onChange={(e) => setLoginUsername(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-[6px] border border-[#758394] px-3 text-[13px]"
                  />
                </div>
                <div>
                  <label htmlFor="lentera-password" className="block text-[12px] font-semibold text-[#111827]">
                    Password
                  </label>
                  <input
                    id="lentera-password"
                    type="password"
                    required
                    value={loginPassword}
                    onChange={(e) => setLoginPassword(e.target.value)}
                    className="mt-1 min-h-[38px] w-full rounded-[6px] border border-[#758394] px-3 text-[13px]"
                  />
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] text-[#4B5563]">
                  <button
                    type="button"
                    onClick={() => {
                      setLoginUsername('operator');
                      setLoginPassword('operator123');
                    }}
                    className="rounded-[4px] border border-[#D9E0E8] bg-[#F8FAFC] px-2 py-1 hover:bg-[#EBF1F7]"
                  >
                    Isi akun Operator
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setLoginUsername('pimpinan');
                      setLoginPassword('pimpinan123');
                    }}
                    className="rounded-[4px] border border-[#D9E0E8] bg-[#F8FAFC] px-2 py-1 hover:bg-[#EBF1F7]"
                  >
                    Isi akun Pimpinan
                  </button>
                </div>

                {loginError && (
                  <p role="alert" className="rounded-[6px] border border-[#FECDCA] bg-[#FEF3F2] px-3 py-2 text-[12px] text-[#B42318]">
                    {loginError}
                  </p>
                )}

                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setLoginOpen(false)}
                    className="min-h-[38px] rounded-[6px] border border-[#758394] bg-white px-3.5 text-[12px] font-medium text-[#111827]"
                  >
                    Batal
                  </button>
                  <button
                    type="submit"
                    disabled={loginLoading}
                    className="min-h-[38px] rounded-[6px] bg-[#163A5F] px-4 text-[12px] font-semibold text-white hover:bg-[#0F2A47] disabled:opacity-60"
                  >
                    {loginLoading ? 'Memproses...' : 'Masuk'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
