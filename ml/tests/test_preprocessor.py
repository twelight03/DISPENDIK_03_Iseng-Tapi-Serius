import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from src.preprocessor import preprocess_text


def test_surabaya_slang_and_negation_preserved():
    raw = "Toilet di SMPN 2 Sby gak dibenerin dan air blm mengalir tanpa kejelasan!"
    prep = preprocess_text(raw)

    assert "smp negeri 2 surabaya" in prep["normalized"]
    assert "tidak" in prep["tokens"]
    assert "belum" in prep["tokens"]
    assert "tanpa" in prep["tokens"]
    assert "tidak" in prep["stemmed"]
    assert "belum" in prep["stemmed"]
    assert "2" in prep["tokens"]
