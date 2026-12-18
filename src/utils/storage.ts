import {
  AccountMode,
  CopyTrader,
  CurrencyCode,
  SupportTicket,
  TradeRecord,
  TransactionRecord,
  UserAccount,
} from '../types/market';

/**
 * Client state is kept in memory only — deliberately no localStorage.
 * Values live for the current page load; the server (Neon) is the source
 * of truth for the account and balances, and everything else (demo
 * balance, trade history, preferences) resets on reload.
 */
const memory = new Map<string, string>();

const KEYS = {
  USER: 'mp254_user',
  DEMO_BALANCE: 'mp254_demo_usd',
  CURRENCY: 'mp254_currency',
  MODE: 'mp254_mode',
  THEME: 'mp254_theme',
  TRADES: 'mp254_trades',
  TXNS: 'mp254_txns',
  TICKETS: 'mp254_tickets',
  JOINED_TOURS: 'mp254_joined_tours',
  COPY_TRADERS: 'mp254_copy_traders',
};

export function loadUser(): UserAccount | null {
  const raw = memory.get(KEYS.USER);
  return raw ? (JSON.parse(raw) as UserAccount) : null;
}

export function saveUser(user: UserAccount | null): void {
  if (user) memory.set(KEYS.USER, JSON.stringify(user));
  else memory.delete(KEYS.USER);
}

export function loadDemoBalance(fallback = 1000): number {
  const val = memory.get(KEYS.DEMO_BALANCE);
  const num = val ? Number(val) : NaN;
  return Number.isFinite(num) ? num : fallback;
}

export function saveDemoBalance(val: number): void {
  memory.set(KEYS.DEMO_BALANCE, String(val));
}

export function loadCurrency(fallback: CurrencyCode = 'USD'): CurrencyCode {
  const val = memory.get(KEYS.CURRENCY);
  return val === 'USD' || val === 'KES' ? val : fallback;
}

export function saveCurrency(c: CurrencyCode): void {
  memory.set(KEYS.CURRENCY, c);
}

/** Saved currency choice for one signed-in account (only KES is stored; USD is the default). */
export function loadUserCurrency(userId: string): CurrencyCode | null {
  const val = memory.get(`${KEYS.CURRENCY}_${userId}`);
  return val === 'USD' || val === 'KES' ? val : null;
}

export function saveUserCurrency(userId: string, c: CurrencyCode): void {
  memory.set(`${KEYS.CURRENCY}_${userId}`, c);
}

export function loadMode(): AccountMode {
  const val = memory.get(KEYS.MODE);
  return val === 'real' ? 'real' : 'demo';
}

export function saveMode(m: AccountMode): void {
  memory.set(KEYS.MODE, m);
}

export function loadTheme(): 'dark' | 'light' {
  return memory.get(KEYS.THEME) === 'light' ? 'light' : 'dark';
}

export function saveTheme(t: 'dark' | 'light'): void {
  memory.set(KEYS.THEME, t);
}

export function loadTrades(): TradeRecord[] {
  const raw = memory.get(KEYS.TRADES);
  return raw ? (JSON.parse(raw) as TradeRecord[]) : [];
}

export function saveTrades(trades: TradeRecord[]): void {
  memory.set(KEYS.TRADES, JSON.stringify(trades.slice(0, 100)));
}

export function loadTransactions(): TransactionRecord[] {
  const raw = memory.get(KEYS.TXNS);
  return raw ? (JSON.parse(raw) as TransactionRecord[]) : [];
}

export function saveTransactions(txns: TransactionRecord[]): void {
  memory.set(KEYS.TXNS, JSON.stringify(txns.slice(0, 100)));
}

export function loadTickets(): SupportTicket[] {
  const raw = memory.get(KEYS.TICKETS);
  return raw ? (JSON.parse(raw) as SupportTicket[]) : [];
}

export function saveTickets(tickets: SupportTicket[]): void {
  memory.set(KEYS.TICKETS, JSON.stringify(tickets.slice(0, 50)));
}

export function loadJoinedTours(): string[] {
  const raw = memory.get(KEYS.JOINED_TOURS);
  return raw ? (JSON.parse(raw) as string[]) : [];
}

export function saveJoinedTours(ids: string[]): void {
  memory.set(KEYS.JOINED_TOURS, JSON.stringify(ids));
}

export function loadCopyTraders(): CopyTrader[] {
  const raw = memory.get(KEYS.COPY_TRADERS);
  const parsed = raw ? (JSON.parse(raw) as CopyTrader[]) : [];
  if (!Array.isArray(parsed)) return [];
  // Subscriptions saved before success rates / verification existed get sensible defaults
  return parsed.map((t) => ({
    ...t,
    successRate: typeof t.successRate === 'number' ? t.successRate : 0,
    verified: Boolean(t.verified),
    copiers: typeof t.copiers === 'number' ? t.copiers : 0,
  }));
}

export function saveCopyTraders(traders: CopyTrader[]): void {
  memory.set(KEYS.COPY_TRADERS, JSON.stringify(traders.slice(0, 40)));
}
