"""TF-IDF Cosine Similarity Duplicate Indicator (Flags Only, Never Auto-Merges)."""
from typing import Any, Dict, List, Optional

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

from .preprocessor import preprocess_text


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
            candidates.append((item, same_school, preprocess_text(item_text)["stemmedText"]))

    if not candidates:
        return None

    corpus = [stemmed_text] + [c[2] for c in candidates]
    vectorizer = TfidfVectorizer(ngram_range=(1, 2), min_df=1)
    matrix = vectorizer.fit_transform(corpus)
    sims = cosine_similarity(matrix[0:1], matrix[1:])[0]

    best_idx = int(sims.argmax())
    best_sim = float(sims[best_idx])
    best_item, same_school, _ = candidates[best_idx]
    same_cat = best_item.get("category") == category
    threshold = 0.28 if (same_school and same_cat) else (0.45 if same_school else 0.72)

    if best_sim >= threshold:
        return {
            "duplicateOfId": best_item.get("id"),
            "similarity": round(best_sim, 3),
        }
    return None
