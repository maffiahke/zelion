import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { MaskKind, maskValue } from '../utils/mask';

interface MaskedValueProps {
  value?: string | null;
  kind?: MaskKind;
  className?: string;
  /** Show an eye button so the owner can reveal the real value when needed. */
  revealable?: boolean;
  /** Text shown when there is nothing to mask (defaults to an em dash). */
  fallback?: string;
  title?: string;
}

/**
 * Renders personal data redacted (see utils/mask). The stored value is untouched —
 * this only changes what is painted on screen.
 */
export const MaskedValue: React.FC<MaskedValueProps> = ({
  value,
  kind = 'generic',
  className = '',
  revealable = false,
  fallback = '—',
  title,
}) => {
  const [revealed, setRevealed] = useState(false);
  const raw = (value ?? '').trim();
  if (!raw) return <span className={className}>{fallback}</span>;

  const shown = revealed ? raw : maskValue(kind, raw);
  return (
    <span className={`inline-flex items-center gap-1 min-w-0 ${className}`}>
      <span className="font-mono truncate" title={title ?? (revealed ? raw : 'Hidden — tap to show')}>
        {shown}
      </span>
      {revealable && (
        <button
          type="button"
          onClick={() => setRevealed((v) => !v)}
          aria-label={revealed ? 'Hide' : 'Show'}
          title={revealed ? 'Hide' : 'Show'}
          className="shrink-0 p-0.5 rounded text-gray-400 hover:text-[#22c55e] transition-colors"
        >
          {revealed ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
        </button>
      )}
    </span>
  );
};

export default MaskedValue;
