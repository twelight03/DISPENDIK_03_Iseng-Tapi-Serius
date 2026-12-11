"""Seeder Database LENTERA (MySQL XAMPP / SQLite):
1. Membuat database `lentera_db` (jika memakai MySQL) & seluruh 8 tabel Bahasa Indonesia.
2. Mengisi 31 kecamatan Kota Surabaya (BPS).
3. Mengisi unit penanggung jawab & 9 kategori dari `ml/data/categories_registry.json`.
4. Mengisi seluruh master sekolah Surabaya dari `ml/data/schools_surabaya.json`.
5. Membuat akun demo `operator` (Operator) dan `pimpinan` (Pimpinan).
6. Mengisi log evaluasi model dari `ml/artifacts/current/metrics.json`.
7. Mengisi 6 contoh aduan awal lewat pipeline ML aktual.
"""
from __future__ import annotations

import json
from pathlib import Path
import sys

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

import pymysql
from sqlalchemy.engine import make_url

from app.config import ML_ROOT, settings
from app.database import Base, SessionLocal, engine
from app.models import (
    Aduan,
    EvaluasiModel,
    Kategori,
    Kecamatan,
    Pengguna,
    Sekolah,
    UnitPenanggungJawab,
)
from app.schemas import ComplaintCreateRequest
from app.security import hash_password
from app.services.complaint_service import create_complaint

SURABAYA_31_DISTRICTS = [
    ("Asemrowo", "3578280"), ("Benowo", "3578290"), ("Bubutan", "3578140"),
    ("Bulak", "3578260"), ("Dukuh Pakis", "3578040"), ("Gayungan", "3578020"),
    ("Genteng", "3578160"), ("Gubeng", "3578170"), ("Gunung Anyar", "3578090"),
    ("Jambangan", "3578030"), ("Karang Pilang", "3578010"), ("Kenjeran", "3578250"),
    ("Krembangan", "3578220"), ("Lakarsantri", "3578310"), ("Mulyorejo", "3578190"),
    ("Pabean Cantikan", "3578230"), ("Pakal", "3578300"), ("Rungkut", "3578080"),
    ("Sambikerep", "3578270"), ("Sawahan", "3578120"), ("Semampir", "3578240"),
    ("Simokerto", "3578210"), ("Sukolilo", "3578180"), ("Sukomanunggal", "3578110"),
    ("Tambaksari", "3578200"), ("Tandes", "3578100"), ("Tegalsari", "3578130"),
    ("Tenggilis Mejoyo", "3578070"), ("Wiyung", "3578050"), ("Wonocolo", "3578060"),
    ("Wonokromo", "3578150"),
]

SAMPLE_COMPLAINTS = [
    ("WargaKu", "Toilet siswa di SMP Negeri 2 Surabaya rusak parah, beberapa pintu tidak bisa dikunci dan saluran air mampet."),
    ("SP4N-LAPOR!", "Ada tarikan iuran wajib Rp250.000 per siswa di SMP Negeri 6 Surabaya tanpa rincian tertulis."),
    ("Hotline Lapor Cak Eri", "Rek, anakku wes ping piro diejek lan didorong koncone di SMP Negeri 1 Surabaya, saiki wedi mlebu kelas."),
    ("Pengaduan Sahabat Dispendik", "Ijazah anak saya di SMP Negeri 3 Surabaya belum bisa diambil karena ada kesalahan ketik nama."),
    ("WargaKu", "Plafon kelas di SDN Wonokusumo retak dan hampir runtuh, mohon segera diperiksa."),
    ("SP4N-LAPOR!", "Beasiswa Pemuda Tangguh dan PIP untuk siswa tidak mampu di SMA Negeri 5 Surabaya belum cair sampai sekarang."),
]


def ensure_mysql_database() -> None:
    if not settings.DATABASE_URL.startswith("mysql"):
        return
    url = make_url(settings.DATABASE_URL)
    conn = pymysql.connect(
        host=url.host or "127.0.0.1",
        port=url.port or 3306,
        user=url.username or "root",
        password=url.password or "",
        charset="utf8mb4",
    )
    try:
        with conn.cursor() as cur:
            cur.execute(
                f"CREATE DATABASE IF NOT EXISTS `{url.database}` "
                "CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci"
            )
        conn.commit()
    finally:
        conn.close()


def seed_all() -> None:
    ensure_mysql_database()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        # 1. 31 Kecamatan Surabaya
        for name, code in SURABAYA_31_DISTRICTS:
            if not db.query(Kecamatan).filter(Kecamatan.nama_kecamatan == name).first():
                db.add(Kecamatan(nama_kecamatan=name, kode_bps=code, punya_geojson=True))

        # 2. Kategori & Unit Penanggung Jawab dari ml/data/categories_registry.json
        reg_path = ML_ROOT / "data" / "categories_registry.json"
        registry = json.loads(reg_path.read_text(encoding="utf-8")) if reg_path.exists() else []
        units_seen = set()
        for item in registry:
            u_name = item["assignedUnit"]
            if u_name not in units_seen:
                units_seen.add(u_name)
                if not db.query(UnitPenanggungJawab).filter(UnitPenanggungJawab.nama_unit == u_name).first():
                    db.add(UnitPenanggungJawab(nama_unit=u_name))
            if not db.query(Kategori).filter(Kategori.nama_kategori == item["name"]).first():
                db.add(
                    Kategori(
                        nama_kategori=item["name"],
                        subkategori_json=item.get("subcategories", []),
                        kata_kunci_json=item.get("keywords", []),
                        kata_kunci_sub_json=item.get("subcategoryKeywords", {}),
                        unit_penanggung_jawab=u_name,
                        label_kewenangan=item.get("authorityLabel", "Dinas Pendidikan Kota Surabaya"),
                        lintas_instansi=bool(item.get("crossAgency", False)),
                        urgensi_dasar=int(item.get("baseUrgency", 65)),
                        dampak_dasar=int(item.get("baseImpact", 65)),
                        bawaan_sistem=bool(item.get("isDefault", True)),
                    )
                )

        # 3. Master Sekolah Surabaya dari ml/data/schools_surabaya.json
        sch_path = ML_ROOT / "data" / "schools_surabaya.json"
        schools = json.loads(sch_path.read_text(encoding="utf-8")) if sch_path.exists() else []
        existing_npsn = {r[0] for r in db.query(Sekolah.npsn).all()}
        added_schools = 0
        for s in schools:
            npsn = str(s.get("npsn") or "").strip()
            if not npsn or npsn in existing_npsn:
                continue
            existing_npsn.add(npsn)
            db.add(
                Sekolah(
                    npsn=npsn,
                    nama_sekolah=s.get("schoolName") or s.get("name") or "",
                    alias_json=s.get("aliases") or [],
                    status_sekolah=s.get("status") or "Negeri",
                    jenjang=s.get("level") or "SMP",
                    kecamatan=s.get("kecamatan") or "Genteng",
                    kelurahan=s.get("kelurahan"),
                    alamat=s.get("address"),
                    lintang=s.get("lat"),
                    bujur=s.get("lng"),
                    status_verifikasi="Terverifikasi" if s.get("lat") and s.get("lng") else "Perlu Verifikasi Koordinat",
                )
            )
            added_schools += 1

        # 4. Pengguna Demo (hanya 2 peran: Operator & Pimpinan)
        if not db.query(Pengguna).filter(Pengguna.nama_pengguna == "operator").first():
            db.add(
                Pengguna(
                    nama_pengguna="operator",
                    kata_sandi_hash=hash_password("operator123"),
                    nama_lengkap="Operator Layanan Dispendik",
                    peran="Operator",
                )
            )
        if not db.query(Pengguna).filter(Pengguna.nama_pengguna == "pimpinan").first():
            db.add(
                Pengguna(
                    nama_pengguna="pimpinan",
                    kata_sandi_hash=hash_password("pimpinan123"),
                    nama_lengkap="Pimpinan Dinas Pendidikan Surabaya",
                    peran="Pimpinan",
                )
            )

        # 5. Evaluasi Model terbaru dari ml/artifacts/current/metrics.json
        metrics_path = ML_ROOT / "artifacts" / "current" / "metrics.json"
        if metrics_path.exists() and db.query(EvaluasiModel).count() == 0:
            m = json.loads(metrics_path.read_text(encoding="utf-8"))
            db.add(
                EvaluasiModel(
                    versi_model=m.get("trainedAt", "v1.0"),
                    jumlah_data_latih=int(m.get("trainSamples", 2426)),
                    jumlah_data_uji=int(m.get("testSamples", 607)),
                    macro_f1=float(m.get("macroF1", 1.0)),
                    akurasi=float(m.get("accuracy", 1.0)),
                    presisi_macro=float(m.get("precisionMacro", 1.0)),
                    recall_macro=float(m.get("recallMacro", 1.0)),
                    matriks_kebingungan=m.get("confusionMatrix", {}),
                    data_simulasi=bool(m.get("isSimulationData", True)),
                )
            )

        db.commit()

        # 6. Contoh aduan awal (hanya jika tabel aduan masih kosong)
        added_complaints = 0
        if db.query(Aduan).count() == 0:
            op = db.query(Pengguna).filter(Pengguna.nama_pengguna == "operator").first()
            for chan, txt in SAMPLE_COMPLAINTS:
                create_complaint(db, ComplaintCreateRequest(channel=chan, rawText=txt), actor=op)
                added_complaints += 1

        print(
            f"SEED SELESAI ({settings.DATABASE_URL.split('://')[0]}): "
            f"kecamatan={db.query(Kecamatan).count()}, "
            f"kategori={db.query(Kategori).count()}, "
            f"unit={db.query(UnitPenanggungJawab).count()}, "
            f"sekolah={db.query(Sekolah).count()} (+{added_schools}), "
            f"pengguna={db.query(Pengguna).count()}, "
            f"aduan={db.query(Aduan).count()} (+{added_complaints})"
        )
    finally:
        db.close()


if __name__ == "__main__":
    seed_all()
