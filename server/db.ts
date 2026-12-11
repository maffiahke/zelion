import { neon } from '@neondatabase/serverless';
import fs from 'fs';
import path from 'path';
import { AdminData, AdminLedgerTxn, AdminUserAccount } from '../src/types/admin';
import { PublicSettings, UserAccount } from '../src/types/market';
import { buildAdminData, normalizeAdminData } from '../src/data/adminSeed';

// Vercel lambdas have a read-only project filesystem — use /tmp for the
// best-effort local fallback store there (Neon remains the source of truth).
const DATA_DIR = process.env.VERCEL
  ? path.join('/tmp', 'zfx-data')
  : path.resolve(process.cwd(), 'data');
const FILE_PATH = path.join(DATA_DIR, 'admin-db.json');
const STK_FILE_PATH = path.join(DATA_DIR, 'mpesa-sessions.json');
const FEED_FILE_PATH = path.join(DATA_DIR, 'feed-store.json');

export type TillType = 'paybill' | 'buygoods';
export type StkStatus = 'pending' | 'completed' | 'failed';

export interface MpesaStkSession {
  checkoutRequestId: string;
  merchantRequestId: string;
  phone: string;
  amountKes: number;
  tillType: TillType;
  status: StkStatus;
  resultCode?: number | string;
  resultDesc?: string;
  mpesaReceiptNumber?: string;
  transactionDate?: string;
  createdAt: number;
  lastQueriedAt: number;
}

type SqlClient = ReturnType<typeof neon>;
let sql: SqlClient | null = null;
let dbOnline = false;
let state: AdminData = buildAdminData();

export function isDbOnline(): boolean {
  return dbOnline;
}

function loadFileFallback(): void {
  try {
    if (fs.existsSync(FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FILE_PATH, 'utf8'));
      state = normalizeAdminData(raw);
      const creds = (raw as { paymentCreds?: PaymentCreds }).paymentCreds;
      if (creds) (state as AdminData & { paymentCreds?: PaymentCreds }).paymentCreds = creds;
      const emailCfg = (raw as { emailConfig?: EmailConfig }).emailConfig;
      if (emailCfg) (state as AdminData & { emailConfig?: EmailConfig }).emailConfig = emailCfg;
      const fcmCfg = (raw as { fcmConfig?: FcmConfig }).fcmConfig;
      if (fcmCfg) (state as AdminData & { fcmConfig?: FcmConfig }).fcmConfig = fcmCfg;
      console.log(
        `[db] File store loaded — ${state.users.length} users, ${state.txns.length} txns`
      );
    } else {
      state = buildAdminData();
      persistFile();
      console.log('[db] File store seeded');
    }
  } catch {
    console.error('[db] File store load failed, using in-memory defaults');
    state = buildAdminData();
  }
}

function persistFile(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE_PATH, JSON.stringify(state, null, 2));
  } catch {
    // best effort
  }
}

async function persistUser(id: string): Promise<void> {
  const user = state.users.find((u) => u.id === id);
  if (!sql || !dbOnline) return persistFile();
  if (!user) {
    await sql`DELETE FROM zfx_users WHERE id = ${id}`;
  } else {
    await sql`
      INSERT INTO zfx_users (id, v) VALUES (${id}, ${JSON.stringify(user)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET v = ${JSON.stringify(user)}::jsonb
    `;
  }
}

async function persistTxn(id: string): Promise<void> {
  const txn = state.txns.find((t) => t.id === id);
  if (!sql || !dbOnline) return persistFile();
  if (!txn) {
    await sql`DELETE FROM zfx_txns WHERE id = ${id}`;
  } else {
    await sql`
      INSERT INTO zfx_txns (id, v) VALUES (${id}, ${JSON.stringify(txn)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET v = ${JSON.stringify(txn)}::jsonb
    `;
  }
}

async function persistMeta(key: 'settings' | 'admin'): Promise<void> {
  if (!sql || !dbOnline) return persistFile();
  const value = key === 'settings' ? state.settings : state.admin;
  await sql`
    INSERT INTO zfx_meta (k, v) VALUES (${key}, ${JSON.stringify(value)}::jsonb)
    ON CONFLICT (k) DO UPDATE SET v = ${JSON.stringify(value)}::jsonb
  `;
}

export async function initDb(): Promise<void> {
  const url = process.env.DATABASE_URL?.trim();
  if (!url || url.includes('YOUR_NEON_CONNECTION_STRING')) {
    loadFileFallback();
    console.log('[db] DATABASE_URL not set — using local file store (data/admin-db.json)');
    return;
  }

  try {
    sql = neon(url);
    await sql`CREATE TABLE IF NOT EXISTS zfx_users (id TEXT PRIMARY KEY, v JSONB NOT NULL, created_at timestamptz DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS zfx_txns (id TEXT PRIMARY KEY, v JSONB NOT NULL, created_at timestamptz DEFAULT now())`;
    await sql`CREATE TABLE IF NOT EXISTS zfx_meta (k TEXT PRIMARY KEY, v JSONB NOT NULL)`;

    const userRows = (await sql`SELECT id, v FROM zfx_users ORDER BY created_at ASC`) as Array<{
      id: string;
      v: AdminUserAccount;
    }>;
    const txnRows = (await sql`SELECT id, v FROM zfx_txns ORDER BY created_at ASC`) as Array<{
      id: string;
      v: AdminLedgerTxn;
    }>;
    const metaRows = (await sql`SELECT k, v FROM zfx_meta`) as Array<{
      k: string;
      v: unknown;
    }>;

    const metaMap = new Map(metaRows.map((r) => [r.k, r.v]));
    if (metaMap.size === 0 && userRows.length === 0) {
      state = buildAdminData();
      await Promise.all([
        persistMeta('settings'),
        persistMeta('admin'),
        ...state.users.map((u) => persistUser(u.id)),
        ...state.txns.map((t) => persistTxn(t.id)),
      ]);
      console.log('[db] Neon connected — seeded fresh platform data');
    } else {
      state = normalizeAdminData({
        users: userRows.map((r) => r.v),
        txns: txnRows.map((r) => r.v).reverse(),
        settings: metaMap.get('settings') as PublicSettings | undefined,
        admin: metaMap.get('admin') as AdminData['admin'] | undefined,
      });
      const creds = metaMap.get('payment_creds') as PaymentCreds | undefined;
      if (creds) (state as AdminData & { paymentCreds?: PaymentCreds }).paymentCreds = creds;
      const emailCfg = metaMap.get('email_config') as EmailConfig | undefined;
      if (emailCfg) (state as AdminData & { emailConfig?: EmailConfig }).emailConfig = emailCfg;
      const fcmCfg = metaMap.get('fcm_config') as FcmConfig | undefined;
      if (fcmCfg) (state as AdminData & { fcmConfig?: FcmConfig }).fcmConfig = fcmCfg;
      console.log(
        `[db] Neon connected — loaded ${state.users.length} users, ${state.txns.length} txns`
      );
    }
    dbOnline = true;
  } catch (err) {
    console.error(
      '[db] Neon connection failed — falling back to local file store:',
      err instanceof Error ? err.message : err
    );
    sql = null;
    dbOnline = false;
    loadFileFallback();
  }
}

export function getAdminState(): AdminData {
  return state;
}

export function upsertUser(user: UserAccount, status: AdminUserAccount['status']): AdminUserAccount {
  const idx = state.users.findIndex((u) => u.id === user.id || u.phone === user.phone);
  const entry: AdminUserAccount = { ...user, status } as AdminUserAccount;
  if (idx >= 0) {
    state.users[idx] = { ...state.users[idx], ...entry, status: state.users[idx].status };
  } else {
    state.users.unshift(entry);
  }
  void persistUser(entry.id);
  return state.users[Math.max(0, idx >= 0 ? idx : 0)];
}

export function updateUser(id: string, patch: Partial<AdminUserAccount>): AdminUserAccount | null {
  const idx = state.users.findIndex((u) => u.id === id);
  if (idx < 0) return null;
  state.users[idx] = { ...state.users[idx], ...patch };
  void persistUser(id);
  return state.users[idx];
}

export function deleteUser(id: string): void {
  state.users = state.users.filter((u) => u.id !== id);
  const removedTxns = state.txns.filter((t) => t.userId === id);
  state.txns = state.txns.filter((t) => t.userId !== id);
  if (sql && dbOnline) {
    void (async () => {
      await sql`DELETE FROM zfx_users WHERE id = ${id}`;
      for (const t of removedTxns) {
        await sql`DELETE FROM zfx_txns WHERE id = ${t.id}`;
      }
    })().catch(() => undefined);
  }
  persistFile();
}

export function insertTxn(txn: AdminLedgerTxn): void {
  state.txns = [txn, ...state.txns].slice(0, 500);
  void persistTxn(txn.id);
  if (!sql || !dbOnline) persistFile();
}

export function updateTxnStatus(
  id: string,
  status: AdminLedgerTxn['status'],
  note?: string
): AdminLedgerTxn | null {
  const txn = state.txns.find((t) => t.id === id);
  if (!txn) return null;
  txn.status = status;
  txn.note = note ?? txn.note;
  txn.updatedAt = new Date().toISOString();
  void persistTxn(id);
  if (!sql || !dbOnline) persistFile();
  return txn;
}

export function saveSettings(settings: PublicSettings): void {
  state.settings = settings;
  void persistMeta('settings');
  if (!sql || !dbOnline) persistFile();
}

export function saveAdminCreds(creds: AdminData['admin']): void {
  state.admin = creds;
  void persistMeta('admin');
  if (!sql || !dbOnline) persistFile();
}

// ---- Server-side payment credentials (Daraja / NowPayments) ----
// Stored in the DB (zfx_meta 'payment_creds'), never sent raw to clients.
// Each field falls back to its environment variable when not admin-configured.
export interface PaymentCreds {
  daraja: {
    env?: 'sandbox' | 'production';
    consumerKey?: string;
    consumerSecret?: string;
    passkey?: string;
    shortcodePaybill?: string;
    shortcodeBuygoods?: string;
    callbackUrl?: string;
  };
  nowpayments: {
    apiKey?: string;
    baseUrl?: string;
    ipnCallbackUrl?: string;
  };
}

function credsState(): PaymentCreds {
  const meta = state as AdminData & { paymentCreds?: PaymentCreds };
  if (!meta.paymentCreds) meta.paymentCreds = { daraja: {}, nowpayments: {} };
  return meta.paymentCreds;
}

function envOr(value: string | undefined, envKey: string): string | undefined {
  const v = value?.trim();
  if (v) return v;
  const env = process.env[envKey]?.trim();
  return env || undefined;
}

export function getPaymentCreds(): PaymentCreds {
  const c = credsState();
  return {
    daraja: {
      env: c.daraja.env ?? (process.env.DARAJA_ENV?.trim().toLowerCase() === 'production' ? 'production' : 'sandbox'),
      consumerKey: envOr(c.daraja.consumerKey, 'DARAJA_CONSUMER_KEY'),
      consumerSecret: envOr(c.daraja.consumerSecret, 'DARAJA_CONSUMER_SECRET'),
      passkey: envOr(c.daraja.passkey, 'DARAJA_PASSKEY'),
      shortcodePaybill: envOr(c.daraja.shortcodePaybill, 'DARAJA_SHORTCODE_PAYBILL'),
      shortcodeBuygoods: envOr(c.daraja.shortcodeBuygoods, 'DARAJA_SHORTCODE_BUYGOODS'),
      callbackUrl: envOr(c.daraja.callbackUrl, 'DARAJA_CALLBACK_URL'),
    },
    nowpayments: {
      apiKey: envOr(c.nowpayments.apiKey, 'NOWPAYMENTS_API_KEY'),
      baseUrl: c.nowpayments.baseUrl?.trim() || 'https://api.nowpayments.io/v1',
      ipnCallbackUrl: envOr(c.nowpayments.ipnCallbackUrl, 'NOWPAYMENTS_IPN_CALLBACK_URL'),
    },
  };
}

export function savePaymentCreds(patch: { daraja?: Partial<PaymentCreds['daraja']>; nowpayments?: Partial<PaymentCreds['nowpayments']> }): PaymentCreds {
  const c = credsState();
  c.daraja = { ...c.daraja, ...patch.daraja };
  c.nowpayments = { ...c.nowpayments, ...patch.nowpayments };
  void (async () => {
    if (sql && dbOnline) {
      const blob = JSON.stringify(c);
      await sql`INSERT INTO zfx_meta (k, v) VALUES ('payment_creds', ${blob}::jsonb) ON CONFLICT (k) DO UPDATE SET v = ${blob}::jsonb`;
    }
  })().catch(() => undefined);
  persistFileWithCreds();
  return c;
}

function persistFileWithCreds(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(FILE_PATH, JSON.stringify({ ...state, paymentCreds: credsState() }, null, 2));
  } catch {
    // best effort
  }
}

function maskSecret(value: string | undefined): string | null {
  if (!value) return null;
  if (value.length <= 4) return '••••';
  return `••••••••${value.slice(-4)}`;
}

export function getPaymentCredsStatus(): Record<string, unknown> {
  const c = getPaymentCreds();
  return {
    daraja: {
      env: c.daraja.env,
      configured: Boolean(c.daraja.consumerKey && c.daraja.consumerSecret && c.daraja.passkey && c.daraja.shortcodeBuygoods),
      consumerKey: maskSecret(c.daraja.consumerKey),
      consumerSecret: maskSecret(c.daraja.consumerSecret),
      passkey: maskSecret(c.daraja.passkey),
      shortcodePaybill: c.daraja.shortcodePaybill || '',
      shortcodeBuygoods: c.daraja.shortcodeBuygoods || '',
      callbackUrl: c.daraja.callbackUrl || '',
    },
    nowpayments: {
      configured: Boolean(c.nowpayments.apiKey),
      apiKey: maskSecret(c.nowpayments.apiKey),
      baseUrl: c.nowpayments.baseUrl || '',
      ipnCallbackUrl: c.nowpayments.ipnCallbackUrl || '',
    },
  };
}

// ---- Email notifications (zfx_meta 'email_config'; secrets masked like payment creds) ----
export interface EmailConfig {
  enabled: boolean;
  provider: 'none' | 'resend' | 'smtp';
  fromName: string;
  fromEmail: string;
  replyTo: string;
  resendApiKey?: string;
  smtp: {
    host: string;
    port: number;
    secure: boolean;
    user: string;
    pass?: string;
  };
  events: {
    welcome: boolean;
    deposit: boolean;
    withdrawal: boolean;
  };
}

function emailState(): EmailConfig {
  const meta = state as AdminData & { emailConfig?: EmailConfig };
  if (!meta.emailConfig) {
    meta.emailConfig = {
      enabled: true,
      provider: 'none',
      fromName: 'ZelionFX',
      fromEmail: '',
      replyTo: '',
      smtp: { host: '', port: 587, secure: false, user: '' },
      events: { welcome: true, deposit: true, withdrawal: true },
    };
  }
  return meta.emailConfig;
}

export function getEmailConfig(): EmailConfig {
  const c = emailState();
  return {
    enabled: c.enabled,
    provider: c.provider,
    fromName: c.fromName || 'ZelionFX',
    fromEmail: envOr(c.fromEmail, 'EMAIL_FROM') || '',
    replyTo: envOr(c.replyTo, 'EMAIL_REPLY_TO') || '',
    resendApiKey: envOr(c.resendApiKey, 'RESEND_API_KEY'),
    smtp: {
      host: envOr(c.smtp.host, 'SMTP_HOST') || '',
      port: c.smtp.port || Number(process.env.SMTP_PORT || 587) || 587,
      secure: c.smtp.secure || process.env.SMTP_SECURE === 'true',
      user: envOr(c.smtp.user, 'SMTP_USER') || '',
      pass: envOr(c.smtp.pass, 'SMTP_PASS'),
    },
    events: { ...c.events },
  };
}

export function saveEmailConfig(patch: Partial<EmailConfig>): EmailConfig {
  const c = emailState();
  c.enabled = patch.enabled ?? c.enabled;
  if (patch.provider) c.provider = patch.provider;
  if (patch.fromName !== undefined) c.fromName = patch.fromName.trim();
  if (patch.fromEmail !== undefined) c.fromEmail = patch.fromEmail.trim();
  if (patch.replyTo !== undefined) c.replyTo = patch.replyTo.trim();
  if (patch.resendApiKey !== undefined) c.resendApiKey = patch.resendApiKey.trim();
  if (patch.smtp) {
    c.smtp = {
      host: patch.smtp.host?.trim() ?? c.smtp.host,
      port: patch.smtp.port ?? c.smtp.port,
      secure: patch.smtp.secure ?? c.smtp.secure,
      user: patch.smtp.user?.trim() ?? c.smtp.user,
      pass: patch.smtp.pass !== undefined ? patch.smtp.pass.trim() : c.smtp.pass,
    };
  }
  if (patch.events) c.events = { ...c.events, ...patch.events };
  void (async () => {
    if (sql && dbOnline) {
      const blob = JSON.stringify(c);
      await sql`INSERT INTO zfx_meta (k, v) VALUES ('email_config', ${blob}::jsonb) ON CONFLICT (k) DO UPDATE SET v = ${blob}::jsonb`;
    }
  })().catch(() => undefined);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      FILE_PATH,
      JSON.stringify({ ...state, paymentCreds: credsState(), emailConfig: c }, null, 2)
    );
  } catch {
    // best effort
  }
  return c;
}

export function getEmailConfigStatus(): Record<string, unknown> {
  const c = getEmailConfig();
  const configured =
    c.provider === 'resend'
      ? Boolean(c.resendApiKey && c.fromEmail)
      : c.provider === 'smtp'
        ? Boolean(c.smtp.host && c.smtp.user && c.smtp.pass && c.fromEmail)
        : false;
  return {
    enabled: c.enabled,
    provider: c.provider,
    configured,
    fromName: c.fromName,
    fromEmail: c.fromEmail,
    replyTo: c.replyTo,
    resendApiKey: maskSecret(c.resendApiKey),
    smtp: {
      host: c.smtp.host,
      port: c.smtp.port,
      secure: c.smtp.secure,
      user: c.smtp.user,
      pass: maskSecret(c.smtp.pass),
    },
    events: c.events,
  };
}

// ---- Firebase FCM credentials (zfx_meta 'fcm_config'; secrets never sent to clients) ----
// The Messages app's instant-push service account, uploadable straight from the
// admin console. Falls back to FIREBASE_SERVICE_ACCOUNT / GOOGLE_APPLICATION_
// CREDENTIALS / discrete env vars when not admin-configured.
export interface FcmConfig {
  /** Full service-account JSON (has project_id, client_email, private_key). */
  serviceAccountJson?: string;
}

function fcmState(): FcmConfig {
  const meta = state as AdminData & { fcmConfig?: FcmConfig };
  if (!meta.fcmConfig) meta.fcmConfig = {};
  return meta.fcmConfig;
}

export function getFcmConfig(): FcmConfig {
  return fcmState();
}

export function saveFcmConfig(patch: { serviceAccountJson?: string | null }): { ok: boolean; error?: string } {
  const c = fcmState();
  if (patch.serviceAccountJson === null || (patch.serviceAccountJson ?? '').trim() === '') {
    c.serviceAccountJson = undefined;
  } else if (patch.serviceAccountJson !== undefined) {
    const raw = patch.serviceAccountJson.trim();
    try {
      const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(json) as { project_id?: string; client_email?: string; private_key?: string };
      if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
        return { ok: false, error: 'That does not look like a Firebase service-account key (missing project_id / client_email / private_key).' };
      }
      // Normalize to the canonical pretty-printed JSON
      c.serviceAccountJson = JSON.stringify(parsed, null, 2);
    } catch {
      return { ok: false, error: 'Invalid JSON (or base64 of JSON).' };
    }
  }
  void (async () => {
    if (sql && dbOnline) {
      const blob = JSON.stringify(c);
      await sql`INSERT INTO zfx_meta (k, v) VALUES ('fcm_config', ${blob}::jsonb) ON CONFLICT (k) DO UPDATE SET v = ${blob}::jsonb`;
    }
  })().catch(() => undefined);
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      FILE_PATH,
      JSON.stringify({ ...state, paymentCreds: credsState(), emailConfig: emailState(), fcmConfig: c }, null, 2)
    );
  } catch {
    // best effort
  }
  return { ok: true };
}

export function getFcmConfigStatus(): Record<string, unknown> {
  const c = fcmState();
  let projectId: string | null = null;
  let clientEmail: string | null = null;
  if (c.serviceAccountJson) {
    try {
      const parsed = JSON.parse(c.serviceAccountJson) as { project_id?: string; client_email?: string };
      projectId = parsed.project_id || null;
      clientEmail = parsed.client_email
        ? parsed.client_email.slice(0, 3) + '•••@' + (parsed.client_email.split('@')[1] || '')
        : null;
    } catch {
      // stored value is validated at save time; ignore
    }
  }
  return {
    configured: Boolean(c.serviceAccountJson),
    projectId,
    clientEmail,
  };
}

export function findUserByPhone(phone: string): AdminUserAccount | undefined {
  return state.users.find((u) => u.phone === phone);
}

export function findUserById(id: string): AdminUserAccount | undefined {
  return state.users.find((u) => u.id === id);
}

// ---- M-Pesa STK Push sessions (survive server restarts via the DB) ----
const stkSessions = new Map<string, MpesaStkSession>();
const STK_SESSION_TTL_MS = 30 * 60 * 1000;
const MAX_STK_SESSIONS = 2000;

function pruneStkSessions(): void {
  const cutoff = Date.now() - STK_SESSION_TTL_MS;
  for (const [id, s] of stkSessions.entries()) {
    if (s.createdAt < cutoff) stkSessions.delete(id);
  }
  while (stkSessions.size > MAX_STK_SESSIONS) {
    const oldest = [...stkSessions.values()].sort((a, b) => a.createdAt - b.createdAt)[0];
    if (!oldest) break;
    stkSessions.delete(oldest.checkoutRequestId);
  }
}

async function persistStkSessions(): Promise<void> {
  const blob = JSON.stringify([...stkSessions.values()]);
  if (sql && dbOnline) {
    await sql`
      INSERT INTO zfx_meta (k, v) VALUES ('stk_sessions', ${blob}::jsonb)
      ON CONFLICT (k) DO UPDATE SET v = ${blob}::jsonb
    `;
    return;
  }
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(STK_FILE_PATH, blob);
  } catch {
    // best effort
  }
}

export function initStkSessions(): void {
  pruneStkSessions();
  const load = (arr: MpesaStkSession[]) => {
    for (const s of arr) {
      if (Date.now() - s.createdAt < STK_SESSION_TTL_MS) stkSessions.set(s.checkoutRequestId, s);
    }
  };
  if (sql && dbOnline) {
    void (async () => {
      const rows = (await sql`SELECT v FROM zfx_meta WHERE k = 'stk_sessions'`) as Array<{
        v: MpesaStkSession[];
      }>;
      load(rows[0]?.v || []);
      console.log(`[db] M-Pesa STK sessions restored: ${stkSessions.size}`);
    })().catch(() => undefined);
    return;
  }
  try {
    if (fs.existsSync(STK_FILE_PATH)) {
      load(JSON.parse(fs.readFileSync(STK_FILE_PATH, 'utf8')));
    }
    console.log(`[db] M-Pesa STK sessions restored: ${stkSessions.size}`);
  } catch {
    // none persisted
  }
}

export function getStkSession(id: string): MpesaStkSession | undefined {
  pruneStkSessions();
  return stkSessions.get(id);
}

export function putStkSession(session: MpesaStkSession): void {
  stkSessions.set(session.checkoutRequestId, session);
  void persistStkSessions();
}

/** Apply mutations to a live session then persist it. */
export function mutateStkSession(
  id: string,
  fn: (session: MpesaStkSession) => void
): MpesaStkSession | undefined {
  pruneStkSessions();
  const session = stkSessions.get(id);
  if (!session) return undefined;
  fn(session);
  void persistStkSessions();
  return session;
}

// ---- Messages-app feed (withdrawal notifications -> native Messages threads) ----
// One row per notification a user's linked Messages app should show. The app
// polls GET /api/messages and receives FCM pushes; both read from here.
export interface FeedMessage {
  id: string;
  userId: string;
  title: string; // becomes the thread/sender name (e.g. "MPESA", "Crypto")
  body: string;
  read: boolean;
  at: string; // ISO timestamp
}

export interface PushToken {
  token: string;
  userId: string;
  identifier: string;
  updatedAt: number;
}

const MAX_FEED_PER_USER = 200;
const feedMessages = new Map<string, FeedMessage>(); // by message id
const pushTokens = new Map<string, PushToken>(); // by FCM token

function persistFeedFile(): void {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(
      FEED_FILE_PATH,
      JSON.stringify({ messages: [...feedMessages.values()], tokens: [...pushTokens.values()] }, null, 2)
    );
  } catch {
    // best effort
  }
}

function persistFeedMessage(msg: FeedMessage): void {
  if (sql && dbOnline) {
    void sql`
      INSERT INTO zfx_feed (id, user_id, v) VALUES (${msg.id}, ${msg.userId}, ${JSON.stringify(msg)}::jsonb)
      ON CONFLICT (id) DO UPDATE SET v = ${JSON.stringify(msg)}::jsonb
    `.catch(() => undefined);
  }
  persistFeedFile();
}

export function initFeedStore(): void {
  if (sql && dbOnline) {
    void (async () => {
      await sql`CREATE TABLE IF NOT EXISTS zfx_feed (id TEXT PRIMARY KEY, user_id TEXT NOT NULL, v JSONB NOT NULL, created_at timestamptz DEFAULT now())`;
      await sql`CREATE TABLE IF NOT EXISTS zfx_push_tokens (token TEXT PRIMARY KEY, v JSONB NOT NULL, created_at timestamptz DEFAULT now())`;
      const msgRows = (await sql`SELECT v FROM zfx_feed ORDER BY created_at ASC LIMIT 5000`) as Array<{ v: FeedMessage }>;
      const tokenRows = (await sql`SELECT v FROM zfx_push_tokens`) as Array<{ v: PushToken }>;
      for (const r of msgRows) feedMessages.set(r.v.id, r.v);
      for (const r of tokenRows) pushTokens.set(r.v.token, r.v);
      console.log(`[db] Feed store restored: ${feedMessages.size} messages, ${pushTokens.size} push tokens`);
    })().catch(() => undefined);
    return;
  }
  try {
    if (fs.existsSync(FEED_FILE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(FEED_FILE_PATH, 'utf8')) as {
        messages?: FeedMessage[];
        tokens?: PushToken[];
      };
      for (const m of raw.messages || []) feedMessages.set(m.id, m);
      for (const t of raw.tokens || []) pushTokens.set(t.token, t);
    }
    console.log(`[db] Feed store restored: ${feedMessages.size} messages, ${pushTokens.size} push tokens`);
  } catch {
    // fresh store
  }
}

export function insertFeedMessage(userId: string, title: string, body: string, id: string): FeedMessage {
  const msg: FeedMessage = {
    id,
    userId,
    title,
    body,
    read: false,
    at: new Date().toISOString(),
  };
  feedMessages.set(id, msg);

  // Cap per-user history (drop oldest first)
  const userMsgs = [...feedMessages.values()].filter((m) => m.userId === userId);
  if (userMsgs.length > MAX_FEED_PER_USER) {
    const stale = userMsgs.sort((a, b) => a.at.localeCompare(b.at)).slice(0, userMsgs.length - MAX_FEED_PER_USER);
    for (const s of stale) feedMessages.delete(s.id);
  }

  persistFeedMessage(msg);
  return msg;
}

export function getFeedMessages(userId: string, limit = 100): FeedMessage[] {
  return [...feedMessages.values()]
    .filter((m) => m.userId === userId)
    .sort((a, b) => b.at.localeCompare(a.at))
    .slice(0, limit);
}

export function putPushToken(entry: PushToken): void {
  pushTokens.set(entry.token, entry);
  if (sql && dbOnline) {
    void sql`
      INSERT INTO zfx_push_tokens (token, v) VALUES (${entry.token}, ${JSON.stringify(entry)}::jsonb)
      ON CONFLICT (token) DO UPDATE SET v = ${JSON.stringify(entry)}::jsonb
    `.catch(() => undefined);
  }
  persistFeedFile();
}

export function getPushTokensForUser(userId: string): PushToken[] {
  return [...pushTokens.values()].filter((t) => t.userId === userId);
}

export function removePushToken(token: string): void {
  pushTokens.delete(token);
  if (sql && dbOnline) {
    void sql`DELETE FROM zfx_push_tokens WHERE token = ${token}`.catch(() => undefined);
  }
  persistFeedFile();
}

/**
 * Resolves a Messages-app identifier exactly like the site's own login
 * accepts: username (case-insensitive), phone digits (any Kenyan form), or
 * email (case-insensitive).
 */
export function findFeedUser(identifier: string): AdminUserAccount | undefined {
  const raw = identifier.trim();
  if (!raw) return undefined;
  const lowered = raw.toLowerCase();
  const digits = raw.replace(/\D/g, '');
  const last9 = digits.length >= 9 ? digits.slice(-9) : digits;
  return state.users.find((u) => {
    if (u.username.toLowerCase() === lowered) return true;
    if (u.email && u.email.toLowerCase() === lowered) return true;
    const uDigits = u.phone.replace(/\D/g, '');
    const uLast9 = uDigits.length >= 9 ? uDigits.slice(-9) : uDigits;
    if (last9 && uLast9 && last9 === uLast9) return true;
    return false;
  });
}
