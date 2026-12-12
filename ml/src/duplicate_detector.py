"""TF-IDF Cosine Similarity Duplicate Indicator (Flags Only, Never Auto-Merges)."""
import re
from typing import Any, Dict, List, Optional

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .preprocessor import preprocess_text

# Concept-level canonicalization so cross-channel paraphrases share semantic anchors
_CONCEPT_MAP = (
    (r"\b(bahan pelajaran|bahan belajar|bahan ajar|materi pembelajaran|materi pelajaran|materi kelas)\b", "materi_ajar"),
    (r"\b(memperoleh|mendapatkan|menerima|dapat|diberikan|dibagikan)\b", "terima_bagi"),
    (r"\b(anak anak|anak|murid|peserta didik|pelajar|siswa)\b", "siswa"),
    (r"\b(kamar mandi|wc|sanitasi|kakus|toilet)\b", "toilet"),
    (r"\b(tarikan|iuran|uang gedung|uang pangkal|sumbangan wajib|biaya tambahan|pungutan liar|pungutan tidak resmi|pungli)\b", "pungutan"),
    (r"\b(terlambat|telat|jarang masuk|tidak masuk|tidak hadir|absen|bolos)\b", "kehadiran_guru"),
    (r"\b(diejek|dihina|didorong|dipukul|dibully|bully|bullying|dipermalukan|intimidasi|perundungan)\b", "perundungan"),
    (r"\b(beberapa kali pertemuan|beberapa pertemuan|berulang kali|terus menerus|sering)\b", "berulang"),
    (r"\b(bocor|rembes|air masuk)\b", "bocor"),
    (r"\b(plafon|langit langit|atap)\b", "atap_plafon"),
    (r"\b(ijazah|rapor|skl|surat keterangan lulus)\b", "dokumen_lulus"),
    (r"\b(beasiswa|pip|kip|bopda|subsidi|bantuan siswa|bantuan pendidikan)\b", "bantuan_dana"),
    (r"\b(zonasi|jarak rumah|radius|domisili)\b", "zonasi"),
)

_BOILERPLATE_RE = re.compile(
    r"\b(?:sd|smp|sma|smk)\s+negeri\s+\w+(?:\s+surabaya)?\b|\bsurabaya\b|\bselamat\s+(?:pagi|siang|sore|malam)\b|\bmohon\s+izin\b|\bizin\s+melaporkan\b|\bsaya\s+ingin\s+melaporkan\b",
    re.IGNORECASE,
)


def _canonicalize_for_dup(text: str) -> str:
    s = _BOILERPLATE_RE.sub(" ", text.lower())
    for pat, repl in _CONCEPT_MAP:
        s = re.sub(pat, repl, s)
    return " ".join(s.split())


def detect_potential_duplicate(
    stemmed_text: str,
    category: str,
    npsn: Optional[str],
    existing_complaints: Optional[List[Dict[str, Any]]] = None,
) -> Optional[Dict[str, Any]]:
    """Return closest duplicate candidate if cosine similarity passes threshold, else None."""
    if not existing_complaints or not stemmed_text.strip():
        return None

    candidates = []
    for item in existing_complaints:
        item_text = item.get("rawText") or item.get("raw_text") or ""
        if not item_text.strip():
            continue
        same_school = bool(npsn and item.get("npsn") and str(item.get("npsn")) == str(npsn))
        same_cat = item.get("category") == category
        if same_school or same_cat:
            prep_item = preprocess_text(item_text)
            cand_text = _canonicalize_for_dup(prep_item["normalized"] + " " + prep_item["stemmedText"])
            candidates.append((item, same_school, cand_text))

    if not candidates:
        return None

    query_text = _canonicalize_for_dup(stemmed_text)
    corpus = [query_text] + [c[2] for c in candidates]

    word_vec = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
    word_mat = word_vec.fit_transform(corpus)
    word_sims = cosine_similarity(word_mat[0:1], word_mat[1:])[0]

    char_vec = TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5), min_df=1)
    char_mat = char_vec.fit_transform(corpus)
    char_sims = cosine_similarity(char_mat[0:1], char_mat[1:])[0]

    blended_sims = [max(float(w), 0.85 * float(ch)) for w, ch in zip(word_sims, char_sims)]
    best_idx = max(range(len(blended_sims)), key=lambda i: blended_sims[i])
    best_sim = blended_sims[best_idx]
    best_item, same_school, _ = candidates[best_idx]
    same_cat = best_item.get("category") == category
    threshold = 0.28 if (same_school and same_cat) else (0.45 if same_school else 0.72)

    if best_sim >= threshold:
        return {
            "duplicateOfId": best_item.get("id"),
            "similarity": round(best_sim, 3),
        }
    return None
