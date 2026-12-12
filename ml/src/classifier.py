"""Calibrated TF-IDF + LinearSVC Classifier with Dynamic Category Hybrid Fallback & Ambiguity Detection."""
import hashlib
import json
from pathlib import Path
import re
from typing import Any, Dict, List, Optional

import joblib

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
CURRENT_ARTIFACT_DIR = ROOT / "artifacts" / "current"

AMBIGUITY_PHRASES = (
    "belum tahu",
    "belum bisa menjelaskan",
    "belum tahu detail",
    "tidak tahu detail",
    "pihak lain",
    "tidak ada kejelasan",
    "tidak jelas",
    "kurang tahu",
    "kurang paham",
    "masih bingung",
    "entah",
)


def load_categories_registry(path: Optional[Path] = None) -> List[Dict[str, Any]]:
    reg_path = path or (DATA_DIR / "categories_registry.json")
    return json.loads(reg_path.read_text(encoding="utf-8"))


def save_categories_registry(registry: List[Dict[str, Any]], path: Optional[Path] = None) -> None:
    reg_path = path or (DATA_DIR / "categories_registry.json")
    reg_path.write_text(json.dumps(registry, indent=2, ensure_ascii=False), encoding="utf-8")


def pick_subcategory(category_name: str, normalized_text: str, registry: List[Dict[str, Any]]) -> str:
    entry = next((c for c in registry if c["name"] == category_name), None)
    if not entry:
        return "Umum"
    sub_kw_map = entry.get("subcategoryKeywords", {})
    best_sub = None
    best_hits = 0
    for sub_name, keywords in sub_kw_map.items():
        hits = sum(1 for kw in keywords if kw.lower() in normalized_text)
        if hits > best_hits:
            best_hits = hits
            best_sub = sub_name
    if best_sub:
        return best_sub
    subs = entry.get("subcategories", [])
    return subs[0] if subs else "Umum"


class LenteraClassifier:
    def __init__(
        self,
        model_path: Optional[Path] = None,
        registry_path: Optional[Path] = None,
    ):
        self.model_path = model_path or (CURRENT_ARTIFACT_DIR / "lentera_tfidf_svm.joblib")
        self.registry_path = registry_path or (DATA_DIR / "categories_registry.json")
        self.pipeline = None
        self.registry = load_categories_registry(self.registry_path)
        self.reload()

    def reload(self) -> None:
        self.registry = load_categories_registry(self.registry_path)
        if self.model_path.exists():
            sha_path = self.model_path.with_suffix(".sha256")
            if sha_path.exists():
                expected = sha_path.read_text(encoding="utf-8").strip().split()[0].lower()
                actual = hashlib.sha256(self.model_path.read_bytes()).hexdigest().lower()
                if actual != expected:
                    raise RuntimeError(
                        f"Integritas file model ML gagal diverifikasi (SHA-256 tidak cocok): {self.model_path}"
                    )
            self.pipeline = joblib.load(self.model_path)
        else:
            self.pipeline = None

    def _extract_top_tfidf_terms(self, stemmed_text: str, top_k: int = 5) -> List[Dict[str, Any]]:
        if self.pipeline is None:
            return []
        tfidf_step = self.pipeline.named_steps.get("tfidf")
        if tfidf_step is None:
            return []
        # Support both plain TfidfVectorizer and FeatureUnion(word + char)
        vectorizer = (
            dict(tfidf_step.transformer_list).get("word")
            if hasattr(tfidf_step, "transformer_list")
            else tfidf_step
        )
        if vectorizer is None:
            return []
        vec = vectorizer.transform([stemmed_text])
        if vec.nnz == 0:
            return []
        feature_names = vectorizer.get_feature_names_out()
        pairs = sorted(
            zip(vec.indices, vec.data),
            key=lambda x: x[1],
            reverse=True,
        )[:top_k]
        return [
            {"term": str(feature_names[idx]), "weight": round(float(val), 3)}
            for idx, val in pairs
        ]

    def _check_new_category_fallback(
        self, normalized_text: str, trained_classes: set
    ) -> Optional[Dict[str, Any]]:
        """Hybrid keyword fallback for newly added Pimpinan categories not yet in the SVM model."""
        best_cat = None
        best_hits = 0
        for entry in self.registry:
            if entry["name"] in trained_classes:
                continue
            kws = entry.get("keywords", [])
            hits = sum(1 for kw in kws if kw.lower() in normalized_text)
            if hits >= 2 and hits > best_hits:
                best_hits = hits
                best_cat = entry
        if not best_cat:
            return None
        return {
            "category": best_cat["name"],
            "subcategory": pick_subcategory(best_cat["name"], normalized_text, self.registry),
            "confidenceScore": round(min(0.68, 0.50 + best_hits * 0.06), 3),
            "confidenceTier": "Sedang" if best_hits >= 2 else "Rendah",
            "isHybridFallback": True,
        }

    def predict(
        self,
        stemmed_text: str,
        normalized_text: str,
        has_school: bool = True,
    ) -> Dict[str, Any]:
        if self.pipeline is None:
            raise RuntimeError(
                f"Model artefak belum tersedia di {self.model_path}. Jalankan `python scripts/train.py` terlebih dahulu."
            )

        classes = [str(c) for c in self.pipeline.classes_]
        probs = self.pipeline.predict_proba([stemmed_text])[0]
        ranked = sorted(
            zip(classes, [float(p) for p in probs]),
            key=lambda x: x[1],
            reverse=True,
        )

        top_cat, top_prob = ranked[0]
        second_prob = ranked[1][1] if len(ranked) > 1 else 0.0
        margin = top_prob - second_prob

        # Cek hybrid fallback untuk kategori baru pimpinan yang belum punya cukup data latih
        fallback = self._check_new_category_fallback(normalized_text, set(classes))
        if fallback is not None:
            return {
                "category": fallback["category"],
                "subcategory": fallback["subcategory"],
                "confidenceScore": fallback["confidenceScore"],
                "confidenceTier": fallback["confidenceTier"],
                "hasAmbiguityCue": True,
                "isMultiIssue": False,
                "isHybridFallback": True,
                "svmProbabilities": [
                    {"category": fallback["category"], "score": fallback["confidenceScore"]},
                    {"category": ranked[0][0], "score": round(ranked[0][1], 3)},
                    {"category": ranked[1][0], "score": round(ranked[1][1], 3)},
                ],
                "tfidfTopTerms": self._extract_top_tfidf_terms(stemmed_text),
            }

        has_ambiguity_cue = any(phrase in normalized_text for phrase in AMBIGUITY_PHRASES)

        # Hitung indikasi tumpang tindih lintas kategori (termasuk deteksi kategori sekunder)
        svm_prob_map = dict(ranked)
        matched_cats = []
        for entry in self.registry:
            if entry["name"] == "Lainnya":
                continue
            hits = sum(
                1
                for kw in entry.get("keywords", [])
                if re.search(rf"\b{re.escape(kw.lower())}\b", normalized_text)
            )
            if hits >= 1:
                matched_cats.append((entry["name"], hits))
        matched_cats.sort(key=lambda x: (x[1], svm_prob_map.get(x[0], 0.0)), reverse=True)

        # Hybrid lexical-ML guard:
        # 1) If SVM top prediction has zero domain keyword support (e.g. pulled by generic
        #    boilerplate), promote the domain-supported category.
        # 2) If SVM top prediction has only 1 weak keyword while another category has >= 2
        #    explicit domain keywords and moderate confidence, promote the stronger domain match.
        SAFETY_HAZARD_CUES = (
            "kabel listrik", "plafon retak", "atap roboh", "hampir runtuh",
            "tawuran", "kekerasan fisik", "dipukul", "didorong",
        )
        matched_hits_map = dict(matched_cats)
        top_hits = matched_hits_map.get(top_cat, 0)
        if top_cat != "Lainnya" and matched_cats:
            best_kw_cat, best_kw_hits = matched_cats[0]
            promote_zero = (
                top_hits == 0
                and (
                    best_kw_hits >= 2
                    or (best_kw_hits >= 1 and (top_prob < 0.78 or top_cat in ("Penerimaan Siswa", "Kekerasan dan Perundungan")))
                )
            )
            promote_stronger = (
                best_kw_cat != top_cat
                and top_hits == 1
                and best_kw_hits >= 2
                and top_prob < 0.85
            )
            if promote_zero or promote_stronger:
                top_cat = best_kw_cat
                is_clear_hazard = any(h in normalized_text for h in SAFETY_HAZARD_CUES) and not has_ambiguity_cue
                base_floor = 0.82 if is_clear_hazard else min(0.76, 0.56 + 0.08 * best_kw_hits)
                top_prob = max(svm_prob_map.get(best_kw_cat, 0.0), base_floor)
                other_probs = [p for c, p in ranked if c != top_cat]
                second_prob = other_probs[0] if other_probs else 0.0
                margin = top_prob - second_prob
                top_hits = best_kw_hits

        second_cat = ranked[1][0] if len(ranked) > 1 else None
        secondary_category = None
        secondary_subcategory = None

        # Deteksi secondaryCategory & daftar seluruh kategori terdeteksi (mendukung 3+ masalah)
        matched_cat_names = {name for name, _ in matched_cats}
        other_strong_cats = [name for name, h in matched_cats if name != top_cat and h >= 2]
        other_any_cats = [name for name, h in matched_cats if name != top_cat and h >= 1]
        if (
            second_cat
            and second_cat != "Lainnya"
            and second_prob >= 0.22
            and second_cat in matched_cat_names
        ):
            secondary_category = second_cat
        elif other_strong_cats:
            secondary_category = other_strong_cats[0]

        detected_categories = [top_cat]
        if secondary_category and secondary_category not in detected_categories:
            detected_categories.append(secondary_category)
        for cat_name in other_strong_cats:
            if cat_name not in detected_categories:
                detected_categories.append(cat_name)
        # Jika sudah multi-isu (>=2 kategori kuat), sertakan juga kategori ketiga yang punya kecocokan kata kunci
        if len(detected_categories) >= 2:
            for cat_name in other_any_cats:
                if cat_name not in detected_categories:
                    detected_categories.append(cat_name)

        if secondary_category:
            secondary_subcategory = pick_subcategory(
                secondary_category, normalized_text, self.registry
            )

        is_multi_issue = (len(matched_cats) >= 2) or (secondary_category is not None)

        adjusted_conf = top_prob
        if has_ambiguity_cue:
            if top_cat != "Lainnya" and top_hits >= 1:
                adjusted_conf = min(adjusted_conf, 0.68)
                adjusted_conf = max(adjusted_conf, 0.61)
            else:
                adjusted_conf = min(adjusted_conf, 0.54)
        if is_multi_issue:
            if top_cat != "Lainnya" and top_hits >= 1 and not has_ambiguity_cue:
                adjusted_conf = min(0.74, max(0.62, adjusted_conf - 0.16))
            else:
                adjusted_conf = max(0.45, adjusted_conf - 0.16)
        if not has_school and (has_ambiguity_cue or margin < 0.25) and not any(h in normalized_text for h in SAFETY_HAZARD_CUES):
            if top_cat == "Lainnya" or top_hits == 0:
                adjusted_conf = max(0.45, adjusted_conf - 0.08)
        if top_hits == 0 and not has_school and len(normalized_text.split()) <= 18 and not any(h in normalized_text for h in SAFETY_HAZARD_CUES):
            adjusted_conf = min(adjusted_conf, 0.56)
        if top_hits == 0 and has_ambiguity_cue:
            adjusted_conf = min(adjusted_conf, 0.54)

        confidence_score = round(max(0.05, min(0.99, adjusted_conf)), 3)
        confidence_tier = (
            "Tinggi"
            if confidence_score >= 0.80
            else "Sedang"
            if confidence_score >= 0.60
            else "Rendah"
        )

        subcategory = pick_subcategory(top_cat, normalized_text, self.registry)

        return {
            "category": top_cat,
            "subcategory": subcategory,
            "secondaryCategory": secondary_category,
            "secondarySubcategory": secondary_subcategory,
            "detectedCategories": detected_categories,
            "confidenceScore": confidence_score,
            "confidenceTier": confidence_tier,
            "hasAmbiguityCue": has_ambiguity_cue,
            "isMultiIssue": is_multi_issue,
            "isHybridFallback": False,
            "svmProbabilities": [
                {"category": cat, "score": round(score, 3)} for cat, score in ranked[:3]
            ],
            "tfidfTopTerms": self._extract_top_tfidf_terms(stemmed_text),
        }
