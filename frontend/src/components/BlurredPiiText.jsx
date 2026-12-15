import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { revealComplaintSensitiveText } from '../services/lenteraApi';

// Deteksi baik token ter-masking ([SENSOR_HP]/[SENSOR_NIK]) maupun nomor HP/NIK mentah
const COMBINED_PII_RE = /(\[SENSOR_HP\]|\[SENSOR_NIK\]|\b\d{16}\b|(?:\+62|62|0)8\d{8,12}\b)/g;
const RAW_PHONE_RE = /(?:\+62|62|0)8\d{8,12}\b/g;
const RAW_NIK_RE = /\b\d{16}\b/g;

function extractOriginals(originalText) {
  if (!originalText) return { phones: [], niks: [] };
  const phones = originalText.match(RAW_PHONE_RE) || [];
  const niks = originalText.match(RAW_NIK_RE) || [];
  return { phones, niks };
}

function classifyToken(part) {
  if (part === '[SENSOR_HP]') return { type: 'hp', isPlaceholder: true };
  if (part === '[SENSOR_NIK]') return { type: 'nik', isPlaceholder: true };
  if (/^\d{16}$/.test(part)) return { type: 'nik', isPlaceholder: false };
  if (/^(?:\+62|62|0)8\d{8,12}$/.test(part)) return { type: 'hp', isPlaceholder: false };
  return null;
}

/**
 * Menampilkan teks aduan dengan data sensitif (No. HP & NIK) dalam kondisi blur secara default.
 * Petugas dapat mengklik chip blur untuk membuka/menyembunyikan data asli (tercatat di Log Aktivitas).
 */
export function BlurredPiiText({
  text,
  complaintId,
  initialOriginalText = null,
  className = '',
}) {
  const [revealed, setRevealed] = useState(false);
  const [loading, setLoading] = useState(false);
  const [auditLogged, setAuditLogged] = useState(false);
  const [originalText, setOriginalText] = useState(initialOriginalText);

  const safeText = String(text || '');
  const parts = safeText.split(COMBINED_PII_RE);
  const hasPii = parts.some((p) => classifyToken(p) !== null);

  if (!hasPii) {
    return <span className={className}>{safeText}</span>;
  }

  const handleToggle = async (e) => {
    e.stopPropagation();
    if (revealed) {
      setRevealed(false);
      return;
    }
    if (complaintId && (!originalText || !auditLogged)) {
      setLoading(true);
      try {
        const res = await revealComplaintSensitiveText(complaintId);
        if (res?.data?.originalText) {
          setOriginalText(res.data.originalText);
        }
        setAuditLogged(true);
      } catch {
        // Fallback aman jika offline / mode simulasi
      } finally {
        setLoading(false);
      }
    }
    setRevealed(true);
  };

  const { phones, niks } = extractOriginals(originalText);
  let phoneIdx = 0;
  let nikIdx = 0;

  return (
    <span className={className}>
      {parts.map((part, idx) => {
        const info = classifyToken(part);
        if (info) {
          const isPhone = info.type === 'hp';
          const realValue = info.isPlaceholder
            ? isPhone
              ? phones[phoneIdx++] || '08••••••••••'
              : niks[nikIdx++] || '3578••••••••••••'
            : part;
          const blurredDisplay = info.isPlaceholder
            ? isPhone
              ? '081234567890'
              : '3578012345678901'
            : part;
          const label = isPhone ? 'No. HP' : 'NIK';

          return (
            <button
              key={`${info.type}-${idx}`}
              type="button"
              data-pii-chip={info.type}
              onClick={handleToggle}
              disabled={loading}
              title={
                revealed
                  ? `${label} terbuka — klik untuk memburamkan kembali`
                  : `${label} diburamkan demi privasi — klik untuk melihat`
              }
              className={`mx-0.5 inline-flex items-center gap-1 rounded-[4px] border px-1.5 py-0.5 align-baseline text-[11.5px] font-medium transition-all duration-200 ${
                revealed
                  ? 'border-[#A7F3D0] bg-[#ECFDF5] text-[#0E6245] hover:bg-[#D1FAE5]'
                  : 'border-[#F59E0B]/70 bg-[#FEF9EC] text-[#92400E] hover:bg-[#FEF3C7]'
              }`}
            >
              <span
                className={`font-mono-code transition-all duration-200 ${
                  revealed ? 'blur-0 select-text' : 'blur-[4.5px] select-none'
                }`}
              >
                {revealed ? realValue : blurredDisplay}
              </span>
              {revealed ? (
                <EyeOff className="h-3 w-3 shrink-0" aria-hidden="true" />
              ) : (
                <Eye className="h-3 w-3 shrink-0" aria-hidden="true" />
              )}
            </button>
          );
        }
        return <span key={idx}>{part}</span>;
      })}
    </span>
  );
}
