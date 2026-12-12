"""Main Facade: LenteraPredictor — Dual-Integration Entry Point for Backend & HTTP API."""
import json
import re
from datetime import datetime, timezone, timedelta
from pathlib import Path
from typing import Any, Dict, List, Optional

from .classifier import (
    LenteraClassifier,
    load_categories_registry,
    save_categories_registry,
)
from .duplicate_detector import detect_potential_duplicate
from .entity_matcher import load_schools, match_school_and_scope
from .preprocessor import preprocess_text
from .priority_scorer import compute_priority

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
FEEDBACK_PATH = DATA_DIR / "feedback_labels.jsonl"
WIB = timezone(timedelta(hours=7))

PRAISE_PHRASES = (
    "apresiasi", "sangat bagus", "pelayanan bagus", "pelayanan memuaskan",
    "pelayanan pendidikan yang ramah", "ramah dan cepat", "ramah dan jelas",
    "sangat membantu", "puas", "mantap", "hebat", "salut", "keren",
    "semoga dipertahankan", "terima kasih kepada petugas",
    "terima kasih banyak kepada pihak sekolah", "terima kasih banyak kepada guru",
    "terima kasih atas pelayanan", "tidak ada keluhan",
    "tidak sedang mengajukan keluhan", "hanya ingin menyampaikan apresiasi",
)
NO_COMPLAINT_PHRASES = (
    "tidak ada keluhan",
    "tidak sedang mengajukan keluhan",
    "bukan keluhan",
    "hanya ingin menyampaikan apresiasi",
)
COMPLAINT_CUES = (
    "rusak", "bocor", "mampet", "jebol", "roboh", "retak", "patah", "copot", "ambrol",
    "banjir", "mati", "hancur", "pungli", "pungutan", "iuran", "tarikan", "uang gedung",
    "bully", "perundungan", "dipukul", "pemukulan", "mengancam", "ancaman", "ejek",
    "ejekan", "hina", "hinaan", "kasar", "intimidasi", "diskriminasi", "terlambat",
    "telat", "jarang", "tidak masuk", "tidak hadir", "tidak berfungsi", "tidak mengalir",
    "tidak bisa dikunci", "tidak dapat dikunci", "tidak jelas", "tidak ramah",
    "belum cair", "belum diterima", "belum masuk", "belum selesai", "belum bisa diambil",
    "belum dibagikan", "belum diumumkan", "belum diperbaiki", "belum tersedia",
    "masalah", "keluhan", "keberatan", "parah", "ditahan", "error", "macet",
    "kotor", "bau", "mahal", "berubah ubah", "berubah mendadak", "kosong",
    "terpotong", "salah", "tertukar", "kurang transparan", "sulit ditemukan",
    "mengadu", "ngadu", "lapor",
)
INFO_REQUEST_PHRASES = (
    "informasi yang saya cari", "belum tercantum pada pilihan kategori",
    "belum ada di pilihan kategori", "belum sesuai dengan pilihan kategori",
    "mohon arahan kanal", "bertanya tentang layanan", "informasi kontak layanan",
    "pertanyaan umum", "jadwal layanan konsultasi", "jam layanan konsultasi",
    "jadwal konsultasi", "meminta informasi jadwal",
    "panduan resmi mengenai prosedur", "tautan resmi untuk mengajukan pertanyaan",
    "menanyakan kanal resmi", "saran umum tanpa melaporkan",
)
SUBSTANTIVE_PROBLEM_CUES = (
    "rusak", "bocor", "mampet", "jebol", "roboh", "retak", "patah", "copot", "ambrol",
    "banjir", "pungli", "pungutan", "iuran", "tarikan", "uang gedung", "harga mahal",
    "bully", "perundungan", "dipukul", "pemukulan", "mengancam", "ancaman", "ejekan",
    "hinaan", "terlambat", "telat", "jarang masuk", "tidak masuk", "tidak hadir",
    "ditahan", "belum cair", "belum diterima", "belum masuk", "belum selesai",
    "belum dibagikan", "error", "zonasi", "afirmasi", "pendaftaran siswa", "mutasi",
    "ijazah", "rapor", "legalisir", "bantuan pendidikan", "beasiswa",
    "kotor", "bau", "kasar", "bentak", "dicubit", "dikeplak", "digebuki", "dipoyoki",
    "intimidasi", "diskriminasi",
)


def _now_wib_iso() -> str:
    return datetime.now(WIB).isoformat(timespec="seconds")


class LenteraPredictor:
    """Standalone NLP + ML Predictor aligned 100% with docs/DATA_CONTRACT.md."""

    def __init__(
        self,
        model_path: Optional[Path] = None,
        registry_path: Optional[Path] = None,
        schools_path: Optional[Path] = None,
        feedback_path: Optional[Path] = None,
    ):
        self.registry_path = registry_path or (DATA_DIR / "categories_registry.json")
        self.schools_path = schools_path or (DATA_DIR / "schools_surabaya.json")
        self.feedback_path = feedback_path or FEEDBACK_PATH
        self.classifier = LenteraClassifier(
            model_path=model_path,
            registry_path=self.registry_path,
        )
        self.schools = load_schools(self.schools_path)

    def reload(self) -> None:
        self.classifier.reload()
        self.schools = load_schools(self.schools_path)

    def predict(
        self,
        raw_text: str,
        channel: str = "WargaKu",
        source_location_text: Optional[str] = None,
        explicit_npsn: Optional[str] = None,
        explicit_school_name: Optional[str] = None,
        existing_complaints: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        prep = preprocess_text(raw_text)

        # Guard #68 & #70: Spam / test-system phrases / numbers-only / gibberish input
        if prep["isSpamOrLowSignal"]:
            msg_type = "test_or_spam" if prep.get("isTestOrSpamPhrase") else "low_signal"
            spam_reason = (
                "Pesan terdeteksi sebagai uji coba sistem atau pengiriman spam berulang, tidak diproses sebagai aduan substantif."
                if msg_type == "test_or_spam"
                else "Teks laporan hanya berisi angka/simbol atau tidak bermakna, perlu pemeriksaan operator."
            )
            prio_low = compute_priority(
                category="Lainnya",
                normalized_text=prep["normalized"],
                registry=self.classifier.registry,
                has_school=False,
                has_ambiguity_cue=True,
                related_count=0,
            )
            return {
                "channel": channel,
                "rawText": prep["maskedText"] if prep["piiRedacted"] else raw_text,
                "messageType": msg_type,
                "category": "Lainnya",
                "subcategory": "Permasalahan di luar kategori yang tersedia",
                "secondaryCategory": None,
                "secondarySubcategory": None,
                "detectedCategories": ["Lainnya"],
                "confidenceScore": 0.25,
                "confidenceTier": "Rendah",
                "verificationStatus": "Perlu Tinjauan",
                "verificationReasons": [spam_reason],
                "isSpamOrLowSignal": True,
                "isAppreciation": False,
                "isInformationRequest": False,
                "isUnverifiedAllegation": False,
                "objectScope": "Belum Teridentifikasi",
                "schoolName": None,
                "npsn": None,
                "ambiguousSchoolCandidates": [],
                "multipleSchoolsDetected": [],
                "districtConflict": None,
                "kecamatan": None,
                "kelurahan": None,
                "lat": None,
                "lng": None,
                "priority": prio_low["priority"],
                "priorityScore": prio_low["priorityScore"],
                "priorityBreakdown": prio_low["priorityBreakdown"],
                "assignedUnit": prio_low["assignedUnit"],
                "potentialDuplicateOf": None,
                "duplicateSimilarity": None,
                "extractedDates": prep.get("extractedDates", []),
                "extractedAmounts": prep.get("extractedAmounts", []),
                "nlpTrace": {
                    "calibrationMethod": "CalibratedClassifierCV (sigmoid)",
                    "piiRedacted": prep["piiRedacted"],
                    "caseFolded": prep["caseFolded"],
                    "normalized": prep["normalized"],
                    "tokens": prep["tokens"][:15],
                    "stemmed": prep["stemmed"][:15],
                    "extractedDates": prep.get("extractedDates", []),
                    "extractedAmounts": prep.get("extractedAmounts", []),
                    "tfidfTopTerms": [],
                    "svmProbabilities": [],
                    "npsnMatchSimilarity": 0.0,
                },
            }

        # Guard #19: Detect pure appreciation / praise (not a complaint ending with polite "Terima kasih.")
        norm_text = prep["normalized"]
        norm_for_complaint_check = norm_text
        for nc_phrase in NO_COMPLAINT_PHRASES:
            norm_for_complaint_check = norm_for_complaint_check.replace(nc_phrase, " ")
        # Ignore generic formal greeting "izin menyampaikan laporan" / "mohon izin menyampaikan aduan"
        # only when accompanied by explicit praise and no actual problem cues
        norm_for_complaint_check = (
            norm_for_complaint_check
            .replace("izin menyampaikan laporan", " ")
            .replace("mohon ijin menyampaikan aduan", " ")
            .replace("mohon izin menyampaikan aduan", " ")
            .replace("tindak lanjutnya kepada pelapor", " ")
            .replace("ingin melaporkan kondisi", " ")
        )
        is_appreciation = any(p in norm_text for p in PRAISE_PHRASES) and not any(
            re.search(rf"\b{re.escape(c)}\b", norm_for_complaint_check) for c in COMPLAINT_CUES
        )

        # Gate: Detect information request / non-substantive inquiry BEFORE category classification
        is_information_request = any(p in norm_text for p in INFO_REQUEST_PHRASES) and not any(
            c in norm_text for c in SUBSTANTIVE_PROBLEM_CUES
        )

        # First pass entity extraction (to know whether a school is identified)
        entity_initial = match_school_and_scope(
            raw_text=raw_text,
            normalized_text=prep["normalized"],
            source_location_text=source_location_text,
            explicit_npsn=explicit_npsn,
            explicit_school_name=explicit_school_name,
            has_ambiguity_cue=False,
            schools=self.schools,
        )
        has_school = entity_initial["npsn"] is not None

        # Classification + ambiguity detection (route pure information requests & pure appreciation to Lainnya)
        if is_information_request or is_appreciation:
            cls = {
                "category": "Lainnya",
                "subcategory": (
                    "Apresiasi / umpan balik positif (bukan aduan)"
                    if is_appreciation
                    else "Permasalahan di luar kategori yang tersedia"
                ),
                "secondaryCategory": None,
                "secondarySubcategory": None,
                "detectedCategories": ["Lainnya"],
                "confidenceScore": 0.84 if is_appreciation else 0.54,
                "confidenceTier": "Tinggi" if is_appreciation else "Rendah",
                "hasAmbiguityCue": False,
                "isMultiIssue": False,
                "isHybridFallback": False,
                "svmProbabilities": [{"category": "Lainnya", "score": 0.84 if is_appreciation else 0.54}],
                "tfidfTopTerms": self.classifier._extract_top_tfidf_terms(prep["stemmedText"]),
            }
        else:
            cls = self.classifier.predict(
                stemmed_text=prep["stemmedText"],
                normalized_text=prep["normalized"],
                has_school=has_school,
            )

        # Finalize scope considering ambiguity cues
        entity = (
            match_school_and_scope(
                raw_text=raw_text,
                normalized_text=prep["normalized"],
                source_location_text=source_location_text,
                explicit_npsn=explicit_npsn,
                explicit_school_name=explicit_school_name,
                has_ambiguity_cue=cls["hasAmbiguityCue"],
                schools=self.schools,
            )
            if cls["hasAmbiguityCue"] and not has_school
            else entity_initial
        )

        # Related count & duplicate detection
        existing = existing_complaints or []
        related_count = sum(
            1
            for c in existing
            if (entity["npsn"] and c.get("npsn") == entity["npsn"])
            or c.get("category") == cls["category"]
        )
        dup_info = detect_potential_duplicate(
            stemmed_text=prep["stemmedText"],
            category=cls["category"],
            npsn=entity["npsn"],
            existing_complaints=existing,
        )

        # Transparent 4-factor priority scoring (cap information requests & appreciation at Rendah;
        # for multi-issue reports, overall priority reflects the highest-risk detected issue)
        is_non_complaint = is_information_request or is_appreciation
        prio = compute_priority(
            category="Lainnya" if is_non_complaint else cls["category"],
            normalized_text=prep["normalized"],
            registry=self.classifier.registry,
            has_school=has_school,
            has_ambiguity_cue=cls["hasAmbiguityCue"],
            related_count=0 if is_non_complaint else related_count,
            detected_categories=["Lainnya"] if is_non_complaint else cls.get("detectedCategories"),
        )
        if is_non_complaint and prio["priority"] != "Rendah":
            prio["priority"] = "Rendah"
            prio["priorityScore"] = min(prio["priorityScore"], 60.0)

        # Explicit verification reasons for Human-in-the-Loop triage
        reasons: List[str] = []
        multi_schools = entity.get("multipleSchoolsDetected") or []
        unmatched_schools = entity.get("unmatchedSchoolPhrases") or []
        comparison_schools = entity.get("comparisonSchoolsIgnored") or []
        district_conflict = entity.get("districtConflict")
        identity_conflict = entity.get("identityConflict")

        is_allegation = bool(prio.get("isUnverifiedAllegation"))
        if is_allegation:
            reasons.append(
                "Laporan memuat dugaan atau informasi yang belum terbukti langsung; skor prioritas disesuaikan dan memerlukan klarifikasi operator."
            )
        if is_information_request:
            reasons.append(
                "Terindikasi sebagai permintaan informasi atau pertanyaan umum (bukan aduan masalah substantif), diarahkan ke Lainnya untuk arahan operator."
            )
        if is_appreciation:
            reasons.append(
                "Terindikasi sebagai apresiasi atau pujian (bukan aduan permasalahan), perlu verifikasi operator."
            )
        if identity_conflict:
            reasons.append(
                f"Konflik identitas sekolah: NPSN merujuk ke {identity_conflict['npsnSchool']}, sedangkan teks menyebut {identity_conflict['namedSchool']}. Identitas final dikosongkan untuk verifikasi operator."
            )
        if len(multi_schools) >= 2:
            names = ", ".join(s["schoolName"] for s in multi_schools)
            reasons.append(
                f"Laporan menyebut lebih dari satu sekolah sekaligus ({names}), perlu penentuan sekolah utama oleh operator."
            )
        if unmatched_schools:
            unmatched_str = ", ".join(unmatched_schools)
            reasons.append(
                f"Nama sekolah tidak terdaftar di master data ({unmatched_str}); NPSN dan koordinat dikosongkan untuk verifikasi operator."
            )
        if comparison_schools and not has_school:
            comp_str = ", ".join(comparison_schools)
            reasons.append(
                f"Nama sekolah yang disebut hanya sebagai pembanding ({comp_str}) tidak ditetapkan sebagai lokasi kejadian."
            )
        if entity.get("outOfRegionDetected"):
            reasons.append(
                f"Lokasi berada di luar wilayah kewenangan Dinas Pendidikan Kota Surabaya ({entity['outOfRegionDetected']}), perlu dirujuk ke instansi wilayah terkait."
            )
        if district_conflict:
            reasons.append(
                f"Konflik lokasi: teks menyebut Kec. {district_conflict['textDistrict']}, sedangkan sekolah tercatat di Kec. {district_conflict['schoolDistrict']}. Identitas final dikosongkan untuk verifikasi operator."
            )
        if prep["piiRedacted"]:
            reasons.append(
                "Terdeteksi nomor telepon/NIK dalam teks (otomatis disensor sebelum pemrosesan ML untuk perlindungan privasi)."
            )

        if cls["category"] == "Lainnya":
            if not is_appreciation and cls["confidenceScore"] >= 0.60:
                cls["confidenceScore"] = 0.54
                cls["confidenceTier"] = "Rendah"
            reasons.append(
                "Masuk kategori Lainnya (di luar 8 taksonomi utama), wajib ditinjau operator untuk memastikan pengelompokan."
            )
        if cls["confidenceScore"] < 0.80:
            pct = f"{cls['confidenceScore'] * 100:.1f}".replace(".", ",")
            reasons.append(
                f"Keyakinan klasifikasi {cls['confidenceTier'].lower()} ({pct}%), perlu konfirmasi kategori oleh operator."
            )
        if cls["isHybridFallback"]:
            reasons.append(
                "Menggunakan deteksi awal kategori baru (belum dilatih penuh di model SVM), wajib dikonfirmasi operator."
            )
        if cls["isMultiIssue"]:
            if cls.get("secondaryCategory"):
                reasons.append(
                    f"Terdeteksi lebih dari satu isu (kategori tambahan: {cls['secondaryCategory']}), perlu peninjauan operator."
                )
            else:
                reasons.append(
                    "Terdapat indikasi lebih dari satu permasalahan dalam teks aduan."
                )
        ambiguous_schools = entity.get("ambiguousSchoolCandidates") or []
        if ambiguous_schools:
            preview = ", ".join(c["schoolName"] for c in ambiguous_schools[:3])
            extra = f" (+{len(ambiguous_schools) - 3} lainnya)" if len(ambiguous_schools) > 3 else ""
            reasons.append(
                f"Nama sekolah merujuk pada beberapa satuan pendidikan ({preview}{extra}). Operator perlu memilih NPSN yang tepat."
            )
        elif not has_school and ("sekolah" in prep["normalized"] or "kelas" in prep["normalized"]):
            reasons.append(
                "Lokasi atau nama satuan pendidikan (NPSN) belum teridentifikasi secara spesifik."
            )
        if entity.get("uncertainCandidate"):
            cand = entity["uncertainCandidate"]
            reasons.append(
                f"Kandidat sekolah mirip {cand['schoolName']} (NPSN {cand['npsn']}, kemiripan {int(cand['similarity']*100)}%) perlu konfirmasi."
            )
        if cls["hasAmbiguityCue"]:
            reasons.append(
                "Terdapat ketidakjelasan konteks atau kewenangan penanganan, membutuhkan klarifikasi operator."
            )
        if dup_info:
            reasons.append(
                f"Diduga mirip dengan laporan {dup_info['duplicateOfId']} (kemiripan {int(dup_info['similarity']*100)}%, tidak digabung otomatis)."
            )

        needs_review = (
            cls["category"] == "Lainnya"
            or is_information_request
            or is_appreciation
            or is_allegation
            or identity_conflict is not None
            or len(ambiguous_schools) > 0
            or len(multi_schools) >= 2
            or len(unmatched_schools) > 0
            or district_conflict is not None
            or cls["confidenceTier"] != "Tinggi"
            or cls["hasAmbiguityCue"]
            or cls["isMultiIssue"]
            or cls["isHybridFallback"]
            or (not has_school and "sekolah" in prep["normalized"])
        )
        verification_status = "Perlu Tinjauan" if needs_review else "Menunggu Verifikasi"

        message_type = (
            "information_request"
            if is_information_request
            else "appreciation"
            if is_appreciation
            else "complaint"
        )

        safe_raw_text = prep["maskedText"] if prep["piiRedacted"] else raw_text

        return {
            "channel": channel,
            "rawText": safe_raw_text,
            "messageType": message_type,
            "category": cls["category"],
            "subcategory": cls["subcategory"],
            "secondaryCategory": cls.get("secondaryCategory"),
            "secondarySubcategory": cls.get("secondarySubcategory"),
            "detectedCategories": cls.get("detectedCategories", [cls["category"]]),
            "confidenceScore": cls["confidenceScore"],
            "confidenceTier": cls["confidenceTier"],
            "verificationStatus": verification_status,
            "verificationReasons": reasons,
            "isSpamOrLowSignal": False,
            "isAppreciation": is_appreciation,
            "isInformationRequest": is_information_request,
            "isUnverifiedAllegation": is_allegation,
            "objectScope": entity["objectScope"],
            "schoolName": entity["schoolName"],
            "npsn": entity["npsn"],
            "ambiguousSchoolCandidates": ambiguous_schools,
            "multipleSchoolsDetected": multi_schools,
            "unmatchedSchoolPhrases": unmatched_schools,
            "comparisonSchoolsIgnored": comparison_schools,
            "districtConflict": district_conflict,
            "identityConflict": identity_conflict,
            "kecamatan": entity["kecamatan"],
            "kelurahan": entity["kelurahan"],
            "lat": entity["lat"],
            "lng": entity["lng"],
            "priority": prio["priority"],
            "priorityScore": prio["priorityScore"],
            "issuePriorities": prio.get("issuePriorities", []),
            "priorityBreakdown": prio["priorityBreakdown"],
            "assignedUnit": prio["assignedUnit"],
            "potentialDuplicateOf": dup_info["duplicateOfId"] if dup_info else None,
            "duplicateSimilarity": dup_info["similarity"] if dup_info else None,
            "extractedDates": prep.get("extractedDates", []),
            "extractedAmounts": prep.get("extractedAmounts", []),
            "nlpTrace": {
                "calibrationMethod": "CalibratedClassifierCV (sigmoid)",
                "piiRedacted": prep["piiRedacted"],
                "maskedText": prep["maskedText"] if prep["piiRedacted"] else None,
                "caseFolded": prep["caseFolded"],
                "normalized": prep["normalized"],
                "tokens": prep["tokens"][:15],
                "stemmed": prep["stemmed"][:15],
                "extractedDates": prep.get("extractedDates", []),
                "extractedAmounts": prep.get("extractedAmounts", []),
                "tfidfTopTerms": cls["tfidfTopTerms"],
                "svmProbabilities": cls["svmProbabilities"],
                "npsnMatchSimilarity": entity["npsnMatchSimilarity"],
            },
        }

    def record_feedback(
        self,
        raw_text: str,
        category: str,
        subcategory: str,
        verified_by: str = "Operator Dispendik",
        channel: str = "WargaKu",
    ) -> Dict[str, Any]:
        """Store operator-verified correction into feedback_labels.jsonl for future retraining."""
        entry = {
            "raw_text": str(raw_text).strip(),
            "category": str(category).strip(),
            "subcategory": str(subcategory).strip(),
            "channel": channel,
            "verified_by": verified_by,
            "verified_at": _now_wib_iso(),
        }
        self.feedback_path.parent.mkdir(parents=True, exist_ok=True)
        with self.feedback_path.open("a", encoding="utf-8") as f:
            f.write(json.dumps(entry, ensure_ascii=False) + "\n")
        return entry

    def register_category(
        self,
        name: str,
        subcategories: List[str],
        keywords: List[str],
        seed_examples: Optional[List[str]] = None,
        base_urgency: int = 70,
        base_impact: int = 70,
        authority_label: str = "Dinas Pendidikan Kota Surabaya",
        cross_agency: bool = False,
        assigned_unit: str = "Sekretariat & Layanan Umum",
    ) -> Dict[str, Any]:
        """Register a new Pimpinan category into categories_registry.json + optional seed examples."""
        registry = load_categories_registry(self.registry_path)
        clean_name = name.strip()
        if any(c["name"].lower() == clean_name.lower() for c in registry):
            raise ValueError(f"Kategori '{clean_name}' sudah terdaftar.")

        clean_subs = [s.strip() for s in subcategories if s.strip()] or ["Umum"]
        new_entry = {
            "name": clean_name,
            "isDefault": False,
            "subcategories": clean_subs,
            "subcategoryKeywords": {clean_subs[0]: [k.strip().lower() for k in keywords if k.strip()]},
            "keywords": [k.strip().lower() for k in keywords if k.strip()],
            "baseUrgency": base_urgency,
            "baseImpact": base_impact,
            "authorityLabel": authority_label,
            "crossAgency": cross_agency,
            "assignedUnit": assigned_unit,
        }
        registry.append(new_entry)
        save_categories_registry(registry, self.registry_path)

        # Save optional seed examples straight into feedback bank so retrain() can learn them
        saved_seeds = 0
        for ex in seed_examples or []:
            if len(str(ex).strip()) >= 10:
                self.record_feedback(
                    raw_text=str(ex).strip(),
                    category=clean_name,
                    subcategory=clean_subs[0],
                    verified_by="Pimpinan (Seed Kategori Baru)",
                )
                saved_seeds += 1

        self.classifier.reload()
        return {"category": new_entry, "seedExamplesSaved": saved_seeds}
