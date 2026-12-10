"""Transparent 4-Factor Priority Scoring Engine (Urgensi 35%, Dampak 30%, Frekuensi 20%, Kewenangan 15%)."""
from typing import Any, Dict, List, Optional

URGENT_CUES = (
    "parah", "darurat", "segera", "membahayakan", "luka", "ancaman",
    "berulang", "sudah 3 minggu", "sudah sebulan", "dipaksa", "pungli",
)
SAFETY_HAZARD_CUES = (
    "plafon retak", "plafon ambrol", "plafon jebol", "rangka turun",
    "rangka kayu", "serpihan jatuh", "serpihan sudah jatuh", "atap roboh", "atap ambruk",
    "dinding retak", "tembok retak", "rawan roboh", "hampir roboh", "hampir runtuh",
    "korsleting", "kabel terkelupas", "kabel listrik terkelupas", "kabel listrik",
    "berpotensi tersentuh", "tersengat listrik",
    "jatuh di dekat siswa", "menimpa siswa", "membahayakan keselamatan",
    "turun miring", "retak panjang", "runtuh",
)
MINOR_DISRUPTION_CUES = (
    "tetap berjalan", "masih dapat berjalan", "tidak mengganggu aktivitas",
    "tidak mengganggu kegiatan", "gangguan terbatas", "rusak ringan",
)
WIDESPREAD_REPEAT_CUES = (
    "dilaporkan berulang kali", "berulang kali oleh banyak", "banyak keluarga",
    "banyak orang tua", "banyak wali murid", "melibatkan banyak sekolah",
)
ALLEGATION_CUES = (
    "menduga", "dugaan", "katanya", "kabarnya", "belum terbukti",
    "desas desus", "isu", "gosip", "mendengar kabar", "dengar dengar",
)


def _score_single_category(
    category: str,
    normalized_text: str,
    registry: List[Dict[str, Any]],
    has_school: bool,
    has_ambiguity_cue: bool,
    related_count: int = 0,
) -> Dict[str, Any]:
    meta = next((c for c in registry if c["name"] == category), None) or {
        "baseUrgency": 60,
        "baseImpact": 60,
        "authorityLabel": "Dinas Pendidikan Kota Surabaya",
        "crossAgency": False,
        "assignedUnit": "Sekretariat & Layanan Umum",
    }

    urgency = int(meta.get("baseUrgency", 60))
    impact = int(meta.get("baseImpact", 60))
    is_allegation = any(cue in normalized_text for cue in ALLEGATION_CUES)
    has_safety_hazard = any(cue in normalized_text for cue in SAFETY_HAZARD_CUES)
    is_minor_disruption = any(cue in normalized_text for cue in MINOR_DISRUPTION_CUES)
    has_widespread_repeat = any(cue in normalized_text for cue in WIDESPREAD_REPEAT_CUES)

    if is_allegation:
        urgency = max(45, urgency - 12)
    elif has_safety_hazard:
        urgency = min(98, urgency + 10)
        impact = min(96, impact + 6)
    elif is_minor_disruption:
        urgency = max(45, urgency - 28)
        impact = max(45, impact - 22)
    elif any(cue in normalized_text for cue in URGENT_CUES):
        urgency = min(98, urgency + 5)

    if has_widespread_repeat and not is_allegation and not is_minor_disruption:
        urgency = max(min(98, urgency + 10), 82)
        impact = max(min(96, impact + 14), 84)

    if "banyak siswa" in normalized_text or "seluruh siswa" in normalized_text or "beberapa siswa" in normalized_text:
        impact = min(96, impact + 4)

    freq_score = min(95, 55 + int(related_count) * 10)
    if has_widespread_repeat and not is_allegation:
        freq_score = max(freq_score, 85)
    cross_agency = bool(meta.get("crossAgency", False))
    authority_unclear = (not has_school) and has_ambiguity_cue
    authority_score = 72 if authority_unclear else (92 if cross_agency else 90)
    authority_label = (
        "Perlu klarifikasi kewenangan (Operator)"
        if authority_unclear
        else meta.get("authorityLabel", "Dinas Pendidikan Kota Surabaya")
    )

    priority_score = round(
        0.35 * urgency + 0.30 * impact + 0.20 * freq_score + 0.15 * authority_score,
        1,
    )
    priority = (
        "Tinggi" if priority_score >= 82.0 else "Sedang" if priority_score >= 65.0 else "Rendah"
    )
    return {
        "category": category,
        "priority": priority,
        "priorityScore": priority_score,
        "urgency": urgency,
        "impact": impact,
        "freqScore": freq_score,
        "authorityScore": authority_score,
        "authorityLabel": authority_label,
        "authorityUnclear": authority_unclear,
        "crossAgency": cross_agency,
        "isAllegation": is_allegation,
        "hasSafetyHazard": has_safety_hazard,
        "assignedUnit": meta.get("assignedUnit", "Sekretariat & Layanan Umum"),
    }


def compute_priority(
    category: str,
    normalized_text: str,
    registry: List[Dict[str, Any]],
    has_school: bool,
    has_ambiguity_cue: bool,
    related_count: int = 0,
    detected_categories: Optional[List[str]] = None,
) -> Dict[str, Any]:
    cats_to_eval = [category]
    for c in (detected_categories or []):
        if c and c not in cats_to_eval:
            cats_to_eval.append(c)

    scored_list = [
        _score_single_category(
            category=cat,
            normalized_text=normalized_text,
            registry=registry,
            has_school=has_school,
            has_ambiguity_cue=has_ambiguity_cue,
            related_count=related_count,
        )
        for cat in cats_to_eval
    ]
    # Overall priority reflects the highest-risk issue among all detected categories (never flattened)
    dominant = max(scored_list, key=lambda x: x["priorityScore"])
    escalated_by_multi = dominant["category"] != category

    urgency_reason = (
        f"Masih berupa dugaan/informasi belum terverifikasi untuk kategori {dominant['category']}; urgensi disesuaikan sambil menunggu klarifikasi."
        if dominant["isAllegation"]
        else (
            f"Terdeteksi indikator risiko keselamatan fisik/siswa pada kategori {dominant['category']}."
            if dominant["hasSafetyHazard"]
            else (
                f"Prioritas mengikuti isu berisiko tertinggi ({dominant['category']}) dari laporan multi-isu."
                if escalated_by_multi
                else f"Tingkat urgensi awal untuk kategori {dominant['category']}."
            )
        )
    )

    return {
        "priority": dominant["priority"],
        "priorityScore": dominant["priorityScore"],
        "isUnverifiedAllegation": dominant["isAllegation"],
        "hasSafetyHazard": dominant["hasSafetyHazard"],
        "assignedUnit": dominant["assignedUnit"],
        "issuePriorities": [
            {
                "category": s["category"],
                "priority": s["priority"],
                "priorityScore": s["priorityScore"],
            }
            for s in scored_list
        ],
        "priorityBreakdown": {
            "formula": "0.35 * urgensi + 0.30 * dampak + 0.20 * frekuensi + 0.15 * kewenangan",
            "dominantCategory": dominant["category"],
            "authorityLabel": dominant["authorityLabel"],
            "crossAgency": dominant["crossAgency"],
            "factors": [
                {
                    "key": "urgensi",
                    "weight": 0.35,
                    "score": dominant["urgency"],
                    "reason": urgency_reason,
                },
                {
                    "key": "dampak",
                    "weight": 0.30,
                    "score": dominant["impact"],
                    "reason": (
                        "Risiko langsung terhadap keselamatan peserta didik dan aktivitas belajar."
                        if dominant["hasSafetyHazard"]
                        else "Estimasi dampak terhadap peserta didik dan layanan pendidikan."
                    ),
                },
                {
                    "key": "frekuensi",
                    "weight": 0.20,
                    "score": dominant["freqScore"],
                    "reason": (
                        f"Terdapat {related_count} laporan terkait pada sekolah atau kategori serupa."
                        if related_count > 0
                        else "Laporan baru tanpa pola berulang sebelumnya."
                    ),
                },
                {
                    "key": "kewenangan",
                    "weight": 0.15,
                    "score": dominant["authorityScore"],
                    "reason": (
                        "Kewenangan penanganan belum dapat dipastikan, membutuhkan klarifikasi operator."
                        if dominant["authorityUnclear"]
                        else (
                            f"Memerlukan koordinasi {dominant['authorityLabel']}."
                            if dominant["crossAgency"]
                            else "Berada di bawah kewenangan Dinas Pendidikan Kota Surabaya."
                        )
                    ),
                },
            ],
        },
    }
