"""CLI script to train and evaluate the LENTERA NLP/ML model."""
import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.trainer import train_and_promote


def main():
    result = train_and_promote()
    m = result["metrics"]
    print("=== LENTERA ML TRAINING SUMMARY ===")
    print(f"Promoted        : {result['promoted']} ({result['reason']})")
    print(f"Total Samples   : {m['totalSamples']} (train={m['trainSamples']}, test={m['testSamples']})")
    print(f"Classes ({len(m['classes'])})     : {', '.join(m['classes'])}")
    print(f"Macro-F1        : {m['macroF1']:.4f}")
    print(f"Accuracy        : {m['accuracy']:.4f}")
    print(f"Precision Macro : {m['precisionMacro']:.4f}")
    print(f"Recall Macro    : {m['recallMacro']:.4f}")
    if m.get("oodBenchmark"):
        ood = m["oodBenchmark"]
        print(
            f"OOD Freeform ({ood['samples']}): Macro-F1={ood['macroF1']:.4f}, "
            f"Accuracy={ood['accuracy']:.4f} (mismatches={ood['mismatchCount']})"
        )
    if m["skippedUnderRepresentedClasses"]:
        print(f"Skipped (<6)    : {json.dumps(m['skippedUnderRepresentedClasses'])}")


if __name__ == "__main__":
    main()
