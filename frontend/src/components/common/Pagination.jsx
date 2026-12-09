import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

export function usePagination(items, pageSize = 10) {
  const [page, setPage] = useState(1);
  const totalItems = items.length;
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));

  useEffect(() => {
    if (page > totalPages) {
      setPage(1);
    }
  }, [page, totalPages]);

  const safePage = Math.min(page, totalPages);

  const paginatedItems = useMemo(() => {
    const start = (safePage - 1) * pageSize;
    return items.slice(start, start + pageSize);
  }, [items, safePage, pageSize]);

  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * pageSize + 1;
  const endIndex = Math.min(safePage * pageSize, totalItems);

  return {
    page: safePage,
    setPage,
    totalPages,
    totalItems,
    startIndex,
    endIndex,
    paginatedItems,
  };
}

function getPageNumbers(current, total) {
  if (total <= 5) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages = [1];
  const left = Math.max(2, current - 1);
  const right = Math.min(total - 1, current + 1);

  if (left > 2) pages.push('ellipsis-left');
  for (let p = left; p <= right; p += 1) {
    pages.push(p);
  }
  if (right < total - 1) pages.push('ellipsis-right');
  pages.push(total);
  return pages;
}

export function Pagination({
  page,
  totalPages,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  itemLabel = 'aduan',
  compact = false,
  className = '',
}) {
  if (totalItems === 0) return null;

  const pageNumbers = getPageNumbers(page, totalPages);

  if (compact) {
    return (
      <nav
        aria-label={`Navigasi halaman ${itemLabel}`}
        className={`flex items-center justify-between gap-2 border-t border-[#E5EAF0] bg-[#FAFBFC] px-3.5 py-2.5 text-[11px] text-[#596370] ${className}`}
      >
        <span>
          <strong className="font-mono-code text-[#111827]">
            {startIndex}-{endIndex}
          </strong>{' '}
          dari <strong className="font-mono-code text-[#111827]">{totalItems}</strong>
        </span>

        {totalPages > 1 && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => onPageChange(page - 1)}
              aria-label="Halaman sebelumnya"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#CBD5E1] bg-white text-[#111827] hover:bg-[#F1F5F9] disabled:opacity-40"
            >
              <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <span className="font-mono-code px-1.5 text-[11px] font-medium text-[#111827]">
              {page}/{totalPages}
            </span>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => onPageChange(page + 1)}
              aria-label="Halaman berikutnya"
              className="inline-flex h-7 w-7 items-center justify-center rounded-[5px] border border-[#CBD5E1] bg-white text-[#111827] hover:bg-[#F1F5F9] disabled:opacity-40"
            >
              <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}
      </nav>
    );
  }

  return (
    <nav
      aria-label={`Navigasi halaman ${itemLabel}`}
      className={`flex flex-wrap items-center justify-between gap-3 ${className}`}
    >
      <span className="text-[12px] text-[#596370]">
        Menampilkan{' '}
        <strong className="font-mono-code text-[#111827]">
          {startIndex}-{endIndex}
        </strong>{' '}
        dari <strong className="font-mono-code text-[#111827]">{totalItems}</strong> {itemLabel}
      </span>

      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            aria-label="Halaman sebelumnya"
            className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-[6px] border border-[#CBD5E1] bg-white px-2 text-[12px] font-medium text-[#111827] transition-colors hover:bg-[#F1F5F9] disabled:opacity-40"
          >
            <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          </button>

          {pageNumbers.map((entry) =>
            typeof entry === 'string' ? (
              <span key={entry} className="px-1 text-[12px] text-[#596370]" aria-hidden="true">
                ...
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                aria-current={entry === page ? 'page' : undefined}
                onClick={() => onPageChange(entry)}
                className={`font-mono-code inline-flex h-8 min-w-[32px] items-center justify-center rounded-[6px] border px-2 text-[12px] font-medium transition-colors ${
                  entry === page
                    ? 'border-[#163A5F] bg-[#163A5F] text-white'
                    : 'border-[#CBD5E1] bg-white text-[#111827] hover:bg-[#F1F5F9]'
                }`}
              >
                {entry}
              </button>
            )
          )}

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            aria-label="Halaman berikutnya"
            className="inline-flex h-8 min-w-[32px] items-center justify-center rounded-[6px] border border-[#CBD5E1] bg-white px-2 text-[12px] font-medium text-[#111827] transition-colors hover:bg-[#F1F5F9] disabled:opacity-40"
          >
            <ChevronRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </nav>
  );
}
