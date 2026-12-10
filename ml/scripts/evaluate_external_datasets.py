"""Evaluate LenteraPredictor on the 4 external labeled test datasets."""
from collections import Counter
import csv
from pathlib import Path
import sys
import time

import openpyxl
from sklearn.metrics import accuracy_score, classification_report, f1_score, precision_score, recall_score

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.predictor import LenteraPredictor

UPLOAD_DIR = Path(r"C:\Users\muham\.gemini\antigravity\brain\2b38b28c-588c-4582-8f3c-9f55a819e7be\.user_uploaded")

DATASETS = [
    ("1. QA Edge + Baseline (LTR-QA)", UPLOAD_DIR / "media_1796935447297_8712deab.csv", "teks_aduan", "kategori_utama_diharapkan"),
    ("2. Long Narrative (LTR-LONG)", UPLOAD_DIR / "media_1796935447299_46de8148.csv", "teks_aduan", "kategori"),
    ("3. Multi-style 1000 (CSV)", UPLOAD_DIR / "media_1796935447300_61fcd94b.csv", "teks_aduan", "kategori"),
    ("4. Dataset 500 Excel (LTR)", UPLOAD_DIR / "media_1796935447292_23d7893a.xlsx", "teks_aduan", "kategori"),
    ("5. NEW: Klasifikasi 500 (CLS)", UPLOAD_DIR / "media_1796935447296_f1356d0d.csv", "teks_aduan", "kategori_utama_diharapkan"),
    ("6. NEW: Edge Cases 500 (EDGE)", UPLOAD_DIR / "media_1796935447294_05abbe51.csv", "teks_aduan", "kategori_utama_diharapkan"),
]


def load_rows(path: Path, text_col: str, label_col: str):
    rows = []
    if path.suffix.lower() == ".csv":
        with path.open("r", encoding="utf-8-sig", newline="") as f:
            for r in csv.DictReader(f):
                t = (r.get(text_col) or "").strip()
                y = (r.get(label_col) or "").strip()
                if t and y:
                    rows.append((r.get("id", ""), t, y, r.get("fokus_pengujian", "")))
    else:
        wb = openpyxl.load_workbook(path, read_only=True, data_only=True)
        ws = wb.active
        it = ws.iter_rows(values_only=True)
        headers = [str(h or "").strip() for h in next(it)]
        ti = headers.index(text_col)
        yi = headers.index(label_col)
        ii = headers.index("id") if "id" in headers else 0
        for row in it:
            if not row or ti >= len(row) or yi >= len(row):
                continue
            t = str(row[ti] or "").strip()
            y = str(row[yi] or "").strip()
            rid = str(row[ii] or "").strip() if ii < len(row) else ""
            if t and y:
                rows.append((rid, t, y, ""))
        wb.close()
    return rows


def main():
    predictor = LenteraPredictor()
    all_true, all_pred = [], []

    for title, path, text_col, label_col in DATASETS:
        rows = load_rows(path, text_col, label_col)
        t0 = time.perf_counter()
        y_true, y_pred = [], []
        low_conf = 0
        needs_review = 0
        errors = []
        conf_pairs = Counter()

        for rid, text, true_cat, focus in rows:
            res = predictor.predict(text)
            pred_cat = res["category"]
            y_true.append(true_cat)
            y_pred.append(pred_cat)
            all_true.append(true_cat)
            all_pred.append(pred_cat)
            if res["confidenceScore"] < 0.60:
                low_conf += 1
            if res["verificationStatus"] == "Perlu Tinjauan":
                needs_review += 1
            if pred_cat != true_cat:
                conf_pairs[(true_cat, pred_cat)] += 1
                errors.append((rid, true_cat, pred_cat, res["confidenceScore"], res["messageType"], focus, text[:110]))

        elapsed = time.perf_counter() - t0
        acc = accuracy_score(y_true, y_pred)
        prec = precision_score(y_true, y_pred, average="macro", zero_division=0)
        rec = recall_score(y_true, y_pred, average="macro", zero_division=0)
        mf1 = f1_score(y_true, y_pred, average="macro", zero_division=0)

        print("=" * 90)
        print(f"{title} | n={len(rows)} | time={elapsed:.2f}s ({elapsed/max(1,len(rows))*1000:.1f} ms/row)")
        print(f"Accuracy={acc*100:.2f}% | Macro-P={prec*100:.2f}% | Macro-R={rec*100:.2f}% | Macro-F1={mf1*100:.2f}%")
        print(f"Correct={len(rows)-len(errors)}/{len(rows)} | Errors={len(errors)} | LowConf(<60%)={low_conf} | PerluTinjauan={needs_review}")
        if conf_pairs:
            print("Top Confusion Pairs:")
            for (a, p), c in conf_pairs.most_common(8):
                print(f"  - {a} -> {p}: {c}")
        if errors:
            print("Sample Misclassifications (max 10):")
            for rid, a, p, sc, mt, foc, sn in errors[:10]:
                print(f"  [{rid}] {a} -> {p} (conf={sc:.2f}, type={mt}, focus={foc}) | {sn}")

    print("=" * 90)
    print(f"OVERALL COMBINED ({len(DATASETS)} DATASETS) | Total n={len(all_true)}")
    print(
        f"Accuracy={accuracy_score(all_true, all_pred)*100:.2f}% | "
        f"Macro-P={precision_score(all_true, all_pred, average='macro', zero_division=0)*100:.2f}% | "
        f"Macro-R={recall_score(all_true, all_pred, average='macro', zero_division=0)*100:.2f}% | "
        f"Macro-F1={f1_score(all_true, all_pred, average='macro', zero_division=0)*100:.2f}%"
    )
    print("\nPer-Class Report (Combined):")
    print(classification_report(all_true, all_pred, digits=4, zero_division=0))

    # Detailed check of EDGE-0001..0020 special behaviors
    edge_path = UPLOAD_DIR / "media_1796935447294_05abbe51.csv"
    if edge_path.exists():
        print("=" * 90)
        print("DETAIL 20 SKENARIO UNIK EDGE (EDGE-0001..EDGE-0020)")
        with edge_path.open("r", encoding="utf-8-sig", newline="") as f:
            for idx, r in enumerate(csv.DictReader(f)):
                if idx >= 20:
                    break
                res = predictor.predict(r["teks_aduan"])
                cat_ok = "OK" if res["category"] == r["kategori_utama_diharapkan"] else "MISS"
                print(
                    f"[{r['id']}] {r['fokus_pengujian']} | {cat_ok} "
                    f"({r['kategori_utama_diharapkan']} -> {res['category']}, conf={res['confidenceScore']:.2f}, "
                    f"prio={res['priority']} {res['priorityScore']}, type={res['messageType']}, "
                    f"status={res['verificationStatus']})"
                )
                print(
                    f"   school={res['schoolName']} (npsn={res['npsn']}) | "
                    f"multiSchools={len(res.get('multipleSchoolsDetected') or [])} | "
                    f"candidates={len(res.get('ambiguousSchoolCandidates') or [])} | "
                    f"unmatched={res.get('unmatchedSchoolPhrases') or []} | "
                    f"compIgnored={res.get('comparisonSchoolsIgnored') or []} | "
                    f"cats={res.get('detectedCategories')} | pii={res.get('piiRedacted')}"
                )


if __name__ == "__main__":
    main()
