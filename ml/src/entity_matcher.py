"""School & District Entity Extractor + NPSN String Similarity Matcher."""
import json
import re
from pathlib import Path
from typing import Dict, List, Optional

from rapidfuzz import fuzz

DATA_DIR = Path(__file__).resolve().parents[1] / "data"

SURABAYA_KECAMATAN: List[str] = [
    "Asemrowo", "Benowo", "Bubutan", "Bulak", "Dukuh Pakis", "Gayungan",
    "Genteng", "Gubeng", "Gunung Anyar", "Jambangan", "Karang Pilang",
    "Kenjeran", "Krembangan", "Lakarsantri", "Mulyorejo", "Pabean Cantian",
    "Pakal", "Rungkut", "Sambikerep", "Sawahan", "Semampir", "Simokerto",
    "Sukolilo", "Sukomanunggal", "Tambaksari", "Tandes", "Tegalsari",
    "Tenggilis Mejoyo", "Wiyung", "Wonocolo", "Wonokromo",
]

_NPSN_RE = re.compile(r"\b(205\d{5})\b")
_SCHOOL_PHRASE_RE = re.compile(
    r"\b((?:sdn|sd\s+negeri|smpn|smp\s+negeri|sman|sma\s+negeri|smkn|smk\s+negeri)\s+[a-z0-9.\-]+(?:\s+[a-z0-9.\-]+){0,3})",
    re.IGNORECASE,
)
_COMPARISON_SCHOOL_RE = re.compile(
    r"\b(?:tidak\s+seperti|bukan\s+seperti|berbeda\s+dengan|beda\s+dengan|dibandingkan\s+dengan|dibandingkan|dibanding|seperti\s+halnya|layaknya|contohnya|misalnya(?:\s+di)?)\s+((?:sdn|sd\s+negeri|smpn|smp\s+negeri|sman|sma\s+negeri|smkn|smk\s+negeri)\s+[a-z0-9.\-]+(?:\s+[a-z0-9.\-]+){0,3})",
    re.IGNORECASE,
)
_OTHER_SCHOOL_DISCLAIMER_RE = re.compile(
    r"\b(?:berasal\s+dari\s+sekolah\s+lain|terjadi\s+di\s+sekolah\s+lain|bukan\s+di\s+sekolah\s+tersebut|bukan\s+lokasi\s+kejadian|sekolah\s+lain\s+yang\s+belum)\b",
    re.IGNORECASE,
)
_COMPARE_VERB_SCHOOL_RE = re.compile(
    r"\bmembandingkan\b[^.,;\n]{0,45}?\bdi\s+((?:sdn|sd\s+negeri|smpn|smp\s+negeri|sman|sma\s+negeri|smkn|smk\s+negeri)\s+[a-z0-9.\-]+(?:\s+[a-z0-9.\-]+){0,3})",
    re.IGNORECASE,
)
_OUT_OF_SURABAYA_RE = re.compile(
    r"\b(?:(?:kabupaten|kab\.?|kota)\s+(?:sidoarjo|gresik|malang|mojokerto|bangkalan|lamongan|pasuruan|probolinggo|kediri|jombang|tuban|bojonegoro|batu|madiun|jember|banyuwangi|jakarta|bandung|semarang|yogyakarta|denpasar|solo|surakarta))\b",
    re.IGNORECASE,
)
_STOP_AFTER_SCHOOL = {
    "rusak", "bocor", "parah", "kotor", "bau", "yang", "yg", "di", "ke", "dan",
    "sering", "tidak", "gak", "belum", "blm", "sudah", "sdh", "adalah", "ada",
    "kurang", "sangat", "nemen", "mampet", "jebol", "patah", "mahal", "gratis",
    "kondisinya", "kondisi", "fasilitasnya", "fasilitas", "sekarang", "kemarin",
    "hari", "sedang", "masih", "banyak", "semua", "seluruh", "karena", "dengan",
}


def _extract_school_numbers(norm_phrase: str) -> List[str]:
    return [tok for tok in norm_phrase.split() if tok.isdigit()]


def _strip_comparison_schools(text: str) -> tuple:
    """Remove school mentions used solely as comparisons (e.g. 'tidak seperti SMPN 1 Surabaya')."""
    ignored: List[str] = []

    def _repl(match):
        phrase = _normalize_school_phrase(match.group(1))
        if phrase:
            ignored.append(phrase)
        return " "

    raw = str(text or "")
    cleaned = _COMPARISON_SCHOOL_RE.sub(_repl, raw)
    if _OTHER_SCHOOL_DISCLAIMER_RE.search(raw):
        cleaned = _COMPARE_VERB_SCHOOL_RE.sub(_repl, cleaned)
    return cleaned, ignored


def _normalize_school_phrase(text: str) -> str:
    low = re.sub(r"[^a-z0-9\s]", " ", str(text or "").lower())
    low = re.sub(r"\s+", " ", low).strip()
    low = re.sub(r"^sdn\b", "sd negeri", low)
    low = re.sub(r"^smpn\b", "smp negeri", low)
    low = re.sub(r"^sman\b", "sma negeri", low)
    low = re.sub(r"^smkn\b", "smk negeri", low)
    words = []
    for w in low.split():
        if len(words) >= 3 and w in _STOP_AFTER_SCHOOL:
            break
        words.append(w)
    return " ".join(words)


def load_schools(schools_path: Optional[Path] = None) -> List[dict]:
    path = schools_path or (DATA_DIR / "schools_surabaya.json")
    return json.loads(path.read_text(encoding="utf-8"))


def detect_district(raw_text: str, source_location_text: Optional[str] = None) -> Optional[str]:
    haystack = f"{raw_text or ''} {source_location_text or ''}".lower()
    for kec in SURABAYA_KECAMATAN:
        if kec.lower() in haystack:
            return kec
    return None


def match_school_and_scope(
    raw_text: str,
    normalized_text: str,
    source_location_text: Optional[str] = None,
    explicit_npsn: Optional[str] = None,
    explicit_school_name: Optional[str] = None,
    has_ambiguity_cue: bool = False,
    schools: Optional[List[dict]] = None,
) -> Dict[str, object]:
    """Match school entity & NPSN via regex + rapidfuzz; flag multi-branch ambiguous school names."""
    school_list = schools if schools is not None else load_schools()

    # 0. Guard: Out-of-jurisdiction regions outside Kota Surabaya (e.g. Kabupaten Sidoarjo)
    out_region_match = _OUT_OF_SURABAYA_RE.search(f"{raw_text or ''} {source_location_text or ''}")
    if out_region_match and "surabaya" not in (raw_text or "").lower():
        return {
            "objectScope": "Di Luar Kewenangan Wilayah",
            "schoolName": None,
            "npsn": None,
            "kecamatan": None,
            "kelurahan": None,
            "lat": None,
            "lng": None,
            "npsnMatchSimilarity": 0.0,
            "uncertainCandidate": None,
            "ambiguousSchoolCandidates": [],
            "multipleSchoolsDetected": [],
            "districtConflict": None,
            "identityConflict": None,
            "unmatchedSchoolPhrases": [],
            "comparisonSchoolsIgnored": [],
            "outOfRegionDetected": out_region_match.group(0),
        }

    cleaned_raw, ignored_raw = _strip_comparison_schools(raw_text or "")
    cleaned_norm, ignored_norm = _strip_comparison_schools(normalized_text or "")
    comparison_schools_ignored = list(dict.fromkeys(ignored_raw + ignored_norm))

    haystack_raw = f"{cleaned_raw} {source_location_text or ''} {explicit_school_name or ''}"
    haystack_lower = f"{haystack_raw} {cleaned_norm}".lower()

    matched_school = None
    best_similarity = 0.0
    uncertain_candidate = None
    ambiguous_candidates: List[Dict[str, object]] = []
    identity_conflict = None
    unmatched_school_phrases: List[str] = []

    # 1. Explicit NPSN or 8-digit NPSN in text
    npsn_candidates = []
    if explicit_npsn:
        npsn_candidates.append(str(explicit_npsn).strip())
    npsn_candidates.extend(_NPSN_RE.findall(haystack_raw))

    npsn_school = None
    for code in npsn_candidates:
        found = next((s for s in school_list if s["npsn"] == code), None)
        if found:
            npsn_school = found
            break

    # Check if text ALSO explicitly names a different school than the NPSN owner
    named_schools_in_text: List[dict] = []
    seen_named = set()
    for school in school_list:
        if school["npsn"] in seen_named:
            continue
        if school["schoolName"].lower() in haystack_lower or any(
            alias.lower() in haystack_lower for alias in school.get("aliases", [])
        ):
            seen_named.add(school["npsn"])
            named_schools_in_text.append(school)

    if npsn_school is not None:
        npsn_name_low = npsn_school["schoolName"].lower()
        npsn_named_directly = any(s["npsn"] == npsn_school["npsn"] for s in named_schools_in_text)
        conflicting_named = [
            s
            for s in named_schools_in_text
            if s["npsn"] != npsn_school["npsn"]
            and not (
                npsn_named_directly
                and (
                    s["schoolName"].lower() in npsn_name_low
                    or any(a.lower() in npsn_name_low for a in s.get("aliases", []))
                )
            )
        ]
        if conflicting_named:
            # Conflict: NPSN in text belongs to school A, but text names school B!
            identity_conflict = {
                "npsnSchool": f"{npsn_school['schoolName']} ({npsn_school['npsn']})",
                "namedSchool": f"{conflicting_named[0]['schoolName']} ({conflicting_named[0]['npsn']})",
            }
            for sc in [conflicting_named[0], npsn_school]:
                ambiguous_candidates.append(
                    {
                        "npsn": sc["npsn"],
                        "schoolName": sc["schoolName"],
                        "kecamatan": sc.get("kecamatan"),
                        "similarity": 0.90,
                    }
                )
            best_similarity = 0.90
        else:
            matched_school = npsn_school
            best_similarity = 1.0

    # 2. Check for multi-branch ambiguous school phrase (e.g., "SDN Wonokusumo" matching I, IV, V, VI, VII)
    phrases = _SCHOOL_PHRASE_RE.findall(haystack_raw)
    if explicit_school_name:
        phrases.append(explicit_school_name)

    if matched_school is None and not ambiguous_candidates and phrases:
        for phrase in phrases:
            norm_p = _normalize_school_phrase(phrase)
            tokens_p = norm_p.split()
            if len(tokens_p) < 3:
                continue
            # Check progressively shorter prefixes down to 3 tokens (jenjang + negeri + base name)
            # so trailing narrative words never mask multi-branch ambiguity.
            candidate_prefixes = [
                " ".join(tokens_p[:k]) for k in range(len(tokens_p), 2, -1)
            ]
            resolved_this_phrase = False
            for cand_p in candidate_prefixes:
                prefix_matches = []
                for school in school_list:
                    norm_s = _normalize_school_phrase(school["schoolName"])
                    if norm_s == cand_p:
                        prefix_matches.append((school, 1.0))
                    elif norm_s.startswith(cand_p + " "):
                        prefix_matches.append((school, 0.90))
                exact_only = [m for m in prefix_matches if m[1] == 1.0]
                if len(exact_only) == 1:
                    matched_school = exact_only[0][0]
                    best_similarity = 0.99
                    resolved_this_phrase = True
                    break
                if len(prefix_matches) >= 2:
                    # Deduplicate by npsn & keep top 6
                    seen_npsn = set()
                    for sc, sim in sorted(prefix_matches, key=lambda x: (-x[1], x[0]["schoolName"])):
                        if sc["npsn"] in seen_npsn:
                            continue
                        seen_npsn.add(sc["npsn"])
                        ambiguous_candidates.append(
                            {
                                "npsn": sc["npsn"],
                                "schoolName": sc["schoolName"],
                                "kecamatan": sc.get("kecamatan"),
                                "similarity": round(sim, 3),
                            }
                        )
                        if len(ambiguous_candidates) >= 6:
                            break
                    best_similarity = 0.90
                    resolved_this_phrase = True
                    break
            if resolved_this_phrase:
                break

    # 3. Exact school name / alias substring check (collect all distinct matches to detect multi-school reports)
    multiple_schools_detected: List[Dict[str, object]] = []
    if not ambiguous_candidates:
        exact_found: List[dict] = []
        seen_exact = set()
        for school in school_list:
            if school["npsn"] in seen_exact:
                continue
            hit = False
            if school["schoolName"].lower() in haystack_lower:
                hit = True
            else:
                for alias in school.get("aliases", []):
                    if alias.lower() in haystack_lower:
                        hit = True
                        break
            if hit:
                seen_exact.add(school["npsn"])
                exact_found.append(school)

        if matched_school is None and len(exact_found) == 1:
            matched_school = exact_found[0]
            best_similarity = 0.99
        elif len(exact_found) >= 2:
            if matched_school is None:
                matched_school = exact_found[0]
                best_similarity = 0.99
            multiple_schools_detected = [
                {
                    "npsn": sc["npsn"],
                    "schoolName": sc["schoolName"],
                    "kecamatan": sc.get("kecamatan"),
                }
                for sc in exact_found[:5]
            ]

    # 4. Fuzzy String Similarity on extracted school phrases (rapidfuzz)
    if matched_school is None and not ambiguous_candidates and phrases:
        scored_fuzzy = []
        for phrase in phrases:
            p_clean = _normalize_school_phrase(phrase)
            p_nums = _extract_school_numbers(p_clean)
            for school in school_list:
                norm_sc = _normalize_school_phrase(school["schoolName"])
                s_nums = _extract_school_numbers(norm_sc)
                # Guard against fictitious school numbers (e.g. "SMP Negeri 999") matching "SMP Negeri 1"
                if p_nums and s_nums and not (set(p_nums) & set(s_nums)):
                    continue
                targets = [norm_sc] + [
                    _normalize_school_phrase(a) for a in school.get("aliases", [])
                ]
                score = max(fuzz.token_set_ratio(p_clean, t) / 100.0 for t in targets)
                if score >= 0.78:
                    scored_fuzzy.append((school, score))

        scored_fuzzy.sort(key=lambda x: x[1], reverse=True)
        if scored_fuzzy:
            top_sc, top_score = scored_fuzzy[0]
            # Check if multiple distinct schools tie closely at the top
            close_ties = [
                (sc, sc_val)
                for sc, sc_val in scored_fuzzy
                if sc_val >= max(0.82, top_score - 0.04)
            ]
            unique_ties = []
            seen_t = set()
            for sc, sc_val in close_ties:
                if sc["npsn"] not in seen_t:
                    seen_t.add(sc["npsn"])
                    unique_ties.append((sc, sc_val))

            if len(unique_ties) >= 2:
                ambiguous_candidates = [
                    {
                        "npsn": sc["npsn"],
                        "schoolName": sc["schoolName"],
                        "kecamatan": sc.get("kecamatan"),
                        "similarity": round(sc_val, 3),
                    }
                    for sc, sc_val in unique_ties[:6]
                ]
                best_similarity = round(top_score, 3)
            elif top_score >= 0.85:
                matched_school = top_sc
                best_similarity = round(top_score, 3)
            elif top_score >= 0.65:
                uncertain_candidate = {
                    "schoolName": top_sc["schoolName"],
                    "npsn": top_sc["npsn"],
                    "similarity": round(top_score, 3),
                }
                best_similarity = round(top_score, 3)

    # 5. Track mentioned school phrases that were NOT found in master data (e.g. fictitious schools)
    if phrases:
        matched_norms = set()
        for sc in ([matched_school] if matched_school else []) + [
            next((s for s in school_list if s["npsn"] == m["npsn"]), None)
            for m in (multiple_schools_detected + ambiguous_candidates)
        ]:
            if not sc:
                continue
            matched_norms.add(_normalize_school_phrase(sc["schoolName"]))
            for al in sc.get("aliases", []):
                matched_norms.add(_normalize_school_phrase(al))

        for phrase in phrases:
            norm_p = _normalize_school_phrase(phrase)
            if len(norm_p.split()) < 3:
                continue
            is_known = any(
                norm_p == mn or norm_p.startswith(mn + " ") or mn.startswith(norm_p + " ")
                for mn in matched_norms
                if mn
            )
            if not is_known and not ambiguous_candidates:
                clean_label = phrase.strip()
                if clean_label and clean_label not in unmatched_school_phrases:
                    unmatched_school_phrases.append(clean_label)

    # Resolve kecamatan & detect conflict between text district and matched school's district.
    # Strip matched/extracted school names before checking district conflict so a school name
    # containing another district's token (e.g. "SD Negeri Rungkut Menanggal" in Kec. Gunung Anyar)
    # does not trigger a false-positive districtConflict.
    text_district = detect_district(raw_text, source_location_text)

    def _strip_school_phrases(text_val: Optional[str]) -> str:
        cleaned = text_val or ""
        to_strip: List[str] = []
        if matched_school:
            to_strip.append(matched_school["schoolName"])
            to_strip.extend(matched_school.get("aliases", []))
        for cand in ambiguous_candidates:
            if cand.get("schoolName"):
                to_strip.append(cand["schoolName"])
        # Also strip base name without trailing Roman/Arabic numbers (e.g. "SD Negeri Rungkut Menanggal I" -> "SD Negeri Rungkut Menanggal")
        expanded: List[str] = []
        for s in to_strip:
            if not s:
                continue
            expanded.append(s)
            base = re.sub(r"\s+(?:[IVX]+|\d+)(?:\s+SURABAYA)?$", "", s.strip(), flags=re.IGNORECASE).strip()
            if len(base) >= 8:
                expanded.append(base)
        for sp in sorted({s.strip() for s in expanded if s and len(s.strip()) >= 4}, key=len, reverse=True):
            cleaned = re.sub(re.escape(sp), " ", cleaned, flags=re.IGNORECASE)
        return cleaned

    conflict_check_district = detect_district(
        _strip_school_phrases(raw_text),
        _strip_school_phrases(source_location_text),
    )

    district_conflict = None
    if matched_school:
        kecamatan = matched_school.get("kecamatan")
        if conflict_check_district and kecamatan and conflict_check_district.lower() != kecamatan.lower():
            district_conflict = {
                "textDistrict": conflict_check_district,
                "schoolDistrict": kecamatan,
            }
            # Clear final identity when school district conflicts with text district (ask operator to verify)
            if not any(c["npsn"] == matched_school["npsn"] for c in ambiguous_candidates):
                ambiguous_candidates.append(
                    {
                        "npsn": matched_school["npsn"],
                        "schoolName": matched_school["schoolName"],
                        "kecamatan": kecamatan,
                        "similarity": round(best_similarity, 3),
                    }
                )
            matched_school = None
            kecamatan = conflict_check_district
    elif ambiguous_candidates:
        cand_kecs = {c["kecamatan"] for c in ambiguous_candidates if c.get("kecamatan")}
        kecamatan = (
            next(iter(cand_kecs))
            if len(cand_kecs) == 1
            else (conflict_check_district or text_district)
        )
        # Also record districtConflict if text explicitly mentions a district not matching any candidate
        if conflict_check_district and cand_kecs and all(conflict_check_district.lower() != ck.lower() for ck in cand_kecs):
            district_conflict = {
                "textDistrict": conflict_check_district,
                "schoolDistrict": ", ".join(sorted(cand_kecs)),
            }
    else:
        kecamatan = text_district

    if matched_school:
        object_scope = "Sekolah Spesifik"
    elif not has_ambiguity_cue and (
        "kebijakan" in haystack_lower or "kota surabaya" in haystack_lower
    ):
        object_scope = "Tingkat Kota atau Kebijakan"
    elif kecamatan or "wilayah" in haystack_lower or "kecamatan" in haystack_lower:
        object_scope = "Tingkat Wilayah"
    else:
        object_scope = "Belum Teridentifikasi"

    return {
        "objectScope": object_scope,
        "schoolName": matched_school["schoolName"] if matched_school else None,
        "npsn": matched_school["npsn"] if matched_school else None,
        "kecamatan": kecamatan,
        "kelurahan": matched_school["kelurahan"] if matched_school else None,
        "lat": matched_school["lat"] if matched_school else None,
        "lng": matched_school["lng"] if matched_school else None,
        "coordinateStatus": matched_school["coordinateStatus"] if matched_school else None,
        "npsnMatchSimilarity": round(best_similarity, 3),
        "uncertainCandidate": uncertain_candidate,
        "ambiguousSchoolCandidates": ambiguous_candidates,
        "multipleSchoolsDetected": multiple_schools_detected,
        "unmatchedSchoolPhrases": unmatched_school_phrases,
        "comparisonSchoolsIgnored": comparison_schools_ignored,
        "districtConflict": district_conflict,
        "identityConflict": identity_conflict,
    }
