/**
 * Vercel serverless entry point. Every /api/* request is rewritten here
 * (see vercel.json) and served by the same Express app as local dev.
 *
 * The app is built once per warm lambda and reused across invocations;
 * initDb() is idempotent (CREATE TABLE IF NOT EXISTS + cached state), so
 * concurrent cold starts are safe.
 */
import type { Express } from 'express';
import { buildApp } from '../server/app';

// Warm-instance singleton: one build per lambda container.
let appPromise: Promise<Express> | null = null;

function getApp(): Promise<Express> {
  if (!appPromise) {
    appPromise = buildApp().catch((err) => {
      appPromise = null; // allow the next invocation to retry the build
      throw err;
    });
  }
  return appPromise;
}

export default async function handler(
  req: Parameters<Express>[0],
  res: Parameters<Express>[1]
): Promise<void> {
  try {
    const app = await getApp();
    app(req, res);
  } catch (err) {
    console.error('[api] request failed:', err);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Server error — check deployment logs.' });
    }
    res.end();
  }
}
