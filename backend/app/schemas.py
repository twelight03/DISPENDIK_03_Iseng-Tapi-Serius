"""Skema Pydantic request/response sesuai kontrak JSON docs/DATA_CONTRACT.md."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Literal, Optional

from pydantic import BaseModel, Field

WIB = timezone(timedelta(hours=7))

ChannelEnum = Literal[
    "WargaKu",
    "SP4N-LAPOR!",
    "Hotline Lapor Cak Eri",
    "Pengaduan Sahabat Dispendik",
]
PriorityEnum = Literal["Tinggi", "Sedang", "Rendah"]
StatusEnum = Literal[
    "Belum Ditindaklanjuti",
    "Dalam Proses",
    "Menunggu Konfirmasi",
    "Selesai",
]
VerificationStatusEnum = Literal[
    "Menunggu Verifikasi",
    "Terverifikasi Operator",
    "Perlu Tinjauan",
]


def fmt_iso_wib(dt: Optional[datetime]) -> Optional[str]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        dt = dt.replace(tzinfo=WIB)
    return dt.isoformat(timespec="seconds")


class LoginRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=64)
    password: str = Field(..., min_length=4, max_length=128)


class ComplaintCreateRequest(BaseModel):
    channel: ChannelEnum = "WargaKu"
    rawText: str = Field(..., min_length=1, max_length=10000)
    reportedAt: Optional[str] = None
    originalChannelId: Optional[str] = None
    reporterName: Optional[str] = None
    sourceCategory: Optional[str] = None
    sourceLocationText: Optional[str] = None
    sourceTargetAgency: Optional[str] = None
    sourceStatus: Optional[str] = None
    explicitNpsn: Optional[str] = None
    explicitSchoolName: Optional[str] = None
    attachments: Optional[List[Any]] = None
    rawPayload: Optional[Dict[str, Any]] = None
    isSimulation: bool = True


class ComplaintVerifyOverrideRequest(BaseModel):
    """Verifikasi atau Human Override oleh Operator (mendukung Optimistic Locking via version)."""
    version: Optional[int] = Field(default=None, ge=1)
    category: Optional[str] = None
    subcategory: Optional[str] = None
    objectScope: Optional[str] = None
    npsn: Optional[str] = None
    schoolName: Optional[str] = None
    kecamatan: Optional[str] = None
    priority: Optional[PriorityEnum] = None
    assignedUnit: Optional[str] = None
    verificationStatus: Optional[VerificationStatusEnum] = "Terverifikasi Operator"
    reason: Optional[str] = None


class ComplaintPriorityUpdateRequest(BaseModel):
    version: Optional[int] = Field(default=None, ge=1)
    priority: PriorityEnum
    note: Optional[str] = None


class ComplaintStatusUpdateRequest(BaseModel):
    """Perubahan status tindak lanjut dengan Optimistic Locking & Mandatory Completion Gate."""
    version: Optional[int] = Field(default=None, ge=1)
    status: StatusEnum
    assignedUnit: Optional[str] = None
    note: Optional[str] = None
    progressNote: Optional[str] = None
    returnReason: Optional[str] = None
    completionVerified: Optional[bool] = None
    completionNote: Optional[str] = None
    completionPhotoUrl: Optional[str] = Field(default=None, max_length=255)
    completionVerification: Optional[Dict[str, Any]] = None


class UnitCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)


class DistrictCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    bpsCode: Optional[str] = None
    hasGeojson: bool = False


class DistrictUpdateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    bpsCode: Optional[str] = None
    hasGeojson: Optional[bool] = None


class RetrainModelRequest(BaseModel):
    forcePromote: bool = False


class CategoryCreateRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    subcategories: List[str] = Field(default_factory=lambda: ["Umum"])
    keywords: List[str] = Field(default_factory=list)
    assignedUnit: str = "Sekretariat & Layanan Umum"
    authorityLabel: str = "Dinas Pendidikan Kota Surabaya"
    crossAgency: bool = False
    baseUrgency: int = Field(default=65, ge=10, le=100)
    baseImpact: int = Field(default=65, ge=10, le=100)


def serialize_complaint(row, include_reporter: bool = False) -> Dict[str, Any]:
    """Konversi ORM Aduan (kolom Indonesia) -> JSON camelCase sesuai DATA_CONTRACT.md."""
    return {
        "id": row.id,
        "originalChannelId": row.id_kanal_asal,
        "channel": row.kanal,
        "reportedAt": fmt_iso_wib(row.tanggal_lapor),
        "rawText": row.teks_asli if include_reporter else row.teks_tersensor,
        "maskedText": row.teks_tersensor,
        "reporterName": row.nama_pelapor if include_reporter else None,
        "sourceCategory": row.kategori_asal,
        "sourceLocationText": row.lokasi_asal,
        "sourceTargetAgency": row.instansi_tujuan_asal,
        "sourceStatus": row.status_asal,
        "messageType": row.jenis_pesan,
        "category": row.kategori,
        "subcategory": row.subkategori,
        "secondaryCategory": row.kategori_sekunder,
        "secondarySubcategory": row.subkategori_sekunder,
        "detectedCategories": row.daftar_kategori_json or [row.kategori],
        "confidenceScore": round(float(row.skor_keyakinan), 4),
        "confidenceTier": row.tingkat_keyakinan,
        "verificationStatus": row.status_verifikasi,
        "verificationReasons": row.alasan_verifikasi_json or [],
        "objectScope": row.cakupan_objek,
        "npsn": row.npsn,
        "schoolName": row.nama_sekolah,
        "ambiguousSchoolCandidates": row.kandidat_sekolah_json or [],
        "multipleSchoolsDetected": row.multi_sekolah_json or [],
        "districtConflict": row.konflik_kecamatan_json,
        "kecamatan": row.kecamatan,
        "kelurahan": row.kelurahan,
        "lat": row.lintang,
        "lng": row.bujur,
        "priority": row.prioritas,
        "priorityScore": round(float(row.skor_prioritas), 2),
        "crossAgency": bool(row.lintas_instansi),
        "priorityBreakdown": row.rincian_prioritas_json or {},
        "status": row.status_tindak_lanjut,
        "assignedUnit": row.unit_penanggung_jawab,
        "responseHours": row.jam_respons,
        "potentialDuplicateOf": row.potensi_duplikat_dari,
        "duplicateSimilarity": row.kemiripan_duplikat,
        "completionVerified": bool(row.selesai_terverifikasi),
        "completionNote": row.catatan_penyelesaian,
        "completionPhotoUrl": row.bukti_foto_url,
        "completionVerifiedBy": row.diverifikasi_selesai_oleh,
        "completionVerifiedAt": fmt_iso_wib(row.diverifikasi_selesai_pada),
        "completionVerification": {
            "verified": bool(row.selesai_terverifikasi),
            "note": row.catatan_penyelesaian or "",
            "photoUrl": row.bukti_foto_url,
            "verifiedBy": row.diverifikasi_selesai_oleh,
            "verifiedAt": fmt_iso_wib(row.diverifikasi_selesai_pada),
        },
        "nlpTrace": row.jejak_nlp_json,
        "version": row.versi,
        "isSimulation": bool(row.data_simulasi),
        "createdAt": fmt_iso_wib(row.dibuat_pada),
        "updatedAt": fmt_iso_wib(row.diperbarui_pada),
        "history": [
            {
                "time": fmt_iso_wib(h.waktu_kejadian),
                "actor": h.aktor,
                "action": h.aksi,
            }
            for h in (row.riwayat or [])
        ],
        "histories": [
            {
                "id": h.id,
                "eventTime": fmt_iso_wib(h.waktu_kejadian),
                "actor": h.aktor,
                "actorRole": h.peran_aktor,
                "fieldChanged": h.kolom_diubah,
                "oldValue": h.nilai_lama,
                "newValue": h.nilai_baru,
                "action": h.aksi,
            }
            for h in (row.riwayat or [])
        ],
        "followUps": [
            {
                "id": t.id,
                "officer": t.petugas,
                "assignedUnit": t.unit_penanggung_jawab,
                "statusAfter": t.status_sesudah,
                "actionNote": t.catatan_tindakan,
                "resultNote": t.hasil_penanganan,
                "completionVerified": bool(t.selesai_terverifikasi),
                "createdAt": fmt_iso_wib(t.dibuat_pada),
            }
            for t in (getattr(row, "tindak_lanjut", None) or [])
        ],
    }


def serialize_school(s) -> Dict[str, Any]:
    return {
        "npsn": s.npsn,
        "schoolName": s.nama_sekolah,
        "aliases": s.alias_json or [],
        "statusSekolah": s.status_sekolah,
        "level": s.jenjang,
        "kabupatenKota": s.kabupaten_kota,
        "kecamatan": s.kecamatan,
        "kelurahan": s.kelurahan,
        "address": s.alamat,
        "lat": s.lintang,
        "lng": s.bujur,
        "source": s.sumber_data,
        "coordinateSource": s.sumber_koordinat,
        "verificationStatus": s.status_verifikasi,
    }


def envelope(data: Any, meta: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
    return {"data": data, "meta": meta or {}, "error": None}
