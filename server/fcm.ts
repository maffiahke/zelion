import crypto from 'crypto';
import fs from 'fs';
import { getFcmConfig } from './db';

/**
 * FCM HTTP v1 sender for instant withdrawal alerts to the linked Messages app.
 *
 * Credentials come from the environment (never stored in the client-visible
 * state), in any of these forms:
 *   - FIREBASE_SERVICE_ACCOUNT      raw JSON or base64 of a service-account key
 *   - GOOGLE_APPLICATION_CREDENTIALS  path to a service-account JSON file
 *   - FIREBASE_PROJECT_ID + FIREBASE_CLIENT_EMAIL + FIREBASE_PRIVATE_KEY
 *
 * When none are configured the sender no-ops with a console hint and the
 * Messages app still receives everything through its 5-second feed poll.
 */

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedAccount: ServiceAccount | null | undefined; // undefined = not resolved yet

function readServiceAccount(): ServiceAccount | null {
  // 1) Admin-uploaded service account (from the admin console)
  const uploaded = getFcmConfig().serviceAccountJson?.trim();
  if (uploaded) {
    try {
      const parsed = JSON.parse(uploaded) as ServiceAccount;
      if (parsed.project_id && parsed.client_email && parsed.private_key) return parsed;
    } catch {
      console.error('[fcm] Admin-uploaded service account is not parseable');
    }
  }

  // 2) Environment fallback
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (raw) {
    try {
      const json = raw.startsWith('{') ? raw : Buffer.from(raw, 'base64').toString('utf8');
      const parsed = JSON.parse(json) as ServiceAccount;
      if (parsed.project_id && parsed.client_email && parsed.private_key) return parsed;
    } catch {
      console.error('[fcm] FIREBASE_SERVICE_ACCOUNT is set but not parseable');
    }
  }

  const credPath = process.env.GOOGLE_APPLICATION_CREDENTIALS?.trim();
  if (credPath) {
    try {
      const parsed = JSON.parse(fs.readFileSync(credPath, 'utf8')) as ServiceAccount;
      if (parsed.project_id && parsed.client_email && parsed.private_key) return parsed;
    } catch {
      console.error('[fcm] GOOGLE_APPLICATION_CREDENTIALS file could not be read');
    }
  }

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = process.env.FIREBASE_PRIVATE_KEY?.replace(/\\n/g, '\n').trim();
  if (projectId && clientEmail && privateKey) {
    return { project_id: projectId, client_email: clientEmail, private_key: privateKey };
  }
  return null;
}

function serviceAccount(): ServiceAccount | null {
  if (cachedAccount === undefined) {
    cachedAccount = readServiceAccount();
    if (!cachedAccount) {
      console.log(
        '[fcm] No Firebase service account configured — withdrawal alerts fall back to feed polling only'
      );
    }
  }
  return cachedAccount;
}

export function isFcmConfigured(): boolean {
  return serviceAccount() !== null;
}

export function fcmSource(): 'admin' | 'env' | 'none' {
  if (getFcmConfig().serviceAccountJson?.trim()) return 'admin';
  return serviceAccount() ? 'env' : 'none';
}

/** Admin test button: proves the credentials can mint a real access token. */
export async function verifyFcmCredentials(): Promise<{ ok: boolean; error?: string; projectId?: string }> {
  const sa = serviceAccount();
  if (!sa) return { ok: false, error: 'No service account configured yet.' };
  try {
    await getAccessToken(sa);
    return { ok: true, projectId: sa.project_id };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Called after the admin console saves/removes the uploaded key. */
export function resetFcmCache(): void {
  cachedAccount = undefined;
  cachedToken = null;
}

let cachedToken: { token: string; expiresAt: number } | null = null;

function base64Url(input: Buffer | string): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=+$/, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getAccessToken(sa: ServiceAccount): Promise<string> {
  if (cachedToken && Date.now() < cachedToken.expiresAt) return cachedToken.token;

  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claims = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signature = base64Url(
    crypto.createSign('RSA-SHA256').update(`${header}.${claims}`).sign(sa.private_key)
  );

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: `${header}.${claims}.${signature}`,
    }),
  });
  const data = (await resp.json().catch(() => ({}))) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
  };
  if (!resp.ok || !data.access_token) {
    throw new Error(data.error_description || `Google auth failed (${resp.status})`);
  }
  const ttlSec = Math.max(60, Number(data.expires_in || 3600) - 60);
  cachedToken = { token: data.access_token, expiresAt: Date.now() + ttlSec * 1000 };
  return cachedToken.token;
}

export interface FcmSendResult {
  sent: number;
  failed: number;
  invalidTokens: string[];
}

/** Sends a data-only high-priority message; returns per-token outcomes. */
export async function sendFcmData(
  tokens: string[],
  data: Record<string, string>
): Promise<FcmSendResult> {
  const sa = serviceAccount();
  const result: FcmSendResult = { sent: 0, failed: 0, invalidTokens: [] };
  if (!sa || tokens.length === 0) return result;

  const accessToken = await getAccessToken(sa).catch(() => null);
  if (!accessToken) return { ...result, failed: tokens.length };

  await Promise.all(
    tokens.map(async (token) => {
      try {
        const resp = await fetch(
          `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`,
          {
            method: 'POST',
            headers: {
              Authorization: `Bearer ${accessToken}`,
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              message: {
                token,
                data,
                android: { priority: 'HIGH' },
              },
            }),
          }
        );
        if (resp.ok) {
          result.sent += 1;
          return;
        }
        result.failed += 1;
        const body = await resp.text().catch(() => '');
        // Unregistered / deleted app instance — prune so we stop retrying
        if (
          resp.status === 404 ||
          body.includes('UNREGISTERED') ||
          body.includes('registration token is not valid')
        ) {
          result.invalidTokens.push(token);
        }
        console.error(`[fcm] send failed (${resp.status}): ${body.slice(0, 200)}`);
      } catch (err) {
        result.failed += 1;
        console.error('[fcm] send error:', err instanceof Error ? err.message : err);
      }
    })
  );
  return result;
}
