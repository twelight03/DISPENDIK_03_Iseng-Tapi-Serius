import { formatPercentId } from '../../utils/formatters';

const TONE_CLASSES = {
  urgent: 'bg-[#FEF3F2] text-[#B42318] border-[#FECDCA]',
  warn: 'bg-[#FEF9EC] text-[#92400E] border-[#FDE68A]',
  ok: 'bg-[#ECFDF5] text-[#0E6245] border-[#A7F3D0]',
  info: 'bg-[#EFF6FF] text-[#1D4ED8] border-[#BFDBFE]',
  neutral: 'bg-[#F4F6F9] text-[#4B5563] border-[#D9E0E8]',
};

const DOT_CLASSES = {
  urgent: 'bg-[#B42318]',
  warn: 'bg-[#92400E]',
  ok: 'bg-[#0E6245]',
  info: 'bg-[#1D4ED8]',
  neutral: 'bg-[#596370]',
};

function BaseTag({ tone = 'neutral', children, className = '' }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-[4px] border px-2 py-0.5 text-[12px] font-medium leading-4 whitespace-nowrap ${TONE_CLASSES[tone]} ${className}`}
    >
      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${DOT_CLASSES[tone]}`} aria-hidden="true" />
      <span>{children}</span>
    </span>
  );
}

export function PriorityBadge({ priority, showLabel = true }) {
  const tone =
    priority === 'Tinggi' ? 'urgent' : priority === 'Sedang' ? 'warn' : 'neutral';
  return (
    <BaseTag tone={tone}>
      {showLabel ? `Prioritas: ${priority}` : priority}
    </BaseTag>
  );
}

export function StatusBadge({ status }) {
  const toneMap = {
    'Belum Ditindaklanjuti': 'urgent',
    'Dalam Proses': 'info',
    'Menunggu Konfirmasi': 'warn',
    Selesai: 'ok',
  };
  return <BaseTag tone={toneMap[status] || 'neutral'}>{status}</BaseTag>;
}

export function ConfidenceTierBadge({ tier, score }) {
  const tone = tier === 'Tinggi' ? 'ok' : tier === 'Sedang' ? 'warn' : 'urgent';
  return (
    <BaseTag tone={tone}>
      <span className="inline-flex items-center gap-1">
        <span>{tier}</span>
        {typeof score === 'number' && (
          <span className="font-mono-code text-[11px]">{formatPercentId(score)}</span>
        )}
      </span>
    </BaseTag>
  );
}

export function SimulationBadge({ label = 'DATA SIMULASI', className = '' }) {
  return (
    <BaseTag tone="warn" className={`font-medium tracking-normal ${className}`}>
      {label}
    </BaseTag>
  );
}
