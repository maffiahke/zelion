/**
 * Redaction helpers for personal data shown on screen.
 *
 * Everything here is presentation-only: the stored value is never changed, so
 * forms keep working on the real string. Call these at the render site, e.g.
 * `{maskPhone(user.phone)}` or `<MaskedValue value={user.email} kind="email" />`.
 */

const MASK = '\u2022'; // bullet — reads cleanly in both light and dark themes

/** A run of mask characters sized to the hidden text (kept between 3 and 8). */
function fill(length: number): string {
  const n = Math.max(3, Math.min(8, length));
  return MASK.repeat(n);
}

function head(value: string, count: number): string {
  return Array.from(value).slice(0, count).join('');
}

function tail(value: string, count: number): string {
  return Array.from(value).slice(-count).join('');
}

export type MaskKind = 'email' | 'phone' | 'account' | 'name' | 'wallet' | 'generic';

/** `john.doe@gmail.com` → `jo••••@g••••.com` (keeps it recognisable, not usable). */
export function maskEmail(email?: string | null): string {
  const value = (email ?? '').trim();
  if (!value) return '';
  const at = value.lastIndexOf('@');
  if (at <= 0 || at === value.length - 1) return maskGeneric(value);
  const local = value.slice(0, at);
  const domain = value.slice(at + 1);
  const dot = domain.lastIndexOf('.');
  const host = dot > 0 ? domain.slice(0, dot) : domain;
  const tld = dot > 0 ? domain.slice(dot) : '';
  const localMasked = local.length <= 2 ? fill(local.length) : head(local, 2) + fill(local.length - 2);
  const hostMasked =
    host.length <= 1 ? fill(host.length || 3) : head(host, 1) + fill(host.length - 1);
  return `${localMasked}@${hostMasked}${tld}`;
}

/** `0712345678` → `0712•••678`, `+254712345678` → `+254•••678`. */
export function maskPhone(phone?: string | null): string {
  const value = (phone ?? '').trim();
  if (!value) return '';
  const digits = value.replace(/[^0-9]/g, '');
  if (digits.length < 7) return maskGeneric(value);
  // Keep the country/leading prefix and the last three digits; mask the middle.
  return `${head(value, 4)}${fill(digits.length - 7)}${tail(digits, 3)}`;
}

/** Bank / payout account number: `1234567890` → `••••••7890`. */
export function maskAccountNumber(account?: string | null): string {
  const value = (account ?? '').trim();
  if (!value) return '';
  const compact = value.replace(/\s+/g, '');
  const keep = compact.length > 8 ? 4 : compact.length > 4 ? 2 : 0;
  if (keep === 0) return fill(compact.length);
  return `${MASK.repeat(Math.max(4, compact.length - keep))}${tail(compact, keep)}`;
}

/** `John Mwangi` → `J••• M•••••`. */
export function maskName(name?: string | null): string {
  const value = (name ?? '').trim();
  if (!value) return '';
  return value
    .split(/\s+/)
    .map((part) => (part.length <= 1 ? part : head(part, 1) + fill(part.length - 1)))
    .join(' ');
}

/** Crypto address: `0x9f4c8a...b21d` → `0x9f4c…b21d`. */
export function maskWalletAddress(address?: string | null): string {
  const value = (address ?? '').trim();
  if (!value) return '';
  if (value.length <= 12) return maskGeneric(value);
  return `${value.slice(0, 6)}\u2026${value.slice(-4)}`;
}

/** Fallback: keep the last two characters, hide the rest. */
export function maskGeneric(value?: string | null, keepEnd = 2): string {
  const chars = Array.from((value ?? '').trim());
  if (chars.length === 0) return '';
  if (chars.length <= keepEnd) return fill(chars.length);
  return `${MASK.repeat(Math.max(3, Math.min(8, chars.length - keepEnd)))}${chars.slice(-keepEnd).join('')}`;
}

/** Mask by kind — handy when the caller stores the kind alongside the value. */
export function maskValue(kind: MaskKind, value?: string | null): string {
  switch (kind) {
    case 'email':
      return maskEmail(value);
    case 'phone':
      return maskPhone(value);
    case 'account':
      return maskAccountNumber(value);
    case 'name':
      return maskName(value);
    case 'wallet':
      return maskWalletAddress(value);
    default:
      return maskGeneric(value);
  }
}

export default maskValue;
