"""Layanan Impor Massal CSV/XLSX & Ekspor CSV Aman (Anti CSV Formula Injection + PII Masking)."""
from __future__ import annotations

import csv
import io
import re
from typing import Any, Dict, List, Tuple

import openpyxl
from fastapi import HTTPException
from sqlalchemy.orm import Session

from ..config import settings
from ..models import Aduan, Pengguna
from ..schemas import ComplaintCreateRequest
from .complaint_service import create_complaint

ALLOWED_CHANNELS = {
    "WargaKu",
    "SP4N-LAPOR!",
    "Hotline Lapor Cak Eri",
    "Pengaduan Sahabat Dispendik",
}
TEXT_CANDIDATE_COLS = (
    "teks_aduan", "isi_aduan", "isi_laporan", "raw_text", "rawText",
    "keluhan", "aduan", "laporan", "deskripsi", "pesan", "text",
)
CHANNEL_CANDIDATE_COLS = ("kanal", "channel", "sumber", "kanal_simulasi", "platform")
DATE_CANDIDATE_COLS = ("tanggal_lapor", "reported_at", "reportedAt", "tanggal", "tgl_lapor")
LOCATION_CANDIDATE_COLS = (
    "lokasi_asal", "lokasi", "source_location_text", "kecamatan", "sekolah",
    "nama_sekolah", "nama_sekolah_disebut",
)
FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")
METADATA_HEADER_FRAGMENTS = (
    "catatanqa", "splituji", "jenisuji", "fokuspengujian", "statusdata",
    "ekspektasi", "tingkatperhatian", "statusidentifikasi", "gayabahasa",
    "diharapkan", "expected", "groundtruth", "goldlabel", "uuid", "updatedat",
)
_SCHOOL_VALUE_RE = re.compile(
    r"\b(sdn|sd\s+negeri|smpn|smp\s+negeri|sman|sma\s+negeri|smkn|smk\s+negeri|tk\s+negeri|paud|mts)\b",
    re.IGNORECASE,
)
_DATE_VALUE_RE = re.compile(r"^(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})")
_NUMERIC_ONLY_RE = re.compile(r"^[\d.,\-/\\:;]+$")


def _norm_header(h: str) -> str:
    return re.sub(r"[_\-/\s]+", "", (h or "").strip().lower())


def _is_metadata_header(h: str) -> bool:
    norm = _norm_header(h)
    if not norm or norm in ("no", "nomor", "index", "label", "id", "iddata"):
        return True
    return any(frag in norm for frag in METADATA_HEADER_FRAGMENTS)


def _normalize_channel_value(val: str) -> str | None:
    s = (val or "").strip().lower()
    if not s:
        return None
    if "wargaku" in s:
        return "WargaKu"
    if "sp4n" in s or "lapor!" in s:
        return "SP4N-LAPOR!"
    if "cak eri" in s or "hotline" in s or "whatsapp" in s or s == "wa":
        return "Hotline Lapor Cak Eri"
    if "sahabat" in s or "dispendik" in s:
        return "Pengaduan Sahabat Dispendik"
    return None


def _compose_paragraph_from_row(
    row: Dict[str, str],
    exclude_cols: set[str],
    headers: List[str],
) -> str:
    parts: List[str] = []
    seen: set[str] = set()
    for h in headers:
        if not h or h in exclude_cols or _is_metadata_header(h):
            continue
        clean = " ".join(str(row.get(h) or "").strip().split())
        if len(clean) < 2 or _NUMERIC_ONLY_RE.match(clean):
            continue
        if clean.lower() in ("true", "false", "null", "none", "nan", "n/a", "-"):
            continue
        key = clean.lower()
        if key in seen:
            continue
        seen.add(key)
        parts.append(clean.rstrip(".!?"))
    return (". ".join(parts) + ".") if parts else ""


def sanitize_csv_cell(value: Any) -> str:
    """Lindungi ekspor CSV dari Excel Formula Injection (=HYPERLINK, +cmd, dll.)."""
    s = "" if value is None else str(value)
    if s and s[0] in FORMULA_PREFIXES:
        return "'" + s
    return s


def _pick_col(headers: List[str], candidates: Tuple[str, ...]) -> str | None:
    lower_map = {h.strip().lower(): h for h in headers if h}
    for cand in candidates:
        if cand.lower() in lower_map:
            return lower_map[cand.lower()]
    return None


def parse_upload_bytes(filename: str, content: bytes) -> Tuple[List[str], List[Dict[str, str]]]:
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(
            status_code=400,
            detail=f"Ukuran file melebihi batas maksimum {settings.MAX_UPLOAD_MB} MB.",
        )

    lower_name = (filename or "").lower()
    if lower_name.endswith(".csv"):
        text_data = None
        for enc in ("utf-8-sig", "utf-8", "latin-1"):
            try:
                text_data = content.decode(enc)
                break
            except UnicodeDecodeError:
                continue
        if text_data is None:
            raise HTTPException(status_code=400, detail="Encoding CSV tidak dapat dibaca.")
        reader = csv.DictReader(io.StringIO(text_data))
        headers = list(reader.fieldnames or [])
        rows = [dict(r) for r in reader]
        return headers, rows

    if lower_name.endswith(".xlsx"):
        wb = openpyxl.load_workbook(io.BytesIO(content), read_only=True, data_only=True)
        ws = wb.active
        it = ws.iter_rows(values_only=True)
        try:
            raw_headers = next(it)
        except StopIteration:
            wb.close()
            return [], []
        headers = [str(h or "").strip() for h in raw_headers]
        rows: List[Dict[str, str]] = []
        for r in it:
            if not r:
                continue
            item = {
                headers[i]: ("" if i >= len(r) or r[i] is None else str(r[i]).strip())
                for i in range(len(headers))
                if headers[i]
            }
            if any(item.values()):
                rows.append(item)
        wb.close()
        return headers, rows

    raise HTTPException(
        status_code=400,
        detail="Format file tidak didukung. Unggah file berformat .csv atau .xlsx.",
    )


def import_complaints_batch(
    db: Session,
    filename: str,
    content: bytes,
    default_channel: str = "WargaKu",
    actor: Pengguna | None = None,
) -> Dict[str, Any]:
    headers, rows = parse_upload_bytes(filename, content)
    if not rows:
        raise HTTPException(status_code=400, detail="File tidak memiliki baris data untuk diimpor.")
    if len(rows) > settings.MAX_IMPORT_ROWS:
        raise HTTPException(
            status_code=400,
            detail=f"Jumlah baris ({len(rows)}) melebihi batas maksimum {settings.MAX_IMPORT_ROWS} baris per unggahan.",
        )

    # Lapisan 1: Exact alias + partial keyword match
    chan_col = _pick_col(headers, CHANNEL_CANDIDATE_COLS)
    date_col = _pick_col(headers, DATE_CANDIDATE_COLS)
    loc_col = _pick_col(headers, LOCATION_CANDIDATE_COLS)
    text_col = _pick_col(headers, TEXT_CANDIDATE_COLS)

    sample = rows[:25]
    claimed = {c for c in (chan_col, date_col, loc_col, text_col) if c}

    # Lapisan 2: Content sniffing pada kolom yang belum terpetakan
    if not chan_col:
        for h in headers:
            if not h or h in claimed or _is_metadata_header(h):
                continue
            vals = [str(r.get(h) or "").strip() for r in sample if str(r.get(h) or "").strip()]
            if vals and sum(1 for v in vals if _normalize_channel_value(v)) / len(vals) >= 0.5:
                chan_col = h
                claimed.add(h)
                break

    if not date_col:
        for h in headers:
            if not h or h in claimed or _is_metadata_header(h):
                continue
            vals = [str(r.get(h) or "").strip() for r in sample if str(r.get(h) or "").strip()]
            if vals and sum(1 for v in vals if _DATE_VALUE_RE.match(v)) / len(vals) >= 0.6:
                date_col = h
                claimed.add(h)
                break

    if not loc_col:
        for h in headers:
            if not h or h in claimed or _is_metadata_header(h):
                continue
            vals = [str(r.get(h) or "").strip() for r in sample if str(r.get(h) or "").strip()]
            if vals and sum(1 for v in vals if len(v) <= 75 and _SCHOOL_VALUE_RE.search(v)) / len(vals) >= 0.4:
                loc_col = h
                claimed.add(h)
                break

    composed_mode = False
    if not text_col:
        best_h = None
        best_avg = 0.0
        for h in headers:
            if not h or h in claimed or _is_metadata_header(h):
                continue
            vals = [str(r.get(h) or "").strip() for r in sample if str(r.get(h) or "").strip()]
            if not vals:
                continue
            non_num = sum(1 for v in vals if not _NUMERIC_ONLY_RE.match(v))
            if non_num / len(vals) < 0.6:
                continue
            avg = sum(len(v) for v in vals) / len(vals)
            if avg > best_avg:
                best_avg = avg
                best_h = h
        if best_h and best_avg >= 25:
            text_col = best_h
            claimed.add(best_h)
        else:
            # Lapisan 3: Susun otomatis semua kolom deskriptif jadi 1 paragraf
            composed_mode = True

    created_ids: List[str] = []
    failed_rows: List[Dict[str, Any]] = []
    exclude_from_compose = {c for c in (chan_col, date_col) if c}

    for idx, r in enumerate(rows, start=1):
        if composed_mode:
            txt = _compose_paragraph_from_row(r, exclude_from_compose, headers)
        else:
            txt = (r.get(text_col) or "").strip()
        if len(txt) < 10:
            failed_rows.append({"row": idx, "error": "Teks aduan kosong atau terlalu pendek (< 10 karakter)"})
            continue
        raw_chan = (r.get(chan_col) or "").strip() if chan_col else ""
        chan = _normalize_channel_value(raw_chan) or (raw_chan if raw_chan in ALLOWED_CHANNELS else default_channel)
        try:
            req = ComplaintCreateRequest(
                channel=chan,
                rawText=txt,
                reportedAt=(r.get(date_col) or "").strip() if date_col else None,
                sourceLocationText=(r.get(loc_col) or "").strip() if loc_col else None,
                rawPayload=r,
                isSimulation=True,
            )
            aduan = create_complaint(db, req, actor=actor)
            created_ids.append(aduan.id)
        except Exception as exc:
            db.rollback()
            failed_rows.append({"row": idx, "error": str(exc)})

    return {
        "detectedTextColumn": "(Gabungan otomatis kolom deskriptif)" if composed_mode else text_col,
        "composedParagraphMode": composed_mode,
        "totalRows": len(rows),
        "importedCount": len(created_ids),
        "failedCount": len(failed_rows),
        "createdIds": created_ids,
        "failedRows": failed_rows[:50],
    }


EXPORT_COLUMN_MAP = [
    ("id", "ID Aduan", lambda r: r.id),
    ("kanal", "Kanal", lambda r: r.kanal),
    ("tanggal_lapor", "Tanggal Lapor", lambda r: r.tanggal_lapor.isoformat() if r.tanggal_lapor else ""),
    ("teks_tersensor", "Isi Aduan (Tersensor PII)", lambda r: r.teks_tersensor),
    ("kategori", "Kategori", lambda r: r.kategori),
    ("subkategori", "Subkategori", lambda r: r.subkategori),
    ("skor_keyakinan", "Skor Keyakinan", lambda r: f"{r.skor_keyakinan:.4f}"),
    ("tingkat_keyakinan", "Tingkat Keyakinan", lambda r: r.tingkat_keyakinan),
    ("status_verifikasi", "Status Verifikasi", lambda r: r.status_verifikasi),
    ("npsn", "NPSN", lambda r: r.npsn or ""),
    ("nama_sekolah", "Nama Sekolah", lambda r: r.nama_sekolah or ""),
    ("kecamatan", "Kecamatan", lambda r: r.kecamatan or ""),
    ("prioritas", "Prioritas", lambda r: r.prioritas),
    ("skor_prioritas", "Skor Prioritas", lambda r: f"{r.skor_prioritas:.1f}"),
    ("status_tindak_lanjut", "Status Tindak Lanjut", lambda r: r.status_tindak_lanjut),
    ("unit_penanggung_jawab", "Unit Penanggung Jawab", lambda r: r.unit_penanggung_jawab or ""),
    ("catatan_penyelesaian", "Catatan Penyelesaian", lambda r: r.catatan_penyelesaian or ""),
]


def _resolve_export_columns(columns: List[str] | None):
    if not columns:
        return EXPORT_COLUMN_MAP
    wanted = {c.strip() for c in columns if c.strip()}
    selected = [spec for spec in EXPORT_COLUMN_MAP if spec[0] in wanted]
    return selected or EXPORT_COLUMN_MAP


def export_complaints_csv(rows: List[Aduan], columns: List[str] | None = None) -> str:
    """Ekspor ringkasan aduan ke CSV (menggunakan teks_tersensor + anti formula injection)."""
    specs = _resolve_export_columns(columns)
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([spec[0] for spec in specs])
    for r in rows:
        writer.writerow([sanitize_csv_cell(spec[2](r)) for spec in specs])
    return buf.getvalue()


def export_complaints_xlsx(rows: List[Aduan], columns: List[str] | None = None) -> bytes:
    """Ekspor ringkasan aduan ke Excel (.xlsx) aman dari formula injection & PII tersensor."""
    specs = _resolve_export_columns(columns)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "Laporan Aduan LENTERA"
    ws.append([spec[1] for spec in specs])
    for r in rows:
        ws.append([sanitize_csv_cell(spec[2](r)) for spec in specs])
    out = io.BytesIO()
    wb.save(out)
    return out.getvalue()
