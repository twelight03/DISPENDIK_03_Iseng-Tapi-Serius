"""2-Layer Cross-Platform CSV Normalizer with Content-Based Auto-Detection for Unknown Columns."""
import csv
import io
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

CANONICAL_CHANNELS = [
    "WargaKu",
    "SP4N-LAPOR!",
    "Hotline Lapor Cak Eri",
    "Pengaduan Sahabat Dispendik",
]

FIELD_ALIASES: Dict[str, List[str]] = {
    "rawText": [
        "raw_text", "rawtext", "isi_laporan", "isi_aduan", "isi", "laporan",
        "deskripsi", "uraian", "keluhan", "pesan", "pesan_wa", "isi_pesan",
        "komentar", "keterangan", "aduan", "teks", "text", "message", "content",
    ],
    "channel": [
        "channel", "kanal", "sumber", "sumber_kanal", "platform", "asal_kanal", "source",
    ],
    "reportedAt": [
        "reported_at", "reportedat", "tanggal_laporan", "tgl_lapor", "tanggal",
        "tgl", "waktu", "waktu_lapor", "created_at", "timestamp", "date",
    ],
    "originalChannelId": [
        "original_channel_id", "id_laporan", "id_tiket", "no_tiket", "nomor_tiket",
        "tracking_id", "ticket_id", "kode_laporan", "id_asal", "id",
    ],
    "reporterName": [
        "reporter_name", "nama_pelapor", "pelapor", "pengirim", "profil_wa", "nama", "sender",
    ],
    "sourceCategory": [
        "source_category", "kategori_asal", "kategori", "topik", "jenis_laporan", "category",
    ],
    "sourceLocationText": [
        "source_location_text", "lokasi_kejadian", "lokasi", "alamat", "kecamatan",
        "wilayah", "sekolah", "nama_sekolah", "location",
    ],
    "sourceTargetAgency": [
        "source_target_agency", "instansi_tujuan", "opd_tujuan", "opd", "instansi", "unit_tujuan",
    ],
    "attachments": [
        "attachments", "lampiran", "file_lampiran", "foto", "bukti", "media",
    ],
    "sourceStatus": [
        "source_status", "status_penanganan", "status_asal", "status",
    ],
}

_DATE_HINT_RE = re.compile(
    r"^\s*(\d{4}[-/]\d{1,2}[-/]\d{1,2}|\d{1,2}[-/]\d{1,2}[-/]\d{2,4})"
)
_TICKET_HINT_RE = re.compile(r"^[A-Za-z]{1,6}[-_/]?\d{2,}[-_/A-Za-z0-9]*$")
_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def _norm_header(header: str) -> str:
    return re.sub(r"[^a-z0-9]+", "_", str(header or "").strip().lower()).strip("_")


def sanitize_cell(value: Any) -> str:
    """Neutralize spreadsheet formula injection while keeping clean text."""
    text = str(value if value is not None else "").strip()
    if text and text.startswith(_FORMULA_PREFIXES):
        return f"'{text}"
    return text


def normalize_channel(value: Optional[str], fallback: str = "WargaKu") -> str:
    if not value:
        return fallback
    low = str(value).strip().lower()
    if "wargaku" in low:
        return "WargaKu"
    if "sp4n" in low or "lapor!" in low or low == "lapor":
        return "SP4N-LAPOR!"
    if "cak eri" in low or "hotline" in low or "whatsapp" in low or low == "wa":
        return "Hotline Lapor Cak Eri"
    if "sahabat" in low or "dispendik" in low:
        return "Pengaduan Sahabat Dispendik"
    return fallback


def detect_column_mapping(
    headers: List[str], sample_rows: List[Dict[str, Any]]
) -> Dict[str, Any]:
    """Layer 1 alias match + Layer 2 content-based auto-detect for unknown column names."""
    mapping: Dict[str, str] = {}
    used_headers = set()
    auto_detected: List[str] = []

    # Layer 1: Alias matching
    for header in headers:
        norm = _norm_header(header)
        for canonical, aliases in FIELD_ALIASES.items():
            if canonical in mapping:
                continue
            if norm in aliases:
                mapping[canonical] = header
                used_headers.add(header)
                break

    # Layer 2: Content-based fallback when column names are unknown/arbitrary
    remaining = [h for h in headers if h not in used_headers]
    sample = sample_rows[:20]

    if "rawText" not in mapping and remaining and sample:
        # Pick the column with highest average character length & word count
        best_col = None
        best_score = 0.0
        for col in remaining:
            vals = [str(r.get(col) or "").strip() for r in sample if str(r.get(col) or "").strip()]
            if not vals:
                continue
            avg_len = sum(len(v) for v in vals) / len(vals)
            avg_words = sum(len(v.split()) for v in vals) / len(vals)
            score = avg_len * 0.6 + avg_words * 4.0
            if avg_words >= 3 and score > best_score:
                best_score = score
                best_col = col
        if best_col:
            mapping["rawText"] = best_col
            used_headers.add(best_col)
            auto_detected.append(f"rawText<-{best_col} (deteksi panjang teks)")
            remaining = [h for h in remaining if h != best_col]

    if "reportedAt" not in mapping and remaining and sample:
        for col in remaining:
            vals = [str(r.get(col) or "").strip() for r in sample if str(r.get(col) or "").strip()]
            if not vals:
                continue
            matches = sum(1 for v in vals if _DATE_HINT_RE.match(v))
            if matches / len(vals) >= 0.6:
                mapping["reportedAt"] = col
                used_headers.add(col)
                auto_detected.append(f"reportedAt<-{col} (deteksi pola tanggal)")
                remaining = [h for h in remaining if h != col]
                break

    if "originalChannelId" not in mapping and remaining and sample:
        for col in remaining:
            vals = [str(r.get(col) or "").strip() for r in sample if str(r.get(col) or "").strip()]
            if not vals:
                continue
            matches = sum(1 for v in vals if _TICKET_HINT_RE.match(v) and len(v) <= 28)
            if matches / len(vals) >= 0.7:
                mapping["originalChannelId"] = col
                used_headers.add(col)
                auto_detected.append(f"originalChannelId<-{col} (deteksi pola ID tiket)")
                break

    unmapped = [h for h in headers if h not in used_headers]
    return {
        "mapping": mapping,
        "autoDetected": auto_detected,
        "unmappedStoredInRawPayload": unmapped,
    }


def normalize_rows(
    headers: List[str],
    all_rows: List[Dict[str, Any]],
    fallback_channel: str = "WargaKu",
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Dict[str, Any]]:
    col_info = detect_column_mapping(headers, all_rows)
    mapping = col_info["mapping"]

    valid_rows: List[Dict[str, Any]] = []
    invalid_rows: List[Dict[str, Any]] = []

    for idx, row in enumerate(all_rows, start=2):
        raw_text_col = mapping.get("rawText")
        raw_text = sanitize_cell(row.get(raw_text_col)) if raw_text_col else ""

        if len(raw_text) < 10:
            invalid_rows.append(
                {
                    "rowNumber": idx,
                    "reason": "Isi laporan kosong atau kurang dari 10 karakter.",
                }
            )
            continue

        ch_val = row.get(mapping["channel"]) if "channel" in mapping else None
        date_val = row.get(mapping["reportedAt"]) if "reportedAt" in mapping else None
        reported_at = (
            sanitize_cell(date_val) if date_val else datetime.now().isoformat(timespec="seconds")
        )

        # Preserve every original column safely in rawPayload
        raw_payload = {k: sanitize_cell(v) for k, v in row.items() if k is not None}

        valid_rows.append(
            {
                "channel": normalize_channel(ch_val, fallback=fallback_channel),
                "reportedAt": reported_at,
                "rawText": raw_text,
                "originalChannelId": sanitize_cell(row.get(mapping["originalChannelId"]))
                if "originalChannelId" in mapping
                else None,
                "reporterName": sanitize_cell(row.get(mapping["reporterName"]))
                if "reporterName" in mapping
                else None,
                "sourceCategory": sanitize_cell(row.get(mapping["sourceCategory"]))
                if "sourceCategory" in mapping
                else None,
                "sourceLocationText": sanitize_cell(row.get(mapping["sourceLocationText"]))
                if "sourceLocationText" in mapping
                else None,
                "sourceTargetAgency": sanitize_cell(row.get(mapping["sourceTargetAgency"]))
                if "sourceTargetAgency" in mapping
                else None,
                "sourceStatus": sanitize_cell(row.get(mapping["sourceStatus"]))
                if "sourceStatus" in mapping
                else None,
                "rawPayload": raw_payload,
            }
        )

    return valid_rows, invalid_rows, col_info


def normalize_csv_content(
    csv_text: str,
    fallback_channel: str = "WargaKu",
    max_rows: int = 2000,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Dict[str, Any]]:
    """Parse arbitrary CSV text into canonical LENTERA payloads + invalid row report."""
    reader = csv.DictReader(io.StringIO(csv_text.lstrip("\ufeff")))
    headers = list(reader.fieldnames or [])
    all_rows = [row for _, row in zip(range(max_rows), reader)]
    return normalize_rows(headers, all_rows, fallback_channel=fallback_channel)


def normalize_table_bytes(
    raw_bytes: bytes,
    filename: str = "upload.csv",
    fallback_channel: str = "WargaKu",
    max_rows: int = 2000,
) -> Tuple[List[Dict[str, Any]], List[Dict[str, Any]], Dict[str, Any]]:
    """Support both .csv and .xlsx uploads with 2-layer auto-detection."""
    lower_name = (filename or "").lower()
    if lower_name.endswith(".xlsx") or raw_bytes[:2] == b"PK":
        import openpyxl

        wb = openpyxl.load_workbook(io.BytesIO(raw_bytes), read_only=True, data_only=True)
        ws = wb.active
        row_iter = ws.iter_rows(values_only=True)
        try:
            header_tuple = next(row_iter)
        except StopIteration:
            return [], [], {"mapping": {}, "autoDetected": [], "unmappedStoredInRawPayload": []}

        headers = [
            str(h).strip() if h is not None and str(h).strip() else f"kolom_{i + 1}"
            for i, h in enumerate(header_tuple)
        ]
        all_rows: List[Dict[str, Any]] = []
        for idx, values in enumerate(row_iter):
            if idx >= max_rows:
                break
            if all(v is None or str(v).strip() == "" for v in values):
                continue
            row_dict = {
                headers[i]: (values[i] if i < len(values) else "")
                for i in range(len(headers))
            }
            all_rows.append(row_dict)
        wb.close()
        return normalize_rows(headers, all_rows, fallback_channel=fallback_channel)

    try:
        csv_text = raw_bytes.decode("utf-8-sig")
    except UnicodeDecodeError:
        csv_text = raw_bytes.decode("latin-1")
    return normalize_csv_content(csv_text, fallback_channel=fallback_channel, max_rows=max_rows)
