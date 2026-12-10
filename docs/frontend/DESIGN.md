# LENTERA: Design System and Frontend Architecture

Visual direction, UI/UX specifications, progressive-disclosure NLP/ML rules, and backend-ready API contract for the LENTERA web application.

## 1. Product Identity and Design Read

- **Product Name**: LENTERA (Layanan Terpadu Pengelolaan dan Analisis Aduan Pendidikan)
- **Domain and Context**: Dinas Pendidikan Kota Surabaya, Surabaya Innovathon 2026 (DISPENDIK-03)
- **Primary Users**:
  - **Operator Pengelola Aduan Dispendik**: handles daily complaint intake, classification verification, priority setting, and follow-up tracking.
  - **Pimpinan / Pengambil Keputusan**: reviews citywide complaint patterns, spatial distribution, response performance, and policy recommendations.
- **Visual Language**: Editorial Municipal Blue (calm, high-contrast, archival public-service workspace built for reading Indonesian citizen reports and operational tables without visual fatigue).
- **Dial**: `ENERGY 1 / RHYTHM 2 / MOTION 1`
  - **ENERGY 1**: Quiet, authoritative institutional interface with zero marketing noise.
  - **RHYTHM 2**: Consistent persistent app shell paired with distinct workspace layouts tailored to each screen's primary decision.
  - **MOTION 1**: Fast state transitions (hover, focus, tab switch, collapsible `<details>` disclosure) up to 150ms only, respecting `prefers-reduced-motion: reduce`, with zero decorative page-load animations.
- **Identity Motif**: Crisp 1px archival hairline rules (`#D9E0E8`), a deep municipal blue (`#163A5F`) active structural indicator bar, and tabular `IBM Plex Mono` identifiers strictly reserved for official codes (`ID Aduan`, `NPSN`, coordinates, TF-IDF weights, and model evaluation scores).
- **Design Read**: Reading this as an internal municipal operations console for Dinas Pendidikan Kota Surabaya staff and leadership, in an Editorial Municipal Blue civic-ledger style, dial `ENERGY 1 / RHYTHM 2 / MOTION 1`.

---

## 2. Color Palette and CSS Tokens

All pairings below are verified against WCAG 2.x AA contrast thresholds (`>= 4.5:1` for normal text, `>= 3.0:1` for large text and non-text UI boundaries).

### Ready-to-Use `:root` Tokens

```css
:root {
  /* Fonts */
  --font-sans: "Public Sans", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
  --font-mono: "IBM Plex Mono", ui-monospace, SFMono-Regular, monospace;

  /* Core Surfaces */
  --bg-canvas: #FAFBFC;
  --bg-rail: #F1F4F8;
  --bg-surface: #FFFFFF;
  --bg-subtle: #F4F6F9;

  /* Structural and Control Borders */
  --border-subtle: #D9E0E8;
  --border-control: #758394;

  /* Ink Hierarchy */
  --ink-primary: #111827;
  --ink-secondary: #4B5563;
  --ink-muted: #596370;

  /* Deliberate Civic Accent (Editorial Municipal Blue) */
  --accent-primary: #163A5F;
  --accent-hover: #0F2A47;
  --accent-soft: #EBF1F7;

  /* Functional Status Tokens (pair with text and 6px dot, never color alone) */
  --status-urgent-ink: #B42318;
  --status-urgent-bg: #FEF3F2;
  --status-urgent-border: #FECDCA;

  --status-warn-ink: #92400E;
  --status-warn-bg: #FEF9EC;
  --status-warn-border: #FDE68A;

  --status-ok-ink: #0E6245;
  --status-ok-bg: #ECFDF5;
  --status-ok-border: #A7F3D0;

  --status-info-ink: #1D4ED8;
  --status-info-bg: #EFF6FF;
  --status-info-border: #BFDBFE;
}
```

### Verified Contrast Matrix

| Pairing | Foreground | Background | Verified Ratio | Standard |
|---|---|---|---|---|
| Primary text on surface | `#111827` | `#FFFFFF` | `17.74:1` | WCAG AAA / AA Pass |
| Primary text on canvas | `#111827` | `#FAFBFC` | `17.12:1` | WCAG AAA / AA Pass |
| Secondary text on surface | `#4B5563` | `#FFFFFF` | `7.56:1` | WCAG AAA / AA Pass |
| Secondary text on rail | `#4B5563` | `#F1F4F8` | `6.85:1` | WCAG AA Pass |
| Muted text on surface | `#596370` | `#FFFFFF` | `6.10:1` | WCAG AA Pass |
| Muted text on canvas | `#596370` | `#FAFBFC` | `5.89:1` | WCAG AA Pass |
| White text on Municipal Blue | `#FFFFFF` | `#163A5F` | `11.64:1` | WCAG AAA / AA Pass |
| Municipal Blue on active tint | `#163A5F` | `#EBF1F7` | `10.23:1` | WCAG AAA / AA Pass |
| Urgent tag ink on urgent bg | `#B42318` | `#FEF3F2` | `6.05:1` | WCAG AA Pass |
| Warning tag ink on warning bg | `#92400E` | `#FEF9EC` | `6.74:1` | WCAG AA Pass |
| Success tag ink on success bg | `#0E6245` | `#ECFDF5` | `6.99:1` | WCAG AA Pass |
| Process tag ink on process bg | `#1D4ED8` | `#EFF6FF` | `6.16:1` | WCAG AA Pass |
| Input border on surface | `#758394` | `#FFFFFF` | `3.87:1` | WCAG 1.4.11 Non-Text Pass |
| Input border on canvas | `#758394` | `#FAFBFC` | `3.73:1` | WCAG 1.4.11 Non-Text Pass |

### Theme Scope

- **Fixed Light Mode**: Editorial Municipal Blue uses a fixed light theme. Municipal office operators work under bright daytime indoor lighting reading long Indonesian citizen complaints and dense data tables, making high-contrast dark ink on clean light surfaces the most legible operational choice.

---

## 3. Typography, Spacing, Radius, and Accessibility Rules

### Typography Scale

- **Primary UI and Headings (`Public Sans`, weights 400, 500, 600, 700)**:
  - Page title (`h1`): `20px` (`1.25rem`), weight `600`, tight tracking (`-0.015em`), `#111827`.
  - Section heading (`h2`): `14px` (`0.875rem`), weight `600`, `#111827`.
  - Body and table primary: `13px` (`0.8125rem`), weight `400` or `500`, `#111827`.
  - Secondary metadata and table subtext: `12px` (`0.75rem`), weight `400`, `#4B5563` or `#596370`.
  - KPI figure: `24px` to `26px`, weight `600`, `tabular-nums`, `#111827`.
- **Technical Identifiers Only (`IBM Plex Mono`, weights 400, 500, 600)**:
  - Strictly limited to report IDs (`AD-2026-0912`), `NPSN` (`20532559`), geographic coordinates (`-7.2345, 112.7327`), `TF-IDF` weights (`0.42`), and model metrics (`Macro F1: 0.87`).
- **Editorial Copy Rules**:
  - Use **sentence case** everywhere. Never use tracked ALL-CAPS eyebrow labels above headings.
  - Never use em dashes in UI copy or documentation prose.
  - Limit prose line lengths (complaint descriptions, recommendations, empty-state guidance) to `65ch` to `72ch`.
  - Use active, concrete Indonesian verbs on controls (`Simpan dan klasifikasikan`, `Konfirmasi hasil`, `Simpan pembaruan`, `Unduh laporan PDF`).
  - Never append decorative arrows to every button.

### Radius, Borders, and Elevation

- **Radius Hierarchy**:
  - Primary containers, panels, and unified KPI strip: `8px`.
  - Buttons, inputs, select dropdowns, and segmented controls: `6px`.
  - Compact status tags: `4px` (with a `6px` status dot and clear text label; never pill-shaped capsules on every element).
- **Elevation**:
  - Panels sit flat on `#FAFBFC` using `1px solid #D9E0E8` structural borders.
  - Shadows are reserved strictly for true floating overlays (`<dialog>` detail modal, search autocomplete popover, map school popover).

### Accessibility and Resilience Floor

- **Keyboard Navigation**: Logical `Tab` and `Shift+Tab` order, `Enter` and `Space` activation on buttons, `Escape` to close modals and mobile drawers with focus restoration to the trigger.
- **Focus Ring**: Visible `2px solid #163A5F` with `2px` offset (`:focus-visible`) on every interactive control; never `outline: none` without replacement.
- **Tap Targets**: Minimum `44px` effective tap target height on touch/mobile breakpoints for nav items, buttons, and filter chips.
- **Native Semantics**: Use `<button>` for actions, `<a href>` for links, `<details>`/`<summary>` for collapsible NLP trace panels, `<dialog>` for detail inspection modals, visible `<label>` on every input, `cursor: pointer` on enabled interactive elements, and `cursor: not-allowed` on disabled controls.
- **Required Data States**: Every data-driven screen must support explicit **Loading** (skeleton/status text), **Empty** (explains why empty and offers the next action), and **Error** (states what failed and how to retry) states.

---

## 4. NLP and ML Visibility Policy (Progressive Disclosure)

LENTERA serves both daily Dispendik operators and competition/audit reviewers. To keep daily operational screens fast to scan while preserving full algorithmic transparency:

1. **Default Operational Surfaces (Dashboard, Data Aduan, Peta Sebaran, Prioritas, Monitoring)**:
   - Display **actionable outputs only**: Kategori Utama, Subkategori, Sekolah + NPSN (or Cakupan Objek), Tingkat Keyakinan tier (`Tinggi 80-100%`, `Sedang 60-79%`, `Rendah 0-59%`), and verification status.
   - Lead with the **confidence tier** rather than raw percentages alone so operators know immediately which items require verification (`Sedang` and `Rendah`).
   - Keep raw text-preprocessing steps and vector math out of daily tables and forms.
2. **Collapsible Technical Disclosure (`Lihat detail pemrosesan NLP`)**:
   - Available inside **Klasifikasi Aduan** and **Complaint Detail Dialog** using a native `<details>` disclosure block, **collapsed by default**.
   - Expanding reveals 4 auditable layers:
     1. **Preprocessing 6 Tahap**: Case folding, Cleaning, Normalisasi kata, Tokenisasi, Stopword removal (preserving negation words such as `tidak`, `belum`, `bukan`), and Stemming.
     2. **Pembobotan TF-IDF**: Top dominant tokens and weights in `IBM Plex Mono`.
     3. **Skor Linear SVM Terkalibrasi**: Calibrated probability breakdown across candidate categories, explicitly noting `CalibratedClassifierCV (Platt scaling / sigmoid)` on top of `LinearSVC` so probability scores are genuinely calibrated rather than raw decision margins.
     4. **NER dan String Similarity NPSN**: Extracted school/location entities and similarity score against Kemendikdasmen reference data.
3. **Model Evaluation Tab (`Evaluasi & Laporan`)**:
   - Placed in a secondary tab (`Kinerja Model NLP`) separate from the primary operational policy view (`Kinerja Layanan & Rekomendasi`), reporting `Accuracy`, `Precision`, `Recall`, `Macro F1-Score`, `Confusion Matrix` findings, and operator sample audit progress.

---

## 5. App Shell and Responsive Navigation

- **Left Navigation Rail (`248px` on desktop `lg+`, slide-over drawer on mobile/tablet)**:
  - Light `#F1F4F8` surface with `1px solid #D9E0E8` right divider.
  - Brand lockup at top: minimal geometric LENTERA mark in `#163A5F` + `LENTERA` + `Dispendik Surabaya`.
  - Grouped into 3 quiet sections using React Router `<NavLink>` (renders semantic `<a href>` with `aria-current="page"`; `<button>` is reserved strictly for actions):
    - **Pemantauan**: `Dashboard` (`/`), `Pemetaan Aduan` (`/pemetaan`)
    - **Pengelolaan Aduan**: `Data Aduan` (`/data-aduan`), `Klasifikasi Aduan` (`/klasifikasi`, displays live numeric badge for items awaiting operator verification)
    - **Tindak Lanjut & Kebijakan**: `Prioritas Penanganan` (`/prioritas`), `Monitoring Tindak Lanjut` (`/monitoring`), `Evaluasi & Laporan` (`/evaluasi`)
  - Active item uses `#FFFFFF` background, `1px solid #D9E0E8` border, `3px` `#163A5F` left indicator, and `SemiBold` `#163A5F` text (survives keyboard focus and mobile drawer).
  - Rail footer clearly marks: `DISPENDIK-03 · Data Simulasi`.
- **Sticky Top Utility Bar (`56px` height, `#FFFFFF`, bottom `1px solid #D9E0E8`)**:
  - Left: mobile menu trigger (`aria-expanded`, `Escape` closes) + global search (`Cari ID aduan, sekolah, NPSN, atau topik`) with keyboard-accessible result list.
  - Right: honest `Data simulasi` indicator tag + segmented Role Switcher (`Operator` | `Pimpinan`) that adapts available action buttons and executive copy.
- **Main Workspace**:
  - Background `#FAFBFC`, fluid max-width `1360px`, responsive padding (`16px` mobile, `24px` tablet, `32px` desktop) fitting `1280px` to `1440px+` laptop viewports cleanly without horizontal scroll.

---

## 6. Seven-Page Screen Specifications

Each view is structured around its single primary user decision (varying layout rhythm across screens instead of repeating the same grid).

### Screen 1: Dashboard (`DashboardView.jsx`)
- **Primary Decision**: Spot urgent unhandled complaints (such as bullying, illegal levies, and high-priority school issues) first, then review spatial hotspots and monthly trends.
- **Layout**:
  - Header with role-aware title and contextual actions (`Input aduan` for Operator, `Buka peta penuh` for both).
  - **Unified 4-column KPI Strip** (1 bordered container divided by `1px` vertical hairlines, not 4 separate cards): Total Aduan Terhimpun, Belum Ditindaklanjuti, Dalam Proses, Selesai Terverifikasi (kept compact so metrics do not overshadow urgent triage).
  - **Primary Focal Block (Operator mode)**: **Aduan Mendesak Perlu Tindakan Segera** queue panel directly below the KPI strip highlighting high-priority, bullying, and unverified urgent cases that need immediate action, clickable to open detail or jump to handling. (In Pimpinan mode, citywide spatial summary and policy indicators lead above the urgent list.)
  - **Asymmetric 2-Column Body**:
    - Left (`7fr`): Ringkasan Peta Sebaran Surabaya + Tabel Aduan Terbaru (clickable rows).
    - Right (`5fr`): Tren Aduan Bulanan 2026 (labeled `DATA SIMULASI`, titled by the question it answers: `Lonjakan aduan bulanan sepanjang 2026`) + Kategori Aduan Terbanyak (horizontal thin data bars with `IBM Plex Mono` counts).
- **States**: Loading skeleton strip, empty state with link to `Data Aduan`, error retry banner.

### Screen 2: Data Aduan (`IngestionView.jsx`)
- **Primary Decision**: Submit a new manual complaint or import a `.csv` / `.xlsx` batch and verify that incoming records pass sheet selection, required-column, format, and duplicate checks.
- **Layout**:
  - **2-Column Split Workspace**:
    - Left (`7fr`): Mode toggle (`Input manual` | `Impor CSV / Excel`). Manual form includes 4-channel selector (`WargaKu`, `SP4N-LAPOR!`, `Hotline Lapor Cak Eri`, `Pengaduan Sahabat Dispendik`), date/original ID fields, free-text complaint `<textarea>`, honest note that original text is preserved verbatim, and `Simpan dan klasifikasikan` submit button. CSV / Excel mode accepts `.csv` and `.xlsx` (max `5 MB` / `2.000` rows), reads the first sheet by default with a sheet selector for multi-sheet workbooks, validates required headers (`channel`, `reportedAt`, `rawText`), and shows row-level validation errors.
    - Right (`5fr`): **Antrean Validasi Masuk** listing recently ingested items, internal `AD-xxxx` assignment, validation warnings (missing date/text), and duplicate similarity flags (`Diduga mirip` marked for operator review, never auto-merged).
- **States**: Inline form validation errors, CSV / `.xlsx` format or sheet parse error summary, empty queue guidance.

### Screen 3: Klasifikasi Aduan (`ClassificationView.jsx`)
- **Primary Decision**: Confirm or correct the automated category, subcategory, and school/NPSN assignment, focusing operator time on low/medium confidence items.
- **Layout**:
  - **Master-Detail Triage Workbench**:
    - Left Rail (`340px` desktop): Filter tabs (`Perlu verifikasi`, `Keyakinan rendah/sedang`, `Semua`) and selectable complaint queue showing `ID`, channel, snippet, and confidence tier.
    - Right Inspector: Original complaint text, editable dropdowns for `Kategori Utama`, `Subkategori`, `Cakupan Objek`, and `Sekolah / NPSN` lookup, plus the **collapsed `<details>` panel `Lihat detail pemrosesan NLP`** (showing 6-stage preprocessing, TF-IDF terms, Linear SVM probabilities, and NER similarity score). Bottom sticky bar with `Tandai perlu tinjauan` and `Konfirmasi hasil`.
- **States**: Empty queue state (`Semua aduan telah diverifikasi`), loading indicator when switching/re-running classification, save error banner.

### Screen 4: Pemetaan Aduan (`MapView.jsx`)
- **Primary Decision**: Identify which schools and districts have concentrated or recurring complaints and inspect unmapped reports separately without forcing invalid coordinates.
- **Layout**:
  - **Cartographic Map + Docked Spatial Inspector**:
    - Left (`8fr`): Interactive Surabaya map powered by **Leaflet + OpenStreetMap tiles + official Surabaya district GeoJSON boundaries (BPS / BIG)** plotting real Kemendikdasmen `(lat, lng)` school coordinates (with top filter bar for Kategori, Kecamatan, Periode, and toggle `Hanya pola berulang`), sized priority markers, and floating school popover (`SMP Negeri 2 Surabaya`, `NPSN 20532559`, Kec. `Krembangan`, complaint count, recurring warning, link to cases). Any offline schematic fallback must mathematically project `(lat, lng)` rather than placing decorative coordinates by hand.
    - Right (`4fr`): View toggle between `Terpetakan (Sekolah & Wilayah)` and interactive **`Aduan belum terpetakan`** tab/list (filterable by category and district, explicitly preserving reports without NPSN or coordinates so they remain actionable), plus ranked `Sekolah dengan pola berulang` and district distribution bars.
- **States**: Empty filter match state (`Tidak ada sekolah cocok dengan filter`), map error fallback to tabular district list.

### Screen 5: Prioritas Penanganan (`PriorityView.jsx`)
- **Primary Decision**: Audit the transparent priority score formula and 4-factor justification (`Urgensi`, `Dampak`, `Frekuensi`, `Kewenangan`), then confirm or override final priority.
- **Layout**:
  - **Split Priority Queue + Criteria Breakdown**:
    - Left: Filterable table sorted by priority score (`ID`, `Sekolah`, `Kategori`, `Skor`, `Prioritas`, `Kewenangan`).
    - Right: Selected case breakdown displaying the explicit weighted formula (`Skor = 0.35 x Urgensi + 0.30 x Dampak + 0.20 x Frekuensi + 0.15 x Kewenangan`), the 4 factor bars with a one-line justification reason per factor (for example: `Frekuensi 85: 4 aduan serupa dalam 30 hari`), system recommendation (`Tinggi` / `Sedang` / `Rendah`), external authority flag when outside Dispendik scope, operator override selector, and `Simpan prioritas` action noting that final authority stays with Dispendik officers.
- **States**: Empty filter state, error notice if priority update fails.

### Screen 6: Monitoring Tindak Lanjut (`MonitoringView.jsx`)
- **Primary Decision**: Assign the responsible unit, advance handling status, enforce verification notes before closing a case, and track response SLA.
- **Layout**:
  - **Status Summary Strip + Operational Tracking Table + Side Action Inspector**:
    - Top status filter tabs (`Belum Ditindaklanjuti`, `Dalam Proses`, `Menunggu Konfirmasi`, `Selesai`, `Semua`).
    - Selectable table showing `ID`, `Sekolah`, `Penanggung Jawab`, `Waktu Respons`, and `Status`.
    - Side inspector to update `Unit Penanggung Jawab`, step status strictly along the **Status State Machine** (`Belum Ditindaklanjuti` -> `Dalam Proses` [requires `assignedUnit`] -> `Menunggu Konfirmasi` [requires progress note] -> `Selesai` [Mandatory Completion Gate], or return `Menunggu Konfirmasi` -> `Dalam Proses` with required `returnReason`; disallowed transitions disabled in UI and rejected with `INVALID_STATUS_TRANSITION`), and review timestamped `Riwayat Penanganan`.
    - **Mandatory Completion Gate**: Transitioning status to `Selesai` requires a non-empty **catatan hasil penanganan** and an explicit **konfirmasi verifikasi penyelesaian** checkbox. The submit action stays disabled with an inline validation hint until both are provided, records the verifier name and timestamp in `history`, and locks the case as final read-only in normal flow.
- **States**: Empty status tab guidance, disabled invalid-transition controls, inline completion-gate validation error, save failure retry.

### Screen 7: Evaluasi & Laporan (`EvaluationView.jsx`)
- **Primary Decision**: Evaluate overall resolution performance, spot recurring issues, and prepare evidence-based recommendations (plus inspect NLP model health in a dedicated secondary tab), with consistent simulation-data attribution.
- **Layout**:
  - **2-Tab Executive Surface**:
    - Tab 1 (`Kinerja Layanan & Rekomendasi`, default): 5-metric indicator strip (`Ditindaklanjuti`, `Belum selesai`, `Waktu penanganan`, `Aduan berulang`, `Persentase terverifikasi`), table of recurring problem patterns, structured draft policy recommendations tied to real counts, `Unduh laporan` action, and clear decision-support disclaimer.
    - Tab 2 (`Kinerja Model NLP`): Readout of `Accuracy`, `Precision`, `Recall`, `Macro F1-Score`, `Confusion Matrix` summary (frequently confused category pairs), and periodic operator sample audit count.
  - **Consistent Simulation Labeling**: Every chart header, model evaluation block, and exported PDF/CSV report header displays an explicit `DATA SIMULASI` badge/notice (matching the topbar and rail footer) whenever `isSimulation` is true, ensuring simulation metrics are never mistaken for actual Surabaya Dispendik statistics.
- **States**: Empty evaluation period state, export error state.

---

## 7. Backend-Ready API Contract (`src/services/lenteraApi.js`)

All UI views must communicate exclusively through `src/services/lenteraApi.js`, never importing mock arrays directly inside views.

- **Mode Switch**:
  - When `import.meta.env.VITE_API_BASE_URL` is unset, `lenteraApi` uses the local in-memory/engine simulation adapter (`isSimulation: true`).
  - When `VITE_API_BASE_URL` is set (for example `http://localhost:8000/api/v1`), `lenteraApi` dispatches standard `fetch` JSON requests to the backend (Python FastAPI/Flask + Scikit-learn TF-IDF/LinearSVC + MySQL).

### Core Endpoints and Data Shapes

```js
// Base contract exported by src/services/lenteraApi.js
getComplaints(filters)          // GET  /complaints?status=&category=&priority=&q=
createComplaint(payload)        // POST /complaints
importComplaintsBatch(rows, meta) // POST /complaints/import (.csv & .xlsx)
verifyClassification(id, patch) // PATCH /complaints/:id/classification
updatePriority(id, payload)     // PATCH /complaints/:id/priority
updateStatus(id, payload)       // PATCH /complaints/:id/status
getEvaluationSummary(period)    // GET  /evaluation?period=
```

### Canonical Complaint Record Shape (Per `DATA_CONTRACT.md`)

```json
{
  "id": "AD-2026-0912",
  "originalChannelId": "WG-2026-0912",
  "channel": "WargaKu",
  "reportedAt": "2026-12-08T09:42:00+07:00",
  "rawText": "Toilet SMP Negeri 2 Surabaya rusak parah dan sudah 3 minggu tidak diperbaiki, mohon segera ditindaklanjuti.",
  "category": "Sarana dan Prasarana",
  "subcategory": "Toilet/sanitasi",
  "confidenceScore": 0.942,
  "confidenceTier": "Tinggi",
  "verificationStatus": "Menunggu Verifikasi",
  "objectScope": "Sekolah Spesifik",
  "schoolName": "SMP Negeri 2 Surabaya",
  "npsn": "20532559",
  "kecamatan": "Krembangan",
  "kelurahan": "Krembangan Selatan",
  "lat": -7.2345,
  "lng": 112.7327,
  "priority": "Tinggi",
  "priorityScore": 91.2,
  "priorityBreakdown": {
    "formula": "0.35 * urgensi + 0.30 * dampak + 0.20 * frekuensi + 0.15 * kewenangan",
    "authorityLabel": "Dinas Pendidikan Kota Surabaya",
    "crossAgency": false,
    "factors": [
      { "key": "urgensi", "weight": 0.35, "score": 92, "reason": "Sanitasi dasar tidak layak selama 3 minggu." },
      { "key": "dampak", "weight": 0.30, "score": 88, "reason": "Berdampak langsung pada kenyamanan dan kesehatan siswa." },
      { "key": "frekuensi", "weight": 0.20, "score": 85, "reason": "Terdapat aduan berulang pada fasilitas sanitasi." },
      { "key": "kewenangan", "weight": 0.15, "score": 100, "reason": "Berada penuh di bawah kewenangan Dinas Pendidikan." }
    ]
  },
  "status": "Belum Ditindaklanjuti",
  "assignedUnit": "Bidang Sarana dan Prasarana",
  "responseHours": null,
  "potentialDuplicateOf": null,
  "completionVerification": {
    "verified": false,
    "note": "",
    "verifiedBy": null,
    "verifiedAt": null
  },
  "nlpTrace": {
    "calibrationMethod": "CalibratedClassifierCV (sigmoid)",
    "caseFolded": "toilet smp negeri 2 surabaya rusak parah...",
    "normalized": "toilet smp negeri 2 surabaya rusak parah...",
    "tokens": ["toilet", "smp", "negeri", "2", "surabaya", "rusak", "tidak", "perbaiki"],
    "stemmed": ["toilet", "smp", "negeri", "2", "surabaya", "rusak", "tidak", "perbaik"],
    "tfidfTopTerms": [
      { "term": "toilet", "weight": 0.42 },
      { "term": "rusak", "weight": 0.38 },
      { "term": "tidak_perbaik", "weight": 0.31 }
    ],
    "svmProbabilities": [
      { "category": "Sarana dan Prasarana", "score": 0.942 },
      { "category": "Administrasi Pendidikan", "score": 0.031 }
    ],
    "npsnMatchSimilarity": 0.985
  },
  "history": [
    {
      "time": "2026-12-08T09:42:00+07:00",
      "actor": "Sistem LENTERA",
      "action": "Laporan diterima dari kanal WargaKu."
    }
  ]
}
```

---

## 8. Design Decisions Log

| Area | Decision | One-Line Rationale |
|---|---|---|
| Color palette | Mineral canvas `#FAFBFC`, light rail `#F1F4F8`, single accent `#163A5F` | Matches formal Surabaya municipal software while avoiding generic dark-blue SaaS templates. |
| Theme mode | Fixed high-contrast light mode | Daytime office operators read long complaint prose and dense tables most comfortably on light paper-like surfaces. |
| Typography | `Public Sans` for UI, `IBM Plex Mono` strictly for IDs and metrics | Separates human-readable citizen text from scannable official codes (`AD-xxxx`, `NPSN`) without terminal aesthetics. |
| NLP/ML visibility | Progressive disclosure via collapsed `<details>` + secondary Evaluation tab | Keeps daily operator workflows uncluttered while allowing judges and auditors to inspect preprocessing, TF-IDF, SVM, and NER. |
| Layout rhythm | Distinct layout per screen job (`RHYTHM 2`) | Prevents monotonous 4-card-plus-table repetition by matching each page structure to the operator's primary decision. |
| Elevation and borders | Flat `1px #D9E0E8` borders; shadows only on overlays | Establishes clear structural hierarchy without floating card bloat. |
| Status signaling | Text label + `6px` dot + `4px` tag with `>= 6:1` contrast | Ensures status meaning never relies on hue alone and stays readable for low-vision users. |
