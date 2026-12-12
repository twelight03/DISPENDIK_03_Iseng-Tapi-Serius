import { useState } from 'react';
import { AlertCircle, Check, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { SimulationBadge } from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';
import { isApiConfigured } from '../services/lenteraApi';

function MasterCrudCard({
  title,
  subtitle,
  items,
  placeholder,
  inputLabel,
  onAdd,
  onEdit,
  onDelete,
  footerNote,
}) {
  const [newName, setNewName] = useState('');
  const [editingIndex, setEditingIndex] = useState(null);
  const [editingValue, setEditingValue] = useState('');
  const [formError, setFormError] = useState('');
  const pagination = usePagination(items, 10);

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const trimmed = newName.trim();
    if (trimmed.length < 2) {
      setFormError('Nama minimal 2 karakter.');
      return;
    }
    if (items.some((item) => item.toLowerCase() === trimmed.toLowerCase())) {
      setFormError('Nama tersebut sudah ada di daftar.');
      return;
    }
    setFormError('');
    try {
      await onAdd(trimmed);
      setNewName('');
    } catch (err) {
      setFormError(err?.message || 'Gagal menyimpan data.');
    }
  };

  const handleSaveEdit = async (idx) => {
    const trimmed = editingValue.trim();
    if (trimmed.length < 2) {
      setFormError('Nama minimal 2 karakter.');
      return;
    }
    if (items.some((item, i) => i !== idx && item.toLowerCase() === trimmed.toLowerCase())) {
      setFormError('Nama tersebut sudah ada di daftar.');
      return;
    }
    setFormError('');
    try {
      await onEdit(idx, trimmed);
      setEditingIndex(null);
      setEditingValue('');
    } catch (err) {
      setFormError(err?.message || 'Gagal memperbarui data.');
    }
  };

  return (
    <section className="lentera-panel flex flex-col overflow-hidden">
      <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-4">
        <h2 className="font-display text-[15px] font-semibold text-[#111827]">
          {title}{' '}
          <span className="font-mono-code text-[12px] font-medium text-[#596370]">
            ({items.length})
          </span>
        </h2>
        <p className="mt-0.5 text-[12px] text-[#596370]">{subtitle}</p>
      </div>

      <div className="space-y-3 p-5">
        <form onSubmit={handleAddSubmit} className="flex gap-2">
          <label htmlFor={`add-${title}`} className="sr-only">
            {inputLabel}
          </label>
          <input
            id={`add-${title}`}
            type="text"
            value={newName}
            onChange={(e) => {
              setNewName(e.target.value);
              setFormError('');
            }}
            placeholder={placeholder}
            className="min-h-[38px] flex-1 rounded-[6px] border border-[#758394] bg-white px-3 text-[13px] text-[#111827] placeholder:text-[#596370]"
          />
          <button
            type="submit"
            className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 rounded-[6px] bg-[#163A5F] px-3.5 py-1.5 text-[12px] font-medium text-white hover:bg-[#0F2A47]"
          >
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span>Tambah</span>
          </button>
        </form>

        {formError && <p className="text-[12px] text-[#B42318]">{formError}</p>}

        <div className="overflow-hidden rounded-[6px] border border-[#E5EAF0]">
          <ul className="divide-y divide-[#EEF2F6]">
            {pagination.paginatedItems.map((item, idx) => {
              const realIdx = (pagination.page - 1) * 10 + idx;
              const isEditing = editingIndex === realIdx;
              return (
                <li
                  key={`${item}-${realIdx}`}
                  className="flex items-center justify-between gap-2 bg-white px-3.5 py-2.5 text-[13px] hover:bg-[#F8FAFC]"
                >
                  {isEditing ? (
                    <div className="flex flex-1 items-center gap-2">
                      <input
                        type="text"
                        value={editingValue}
                        onChange={(e) => setEditingValue(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleSaveEdit(realIdx);
                          } else if (e.key === 'Escape') {
                            setEditingIndex(null);
                            setEditingValue('');
                          }
                        }}
                        aria-label={`Ubah ${item}`}
                        className="min-h-[34px] flex-1 rounded-[6px] border border-[#163A5F] bg-white px-2.5 text-[13px] text-[#111827]"
                      />
                      <button
                        type="button"
                        onClick={() => handleSaveEdit(realIdx)}
                        aria-label="Simpan perubahan"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] bg-[#0E6245] text-white hover:bg-[#065F46]"
                      >
                        <Check className="h-4 w-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingIndex(null);
                          setEditingValue('');
                        }}
                        aria-label="Batal ubah"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-[#758394] bg-white text-[#4B5563] hover:bg-[#F4F6F9]"
                      >
                        <X className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <span className="truncate font-medium text-[#111827]">{item}</span>
                      <div className="flex shrink-0 items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingIndex(realIdx);
                            setEditingValue(item);
                            setFormError('');
                          }}
                          aria-label={`Ubah ${item}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-transparent text-[#4B5563] hover:border-[#D9E0E8] hover:bg-white hover:text-[#163A5F]"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          disabled={items.length <= 1}
                          onClick={() => onDelete(realIdx)}
                          aria-label={`Hapus ${item}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-[6px] border border-transparent text-[#4B5563] hover:border-[#FECDCA] hover:bg-[#FEF3F2] hover:text-[#B42318] disabled:opacity-40"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
          <Pagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            onPageChange={(nextPage) => {
              pagination.setPage(nextPage);
              setEditingIndex(null);
              setEditingValue('');
            }}
            itemLabel="data"
            compact
          />
        </div>

        {footerNote && <p className="text-[11px] leading-relaxed text-[#596370]">{footerNote}</p>}
      </div>
    </section>
  );
}

export function MasterDataPage({
  responsibleUnits,
  kecamatanList,
  categoryRecords = [],
  onAddUnit,
  onEditUnit,
  onDeleteUnit,
  onAddKecamatan,
  onEditKecamatan,
  onDeleteKecamatan,
  onAddCategory,
  onDeleteCategory,
}) {
  const [statusNotice, setStatusNotice] = useState('');
  const [actionError, setActionError] = useState('');
  const [catName, setCatName] = useState('');
  const [catSubs, setCatSubs] = useState('Umum');
  const [catKeywords, setCatKeywords] = useState('');
  const [catUnit, setCatUnit] = useState(responsibleUnits[0] || 'Sekretariat & Layanan Umum');
  const [catSaving, setCatSaving] = useState(false);

  const apiMode = isApiConfigured();

  const handleCreateCategory = async (e) => {
    e.preventDefault();
    if (!onAddCategory) return;
    const cleanName = catName.trim();
    if (cleanName.length < 2) {
      setActionError('Nama kategori baru minimal 2 karakter.');
      return;
    }
    setActionError('');
    setStatusNotice('');
    setCatSaving(true);
    try {
      await onAddCategory({
        name: cleanName,
        subcategories: catSubs
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
        keywords: catKeywords
          .split(',')
          .map((k) => k.trim().toLowerCase())
          .filter(Boolean),
        assignedUnit: catUnit,
      });
      setCatName('');
      setCatSubs('Umum');
      setCatKeywords('');
      setStatusNotice(`Kategori dinamis "${cleanName}" berhasil ditambahkan dan disinkronkan ke ML.`);
    } catch (err) {
      setActionError(err?.message || 'Gagal menambahkan kategori baru.');
    } finally {
      setCatSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
              Data Master Unit, Wilayah &amp; Kategori
            </h1>
            <SimulationBadge label="KHUSUS PIMPINAN" />
          </div>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Kelola daftar Unit Penanggung Jawab, Kecamatan Surabaya, dan Kategori Dinamis. Setiap perubahan otomatis
            tersinkronisasi ke database Backend, halaman Monitoring, Pemetaan, dan modul ML.
          </p>
        </div>
      </div>

      {statusNotice && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-[8px] border border-[#A7F3D0] bg-[#ECFDF5] px-4 py-3 text-[13px] font-medium text-[#0E6245]"
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {actionError && (
        <div
          role="alert"
          className="flex items-center gap-2 rounded-[8px] border border-[#FECDCA] bg-[#FEF3F2] px-4 py-3 text-[13px] font-medium text-[#B42318]"
        >
          <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>{actionError}</span>
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <MasterCrudCard
          title="Unit Penanggung Jawab"
          subtitle="Digunakan pada dropdown penugasan di Monitoring Tindak Lanjut"
          items={responsibleUnits}
          placeholder="Tambah unit baru (mis. Bidang PAUD & PNF)"
          inputLabel="Nama unit penanggung jawab baru"
          onAdd={async (val) => {
            setActionError('');
            await onAddUnit(val);
            setStatusNotice(`Unit "${val}" berhasil ditambahkan ke Data Master.`);
          }}
          onEdit={async (idx, val) => {
            setActionError('');
            await onEditUnit(idx, val);
            setStatusNotice(`Nama unit berhasil diperbarui menjadi "${val}".`);
          }}
          onDelete={async (idx) => {
            setActionError('');
            const removed = responsibleUnits[idx];
            try {
              await onDeleteUnit(idx);
              setStatusNotice(`Unit "${removed}" telah dihapus dari Data Master.`);
            } catch (err) {
              setActionError(err?.message || 'Gagal menghapus unit.');
            }
          }}
          footerNote={
            apiMode
              ? 'Tersinkronisasi langsung dengan tabel unit_penanggung_jawab di Backend API.'
              : 'Mode simulasi: data tersimpan di penyimpanan lokal browser.'
          }
        />

        <MasterCrudCard
          title="Daftar Kecamatan Surabaya"
          subtitle="Digunakan pada dropdown filter wilayah di Pemetaan Aduan"
          items={kecamatanList}
          placeholder="Tambah kecamatan baru..."
          inputLabel="Nama kecamatan baru"
          onAdd={async (val) => {
            setActionError('');
            await onAddKecamatan(val);
            setStatusNotice(`Kecamatan "${val}" berhasil ditambahkan ke Data Master.`);
          }}
          onEdit={async (idx, val) => {
            setActionError('');
            await onEditKecamatan(idx, val);
            setStatusNotice(`Nama kecamatan berhasil diperbarui menjadi "${val}".`);
          }}
          onDelete={async (idx) => {
            setActionError('');
            const removed = kecamatanList[idx];
            try {
              await onDeleteKecamatan(idx);
              setStatusNotice(`Kecamatan "${removed}" telah dihapus dari Data Master.`);
            } catch (err) {
              setActionError(err?.message || 'Gagal menghapus kecamatan.');
            }
          }}
          footerNote="Catatan GIS: 31 kecamatan bawaan terhubung langsung ke batas poligon GeoJSON resmi BPS (kode 3578). Kecamatan tambahan tetap tampil pada filter dan pencatatan wilayah."
        />
      </div>

      {categoryRecords.length > 0 && (
        <section className="lentera-panel overflow-hidden">
          <div className="border-b border-[#E5EAF0] bg-[#F8FAFC] px-5 py-4">
            <h2 className="font-display text-[15px] font-semibold text-[#111827]">
              Taksonomi Kategori Aduan &amp; Sinkronisasi ML ({categoryRecords.length})
            </h2>
            <p className="mt-0.5 text-[12px] text-[#596370]">
              Kategori baru yang ditambahkan Pimpinan otomatis disinkronkan ke tabel kategori &amp; registri hybrid ML.
            </p>
          </div>
          <div className="space-y-4 p-5">
            <form onSubmit={handleCreateCategory} className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <input
                type="text"
                value={catName}
                onChange={(e) => setCatName(e.target.value)}
                placeholder="Nama kategori baru..."
                className="min-h-[38px] rounded-[6px] border border-[#758394] bg-white px-3 text-[13px]"
              />
              <input
                type="text"
                value={catSubs}
                onChange={(e) => setCatSubs(e.target.value)}
                placeholder="Subkategori (pisah koma)"
                className="min-h-[38px] rounded-[6px] border border-[#758394] bg-white px-3 text-[13px]"
              />
              <input
                type="text"
                value={catKeywords}
                onChange={(e) => setCatKeywords(e.target.value)}
                placeholder="Kata kunci ML (pisah koma)"
                className="min-h-[38px] rounded-[6px] border border-[#758394] bg-white px-3 text-[13px]"
              />
              <div className="flex gap-2">
                <select
                  value={catUnit}
                  onChange={(e) => setCatUnit(e.target.value)}
                  className="min-h-[38px] flex-1 rounded-[6px] border border-[#758394] bg-white px-2.5 text-[12px]"
                >
                  {responsibleUnits.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  disabled={catSaving}
                  className="inline-flex min-h-[38px] shrink-0 items-center gap-1 rounded-[6px] bg-[#163A5F] px-3.5 text-[12px] font-medium text-white hover:bg-[#0F2A47] disabled:opacity-60"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  <span>{catSaving ? '...' : 'Tambah'}</span>
                </button>
              </div>
            </form>

            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
              {categoryRecords.map((cat) => (
                <div
                  key={cat.id || cat.name}
                  className="flex items-start justify-between gap-2 rounded-[6px] border border-[#E5EAF0] bg-[#FAFBFC] p-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[13px] font-semibold text-[#111827]">
                        {cat.name}
                      </span>
                      <span className="rounded-[4px] border border-[#D9E0E8] bg-white px-1.5 py-0.5 text-[10px] font-medium text-[#4B5563]">
                        {cat.isDefault ? 'Bawaan' : 'Dinamis'}
                      </span>
                    </div>
                    <p className="mt-1 truncate text-[11px] text-[#596370]">
                      {(cat.subcategories || []).join(' · ')}
                    </p>
                  </div>
                  {!cat.isDefault && onDeleteCategory && (
                    <button
                      type="button"
                      onClick={async () => {
                        setActionError('');
                        try {
                          await onDeleteCategory(cat.id);
                          setStatusNotice(`Kategori dinamis "${cat.name}" berhasil dihapus.`);
                        } catch (err) {
                          setActionError(err?.message || 'Gagal menghapus kategori.');
                        }
                      }}
                      aria-label={`Hapus kategori ${cat.name}`}
                      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-[6px] text-[#4B5563] hover:bg-[#FEF3F2] hover:text-[#B42318]"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
