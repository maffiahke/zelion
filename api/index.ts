/**
 * Vercel serverless entry point. Every /api/* request is rewritten here
 * (see vercel.json) and served by the same Express app as local dev.
 *
 * Follows the officially documented Express-on-Vercel pattern: export the
 * app itself. The DB/feed init runs once at cold start via top-level await
 * (safe: package.json is ESM) and must never throw — if Neon is unreachable
 * buildApp() falls back to its in-memory store internally, and even a total
 * init failure yields a handler that answers instead of crashing the lambda.
 */
import express, { Express } from 'express';
import { buildApp } from '../server/app';

let app: Express;

try {
  app = await buildApp();
} catch (err) {
  console.error('[api] app init failed — serving degraded handler:', err);
  app = express();
  app.use(express.json({ limit: '300kb' }));
  app.use('/api', (_req, res) => {
    res.status(503).json({
      error: 'Server still initializing — retry in a moment.',
      detail: err instanceof Error ? err.message : String(err),
    });
  });
}

export default app;
