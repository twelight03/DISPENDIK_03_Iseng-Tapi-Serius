"""Layanan bisnis utama Aduan: Ingesti + ML, Human Override, Optimistic Locking, State Machine."""
from __future__ import annotations

from datetime import datetime
import re
import threading
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import desc
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from ..models import Aduan, FeedbackModel, Pengguna, RiwayatAduan, Sekolah, TindakLanjut, now_wib
from ..schemas import (
    ComplaintCreateRequest,
    ComplaintPriorityUpdateRequest,
    ComplaintStatusUpdateRequest,
    ComplaintVerifyOverrideRequest,
)
from .audit_service import record_activity
from .ml_adapter import predict_complaint, record_ml_feedback

VALID_TRANSITIONS = {
    "Belum Ditindaklanjuti": {"Dalam Proses", "Menunggu Konfirmasi"},
    "Dalam Proses": {"Menunggu Konfirmasi", "Selesai", "Belum Ditindaklanjuti"},
    "Menunggu Konfirmasi": {"Dalam Proses", "Selesai"},
    "Selesai": {"Dalam Proses"},  # Reopen eksplisit
}


def parse_reported_at(value: Optional[str]) -> datetime:
    if not value or not value.strip():
        return now_wib()
    s = value.strip()
    # ISO-8601
    try:
        dt = datetime.fromisoformat(s.replace("Z", "+00:00"))
        return dt.replace(tzinfo=None)
    except ValueError:
        pass
    # DD/MM/YYYY or DD-MM-YYYY
    for fmt in ("%d/%m/%Y %H:%M", "%d/%m/%Y", "%d-%m-%Y %H:%M", "%d-%m-%Y", "%Y/%m/%d"):
        try:
            return datetime.strptime(s, fmt)
        except ValueError:
            continue
    return now_wib()


_ID_GEN_LOCK = threading.Lock()
_MUTATION_LOCK = threading.Lock()


def _claim_version_or_409(db: Session, aduan: Aduan, expected_version: Optional[int]) -> None:
    """Atomic Optimistic Locking check + increment across threads/workers."""
    if expected_version is None:
        aduan.versi += 1
        return
    if aduan.versi != expected_version:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=(
                f"Konflik pembaruan: aduan telah diubah oleh pengguna lain "
                f"(versi saat ini {aduan.versi}, versi Anda {expected_version}). Muat ulang data terlebih dahulu."
            ),
        )
    updated_rows = (
        db.query(Aduan)
        .filter(Aduan.id == aduan.id, Aduan.versi == expected_version)
        .update({Aduan.versi: expected_version + 1}, synchronize_session=False)
    )
    if updated_rows == 0:
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Konflik pembaruan: aduan baru saja diubah oleh operator lain. Muat ulang data terlebih dahulu.",
        )


def generate_complaint_id(db: Session) -> str:
    year = now_wib().year
    prefix = f"AD-{year}-"
    last = (
        db.query(Aduan.id)
        .filter(Aduan.id.like(f"{prefix}%"))
        .order_by(desc(Aduan.id))
        .first()
    )
    seq = 1
    if last and last[0]:
        m = re.search(r"(\d+)$", last[0])
        if m:
            seq = int(m.group(1)) + 1
    return f"{prefix}{seq:04d}"


def create_complaint(
    db: Session,
    req: ComplaintCreateRequest,
    actor: Optional[Pengguna] = None,
) -> Aduan:
    # Ambil 50 aduan terbaru untuk pengecekan indikasi duplikasi (flag only, tidak auto-merge)
    recent_rows = (
        db.query(Aduan)
        .order_by(desc(Aduan.dibuat_pada))
        .limit(50)
        .all()
    )
    existing_for_dup = [
        {
            "id": r.id,
            "rawText": r.teks_tersensor,
            "npsn": r.npsn,
            "schoolName": r.nama_sekolah,
            "category": r.kategori,
        }
        for r in recent_rows
    ]

    ml = predict_complaint(
        raw_text=req.rawText,
        channel=req.channel,
        source_location_text=req.sourceLocationText,
        explicit_npsn=req.explicitNpsn,
        explicit_school_name=req.explicitSchoolName,
        existing_complaints=existing_for_dup,
    )

    # Validasi FK npsn terhadap tabel `sekolah` (jangan pernah simpan NPSN fiktif)
    valid_npsn = None
    school_obj = None
    if ml.get("npsn"):
        school_obj = db.query(Sekolah).filter(Sekolah.npsn == str(ml["npsn"])).first()
        if school_obj:
            valid_npsn = school_obj.npsn

    # Validasi FK potensi_duplikat_dari
    dup_id = ml.get("potentialDuplicateOf")
    if dup_id and not db.query(Aduan.id).filter(Aduan.id == dup_id).first():
        dup_id = None

    cross_agency = bool((ml.get("priorityBreakdown") or {}).get("crossAgency", False))

    for attempt in range(5):
        with _ID_GEN_LOCK:
            cid = generate_complaint_id(db)
            aduan = Aduan(
                id=cid,
                id_kanal_asal=req.originalChannelId,
                kanal=req.channel,
                tanggal_lapor=parse_reported_at(req.reportedAt),
                teks_asli=req.rawText,
                teks_tersensor=ml.get("rawText") or req.rawText,
                nama_pelapor=req.reporterName,
                kategori_asal=req.sourceCategory,
                lokasi_asal=req.sourceLocationText,
                instansi_tujuan_asal=req.sourceTargetAgency,
                status_asal=req.sourceStatus,
                lampiran_json=req.attachments,
                payload_mentah_json=req.rawPayload,
                jenis_pesan=ml.get("messageType") or "complaint",
                kategori=ml["category"],
                subkategori=ml["subcategory"],
                kategori_sekunder=ml.get("secondaryCategory"),
                subkategori_sekunder=ml.get("secondarySubcategory"),
                daftar_kategori_json=ml.get("detectedCategories") or [ml["category"]],
                skor_keyakinan=float(ml["confidenceScore"]),
                tingkat_keyakinan=ml["confidenceTier"],
                status_verifikasi=ml["verificationStatus"],
                alasan_verifikasi_json=ml.get("verificationReasons") or [],
                cakupan_objek=ml.get("objectScope") or "Belum Teridentifikasi",
                npsn=valid_npsn,
                nama_sekolah=school_obj.nama_sekolah if school_obj else ml.get("schoolName"),
                kandidat_sekolah_json=ml.get("ambiguousSchoolCandidates") or [],
                multi_sekolah_json=ml.get("multipleSchoolsDetected") or [],
                konflik_kecamatan_json=ml.get("districtConflict"),
                kecamatan=school_obj.kecamatan if school_obj else ml.get("kecamatan"),
                kelurahan=school_obj.kelurahan if school_obj else ml.get("kelurahan"),
                lintang=school_obj.lintang if school_obj else (ml.get("lat") if valid_npsn else None),
                bujur=school_obj.bujur if school_obj else (ml.get("lng") if valid_npsn else None),
                prioritas=ml["priority"],
                skor_prioritas=float(ml["priorityScore"]),
                lintas_instansi=cross_agency,
                rincian_prioritas_json=ml.get("priorityBreakdown") or {},
                status_tindak_lanjut="Belum Ditindaklanjuti",
                unit_penanggung_jawab=ml.get("assignedUnit"),
                potensi_duplikat_dari=dup_id,
                kemiripan_duplikat=ml.get("duplicateSimilarity") if dup_id else None,
                jejak_nlp_json=ml.get("nlpTrace"),
                versi=1,
                data_simulasi=req.isSimulation,
            )
            db.add(aduan)
            db.add(
                RiwayatAduan(
                    id_aduan=cid,
                    aktor=actor.nama_lengkap if actor else "Sistem LENTERA",
                    peran_aktor=actor.peran if actor else "Sistem",
                    aksi=(
                        f"Aduan diterima dari kanal {req.channel}; klasifikasi awal ML: "
                        f"{aduan.kategori} ({aduan.tingkat_keyakinan} {aduan.skor_keyakinan*100:.1f}%), "
                        f"prioritas {aduan.prioritas}."
                    ),
                )
            )
            record_activity(
                db,
                jenis_aktivitas="BUAT_ADUAN",
                entitas_target="aduan",
                id_target=cid,
                ringkasan=f"Aduan baru {cid} ({req.channel}) dicatat dengan kategori {aduan.kategori} & prioritas {aduan.prioritas}.",
                detail={"kanal": req.channel, "kategori": aduan.kategori, "prioritas": aduan.prioritas},
                actor=actor,
            )
            try:
                db.commit()
                db.refresh(aduan)
                return aduan
            except IntegrityError:
                db.rollback()
                if attempt == 4:
                    raise
    raise HTTPException(status_code=500, detail="Gagal menghasilkan ID aduan unik.")


def verify_or_override_complaint(
    db: Session,
    complaint_id: str,
    req: ComplaintVerifyOverrideRequest,
    actor: Optional[Pengguna] = None,
) -> Aduan:
    with _MUTATION_LOCK:
        aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
        if not aduan:
            raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")

        _claim_version_or_409(db, aduan, req.version)

        actor_name = actor.nama_lengkap if actor else "Operator Dispendik"
        actor_role = actor.peran if actor else "Operator"
        changes: List[tuple[str, str, str]] = []
        category_overridden = False
        old_category = aduan.kategori

        if req.category and req.category != aduan.kategori:
            changes.append(("kategori", aduan.kategori, req.category))
            aduan.kategori = req.category
            category_overridden = True
        if req.subcategory and req.subcategory != aduan.subkategori:
            changes.append(("subkategori", aduan.subkategori, req.subcategory))
            aduan.subkategori = req.subcategory
        if req.objectScope and req.objectScope != aduan.cakupan_objek:
            changes.append(("cakupan_objek", aduan.cakupan_objek, req.objectScope))
            aduan.cakupan_objek = req.objectScope
        if req.npsn is not None and req.npsn != aduan.npsn:
            if req.npsn == "":
                aduan.npsn = None
                aduan.nama_sekolah = None
                aduan.lintang = None
                aduan.bujur = None
            else:
                sch = db.query(Sekolah).filter(Sekolah.npsn == req.npsn).first()
                if not sch:
                    db.rollback()
                    raise HTTPException(status_code=400, detail=f"NPSN {req.npsn} tidak terdaftar di tabel sekolah.")
                changes.append(("npsn", str(aduan.npsn or "-"), f"{sch.npsn} ({sch.nama_sekolah})"))
                aduan.npsn = sch.npsn
                aduan.nama_sekolah = sch.nama_sekolah
                aduan.kecamatan = sch.kecamatan
                aduan.kelurahan = sch.kelurahan
                aduan.lintang = sch.lintang
                aduan.bujur = sch.bujur
                aduan.cakupan_objek = "Sekolah Spesifik"
                aduan.kandidat_sekolah_json = []
                aduan.konflik_kecamatan_json = None
        if req.priority and req.priority != aduan.prioritas:
            changes.append(("prioritas", aduan.prioritas, req.priority))
            aduan.prioritas = req.priority
        if req.assignedUnit and req.assignedUnit != aduan.unit_penanggung_jawab:
            changes.append(("unit_penanggung_jawab", str(aduan.unit_penanggung_jawab or "-"), req.assignedUnit))
            aduan.unit_penanggung_jawab = req.assignedUnit
        if req.verificationStatus and req.verificationStatus != aduan.status_verifikasi:
            changes.append(("status_verifikasi", aduan.status_verifikasi, req.verificationStatus))
            aduan.status_verifikasi = req.verificationStatus

        reason_suffix = f" Alasan: {req.reason}" if req.reason else ""
        if changes:
            for col, old_v, new_v in changes:
                db.add(
                    RiwayatAduan(
                        id_aduan=aduan.id,
                        aktor=actor_name,
                        peran_aktor=actor_role,
                        kolom_diubah=col,
                        nilai_lama=old_v,
                        nilai_baru=new_v,
                        aksi=f"Override/verifikasi kolom {col}: '{old_v}' → '{new_v}'.{reason_suffix}",
                    )
                )
        else:
            db.add(
                RiwayatAduan(
                    id_aduan=aduan.id,
                    aktor=actor_name,
                    peran_aktor=actor_role,
                    aksi=f"Operator mengonfirmasi hasil klasifikasi ML tanpa perubahan.{reason_suffix}",
                )
            )

        if category_overridden:
            db.add(
                FeedbackModel(
                    id_aduan=aduan.id,
                    teks_tersensor=aduan.teks_tersensor,
                    kategori_awal=old_category,
                    kategori_koreksi=aduan.kategori,
                    subkategori_koreksi=aduan.subkategori,
                    alasan_koreksi=req.reason,
                    aktor=actor_name,
                    sudah_dilatih=False,
                )
            )

        record_activity(
            db,
            jenis_aktivitas="VERIFIKASI_OVERRIDE",
            entitas_target="aduan",
            id_target=aduan.id,
            ringkasan=f"{actor_name} memverifikasi/mengubah aduan {aduan.id} (status: {aduan.status_verifikasi}, kategori: {aduan.kategori}).",
            detail={"changes": [{"kolom": c, "lama": o, "baru": n} for c, o, n in changes], "alasan": req.reason},
            actor=actor,
        )

        db.commit()
        db.refresh(aduan)

        if category_overridden:
            record_ml_feedback(
                complaint_id=aduan.id,
                raw_text=aduan.teks_tersensor,
                corrected_category=aduan.kategori,
                corrected_subcategory=aduan.subkategori,
                actor=actor_name,
            )

        return aduan


def update_complaint_priority(
    db: Session,
    complaint_id: str,
    req: ComplaintPriorityUpdateRequest,
    actor: Optional[Pengguna] = None,
) -> Aduan:
    with _MUTATION_LOCK:
        aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
        if not aduan:
            raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")
        _claim_version_or_409(db, aduan, req.version)
        actor_name = actor.nama_lengkap if actor else "Operator Dispendik"
        actor_role = actor.peran if actor else "Operator"
        old_prio = aduan.prioritas
        aduan.prioritas = req.priority
        note_txt = f" ({req.note.strip()})" if req.note and req.note.strip() else ""
        db.add(
            RiwayatAduan(
                id_aduan=aduan.id,
                aktor=actor_name,
                peran_aktor=actor_role,
                kolom_diubah="prioritas",
                nilai_lama=old_prio,
                nilai_baru=req.priority,
                aksi=f"Prioritas ditetapkan menjadi {req.priority}{note_txt}.",
            )
        )
        record_activity(
            db,
            jenis_aktivitas="UBAH_PRIORITAS",
            entitas_target="aduan",
            id_target=aduan.id,
            ringkasan=f"{actor_name} mengubah prioritas {aduan.id}: '{old_prio}' → '{req.priority}'{note_txt}.",
            detail={"lama": old_prio, "baru": req.priority, "catatan": req.note},
            actor=actor,
        )
        db.commit()
        db.refresh(aduan)
        return aduan


def update_complaint_status(
    db: Session,
    complaint_id: str,
    req: ComplaintStatusUpdateRequest,
    actor: Optional[Pengguna] = None,
) -> Aduan:
    with _MUTATION_LOCK:
        aduan = db.query(Aduan).filter(Aduan.id == complaint_id).first()
        if not aduan:
            raise HTTPException(status_code=404, detail="Aduan tidak ditemukan.")

        actor_name = actor.nama_lengkap if actor else "Operator Dispendik"
        actor_role = actor.peran if actor else "Operator"
        old_status = aduan.status_tindak_lanjut
        new_status = req.status
        if new_status != old_status and new_status not in VALID_TRANSITIONS.get(old_status, set()):
            raise HTTPException(
                status_code=400,
                detail=f"Transisi status tidak diizinkan: '{old_status}' → '{new_status}'.",
            )

        cv = req.completionVerification or {}
        comp_verified = req.completionVerified if req.completionVerified is not None else bool(cv.get("verified"))
        comp_note = (req.completionNote or cv.get("note") or "").strip()
        comp_photo = (req.completionPhotoUrl or cv.get("photoUrl") or "").strip() or None
        if comp_photo and not comp_photo.startswith("/api/v1/complaints/evidence/"):
            raise HTTPException(
                status_code=400,
                detail="URL bukti foto penyelesaian tidak valid. Unggah foto melalui formulir bukti resmi.",
            )
        action_note = (req.note or req.progressNote or req.returnReason or "").strip()

        # Mandatory Completion Gate
        if new_status == "Selesai":
            if aduan.status_verifikasi == "Perlu Tinjauan":
                raise HTTPException(
                    status_code=400,
                    detail="Aduan yang masih berstatus 'Perlu Tinjauan' wajib diverifikasi operator terlebih dahulu sebelum diselesaikan.",
                )
            unit = req.assignedUnit or aduan.unit_penanggung_jawab
            if not unit:
                raise HTTPException(
                    status_code=400,
                    detail="Unit penanggung jawab wajib ditetapkan sebelum aduan diselesaikan.",
                )
            if not comp_verified or not comp_note:
                raise HTTPException(
                    status_code=400,
                    detail="Mandatory Completion Gate: verifikasi penyelesaian (completionVerified=true) dan catatan penyelesaian wajib diisi.",
                )
            aduan.selesai_terverifikasi = True
            aduan.catatan_penyelesaian = comp_note
            if comp_photo:
                aduan.bukti_foto_url = comp_photo
            aduan.diverifikasi_selesai_oleh = actor_name
            aduan.diverifikasi_selesai_pada = now_wib()

        _claim_version_or_409(db, aduan, req.version)

        if req.assignedUnit:
            aduan.unit_penanggung_jawab = req.assignedUnit

        aduan.status_tindak_lanjut = new_status

        # Catat ke tabel `tindak_lanjut` (progres lapangan) & `riwayat_aduan` (audit sistem)
        db.add(
            TindakLanjut(
                id_aduan=aduan.id,
                petugas=actor_name,
                unit_penanggung_jawab=aduan.unit_penanggung_jawab,
                status_sesudah=new_status,
                catatan_tindakan=action_note or None,
                hasil_penanganan=comp_note or None,
                bukti_foto_url=comp_photo,
                selesai_terverifikasi=(new_status == "Selesai" and comp_verified),
            )
        )
        note_txt = f" Catatan: {action_note or comp_note}" if (action_note or comp_note) else ""
        db.add(
            RiwayatAduan(
                id_aduan=aduan.id,
                aktor=actor_name,
                peran_aktor=actor_role,
                kolom_diubah="status_tindak_lanjut",
                nilai_lama=old_status,
                nilai_baru=new_status,
                aksi=f"Status diubah dari '{old_status}' menjadi '{new_status}'.{note_txt}",
            )
        )
    record_activity(
        db,
        jenis_aktivitas="SELESAIKAN_ADUAN" if new_status == "Selesai" else "TINDAK_LANJUT",
        entitas_target="aduan",
        id_target=aduan.id,
        ringkasan=f"{actor_name} mengubah status {aduan.id}: '{old_status}' → '{new_status}' (Unit: {aduan.unit_penanggung_jawab or '-'}).{note_txt}",
        detail={"lama": old_status, "baru": new_status, "unit": aduan.unit_penanggung_jawab},
        actor=actor,
    )
    db.commit()
    db.refresh(aduan)
    return aduan
