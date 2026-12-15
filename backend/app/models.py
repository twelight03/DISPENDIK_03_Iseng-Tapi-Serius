"""Model ORM SQLAlchemy untuk 8 Tabel Bahasa Indonesia LENTERA."""
from __future__ import annotations

from datetime import datetime, timedelta, timezone

from sqlalchemy import (
    BigInteger,
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .database import Base

WIB = timezone(timedelta(hours=7))


def now_wib() -> datetime:
    return datetime.now(WIB).replace(tzinfo=None)


class Sekolah(Base):
    __tablename__ = "sekolah"

    npsn: Mapped[str] = mapped_column(String(16), primary_key=True)
    nama_sekolah: Mapped[str] = mapped_column(String(180), nullable=False, index=True)
    alias_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    status_sekolah: Mapped[str] = mapped_column(String(16), nullable=False, default="Negeri")
    jenjang: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    kabupaten_kota: Mapped[str] = mapped_column(String(80), nullable=False, default="Kota Surabaya")
    kecamatan: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    kelurahan: Mapped[str | None] = mapped_column(String(80), nullable=True)
    alamat: Mapped[str | None] = mapped_column(String(255), nullable=True)
    lintang: Mapped[float | None] = mapped_column(Float, nullable=True)
    bujur: Mapped[float | None] = mapped_column(Float, nullable=True)
    sumber_data: Mapped[str] = mapped_column(
        String(160),
        nullable=False,
        default="Portal Data Kemendikdasmen - Data Induk Satuan Pendidikan",
    )
    sumber_koordinat: Mapped[str | None] = mapped_column(String(160), nullable=True)
    terakhir_diverifikasi: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    status_verifikasi: Mapped[str] = mapped_column(
        String(40), nullable=False, default="Terverifikasi"
    )
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    diperbarui_pada: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=now_wib, onupdate=now_wib
    )


class UnitPenanggungJawab(Base):
    __tablename__ = "unit_penanggung_jawab"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nama_unit: Mapped[str] = mapped_column(String(120), nullable=False, unique=True)
    aktif: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    diperbarui_pada: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=now_wib, onupdate=now_wib
    )


class Kecamatan(Base):
    __tablename__ = "kecamatan"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nama_kecamatan: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    kode_bps: Mapped[str | None] = mapped_column(String(16), nullable=True)
    punya_geojson: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    aktif: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    diperbarui_pada: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=now_wib, onupdate=now_wib
    )


class Kategori(Base):
    __tablename__ = "kategori"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nama_kategori: Mapped[str] = mapped_column(String(80), nullable=False, unique=True)
    subkategori_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    kata_kunci_json: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    kata_kunci_sub_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    unit_penanggung_jawab: Mapped[str] = mapped_column(String(120), nullable=False)
    label_kewenangan: Mapped[str] = mapped_column(
        String(120), nullable=False, default="Dinas Pendidikan Kota Surabaya"
    )
    lintas_instansi: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    urgensi_dasar: Mapped[int] = mapped_column(Integer, nullable=False, default=65)
    dampak_dasar: Mapped[int] = mapped_column(Integer, nullable=False, default=65)
    bawaan_sistem: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    aktif: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    diperbarui_pada: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=now_wib, onupdate=now_wib
    )


class Pengguna(Base):
    __tablename__ = "pengguna"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    nama_pengguna: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    kata_sandi_hash: Mapped[str] = mapped_column(String(255), nullable=False)
    nama_lengkap: Mapped[str] = mapped_column(String(120), nullable=False)
    peran: Mapped[str] = mapped_column(String(20), nullable=False, default="Operator")  # Operator | Pimpinan
    id_unit: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("unit_penanggung_jawab.id", ondelete="SET NULL"), nullable=True
    )
    aktif: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    diperbarui_pada: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=now_wib, onupdate=now_wib
    )


class Aduan(Base):
    __tablename__ = "aduan"

    id: Mapped[str] = mapped_column(String(24), primary_key=True)
    id_kanal_asal: Mapped[str | None] = mapped_column(String(64), nullable=True)
    kanal: Mapped[str] = mapped_column(String(40), nullable=False)
    tanggal_lapor: Mapped[datetime] = mapped_column(DateTime, nullable=False, index=True)
    teks_asli: Mapped[str] = mapped_column(Text, nullable=False)
    teks_tersensor: Mapped[str] = mapped_column(Text, nullable=False)

    # Atribut opsional kanal asal
    nama_pelapor: Mapped[str | None] = mapped_column(String(120), nullable=True)
    kategori_asal: Mapped[str | None] = mapped_column(String(120), nullable=True)
    lokasi_asal: Mapped[str | None] = mapped_column(String(255), nullable=True)
    instansi_tujuan_asal: Mapped[str | None] = mapped_column(String(160), nullable=True)
    status_asal: Mapped[str | None] = mapped_column(String(80), nullable=True)
    lampiran_json: Mapped[list | None] = mapped_column(JSON, nullable=True)
    payload_mentah_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)

    # Hasil NLP/ML & verifikasi operator
    jenis_pesan: Mapped[str] = mapped_column(String(32), nullable=False, default="complaint")
    kategori: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    subkategori: Mapped[str] = mapped_column(String(100), nullable=False)
    kategori_sekunder: Mapped[str | None] = mapped_column(String(80), nullable=True)
    subkategori_sekunder: Mapped[str | None] = mapped_column(String(100), nullable=True)
    daftar_kategori_json: Mapped[list | None] = mapped_column(JSON, nullable=True)
    skor_keyakinan: Mapped[float] = mapped_column(Float, nullable=False)
    tingkat_keyakinan: Mapped[str] = mapped_column(String(16), nullable=False)
    status_verifikasi: Mapped[str] = mapped_column(
        String(32), nullable=False, default="Menunggu Verifikasi", index=True
    )
    alasan_verifikasi_json: Mapped[list | None] = mapped_column(JSON, nullable=True)

    # Identifikasi objek, sekolah, & peta
    cakupan_objek: Mapped[str] = mapped_column(
        String(40), nullable=False, default="Belum Teridentifikasi"
    )
    npsn: Mapped[str | None] = mapped_column(
        String(16), ForeignKey("sekolah.npsn", ondelete="SET NULL"), nullable=True
    )
    nama_sekolah: Mapped[str | None] = mapped_column(String(180), nullable=True)
    kandidat_sekolah_json: Mapped[list | None] = mapped_column(JSON, nullable=True)
    multi_sekolah_json: Mapped[list | None] = mapped_column(JSON, nullable=True)
    konflik_kecamatan_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    kecamatan: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    kelurahan: Mapped[str | None] = mapped_column(String(80), nullable=True)
    lintang: Mapped[float | None] = mapped_column(Float, nullable=True)
    bujur: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Prioritas & kewenangan
    prioritas: Mapped[str] = mapped_column(String(16), nullable=False, index=True)
    skor_prioritas: Mapped[float] = mapped_column(Float, nullable=False)
    lintas_instansi: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    rincian_prioritas_json: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)

    # Tindak lanjut, duplikasi, completion gate
    status_tindak_lanjut: Mapped[str] = mapped_column(
        String(32), nullable=False, default="Belum Ditindaklanjuti", index=True
    )
    unit_penanggung_jawab: Mapped[str | None] = mapped_column(String(120), nullable=True)
    jam_respons: Mapped[float | None] = mapped_column(Float, nullable=True)
    potensi_duplikat_dari: Mapped[str | None] = mapped_column(
        String(24), ForeignKey("aduan.id", ondelete="SET NULL"), nullable=True
    )
    kemiripan_duplikat: Mapped[float | None] = mapped_column(Float, nullable=True)
    selesai_terverifikasi: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    catatan_penyelesaian: Mapped[str | None] = mapped_column(Text, nullable=True)
    bukti_foto_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    diverifikasi_selesai_oleh: Mapped[str | None] = mapped_column(String(120), nullable=True)
    diverifikasi_selesai_pada: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    # Jejak NLP & Optimistic Locking
    jejak_nlp_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    versi: Mapped[int] = mapped_column(Integer, nullable=False, default=1)
    data_simulasi: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    diperbarui_pada: Mapped[datetime] = mapped_column(
        DateTime, nullable=False, default=now_wib, onupdate=now_wib
    )

    riwayat: Mapped[list["RiwayatAduan"]] = relationship(
        "RiwayatAduan",
        back_populates="aduan",
        cascade="all, delete-orphan",
        order_by="RiwayatAduan.waktu_kejadian",
    )
    tindak_lanjut: Mapped[list["TindakLanjut"]] = relationship(
        "TindakLanjut",
        back_populates="aduan",
        cascade="all, delete-orphan",
        order_by="TindakLanjut.dibuat_pada",
    )


class RiwayatAduan(Base):
    __tablename__ = "riwayat_aduan"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_aduan: Mapped[str] = mapped_column(
        String(24), ForeignKey("aduan.id", ondelete="CASCADE"), nullable=False, index=True
    )
    waktu_kejadian: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)
    aktor: Mapped[str] = mapped_column(String(120), nullable=False)
    peran_aktor: Mapped[str] = mapped_column(String(32), nullable=False, default="Sistem")
    kolom_diubah: Mapped[str | None] = mapped_column(String(64), nullable=True)
    nilai_lama: Mapped[str | None] = mapped_column(Text, nullable=True)
    nilai_baru: Mapped[str | None] = mapped_column(Text, nullable=True)
    aksi: Mapped[str] = mapped_column(Text, nullable=False)

    aduan: Mapped["Aduan"] = relationship("Aduan", back_populates="riwayat")


class EvaluasiModel(Base):
    __tablename__ = "evaluasi_model"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    versi_model: Mapped[str] = mapped_column(String(64), nullable=False)
    metode_kalibrasi: Mapped[str] = mapped_column(
        String(64), nullable=False, default="CalibratedClassifierCV (sigmoid)"
    )
    jumlah_data_latih: Mapped[int] = mapped_column(Integer, nullable=False)
    jumlah_data_uji: Mapped[int] = mapped_column(Integer, nullable=False)
    macro_f1: Mapped[float] = mapped_column(Float, nullable=False)
    akurasi: Mapped[float] = mapped_column(Float, nullable=False)
    presisi_macro: Mapped[float] = mapped_column(Float, nullable=False)
    recall_macro: Mapped[float] = mapped_column(Float, nullable=False)
    matriks_kebingungan: Mapped[dict] = mapped_column(JSON, nullable=False, default=dict)
    data_simulasi: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    dievaluasi_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)


class TindakLanjut(Base):
    __tablename__ = "tindak_lanjut"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_aduan: Mapped[str] = mapped_column(
        String(24), ForeignKey("aduan.id", ondelete="CASCADE"), nullable=False, index=True
    )
    petugas: Mapped[str] = mapped_column(String(120), nullable=False)
    unit_penanggung_jawab: Mapped[str | None] = mapped_column(String(120), nullable=True)
    status_sesudah: Mapped[str] = mapped_column(String(32), nullable=False)
    catatan_tindakan: Mapped[str | None] = mapped_column(Text, nullable=True)
    hasil_penanganan: Mapped[str | None] = mapped_column(Text, nullable=True)
    bukti_foto_url: Mapped[str | None] = mapped_column(String(255), nullable=True)
    selesai_terverifikasi: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)

    aduan: Mapped["Aduan"] = relationship("Aduan", back_populates="tindak_lanjut")


class FeedbackModel(Base):
    __tablename__ = "feedback_model"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    id_aduan: Mapped[str] = mapped_column(
        String(24), ForeignKey("aduan.id", ondelete="CASCADE"), nullable=False, index=True
    )
    teks_tersensor: Mapped[str] = mapped_column(Text, nullable=False)
    kategori_awal: Mapped[str] = mapped_column(String(80), nullable=False)
    kategori_koreksi: Mapped[str] = mapped_column(String(80), nullable=False)
    subkategori_koreksi: Mapped[str | None] = mapped_column(String(100), nullable=True)
    alasan_koreksi: Mapped[str | None] = mapped_column(Text, nullable=True)
    aktor: Mapped[str] = mapped_column(String(120), nullable=False)
    sudah_dilatih: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False, index=True)
    dibuat_pada: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib)


class LogAktivitas(Base):
    __tablename__ = "log_aktivitas"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    waktu_aktivitas: Mapped[datetime] = mapped_column(DateTime, nullable=False, default=now_wib, index=True)
    id_pengguna: Mapped[int | None] = mapped_column(
        Integer, ForeignKey("pengguna.id", ondelete="SET NULL"), nullable=True
    )
    nama_pengguna: Mapped[str | None] = mapped_column(String(64), nullable=True)
    nama_aktor: Mapped[str] = mapped_column(String(120), nullable=False)
    peran_aktor: Mapped[str] = mapped_column(String(32), nullable=False, default="Sistem")
    jenis_aktivitas: Mapped[str] = mapped_column(String(48), nullable=False, index=True)
    entitas_target: Mapped[str] = mapped_column(String(40), nullable=False)
    id_target: Mapped[str | None] = mapped_column(String(64), nullable=True, index=True)
    ringkasan: Mapped[str] = mapped_column(Text, nullable=False)
    detail_json: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    alamat_ip: Mapped[str | None] = mapped_column(String(64), nullable=True)
