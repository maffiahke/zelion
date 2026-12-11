import { AdminData, AdminCredentials } from '../types/admin';
import { PublicSettings } from '../types/market';
import { PUBLIC_SETTINGS } from './defaults';

export function defaultAdminCredentials(): AdminCredentials {
  return { username: 'admin', password: 'admin123' };
}

/** Fresh install: zero users and zero ledger txns — all records come from real activity. */
export function buildAdminData(): AdminData {
  return {
    users: [],
    txns: [],
    settings: JSON.parse(JSON.stringify(PUBLIC_SETTINGS)) as PublicSettings,
    admin: defaultAdminCredentials(),
  };
}

/** Merge in settings fields added after a DB snapshot was saved; derive USD limits from legacy KES-only snapshots. */
export function normalizeSettings(settings: PublicSettings): PublicSettings {
  const merged: PublicSettings = { ...PUBLIC_SETTINGS, ...settings };
  if ((merged as Partial<PublicSettings>).min_deposit_usd === undefined) {
    const r = merged.conversion_rate || 129;
    merged.min_deposit_usd = Math.round((merged.min_deposit_kes / r) * 100) / 100;
    merged.max_deposit_usd = Math.round((merged.max_deposit_kes / r) * 100) / 100;
    merged.min_withdrawal_usd = Math.round((merged.min_withdrawal_kes / r) * 100) / 100;
    merged.max_withdrawal_usd = Math.round((merged.max_withdrawal_kes / r) * 100) / 100;
  }
  return merged;
}

export function normalizeAdminData(raw: Partial<AdminData>): AdminData {
  const base = buildAdminData();
  return {
    users: Array.isArray(raw.users) ? raw.users : base.users,
    txns: Array.isArray(raw.txns) ? raw.txns : base.txns,
    settings: raw.settings ? normalizeSettings(raw.settings) : base.settings,
    admin: raw.admin && raw.admin.username ? raw.admin : base.admin,
  };
}
