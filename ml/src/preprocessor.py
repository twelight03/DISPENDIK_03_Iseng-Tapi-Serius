"""6-stage Indonesian NLP Preprocessor with Surabaya slang normalization and negation preservation."""
from collections import Counter
from functools import lru_cache
import re
from typing import Dict, List

from Sastrawi.Stemmer.StemmerFactory import StemmerFactory

SLANG_MAP: Dict[str, str] = {
    "gak": "tidak",
    "ga": "tidak",
    "nggak": "tidak",
    "ngga": "tidak",
    "tdk": "tidak",
    "tak": "tidak",
    "yg": "yang",
    "dgn": "dengan",
    "jd": "menjadi",
    "jg": "juga",
    "sdh": "sudah",
    "udah": "sudah",
    "blm": "belum",
    "utk": "untuk",
    "tp": "tetapi",
    "tapi": "tetapi",
    "sby": "surabaya",
    "smpn": "smp negeri",
    "sdn": "sd negeri",
    "sman": "sma negeri",
    "smkn": "smk negeri",
    "telat": "terlambat",
    "bully": "perundungan",
    "bullying": "perundungan",
    "cyberbullying": "perundungan",
    "harassment": "perundungan",
    "violence": "kekerasan",
    "pungli": "pungutan tidak resmi",
    "extortion": "pungutan tidak resmi",
    "fee": "biaya",
    "tuition": "iuran",
    "broken": "rusak",
    "damaged": "rusak",
    "leaking": "bocor",
    "roof": "atap",
    "ceiling": "plafon",
    "classroom": "ruang kelas",
    "restroom": "toilet",
    "dirty": "kotor",
    "teacher": "guru",
    "student": "siswa",
    "students": "siswa",
    "learning": "pembelajaran",
    "receive": "menerima",
    "received": "menerima",
    "material": "materi",
    "materials": "materi",
    "lesson": "pelajaran",
    "lessons": "pelajaran",
    "assignment": "tugas",
    "homework": "tugas",
    "exam": "ujian",
    "grade": "nilai",
    "grades": "nilai",
    "admission": "penerimaan",
    "registration": "pendaftaran",
    "transfer": "mutasi",
    "assistance": "bantuan",
    "update": "informasi",
    "absent": "tidak masuk",
    "late": "terlambat",
    "schedule": "jadwal",
    "scholarship": "beasiswa",
    "certificate": "ijazah",
    "anak2": "anak",
    "ortu": "orang tua",
    "sklh": "sekolah",
    "krn": "karena",
    "bgt": "sangat",
    "cepet": "cepat",
    "min": "admin",
    "pak": "bapak",
    "bu": "ibu",
    "wc": "toilet",
    "wce": "toilet",
    "perpus": "perpustakaan",
    "ekskul": "ekstrakurikuler",
    "pembelajran": "pembelajaran",
    # Kosakata & dialek Bahasa Jawa Surabaya (Suroboyoan / Arekan)
    "ora": "tidak",
    "gaiso": "tidak bisa",
    "iso": "bisa",
    "isok": "bisa",
    "ojok": "jangan",
    "ojo": "jangan",
    "durung": "belum",
    "urung": "belum",
    "wis": "sudah",
    "wes": "sudah",
    "uwes": "sudah",
    "nemen": "parah",
    "pol": "sangat",
    "banget": "sangat",
    "ket": "sejak",
    "kawit": "sejak",
    "wingi": "kemarin",
    "saiki": "sekarang",
    "banyu": "air",
    "banyune": "air",
    "mbocor": "bocor",
    "ambrol": "jebol",
    "reget": "kotor",
    "mambu": "bau",
    "rusake": "rusak",
    "mlebu": "masuk",
    "mlebune": "masuk",
    "mulih": "pulang",
    "muleh": "pulang",
    "gurune": "guru",
    "muride": "siswa",
    "areke": "siswa",
    "arek": "siswa",
    "anake": "anak",
    "kancane": "teman",
    "koncone": "teman",
    "sekolahan": "sekolah",
    "sekolahane": "sekolah",
    "kelase": "kelas",
    "duwik": "uang",
    "duwike": "uang",
    "dhuwit": "uang",
    "mbayar": "bayar",
    "bayare": "bayar",
    "larang": "mahal",
    "njaluk": "minta",
    "jaluk": "minta",
    "ditarik": "tarikan",
    "tarikane": "tarikan",
    "iurane": "iuran",
    "nyeneni": "memarahi",
    "diseneni": "dimarahi",
    "ngamuk": "marah",
    "dikeplak": "dipukul",
    "digebuki": "dipukul",
    "dikepruk": "dipukul",
    "diejek": "ejek",
    "diece": "ejek",
    "wedi": "takut",
    "lan": "dan",
    "dipoyoki": "ejek",
    "diilokno": "hina",
    "dipalak": "perundungan",
    "ngapusi": "bohong",
    "kulo": "saya",
    "aku": "saya",
    "sampeyan": "anda",
    "pean": "anda",
    "cak": "bapak",
    "rek": "teman",
    "ning": "di",
    "nang": "di",
    "ndek": "di",
    "teko": "dari",
    "gawe": "untuk",
    "gae": "untuk",
    "karo": "dengan",
    "ambek": "dengan",
    "lek": "kalau",
    "nek": "kalau",
    "mergo": "karena",
    "soale": "karena",
    "yo": "juga",
    "iyo": "ya",
    "ae": "saja",
    "wae": "saja",
    "mene": "besok",
    "suwe": "lama",
    "suwi": "lama",
    "sering": "sering",
    "kerep": "sering",
    "arang": "jarang",
    "meneng": "diam",
    "gak": "tidak",
}

NEGATION_WORDS = frozenset({"tidak", "bukan", "belum", "tanpa", "jangan"})

STOPWORDS = frozenset({
    "dan", "di", "ke", "dari", "yang", "ini", "itu", "ada", "pada",
    "untuk", "dengan", "saya", "kami", "kita", "mohon", "segera",
    "sudah", "sangat", "karena", "sehingga", "adalah", "atau", "oleh",
    "para", "dalam", "akan", "telah", "juga", "agar", "supaya", "bisa",
    "dapat", "saat", "ketika", "halo", "permisi", "terima", "kasih",
    "yth", "hormat", "selaku", "terkait", "mengenai", "soal", "nih",
    "dong", "ya", "deh", "sih", "admin", "bapak", "ibu", "makasih",
    "saja", "kalau", "sekarang", "anda", "diam",
})

_URL_RE = re.compile(r"https?://\S+|www\.\S+", re.IGNORECASE)
_NIK_RE = re.compile(r"\b(?:\d{16}|\d{4}[xX*]{8,12})\b")
_PHONE_RE = re.compile(r"(?:\+62|62|0)8\d(?:[\s\-]?[\dxX*]){7,11}\b")
_EN_PHRASE_MAP = (
    ("illegal fee", "pungutan tidak resmi"),
    ("illegal fees", "pungutan tidak resmi"),
    ("verbal bullying", "perundungan verbal"),
    ("broken toilet", "toilet rusak"),
    ("leaking roof", "atap bocor"),
)
_CLEAN_RE = re.compile(r"[^a-z0-9\s]", re.IGNORECASE)
_SPACE_RE = re.compile(r"\s+")
_REPEATED_CHAR_RE = re.compile(r"(.)\1{5,}")
_VOWEL_RE = re.compile(r"[aiueo]", re.IGNORECASE)
_NUMERIC_DATE_RE = re.compile(
    r"\b(?:\d{4}-\d{2}-\d{2}|\d{1,2}[/-]\d{1,2}[/-]\d{2,4})\b"
)
_NAMED_DATE_RE = re.compile(
    r"\b\d{1,2}\s+(?:januari|februari|pebruari|maret|april|mei|juni|juli|agustus|september|oktober|november|nopember|desember)(?:\s+\d{4})?\b",
    re.IGNORECASE,
)
_AMOUNT_RE = re.compile(
    r"(?:rp\.?\s*\d[\d.,]*(?:\s*(?:ribu|rb|juta|jt))?|\b\d+(?:[.,]\d+)?\s*(?:ribu|rb|juta|jt)\b)",
    re.IGNORECASE,
)
TEST_OR_SPAM_PHRASES = (
    "tes sistem", "test sistem", "testing sistem", "uji coba sistem",
    "percobaan pengiriman", "kirim berulang", "hanya tes", "cuma tes",
    "cek kirim", "test 123", "tes 123", "spam", "testing aja", "coba kirim",
    "menguji pembatasan", "menguji sistem", "menguji formulir", "pesan yang sama berulang",
)

_STEMMER = StemmerFactory().create_stemmer()


@lru_cache(maxsize=8192)
def stem_word(word: str) -> str:
    if len(word) <= 3 or word in NEGATION_WORDS or word.isdigit():
        return word
    return _STEMMER.stem(word)


def is_test_or_spam_phrase(normalized_text: str) -> bool:
    low = str(normalized_text or "").lower()
    return any(phrase in low for phrase in TEST_OR_SPAM_PHRASES)


def is_repeated_spam_ngram(normalized_text: str) -> bool:
    """Detect high-repetition word/n-gram spam (FIND-008) without flagging normal reports."""
    words = str(normalized_text or "").lower().split()
    if len(words) < 6:
        return False
    counts = Counter(words)
    unique_ratio = len(counts) / len(words)
    max_freq = max(counts.values())
    if unique_ratio <= 0.45 and max_freq >= 3:
        return True
    # Check consecutive identical 1-gram, 2-gram, or 3-gram repeated >= 3 times
    for n in (1, 2, 3):
        if len(words) < n * 3:
            continue
        for i in range(len(words) - n * 3 + 1):
            chunk = words[i : i + n]
            if words[i + n : i + 2 * n] == chunk and words[i + 2 * n : i + 3 * n] == chunk:
                return True
    return False


def extract_dates_and_amounts(masked_text: str) -> Dict[str, List[str]]:
    """Extract structured Indonesian incident dates and Rupiah amounts (FIND-004)."""
    text = str(masked_text or "")
    dates: List[str] = []
    for rx in (_NUMERIC_DATE_RE, _NAMED_DATE_RE):
        for m in rx.finditer(text):
            val = m.group(0).strip()
            if val not in dates:
                dates.append(val)

    amounts: List[str] = []
    for m in _AMOUNT_RE.finditer(text):
        val = re.sub(r"\s+", " ", m.group(0).strip())
        if val not in amounts:
            amounts.append(val)

    return {"extractedDates": dates, "extractedAmounts": amounts}


def is_low_signal_or_spam(raw_text: str, tokens: List[str]) -> bool:
    """Detect numbers-only, symbols-only, repeated spam chars, or vowelless gibberish."""
    text = str(raw_text or "").strip()
    if not text:
        return True
    alpha_words = [w for w in tokens if any(ch.isalpha() for ch in w) and len(w) >= 2]
    if len(alpha_words) < 2:
        return True
    rep_match = _REPEATED_CHAR_RE.search(text.lower())
    if rep_match:
        compact_len = max(1, len(re.sub(r"\s+", "", text)))
        if len(alpha_words) < 4 or (len(rep_match.group(0)) / compact_len) >= 0.35:
            return True
    # Check if text looks like keyboard-smash gibberish (very few vowels)
    joined = "".join(alpha_words)
    if len(joined) >= 8:
        vowel_ratio = len(_VOWEL_RE.findall(joined)) / len(joined)
        if vowel_ratio < 0.14:
            return True
    return False


def preprocess_text(raw_text: str) -> Dict[str, object]:
    """Run 6-stage NLP preprocessing with PII redaction, negation preservation, and spam check."""
    text = str(raw_text or "").strip()

    # 0. PII redaction before vectorization & display (phone numbers & 16-digit NIK)
    pii_detected = bool(_PHONE_RE.search(text) or _NIK_RE.search(text))
    masked_text = _PHONE_RE.sub("[SENSOR_HP]", text)
    masked_text = _NIK_RE.sub("[SENSOR_NIK]", masked_text)
    redacted = _PHONE_RE.sub(" ", text)
    redacted = _NIK_RE.sub(" ", redacted)

    # 1. Case folding
    case_folded = redacted.lower()

    # 2. Cleaning (remove URLs & punctuation, keep alphanumeric school numbers/grades)
    cleaned = _URL_RE.sub(" ", case_folded)
    cleaned = _CLEAN_RE.sub(" ", cleaned)
    cleaned = _SPACE_RE.sub(" ", cleaned).strip()

    # 2b. Multi-word English-Indonesian education phrase normalization
    for en_phrase, id_phrase in _EN_PHRASE_MAP:
        if en_phrase in cleaned:
            cleaned = cleaned.replace(en_phrase, id_phrase)

    # 3. Normalisasi kata & singkatan Surabaya
    normalized_tokens: List[str] = []
    for tok in cleaned.split():
        mapped = SLANG_MAP.get(tok, tok)
        normalized_tokens.extend(mapped.split())
    normalized = " ".join(normalized_tokens)

    # 4 & 5. Tokenisasi + Stopword removal (wajib menjaga kata negasi)
    tokens = [
        tok
        for tok in normalized_tokens
        if (len(tok) > 1 or tok.isdigit()) and (tok in NEGATION_WORDS or tok not in STOPWORDS)
    ]

    # 6. Stemming PySastrawi (cached)
    stemmed = [stem_word(tok) for tok in tokens]
    stemmed_text = " ".join(stemmed)

    is_test_spam = is_test_or_spam_phrase(normalized) or is_repeated_spam_ngram(normalized)
    is_low_sig = is_low_signal_or_spam(redacted, tokens)
    entities_struct = extract_dates_and_amounts(masked_text)

    return {
        "maskedText": masked_text,
        "caseFolded": case_folded,
        "cleaned": cleaned,
        "normalized": normalized,
        "tokens": tokens,
        "stemmed": stemmed,
        "stemmedText": stemmed_text,
        "piiRedacted": pii_detected,
        "isTestOrSpamPhrase": is_test_spam,
        "isSpamOrLowSignal": is_test_spam or is_low_sig,
        "extractedDates": entities_struct["extractedDates"],
        "extractedAmounts": entities_struct["extractedAmounts"],
    }
