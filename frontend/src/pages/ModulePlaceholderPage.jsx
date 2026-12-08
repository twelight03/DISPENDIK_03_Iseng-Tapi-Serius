import { Link } from 'react-router-dom';

export function ModulePlaceholderPage({ title, description }) {
  return (
    <section className="rounded-[8px] border border-[#D9E0E8] bg-white p-6 sm:p-8">
      <span className="inline-flex rounded-[4px] border border-[#D9E0E8] bg-[#F4F6F9] px-2 py-0.5 text-[12px] font-medium text-[#4B5563]">
        Segera dibangun pada tahap berikutnya
      </span>
      <h1 className="mt-3 text-[20px] font-semibold tracking-[-0.015em] text-[#111827]">
        {title}
      </h1>
      <p className="mt-2 max-w-[65ch] text-[13px] leading-relaxed text-[#4B5563]">
        {description}
      </p>
      <div className="mt-5">
        <Link
          to="/"
          className="inline-flex min-h-[40px] items-center justify-center rounded-[6px] bg-[#163A5F] px-4 py-2 text-[13px] font-medium text-white hover:bg-[#0F2A47]"
        >
          Kembali ke Dashboard
        </Link>
      </div>
    </section>
  );
}
