import { useState } from 'react';
import { Check, CheckCircle2, Pencil, Plus, Trash2, X } from 'lucide-react';
import { SimulationBadge } from '../components/badges/StatusBadges';
import { Pagination, usePagination } from '../components/common/Pagination';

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

  const handleAddSubmit = (e) => {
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
    onAdd(trimmed);
    setNewName('');
  };

  const handleSaveEdit = (idx) => {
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
    onEdit(idx, trimmed);
    setEditingIndex(null);
    setEditingValue('');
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
  onAddUnit,
  onEditUnit,
  onDeleteUnit,
  onAddKecamatan,
  onEditKecamatan,
  onDeleteKecamatan,
}) {
  const [statusNotice, setStatusNotice] = useState('');

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="font-display text-[22px] font-bold tracking-[-0.02em] text-[#111827]">
              Data Master Unit &amp; Wilayah
            </h1>
            <SimulationBadge label="KHUSUS PIMPINAN" />
          </div>
          <p className="mt-1 text-[13px] text-[#4B5563]">
            Kelola daftar Unit Penanggung Jawab dan Kecamatan Surabaya. Setiap perubahan otomatis
            tersinkronisasi ke halaman Monitoring Tindak Lanjut dan Pemetaan Aduan.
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

      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <MasterCrudCard
          title="Unit Penanggung Jawab"
          subtitle="Digunakan pada dropdown penugasan di Monitoring Tindak Lanjut"
          items={responsibleUnits}
          placeholder="Tambah unit baru (mis. Bidang PAUD & PNF)"
          inputLabel="Nama unit penanggung jawab baru"
          onAdd={(val) => {
            onAddUnit(val);
            setStatusNotice(`Unit "${val}" berhasil ditambahkan ke Data Master.`);
          }}
          onEdit={(idx, val) => {
            onEditUnit(idx, val);
            setStatusNotice(`Nama unit berhasil diperbarui menjadi "${val}".`);
          }}
          onDelete={(idx) => {
            const removed = responsibleUnits[idx];
            onDeleteUnit(idx);
            setStatusNotice(`Unit "${removed}" telah dihapus dari Data Master.`);
          }}
          footerNote="Data tersimpan di penyimpanan lokal browser pada tahap prototipe dan siap dihubungkan ke tabel master MySQL di backend."
        />

        <MasterCrudCard
          title="Daftar Kecamatan Surabaya"
          subtitle="Digunakan pada dropdown filter wilayah di Pemetaan Aduan"
          items={kecamatanList}
          placeholder="Tambah kecamatan baru..."
          inputLabel="Nama kecamatan baru"
          onAdd={(val) => {
            onAddKecamatan(val);
            setStatusNotice(`Kecamatan "${val}" berhasil ditambahkan ke Data Master.`);
          }}
          onEdit={(idx, val) => {
            onEditKecamatan(idx, val);
            setStatusNotice(`Nama kecamatan berhasil diperbarui menjadi "${val}".`);
          }}
          onDelete={(idx) => {
            const removed = kecamatanList[idx];
            onDeleteKecamatan(idx);
            setStatusNotice(`Kecamatan "${removed}" telah dihapus dari Data Master.`);
          }}
          footerNote="Catatan GIS: 31 kecamatan bawaan terhubung langsung ke batas poligon GeoJSON resmi BPS (kode 3578). Kecamatan tambahan tetap tampil pada filter dan pencatatan wilayah."
        />
      </div>
    </div>
  );
}
