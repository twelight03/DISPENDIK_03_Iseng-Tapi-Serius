"""Training, Stratified Evaluation, and Safe Model Promotion Pipeline for LENTERA."""
from collections import Counter
import csv
from datetime import datetime, timezone, timedelta
import hashlib
import json
from pathlib import Path
import shutil
from typing import Any, Dict, List, Optional, Tuple

import joblib
from sklearn.calibration import CalibratedClassifierCV
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics import (
    accuracy_score,
    classification_report,
    confusion_matrix,
    f1_score,
    precision_score,
    recall_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import FeatureUnion, Pipeline
from sklearn.svm import LinearSVC

from .preprocessor import preprocess_text

ROOT = Path(__file__).resolve().parents[1]
DATA_DIR = ROOT / "data"
ARTIFACTS_DIR = ROOT / "artifacts"
CURRENT_DIR = ARTIFACTS_DIR / "current"
ARCHIVE_DIR = ARTIFACTS_DIR / "archive"
WIB = timezone(timedelta(hours=7))


def load_training_records(
    seed_csv: Optional[Path] = None,
    feedback_jsonl: Optional[Path] = None,
) -> List[Dict[str, str]]:
    csv_path = seed_csv or (DATA_DIR / "seed_complaints_id.csv")
    fb_path = feedback_jsonl or (DATA_DIR / "feedback_labels.jsonl")
    records: List[Dict[str, str]] = []

    if csv_path.exists():
        with csv_path.open("r", encoding="utf-8") as f:
            for row in csv.DictReader(f):
                text = (row.get("raw_text") or "").strip()
                cat = (row.get("category") or "").strip()
                if len(text) >= 10 and cat:
                    records.append({"raw_text": text, "category": cat})

    if fb_path.exists():
        with fb_path.open("r", encoding="utf-8") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                obj = json.loads(line)
                text = (obj.get("raw_text") or obj.get("rawText") or "").strip()
                cat = (obj.get("category") or "").strip()
                if len(text) >= 10 and cat:
                    records.append({"raw_text": text, "category": cat})

    return records


def build_pipeline(cv_folds: int = 3) -> Pipeline:
    """Combine word n-grams (1,2) and char_wb n-grams (3,5) for typo & Suroboyoan resilience."""
    features = FeatureUnion(
        [
            (
                "word",
                TfidfVectorizer(
                    ngram_range=(1, 2),
                    min_df=1,
                    sublinear_tf=True,
                ),
            ),
            (
                "char",
                TfidfVectorizer(
                    analyzer="char_wb",
                    ngram_range=(3, 5),
                    min_df=2,
                    sublinear_tf=True,
                    max_features=25000,
                ),
            ),
        ]
    )
    return Pipeline(
        [
            ("tfidf", features),
            (
                "clf",
                CalibratedClassifierCV(
                    estimator=LinearSVC(C=0.5, class_weight="balanced", random_state=42),
                    method="sigmoid",
                    cv=cv_folds,
                ),
            ),
        ]
    )


def evaluate_ood_benchmark(pipeline: Pipeline, ood_csv: Optional[Path] = None) -> Optional[Dict[str, Any]]:
    path = ood_csv or (DATA_DIR / "ood_benchmark_id.csv")
    if not path.exists():
        return None
    texts, labels = [], []
    with path.open("r", encoding="utf-8") as f:
        for row in csv.DictReader(f):
            t = (row.get("raw_text") or "").strip()
            c = (row.get("category") or "").strip()
            if t and c:
                texts.append(preprocess_text(t)["stemmedText"])
                labels.append(c)
    if not texts:
        return None
    preds = pipeline.predict(texts)
    ood_f1 = round(float(f1_score(labels, preds, average="macro", zero_division=0)), 4)
    ood_acc = round(float(accuracy_score(labels, preds)), 4)
    mismatches = [
        {"actual": a, "predicted": p}
        for a, p in zip(labels, preds)
        if a != p
    ]
    return {
        "samples": len(texts),
        "macroF1": ood_f1,
        "accuracy": ood_acc,
        "mismatchCount": len(mismatches),
    }


def train_and_promote(
    seed_csv: Optional[Path] = None,
    feedback_jsonl: Optional[Path] = None,
    current_dir: Optional[Path] = None,
    archive_dir: Optional[Path] = None,
    min_samples_per_class: int = 6,
    max_f1_drop_tolerance: float = 0.03,
    force_promote: bool = False,
) -> Dict[str, Any]:
    """Train TF-IDF + Calibrated LinearSVC, evaluate Stratified Test, and promote safely."""
    cur_dir = current_dir or CURRENT_DIR
    arc_dir = archive_dir or ARCHIVE_DIR
    cur_dir.mkdir(parents=True, exist_ok=True)
    arc_dir.mkdir(parents=True, exist_ok=True)

    records = load_training_records(seed_csv=seed_csv, feedback_jsonl=feedback_jsonl)
    if not records:
        raise RuntimeError("Dataset latih kosong.")

    counts = Counter(r["category"] for r in records)
    eligible_classes = {cat for cat, n in counts.items() if n >= min_samples_per_class}
    skipped_classes = {cat: n for cat, n in counts.items() if n < min_samples_per_class}

    filtered = [r for r in records if r["category"] in eligible_classes]
    texts = [preprocess_text(r["raw_text"])["stemmedText"] for r in filtered]
    labels = [r["category"] for r in filtered]

    X_train, X_test, y_train, y_test = train_test_split(
        texts,
        labels,
        test_size=0.2,
        stratify=labels,
        random_state=42,
    )

    min_train_count = min(Counter(y_train).values())
    cv_folds = 5 if min_train_count >= 5 else (3 if min_train_count >= 3 else 2)
    pipeline = build_pipeline(cv_folds=cv_folds)
    pipeline.fit(X_train, y_train)

    y_pred = pipeline.predict(X_test)
    sorted_labels = sorted(eligible_classes)

    macro_f1 = round(float(f1_score(y_test, y_pred, average="macro", zero_division=0)), 4)
    accuracy = round(float(accuracy_score(y_test, y_pred)), 4)
    precision = round(float(precision_score(y_test, y_pred, average="macro", zero_division=0)), 4)
    recall = round(float(recall_score(y_test, y_pred, average="macro", zero_division=0)), 4)
    cm = confusion_matrix(y_test, y_pred, labels=sorted_labels).tolist()
    per_class = classification_report(
        y_test, y_pred, labels=sorted_labels, output_dict=True, zero_division=0
    )

    # Top confusion pairs for EvaluationPage display
    confusion_pairs: List[Dict[str, Any]] = []
    for i, actual in enumerate(sorted_labels):
        for j, predicted in enumerate(sorted_labels):
            if i != j and cm[i][j] > 0:
                confusion_pairs.append(
                    {"actual": actual, "predicted": predicted, "count": int(cm[i][j])}
                )
    confusion_pairs.sort(key=lambda x: x["count"], reverse=True)

    trained_at = datetime.now(WIB).isoformat(timespec="seconds")
    ood_report = evaluate_ood_benchmark(pipeline)
    metrics = {
        "modelName": "TF-IDF (Word 1-2 + Char 3-5) + CalibratedClassifierCV(LinearSVC)",
        "isSimulationData": True,
        "trainedAt": trained_at,
        "totalSamples": len(filtered),
        "trainSamples": len(X_train),
        "testSamples": len(X_test),
        "classes": sorted_labels,
        "skippedUnderRepresentedClasses": skipped_classes,
        "macroF1": macro_f1,
        "accuracy": accuracy,
        "precisionMacro": precision,
        "recallMacro": recall,
        "oodBenchmark": ood_report,
        "confusionMatrix": {"labels": sorted_labels, "matrix": cm},
        "confusionPairs": confusion_pairs[:8],
        "perClassF1": {
            cls_name: round(float(per_class[cls_name]["f1-score"]), 4)
            for cls_name in sorted_labels
        },
    }

    # Safe Promotion Gate
    existing_metrics_path = cur_dir / "metrics.json"
    existing_model_path = cur_dir / "lentera_tfidf_svm.joblib"
    promoted = True
    previous_f1 = None
    promotion_reason = "Model awal berhasil dilatih dan diaktifkan."

    if existing_metrics_path.exists() and existing_model_path.exists():
        prev = json.loads(existing_metrics_path.read_text(encoding="utf-8"))
        previous_f1 = float(prev.get("macroF1", 0.0))
        prev_classes = set(prev.get("classes", []))
        new_classes_added = len(eligible_classes - prev_classes) > 0

        if (
            not force_promote
            and not new_classes_added
            and macro_f1 < previous_f1 - max_f1_drop_tolerance
        ):
            promoted = False
            promotion_reason = (
                f"Ditolak oleh Safe Promotion Gate: Macro-F1 baru ({macro_f1}) "
                f"turun lebih dari {max_f1_drop_tolerance} dibanding model aktif ({previous_f1})."
            )
        else:
            # Archive previous active artifacts before replacing
            stamp = datetime.now(WIB).strftime("%Y%m%d_%H%M%S")
            backup_dir = arc_dir / stamp
            backup_dir.mkdir(parents=True, exist_ok=True)
            shutil.copy2(existing_model_path, backup_dir / "lentera_tfidf_svm.joblib")
            shutil.copy2(existing_metrics_path, backup_dir / "metrics.json")
            promotion_reason = (
                f"Model baru dipromosikan (Macro-F1: {previous_f1} -> {macro_f1}). "
                f"Versi sebelumnya diarsipkan di {backup_dir.name}."
            )

    if promoted:
        joblib.dump(pipeline, existing_model_path)
        sha_hex = hashlib.sha256(existing_model_path.read_bytes()).hexdigest()
        existing_model_path.with_suffix(".sha256").write_text(
            f"{sha_hex}  {existing_model_path.name}\n", encoding="utf-8"
        )
        existing_metrics_path.write_text(
            json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf-8"
        )

    return {
        "promoted": promoted,
        "previousMacroF1": previous_f1,
        "reason": promotion_reason,
        "metrics": metrics,
    }
