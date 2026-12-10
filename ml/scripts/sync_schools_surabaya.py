"""One-time / periodic sync script to fetch official Surabaya schools (SD, SMP, SMA, SMK)
from public free Indonesian School APIs into ml/data/schools_surabaya.json.
"""
import json
import re
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Dict, List, Optional

ROOT = Path(__file__).resolve().parents[1]
OUT_PATH = ROOT / "data" / "schools_surabaya.json"

ALLOWED_LEVELS = {"SD", "SMP", "SMA", "SMK"}


def fetch_json(url: str, timeout: int = 20) -> Any:
    req = urllib.request.Request(
        url,
        headers={"User-Agent": "LENTERA-Dispendik-Surabaya/1.0", "Accept": "application/json"},
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def clean_kecamatan(raw: Optional[str]) -> Optional[str]:
    if not raw:
        return None
    val = re.sub(r"^\s*kec\.?\s*", "", str(raw).strip(), flags=re.IGNORECASE)
    return val.strip().title() if val.strip() else None


def title_school_name(name: str) -> str:
    raw = re.sub(r"\s+", " ", str(name or "").strip())
    words = raw.split(" ")
    out = []
    acronyms = {"SD", "SDN", "SMP", "SMPN", "SMA", "SMAN", "SMK", "SMKN", "TK", "PAUD", "MI", "MTS", "MA", "IT", "I", "II", "III", "IV", "V", "VI", "VII", "VIII", "IX", "X"}
    for w in words:
        up = w.upper()
        if up in acronyms:
            out.append(up)
        else:
            out.append(w.capitalize())
    return " ".join(out)


def build_aliases(school_name: str) -> List[str]:
    aliases = set()
    up = school_name.upper()

    # SMP NEGERI 2 SURABAYA -> SMPN 2 Surabaya, SMPN 2 Sby, SMP 2 Surabaya, SMPN 2
    m_smp = re.match(r"^SMP\s+NEGERI\s+(\d+)\s*SURABAYA$", up)
    if m_smp:
        n = m_smp.group(1)
        aliases.update([f"SMPN {n} Surabaya", f"SMPN {n} Sby", f"SMP {n} Surabaya", f"SMPN {n}"])

    m_smpn = re.match(r"^SMPN\s+(\d+)(?:\s+SURABAYA)?$", up)
    if m_smpn:
        n = m_smpn.group(1)
        aliases.update([f"SMP Negeri {n} Surabaya", f"SMPN {n} Surabaya", f"SMPN {n} Sby", f"SMP {n} Surabaya", f"SMPN {n}"])

    m_sma = re.match(r"^SMA\s+NEGERI\s+(\d+)\s*SURABAYA$", up)
    if m_sma:
        n = m_sma.group(1)
        aliases.update([f"SMAN {n} Surabaya", f"SMAN {n} Sby", f"SMA {n} Surabaya", f"SMAN {n}"])

    m_smk = re.match(r"^SMK\s+NEGERI\s+(\d+)\s*SURABAYA$", up)
    if m_smk:
        n = m_smk.group(1)
        aliases.update([f"SMKN {n} Surabaya", f"SMKN {n} Sby", f"SMK {n} Surabaya", f"SMKN {n}"])

    m_sd = re.match(r"^SD\s+NEGERI\s+(.+)$", up)
    if m_sd:
        rest = title_school_name(m_sd.group(1))
        aliases.update([f"SDN {rest}", f"SDN {rest} Surabaya", f"SDN {rest} Sby"])

    m_sdn = re.match(r"^SDN\s+(.+)$", up)
    if m_sdn:
        rest = title_school_name(m_sdn.group(1))
        aliases.update([f"SD Negeri {rest}", f"SDN {rest} Surabaya", f"SDN {rest} Sby"])

    aliases.discard(school_name)
    return sorted(aliases)


def parse_coord(lat_val: Any, lng_val: Any):
    try:
        lat = float(lat_val)
        lng = float(lng_val)
        # Valid bounding box around Kota Surabaya
        if -7.45 <= lat <= -7.15 and 112.55 <= lng <= 112.90:
            return round(lat, 6), round(lng, 6), "Terverifikasi"
    except (TypeError, ValueError):
        pass
    return None, None, "Belum Terverifikasi"


def try_wanrabbae() -> List[Dict[str, Any]]:
    """Fetch Surabaya schools (kab_kota=056000) from api-sekolah-indonesia.vercel.app."""
    results: List[Dict[str, Any]] = []
    for level in ("SD", "SMP", "SMA", "SMK"):
        page = 1
        while page <= 15:
            url = (
                f"https://api-sekolah-indonesia.vercel.app/sekolah/{level}"
                f"?kab_kota=056000&perPage=200&page={page}"
            )
            data = fetch_json(url, timeout=20)
            items = data.get("dataSekolah") or data.get("data") or []
            if not items:
                break
            for item in items:
                npsn = str(item.get("npsn") or "").strip()
                raw_name = str(item.get("sekolah") or item.get("nama") or "").strip()
                if not npsn or not raw_name:
                    continue
                name = title_school_name(raw_name)
                lat, lng, coord_status = parse_coord(item.get("lintang"), item.get("bujur"))
                results.append(
                    {
                        "npsn": npsn,
                        "schoolName": name,
                        "level": level,
                        "kecamatan": clean_kecamatan(item.get("kecamatan")),
                        "kelurahan": None,
                        "lat": lat,
                        "lng": lng,
                        "coordinateStatus": coord_status,
                        "aliases": build_aliases(name),
                    }
                )
            if len(items) < 200:
                break
            page += 1
        print(f"  [wanrabbae] {level}: total accumulated = {len(results)}")
    return results


def try_devapi() -> List[Dict[str, Any]]:
    """Fallback: fetch Surabaya schools from sekolah.devapi.id."""
    results: List[Dict[str, Any]] = []
    page = 1
    while page <= 25:
        qs = urllib.parse.urlencode({"kabupaten_kota": "Kota Surabaya", "limit": 100, "page": page})
        url = f"https://sekolah.devapi.id/sekolah?{qs}"
        data = fetch_json(url, timeout=20)
        items = data.get("data") or []
        if not items:
            break
        for item in items:
            level = str(item.get("bentuk_pendidikan") or item.get("jenjang") or "").upper().strip()
            if level not in ALLOWED_LEVELS:
                continue
            npsn = str(item.get("npsn") or "").strip()
            raw_name = str(item.get("nama") or item.get("sekolah") or "").strip()
            if not npsn or not raw_name:
                continue
            name = title_school_name(raw_name)
            lat, lng, coord_status = parse_coord(
                item.get("lintang") or item.get("latitude"),
                item.get("bujur") or item.get("longitude"),
            )
            results.append(
                {
                    "npsn": npsn,
                    "schoolName": name,
                    "level": level,
                    "kecamatan": clean_kecamatan(item.get("kecamatan")),
                    "kelurahan": item.get("kelurahan") or item.get("desa_kelurahan") or None,
                    "lat": lat,
                    "lng": lng,
                    "coordinateStatus": coord_status,
                    "aliases": build_aliases(name),
                }
            )
        if len(items) < 100:
            break
        page += 1
    print(f"  [devapi] total fetched = {len(results)}")
    return results


def main():
    existing_by_npsn: Dict[str, Dict[str, Any]] = {}
    if OUT_PATH.exists():
        for s in json.loads(OUT_PATH.read_text(encoding="utf-8")):
            existing_by_npsn[s["npsn"]] = s

    fetched: List[Dict[str, Any]] = []
    source_used = None
    for name, fn in (("wanrabbae", try_wanrabbae), ("devapi", try_devapi)):
        try:
            print(f"Trying {name} API...")
            fetched = fn()
            if len(fetched) >= 50:
                source_used = name
                break
        except Exception as exc:
            print(f"  [{name}] failed: {exc}")

    if not fetched:
        raise SystemExit("Gagal menarik data dari kedua API publik. Data lokal existing tetap dipertahankan.")

    merged: Dict[str, Dict[str, Any]] = {}
    for s in fetched:
        merged[s["npsn"]] = s

    # Preserve curated core schools (ensure exact verified coordinates & aliases stay intact)
    for npsn, curated in existing_by_npsn.items():
        if npsn in merged:
            cur_aliases = set(merged[npsn].get("aliases", [])) | set(curated.get("aliases", []))
            cur_aliases.discard(curated["schoolName"])
            merged[npsn]["schoolName"] = curated["schoolName"]
            merged[npsn]["aliases"] = sorted(cur_aliases)
            if curated.get("lat") is not None and merged[npsn].get("lat") is None:
                merged[npsn]["lat"] = curated["lat"]
                merged[npsn]["lng"] = curated["lng"]
                merged[npsn]["coordinateStatus"] = curated.get("coordinateStatus", "Terverifikasi")
            if curated.get("kelurahan") and not merged[npsn].get("kelurahan"):
                merged[npsn]["kelurahan"] = curated["kelurahan"]
        else:
            merged[npsn] = curated

    final_list = sorted(merged.values(), key=lambda x: (x["level"], x["schoolName"]))
    OUT_PATH.write_text(json.dumps(final_list, indent=2, ensure_ascii=False), encoding="utf-8")

    with_coords = sum(1 for s in final_list if s.get("lat") is not None)
    print(
        f"SUCCESS [{source_used}]: saved {len(final_list)} Surabaya schools "
        f"({with_coords} with verified coordinates) -> {OUT_PATH}"
    )


if __name__ == "__main__":
    main()
