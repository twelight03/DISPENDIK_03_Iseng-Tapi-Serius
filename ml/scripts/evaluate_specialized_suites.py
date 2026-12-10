"""Evaluate LenteraPredictor on 3 specialized external test suites: RTE (Routing/Entity), DUP (Duplicate), PRI (Priority)."""
from collections import Counter
import csv
from pathlib import Path
import sys
import time

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.duplicate_detector import detect_potential_duplicate
from src.predictor import LenteraPredictor
from src.preprocessor import preprocess_text

UPLOAD_DIR = Path(r"C:\Users\muham\.gemini\antigravity\brain\2b38b28c-588c-4582-8f3c-9f55a819e7be\.user_uploaded")
CANDIDATE_FILES = [
    UPLOAD_DIR / "media_1796936042758_b90f5eba.csv",
    UPLOAD_DIR / "media_1796936042763_316df990.csv",
    UPLOAD_DIR / "media_1796936042765_ce6d7722.csv",
]


def load_csv(path: Path):
    with path.open("r", encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        return reader.fieldnames or [], list(reader)


def eval_rte(predictor: LenteraPredictor, rows):
    print("=" * 90)
    print(f"1. ENTITY RESOLUTION & ROUTING (RTE) | n={len(rows)}")
    t0 = time.perf_counter()
    by_focus = Counter()
    pass_focus = Counter()
    examples_fail = {}

    for r in rows:
        focus = r["fokus_uji"]
        by_focus[focus] += 1
        res = predictor.predict(r["teks_aduan"])
        exp_school = (r.get("sekolah_rujukan_diharapkan") or "").strip()
        exp_status = (r.get("status_identifikasi_diharapkan") or "").strip()

        act_school = res.get("schoolName")
        act_npsn = res.get("npsn")
        ambig_cands = res.get("ambiguousSchoolCandidates") or []
        unmatched = res.get("unmatchedSchoolPhrases") or []
        comp_ignored = res.get("comparisonSchoolsIgnored") or []

        ok = False
        if exp_school:
            # Expect school identified (or ambiguous candidates for multi-branch bare SD names)
            exp_norm = (
                exp_school.lower()
                .replace("sd negeri", "sdn")
                .replace("smp negeri", "smpn")
                .replace("sma negeri", "sman")
            )
            act_norm = (
                (act_school or "").lower()
                .replace("sd negeri", "sdn")
                .replace("smp negeri", "smpn")
                .replace("sma negeri", "sman")
            )
            if act_school and (exp_norm in act_norm or act_norm in exp_norm):
                ok = True
            elif ("wonokusumo" in exp_norm or "kaliasin" in exp_norm) and len(ambig_cands) >= 2:
                ok = True
        else:
            # Expect NO school assigned (abstain / none)
            if act_school is None and act_npsn is None:
                ok = True

        if ok:
            pass_focus[focus] += 1
        elif focus not in examples_fail:
            examples_fail[focus] = (
                r["id"],
                exp_school or exp_status,
                f"school={act_school}, npsn={act_npsn}, cat={res['category']}, ambig={len(ambig_cands)}, unmatched={unmatched}, comp={comp_ignored}, status={res['verificationStatus']}",
                r["teks_aduan"][:110],
            )

    elapsed = time.perf_counter() - t0
    total_pass = sum(pass_focus.values())
    print(f"Overall School/Abstention Match: {total_pass}/{len(rows)} ({total_pass/len(rows)*100:.2f}%) | time={elapsed:.2f}s")
    print("Breakdown by fokus_uji:")
    for foc, cnt in sorted(by_focus.items()):
        p = pass_focus[foc]
        print(f"  - {foc:<30}: {p}/{cnt} ({p/cnt*100:.1f}%)")
    if examples_fail:
        print("Sample Failures per fokus_uji:")
        for foc, (rid, exp, act, snip) in examples_fail.items():
            print(f"  [{rid}] {foc} | exp={exp} | act={act}")
            print(f"     text={snip}")


def eval_dup(predictor: LenteraPredictor, rows):
    print("=" * 90)
    print(f"2. PAIRWISE DUPLICATE DETECTION (DUP) | n={len(rows)}")
    t0 = time.perf_counter()
    tp = fp = tn = fn = 0
    unique_pairs = {}

    for r in rows:
        a = r["aduan_a"]
        b = r["aduan_b"]
        label = r["label_pasangan_diharapkan"]
        res_a = predictor.predict(a)
        existing = [
            {
                "id": f"{r['id']}-A",
                "rawText": a,
                "normalizedText": res_a["nlpTrace"]["normalized"],
                "schoolName": res_a["schoolName"],
                "npsn": res_a["npsn"],
                "category": res_a["category"],
            }
        ]
        res_b = predictor.predict(b, existing_complaints=existing)
        pred_dup = res_b["potentialDuplicateOf"] is not None
        sim = res_b["duplicateSimilarity"] or 0.0
        true_dup = label == "POTENSI_DUPLIKAT"

        if true_dup and pred_dup:
            tp += 1
        elif not true_dup and pred_dup:
            fp += 1
        elif not true_dup and not pred_dup:
            tn += 1
        else:
            fn += 1

        key = (label, a[:55], b[:55])
        if key not in unique_pairs:
            unique_pairs[key] = (
                r["id"],
                label,
                "DUP" if pred_dup else "NON",
                sim,
                res_a["category"],
                res_b["category"],
                a,
                b,
            )

    elapsed = time.perf_counter() - t0
    acc = (tp + tn) / len(rows)
    prec = tp / max(1, tp + fp)
    rec = tp / max(1, tp + fn)
    f1 = 2 * prec * rec / max(1e-9, prec + rec)
    print(f"Raw Metrics (all {len(rows)} pairs): Acc={acc*100:.2f}% | P={prec*100:.2f}% | R={rec*100:.2f}% | F1={f1*100:.2f}% | time={elapsed:.2f}s")
    print(f"Confusion: TP={tp}, TN={tn}, FP={fp}, FN={fn}")
    print("\nUnique POTENSI_DUPLIKAT pairs in dataset:")
    for k, (rid, lbl, pred, sim, ca, cb, a, b) in unique_pairs.items():
        if lbl == "POTENSI_DUPLIKAT":
            print(f"  [{rid}] pred={pred} (sim={sim:.3f}, catA={ca}, catB={cb})")
            print(f"     A: {a}")
            print(f"     B: {b}")


def eval_pri(predictor: LenteraPredictor, rows):
    print("=" * 90)
    print(f"3. PRIORITY & URGENCY SCORING (PRI) | n={len(rows)}")
    t0 = time.perf_counter()
    exact = 0
    by_impact = Counter()
    pass_impact = Counter()
    conf = Counter()
    samples = {}

    for r in rows:
        exp = r["tingkat_prioritas_diharapkan"].strip()
        imp = r["jenis_dampak_diharapkan"].strip()
        by_impact[imp] += 1
        res = predictor.predict(r["teks_aduan"])
        act = res["priority"]
        conf[(exp, act)] += 1
        if act == exp:
            exact += 1
            pass_impact[imp] += 1
        if imp not in samples:
            samples[imp] = (r["id"], exp, act, res["priorityScore"], res["category"], res["teks_aduan"] if "teks_aduan" in res else r["teks_aduan"][:95])

    elapsed = time.perf_counter() - t0
    print(f"Priority Exact Match: {exact}/{len(rows)} ({exact/len(rows)*100:.2f}%) | time={elapsed:.2f}s")
    print("Breakdown by jenis_dampak_diharapkan:")
    for imp, cnt in sorted(by_impact.items()):
        p = pass_impact[imp]
        rid, exp, act, sc, cat, sn = samples[imp]
        print(f"  - {imp:<26}: {p:>3}/{cnt:<3} ({p/cnt*100:5.1f}%) | sample [{rid}] exp={exp} -> act={act} ({sc}, cat={cat})")
    print("Confusion Matrix (expected -> actual):")
    for (e, a), c in sorted(conf.items()):
        print(f"  {e:<8} -> {a:<8}: {c}")


def main():
    predictor = LenteraPredictor()
    for p in CANDIDATE_FILES:
        headers, rows = load_csv(p)
        if "sekolah_rujukan_diharapkan" in headers:
            eval_rte(predictor, rows)
        elif "label_pasangan_diharapkan" in headers:
            eval_dup(predictor, rows)
        elif "tingkat_prioritas_diharapkan" in headers:
            eval_pri(predictor, rows)


if __name__ == "__main__":
    main()
