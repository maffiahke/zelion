import { CurrencyCode, UserAccount } from '../types/market';

/** Kenya uses KES at home; every other market is priced in USD. */
export const KENYA_COUNTRY_CODE = 'KE';

/**
 * Default currency for every account is USD. Kenyan accounts can switch
 * to KES if they wish (see App toggleCurrency).
 */
export function currencyForAccount(
  _user?: Pick<UserAccount, 'country_code' | 'phone'> | null
): CurrencyCode {
  return 'USD';
}

export function isKenyanAccount(user?: Pick<UserAccount, 'country_code' | 'phone'> | null): boolean {
  if (!user) return false;
  if (user.country_code) return user.country_code.toUpperCase() === KENYA_COUNTRY_CODE;
  // Legacy rows saved before country codes: a +254 line is a Kenyan account.
  return String(user.phone || '').replace(/[\s-]/g, '').startsWith('+254');
}
