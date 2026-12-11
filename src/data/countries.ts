import { CurrencyCode } from '../types/market';

export interface CountryOption {
  code: string;
  name: string;
  dialCode: string;
  defaultCurrency: CurrencyCode;
  flagUrl: string;
}

const tvFlag = (code: string) =>
  `https://s3-symbol-logo.tradingview.com/country/${code}.svg`;

export const COUNTRIES: CountryOption[] = [
  { code: 'KE', name: 'Kenya', dialCode: '+254', defaultCurrency: 'KES', flagUrl: tvFlag('KE') },
  { code: 'TZ', name: 'Tanzania', dialCode: '+255', defaultCurrency: 'USD', flagUrl: tvFlag('TZ') },
  { code: 'UG', name: 'Uganda', dialCode: '+256', defaultCurrency: 'USD', flagUrl: tvFlag('UG') },
  { code: 'RW', name: 'Rwanda', dialCode: '+250', defaultCurrency: 'USD', flagUrl: tvFlag('RW') },
  { code: 'NG', name: 'Nigeria', dialCode: '+234', defaultCurrency: 'USD', flagUrl: tvFlag('NG') },
  { code: 'ZA', name: 'South Africa', dialCode: '+27', defaultCurrency: 'USD', flagUrl: tvFlag('ZA') },
  { code: 'GH', name: 'Ghana', dialCode: '+233', defaultCurrency: 'USD', flagUrl: tvFlag('GH') },
  { code: 'EG', name: 'Egypt', dialCode: '+20', defaultCurrency: 'USD', flagUrl: tvFlag('EG') },
  { code: 'US', name: 'United States', dialCode: '+1', defaultCurrency: 'USD', flagUrl: tvFlag('US') },
  { code: 'GB', name: 'United Kingdom', dialCode: '+44', defaultCurrency: 'USD', flagUrl: tvFlag('GB') },
  { code: 'AE', name: 'United Arab Emirates', dialCode: '+971', defaultCurrency: 'USD', flagUrl: tvFlag('AE') },
  { code: 'CA', name: 'Canada', dialCode: '+1', defaultCurrency: 'USD', flagUrl: tvFlag('CA') },
  { code: 'DE', name: 'Germany', dialCode: '+49', defaultCurrency: 'USD', flagUrl: tvFlag('DE') },
  { code: 'FR', name: 'France', dialCode: '+33', defaultCurrency: 'USD', flagUrl: tvFlag('FR') },
  { code: 'NL', name: 'Netherlands', dialCode: '+31', defaultCurrency: 'USD', flagUrl: tvFlag('NL') },
  { code: 'ES', name: 'Spain', dialCode: '+34', defaultCurrency: 'USD', flagUrl: tvFlag('ES') },
  { code: 'IT', name: 'Italy', dialCode: '+39', defaultCurrency: 'USD', flagUrl: tvFlag('IT') },
  { code: 'CH', name: 'Switzerland', dialCode: '+41', defaultCurrency: 'USD', flagUrl: tvFlag('CH') },
  { code: 'AU', name: 'Australia', dialCode: '+61', defaultCurrency: 'USD', flagUrl: tvFlag('AU') },
  { code: 'NZ', name: 'New Zealand', dialCode: '+64', defaultCurrency: 'USD', flagUrl: tvFlag('NZ') },
  { code: 'SG', name: 'Singapore', dialCode: '+65', defaultCurrency: 'USD', flagUrl: tvFlag('SG') },
  { code: 'IN', name: 'India', dialCode: '+91', defaultCurrency: 'USD', flagUrl: tvFlag('IN') },
  { code: 'JP', name: 'Japan', dialCode: '+81', defaultCurrency: 'USD', flagUrl: tvFlag('JP') },
  { code: 'CN', name: 'China', dialCode: '+86', defaultCurrency: 'USD', flagUrl: tvFlag('CN') },
  { code: 'HK', name: 'Hong Kong', dialCode: '+852', defaultCurrency: 'USD', flagUrl: tvFlag('HK') },
  { code: 'TR', name: 'Turkey', dialCode: '+90', defaultCurrency: 'USD', flagUrl: tvFlag('TR') },
  { code: 'SA', name: 'Saudi Arabia', dialCode: '+966', defaultCurrency: 'USD', flagUrl: tvFlag('SA') },
  { code: 'BR', name: 'Brazil', dialCode: '+55', defaultCurrency: 'USD', flagUrl: tvFlag('BR') },
  { code: 'MX', name: 'Mexico', dialCode: '+52', defaultCurrency: 'USD', flagUrl: tvFlag('MX') },
  { code: 'PK', name: 'Pakistan', dialCode: '+92', defaultCurrency: 'USD', flagUrl: tvFlag('PK') },
  { code: 'PH', name: 'Philippines', dialCode: '+63', defaultCurrency: 'USD', flagUrl: tvFlag('PH') },
  { code: 'ID', name: 'Indonesia', dialCode: '+62', defaultCurrency: 'USD', flagUrl: tvFlag('ID') },
  { code: 'MY', name: 'Malaysia', dialCode: '+60', defaultCurrency: 'USD', flagUrl: tvFlag('MY') },
];

export function getCountryByCode(code?: string): CountryOption {
  return COUNTRIES.find((c) => c.code === code) || COUNTRIES[0];
}
