import { ChevronRight } from 'lucide-react';
import { formatPercentId } from '../../utils/formatters';

export function NlpDisclosurePanel({ nlpTrace, schoolName, npsn }) {
  if (!nlpTrace) return null;

  return (
    <details className="group rounded-[8px] border border-[#D9E0E8] bg-[#FAFBFC]">
      <summary className="flex min-h-[44px] list-none items-center justify-between gap-2 px-4 py-2.5 text-[13px] font-semibold text-[#163A5F] select-none hover:bg-[#F4F6F9]">
        <span>Lihat detail pemrosesan NLP</span>
        <ChevronRight
          className="h-4 w-4 shrink-0 text-[#4B5563] transition-transform duration-150 group-open:rotate-90"
          aria-hidden="true"
        />
      </summary>

      <div className="space-y-4 border-t border-[#D9E0E8] bg-white p-4 text-[12px] text-[#4B5563]">
        <div>
          <h3 className="text-[12px] font-semibold text-[#111827]">
            1. Preprocessing 6 Tahap (Menjaga kata negasi)
          </h3>
          <dl className="mt-2 grid gap-2 sm:grid-cols-2">
            <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-2.5">
              <dt className="font-medium text-[#111827]">Case Folding &amp; Cleaning</dt>
              <dd className="mt-1 break-words leading-relaxed">{nlpTrace.caseFolded}</dd>
            </div>
            <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-2.5">
              <dt className="font-medium text-[#111827]">Normalisasi &amp; Stopword Removal</dt>
              <dd className="mt-1 break-words leading-relaxed">{nlpTrace.normalized}</dd>
            </div>
            <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-2.5">
              <dt className="font-medium text-[#111827]">Tokenisasi</dt>
              <dd className="font-mono-code mt-1 break-words text-[11px] text-[#111827]">
                [{nlpTrace.tokens.join(', ')}]
              </dd>
            </div>
            <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-2.5">
              <dt className="font-medium text-[#111827]">Stemming</dt>
              <dd className="font-mono-code mt-1 break-words text-[11px] text-[#111827]">
                [{nlpTrace.stemmed.join(', ')}]
              </dd>
            </div>
          </dl>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="text-[12px] font-semibold text-[#111827]">
              2. Kata Kunci Dominan (Bobot TF-IDF)
            </h3>
            <ul className="mt-2 space-y-1.5">
              {nlpTrace.tfidfTopTerms.map((item) => (
                <li
                  key={item.term}
                  className="flex items-center justify-between rounded-[4px] border border-[#D9E0E8] bg-[#FAFBFC] px-2.5 py-1.5"
                >
                  <span className="font-mono-code text-[#111827]">{item.term}</span>
                  <span className="font-mono-code font-medium text-[#163A5F]">
                    {item.weight.toFixed(2)}
                  </span>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-[12px] font-semibold text-[#111827]">
              3. Skor Linear SVM Terkalibrasi
            </h3>
            <p className="mt-0.5 text-[11px] text-[#596370]">
              Metode: <span className="font-mono-code">{nlpTrace.calibrationMethod}</span>
            </p>
            <ul className="mt-2 space-y-1.5">
              {nlpTrace.svmProbabilities.map((prob) => (
                <li key={prob.category} className="space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-[#111827]">{prob.category}</span>
                    <span className="font-mono-code font-medium text-[#111827]">
                      {formatPercentId(prob.score)}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-[2px] bg-[#EBF1F7]">
                    <div
                      className="h-full bg-[#163A5F]"
                      style={{ width: `${Math.round(prob.score * 100)}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="rounded-[6px] border border-[#D9E0E8] bg-[#FAFBFC] p-3">
          <h3 className="text-[12px] font-semibold text-[#111827]">
            4. NER &amp; Pencocokan Referensi NPSN
          </h3>
          <p className="mt-1">
            {schoolName ? (
              <>
                Entitas terdeteksi: <strong className="text-[#111827]">{schoolName}</strong> (NPSN{' '}
                <span className="font-mono-code text-[#111827]">{npsn}</span>) dengan skor kemiripan{' '}
                <span className="font-mono-code font-medium text-[#163A5F]">
                  {formatPercentId(nlpTrace.npsnMatchSimilarity)}
                </span>
                .
              </>
            ) : (
              'Tidak ditemukan nama satuan pendidikan spesifik. Aduan tetap disimpan pada kelompok belum terpetakan tanpa memaksakan titik koordinat.'
            )}
          </p>
        </div>
      </div>
    </details>
  );
}
