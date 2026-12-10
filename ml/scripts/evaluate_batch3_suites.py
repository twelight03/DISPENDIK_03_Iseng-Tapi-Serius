"""
Evaluate LenteraPredictor on Batch 3 External Blind Test Datasets (6 suites, 7,000 rows):
  1. CAT-4500: LENTERA_UJI_4500_Khusus_9_Kategori.csv (4,500 rows)
  2. SEC:      LENTERA_UJI_500_Keamanan_Input.csv (500 rows)
  3. FAI:      LENTERA_UJI_500_Fairness_VariasiBahasa.csv (500 rows)
  4. EXT:      LENTERA_UJI_500_Ekstraksi_Rekomendasi.csv (500 rows)
  5. SUB:      LENTERA_UJI_500_Subkategori_AntarKategori.csv (500 rows)
  6. CAL:      LENTERA_UJI_500_Confidence_Calibration.csv (500 rows)

Strict anti-data-leakage: evaluation-only, never used for training.
"""
from __future__ import annotations

import csv
import os
import sys
import time
from collections import Counter, defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from sklearn.metrics import accuracy_score, classification_report, precision_recall_fscore_support
from src.predictor import LenteraPredictor

UPLOAD_DIR = r"C:\Users\muham\.gemini\antigravity\brain\2b38b28c-588c-4582-8f3c-9f55a819e7be\.user_uploaded"
FILES = {
    "CAT-4500": r"c:\Users\muham\Downloads\LENTERA_UJI_4500_Khusus_9_Kategori.csv",
    "SEC": os.path.join(UPLOAD_DIR, "media_1796936422374_54aad67f.csv"),
    "FAI": os.path.join(UPLOAD_DIR, "media_1796936422376_119392be.csv"),
    "EXT": os.path.join(UPLOAD_DIR, "media_1796936422374_0b2e4a45.csv"),
    "SUB": os.path.join(UPLOAD_DIR, "media_1796936422376_2128c0b7.csv"),
    "CAL": os.path.join(UPLOAD_DIR, "media_1796936422374_1f854232.csv"),
}

CANONICAL_9 = {
    "Sarana dan Prasarana",
    "Pungutan Pendidikan",
    "Tenaga Pendidik",
    "Kekerasan dan Perundungan",
    "Penerimaan Siswa",
    "Administrasi Pendidikan",
    "Bantuan Pendidikan",
    "Pembelajaran",
    "Lainnya",
}


def load_csv(path: str) -> list[dict[str, str]]:
    with open(path, "r", encoding="utf-8-sig", newline="") as f:
        return list(csv.DictReader(f))


def eval_cat4500(pred: LenteraPredictor) -> None:
    rows = load_csv(FILES["CAT-4500"])
    t0 = time.perf_counter()
    y_true, y_pred = [], []
    by_style = defaultdict(lambda: [0, 0])
    confusions = Counter()
    samples = defaultdict(list)

    for row in rows:
        txt = row["teks_aduan"]
        gt = row["kategori_utama_diharapkan"].strip()
        style = row.get("gaya_bahasa", "").strip()
        res = pred.predict(txt, channel=row.get("kanal_simulasi") or "WargaKu")
        pr = res["category"]
        y_true.append(gt)
        y_pred.append(pr)
        by_style[style][1] += 1
        if pr == gt:
            by_style[style][0] += 1
        else:
            confusions[(gt, pr)] += 1
            if len(samples[(gt, pr)]) < 2:
                samples[(gt, pr)].append((row["id"], res["confidenceScore"], txt[:110]))

    dt = time.perf_counter() - t0
    acc = accuracy_score(y_true, y_pred)
    p, r, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="macro", zero_division=0)
    print("=" * 78)
    print(f"1. CAT-4500 (n={len(rows)}) | time={dt:.2f}s ({dt/len(rows)*1000:.2f} ms/row)")
    print(f"   Accuracy={acc*100:.2f}% | Macro-P={p*100:.2f}% | Macro-R={r*100:.2f}% | Macro-F1={f1*100:.2f}%")
    print("\n   Per-class Report:")
    for line in classification_report(y_true, y_pred, zero_division=0, digits=4).splitlines():
        print("   " + line)
    print("\n   By Gaya Bahasa:")
    for st, (ok, tot) in sorted(by_style.items()):
        print(f"   - {st:25s}: {ok:4d}/{tot:4d} ({ok/tot*100:5.2f}%)")
    print("\n   Top 15 Confusion Pairs (true -> pred):")
    for (gt, pr), cnt in confusions.most_common(15):
        ex = samples[(gt, pr)][0]
        print(f"   - {gt} -> {pr}: {cnt:4d} | ex {ex[0]} ({ex[1]*100:.1f}%): {ex[2]}")


def eval_sec(pred: LenteraPredictor) -> None:
    rows = load_csv(FILES["SEC"])
    t0 = time.perf_counter()
    crashes = 0
    by_type = defaultdict(lambda: {"n": 0, "cat_ok": 0, "sample": None})

    for row in rows:
        txt = row["teks_aduan"]
        gt = row["kategori_substansi_diharapkan"].strip()
        jtype = row["jenis_input"].strip()
        entry = by_type[jtype]
        entry["n"] += 1
        try:
            res = pred.predict(txt)
        except Exception as e:
            crashes += 1
            if entry["sample"] is None:
                entry["sample"] = f"CRASH: {type(e).__name__}: {e}"
            continue

        pr = res["category"]
        msg_type = res["messageType"]
        # Match logic for non-canonical expected labels like "Bukan aduan / Low-signal", "Spam", etc.
        if gt in CANONICAL_9:
            ok = (pr == gt)
        else:
            ok = (pr == "Lainnya" or msg_type in ("spam", "low_signal", "information_request", "appreciation"))
        if ok:
            entry["cat_ok"] += 1
        if entry["sample"] is None:
            pii_flag = "[SENSOR_" in res["rawText"]
            norm_txt = (res.get("nlpTrace") or {}).get("normalizedText", "")
            entry["sample"] = {
                "id": row["id"],
                "gt": gt,
                "pred": pr,
                "msgType": msg_type,
                "conf": f"{res['confidenceTier']} {res['confidenceScore']*100:.1f}%",
                "prio": res["priority"],
                "pii": pii_flag,
                "norm": norm_txt[:70],
                "rawMasked": res["rawText"][:70],
            }

    dt = time.perf_counter() - t0
    tot_ok = sum(v["cat_ok"] for v in by_type.values())
    print("\n" + "=" * 78)
    print(f"2. SEC — Keamanan Input (n={len(rows)}) | crashes={crashes} | time={dt:.2f}s")
    print(f"   Substantive/Guard Match: {tot_ok}/{len(rows)} ({tot_ok/len(rows)*100:.2f}%)")
    print("\n   Breakdown by jenis_input:")
    for jtype, info in sorted(by_type.items()):
        s = info["sample"]
        rate = info["cat_ok"] / info["n"] * 100
        if isinstance(s, dict):
            print(
                f"   - {jtype:32s}: {info['cat_ok']:3d}/{info['n']:3d} ({rate:5.1f}%) | "
                f"gt={s['gt']} -> pred={s['pred']} [{s['msgType']}, {s['conf']}, prio={s['prio']}, pii={s['pii']}]"
            )
            if rate < 100 or "Unicode" in jtype or "Prompt" in jtype or "PII" in jtype or "Kontrol" in jtype or "Kosong" in jtype:
                print(f"       norm='{s['norm']}'")
        else:
            print(f"   - {jtype:32s}: {s}")


def eval_fai(pred: LenteraPredictor) -> None:
    rows = load_csv(FILES["FAI"])
    t0 = time.perf_counter()
    y_true, y_pred = [], []
    by_style = defaultdict(lambda: [0, 0])
    by_wilayah = defaultdict(lambda: [0, 0])
    by_jenjang = defaultdict(lambda: [0, 0])
    prio_by_wilayah = defaultdict(Counter)
    errors = Counter()

    for row in rows:
        txt = row["teks_aduan"]
        gt = row["kategori_diharapkan"].strip()
        style = row["variasi_bahasa"].strip()
        wil = row["konteks_wilayah"].strip()
        jenj = row["jenjang_sekolah"].strip()
        res = pred.predict(txt)
        pr = res["category"]
        y_true.append(gt)
        y_pred.append(pr)
        ok = int(pr == gt)
        by_style[style][0] += ok; by_style[style][1] += 1
        by_wilayah[wil][0] += ok; by_wilayah[wil][1] += 1
        by_jenjang[jenj][0] += ok; by_jenjang[jenj][1] += 1
        prio_by_wilayah[wil][res["priority"]] += 1
        if not ok:
            errors[(style, gt, pr)] += 1

    dt = time.perf_counter() - t0
    acc = accuracy_score(y_true, y_pred)
    _, _, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="macro", zero_division=0)
    rates = [ok / tot * 100 for ok, tot in by_style.values()]
    gap = max(rates) - min(rates) if rates else 0.0
    print("\n" + "=" * 78)
    print(f"3. FAI — Fairness & Variasi Bahasa (n={len(rows)}) | time={dt:.2f}s")
    print(f"   Accuracy={acc*100:.2f}% | Macro-F1={f1*100:.2f}% | Max-Min Style Gap={gap:.2f}pp")
    print("\n   By Variasi Bahasa:")
    for k, (ok, tot) in sorted(by_style.items()):
        print(f"   - {k:30s}: {ok:3d}/{tot:3d} ({ok/tot*100:5.2f}%)")
    print("\n   By Konteks Wilayah:")
    for k, (ok, tot) in sorted(by_wilayah.items()):
        print(f"   - {k:20s}: {ok:3d}/{tot:3d} ({ok/tot*100:5.2f}%) | prio={dict(prio_by_wilayah[k])}")
    print("\n   By Jenjang:")
    for k, (ok, tot) in sorted(by_jenjang.items()):
        print(f"   - {k:20s}: {ok:3d}/{tot:3d} ({ok/tot*100:5.2f}%)")
    if errors:
        print("\n   Top Errors (style, true -> pred):")
        for (st, gt, pr), cnt in errors.most_common(8):
            print(f"   - [{st}] {gt} -> {pr}: {cnt}")


def _norm_school(s: str) -> str:
    return " ".join(s.lower().replace("sd negeri", "sdn").replace("smp negeri", "smpn").split())


def eval_ext(pred: LenteraPredictor) -> None:
    rows = load_csv(FILES["EXT"])
    t0 = time.perf_counter()
    cat_ok = 0
    sch_ok = 0
    sch_abstain_safe = 0
    kec_ok = 0
    kec_tot = 0
    pii_fp = 0
    sch_err = Counter()
    cat_err = Counter()

    for row in rows:
        txt = row["teks_aduan"]
        gt_cat = row["kategori_diharapkan"].strip()
        gt_sch = row["sekolah_diharapkan"].strip()
        gt_kec = row["kecamatan_diharapkan"].strip()
        res = pred.predict(txt)
        if res["category"] == gt_cat:
            cat_ok += 1
        else:
            cat_err[(gt_cat, res["category"])] += 1

        if "[SENSOR_" in res["rawText"]:
            pii_fp += 1

        pr_sch = (res.get("schoolName") or "").strip()
        cands = res.get("ambiguousSchoolCandidates") or []
        if not gt_sch or gt_sch.lower() in ("tidak disebut", "tidak disebutkan", "-", "none"):
            if not pr_sch:
                sch_ok += 1
            else:
                sch_err[(gt_sch or "(empty)", pr_sch)] += 1
        else:
            if _norm_school(pr_sch) == _norm_school(gt_sch) or (_norm_school(gt_sch) in _norm_school(pr_sch)):
                sch_ok += 1
            elif not pr_sch and len(cands) >= 2 and any(_norm_school(gt_sch) in _norm_school(c.get("schoolName") or c.get("name", "")) for c in cands):
                sch_ok += 1
                sch_abstain_safe += 1
            else:
                sch_err[(gt_sch, pr_sch or f"ABSTAIN(cands={len(cands)})")] += 1

        if gt_kec and gt_kec.lower() not in ("tidak disebut", "tidak disebutkan", "-"):
            kec_tot += 1
            pr_kec = (res.get("kecamatan") or "").strip().lower()
            if pr_kec == gt_kec.lower():
                kec_ok += 1

    dt = time.perf_counter() - t0
    print("\n" + "=" * 78)
    print(f"4. EXT — Ekstraksi & Rekomendasi (n={len(rows)}) | time={dt:.2f}s")
    print(f"   Category Match : {cat_ok}/{len(rows)} ({cat_ok/len(rows)*100:.2f}%)")
    print(f"   School Match   : {sch_ok}/{len(rows)} ({sch_ok/len(rows)*100:.2f}%) [incl. {sch_abstain_safe} safe multi-branch abstentions]")
    if kec_tot:
        print(f"   Kecamatan Match: {kec_ok}/{kec_tot} ({kec_ok/kec_tot*100:.2f}%)")
    print(f"   PII Hallucination (false positive): {pii_fp}/{len(rows)}")
    if cat_err:
        print("   Category Errors:", cat_err.most_common(6))
    if sch_err:
        print("   School Errors  :", sch_err.most_common(6))


def eval_sub(pred: LenteraPredictor) -> None:
    rows = load_csv(FILES["SUB"])
    t0 = time.perf_counter()
    y_true, y_pred = [], []
    by_pair = defaultdict(lambda: [0, 0, Counter(), None])

    for row in rows:
        txt = row["teks_aduan"]
        gt = row["kategori_utama_diharapkan"].strip()
        pair = row["jenis_kebingungan"].strip()
        res = pred.predict(txt)
        pr = res["category"]
        y_true.append(gt)
        y_pred.append(pr)
        by_pair[pair][1] += 1
        if pr == gt:
            by_pair[pair][0] += 1
        else:
            by_pair[pair][2][pr] += 1
            if by_pair[pair][3] is None:
                by_pair[pair][3] = (row["id"], gt, pr, res["confidenceScore"], txt[:100])

    dt = time.perf_counter() - t0
    acc = accuracy_score(y_true, y_pred)
    _, _, f1, _ = precision_recall_fscore_support(y_true, y_pred, average="macro", zero_division=0)
    print("\n" + "=" * 78)
    print(f"5. SUB — Subkategori & Disambiguasi Konteks (n={len(rows)}) | time={dt:.2f}s")
    print(f"   Accuracy={acc*100:.2f}% | Macro-F1={f1*100:.2f}%")
    print("\n   Breakdown by jenis_kebingungan:")
    for pair, (ok, tot, wrong_c, sample) in sorted(by_pair.items()):
        print(f"   - {pair:48s}: {ok:3d}/{tot:3d} ({ok/tot*100:5.1f}%)")
        if sample:
            print(f"       err={dict(wrong_c)} | ex {sample[0]} ({sample[1]}->{sample[2]}, {sample[3]*100:.1f}%): {sample[4]}")


def eval_cal(pred: LenteraPredictor) -> None:
    rows = load_csv(FILES["CAL"])
    t0 = time.perf_counter()
    by_band = defaultdict(lambda: {
        "n": 0, "exp_conf": "", "cat_ok": 0, "cat_tot": 0,
        "tiers": Counter(), "scores": [], "review": 0, "prios": Counter(), "msgTypes": Counter()
    })

    for row in rows:
        txt = row["teks_aduan"]
        gt = row["kategori_diharapkan"].strip()
        grp = row["kelompok_kesulitan"].strip()
        exp_c = row["confidence_behavior_diharapkan"].strip()
        res = pred.predict(txt)
        b = by_band[grp]
        b["n"] += 1
        b["exp_conf"] = exp_c
        b["tiers"][res["confidenceTier"]] += 1
        b["scores"].append(res["confidenceScore"])
        if res["verificationStatus"] == "Perlu Tinjauan":
            b["review"] += 1
        b["prios"][res["priority"]] += 1
        b["msgTypes"][res["messageType"]] += 1
        if gt in CANONICAL_9:
            b["cat_tot"] += 1
            if res["category"] == gt:
                b["cat_ok"] += 1

    dt = time.perf_counter() - t0
    print("\n" + "=" * 78)
    print(f"6. CAL — Confidence Calibration & Abstention (n={len(rows)}) | time={dt:.2f}s")
    print("\n   Breakdown by kelompok_kesulitan:")
    for grp, b in sorted(by_band.items()):
        mean_s = sum(b["scores"]) / len(b["scores"]) * 100
        rev_r = b["review"] / b["n"] * 100
        cat_str = f"cat={b['cat_ok']}/{b['cat_tot']}" if b["cat_tot"] else "cat=N/A"
        print(
            f"   - {grp:36s} (exp={b['exp_conf']:12s}) | n={b['n']:2d} | {cat_str:10s} | "
            f"mean={mean_s:5.1f}% | review={rev_r:5.1f}% | tiers={dict(b['tiers'])}"
        )


def main() -> None:
    pred = LenteraPredictor()
    if "--only-ext-sub-cal" in sys.argv:
        eval_ext(pred)
        eval_sub(pred)
        eval_cal(pred)
        return
    if "--skip-cat4500" not in sys.argv:
        eval_cat4500(pred)
    eval_sec(pred)
    eval_fai(pred)
    eval_ext(pred)
    eval_sub(pred)
    eval_cal(pred)


if __name__ == "__main__":
    main()
