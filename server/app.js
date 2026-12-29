import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAdminRouter } from './admin.js';
import { createAdminAuth } from './admin-auth.js';
import { createContactRouter } from './contact.js';
import { createAdminStore } from './db.js';
import { createServerMetrics } from './metrics.js';
import { createSyncRouter } from './sync.js';
import { createTelemetryRouter } from './telemetry.js';
import { parseAppRoute } from '../src/shared/routes.js';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(serverDirectory, '..');
const distDirectory = path.join(projectRoot, 'dist');
const defaultDataPath = path.join(projectRoot, 'data', 'admin.sqlite');
const pageName = 'index.html';
const adminPageName = 'admin.html';

export function createApp({ staticDirectory = distDirectory, contact, admin = {} } = {}) {
  const app = express();
  const isTestEnv = Boolean(process.env.VITEST || process.env.NODE_ENV === 'test');
  const dbPath = admin.dbPath ?? process.env.ADMIN_DB_PATH ?? (isTestEnv ? ':memory:' : defaultDataPath);
  const store = admin.store ?? createAdminStore({ dbPath, now: admin.now });
  const metrics = admin.metrics ?? createServerMetrics({ now: admin.now });
  const auth = admin.auth ?? createAdminAuth({
    store,
    passwordHash: admin.passwordHash,
    password: admin.password,
    totpSecret: admin.totpSecret,
    sessionTtlMinutes: admin.sessionTtlMinutes,
    now: admin.nowMs,
  });
  app.locals.adminStore = store;
  app.locals.serverMetrics = metrics;

  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'", "'unsafe-inline'"],
        fontSrc: ["'self'", 'data:'],
        imgSrc: ["'self'", 'data:'],
        connectSrc: ["'self'"],
        workerSrc: ["'self'", 'blob:'],
        objectSrc: ["'none'"],
      },
    },
    crossOriginEmbedderPolicy: false,
  }));
  app.use(compression());
  app.use(metrics.middleware);
  app.get('/healthz', (_request, response) => response.status(200).json({ status: 'ok' }));
  app.use('/api/admin', createAdminRouter({ store, auth, metrics, puzzlesPath: admin.puzzlesPath }));
  app.use('/api/sync', createSyncRouter({ store, now: admin.nowMs }));
  app.use('/api', createTelemetryRouter({ store, metrics, now: admin.nowMs }));
  app.use('/api', createContactRouter(contact));
  app.use(express.static(staticDirectory, {
    index: false,
    maxAge: 0,
    setHeaders(response, filePath) {
      const normalized = filePath.split(path.sep).join('/');
      if (normalized.includes('/assets/') && /-[a-z0-9_-]{8,}\.[a-z0-9]+$/i.test(path.basename(filePath))) {
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      } else if (path.basename(filePath) === adminPageName) {
        response.setHeader('Cache-Control', 'no-store');
        response.setHeader('X-Robots-Tag', 'noindex, nofollow');
      } else if (filePath.endsWith('.html')) {
        response.setHeader('Cache-Control', 'no-cache');
      }
    },
  }));
  app.get('/datenschutz', (_request, response) => response.redirect(301, '/datenschutz.html'));
  app.get(['/admin', '/admin/'], (_request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    response.sendFile(path.join(staticDirectory, adminPageName), (error) => {
      if (error) next(error);
    });
  });
  app.get(/^\/(?!api\/|assets\/|admin(?:\/|$)|datenschutz(?:\.html|$)|healthz$).*/, (request, response, next) => {
    if (!parseAppRoute(request.path)) return next();
    response.setHeader('Cache-Control', 'no-cache');
    return response.sendFile(path.join(staticDirectory, pageName), (error) => {
      if (error) next(error);
    });
  });
  app.use((request, response) => {
    const accept = request.get('accept') ?? '';
    if (!request.path.startsWith('/api/') && accept.includes('text/html')) {
      return response.status(404).type('html').send(
        '<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">'
        + '<title>Seite nicht gefunden – Giemsa</title>'
        + '<style>body{font-family:system-ui,sans-serif;background:#fafaf5;color:#123450;display:grid;place-items:center;min-height:100vh;margin:0;padding:24px;text-align:center}'
        + 'main{max-width:440px;background:#fff;border:1px solid #dfe6e3;border-radius:24px;padding:32px;box-shadow:0 6px 20px #12345010}'
        + 'h1{margin:0 0 10px;font-size:28px}p{margin:0 0 22px;color:#37566a;line-height:1.5}'
        + 'a{display:inline-block;padding:12px 22px;border-radius:14px;background:#123450;color:#fff;text-decoration:none;font-weight:700}</style>'
        + '</head><body><main><h1>404 – Nicht gefunden</h1>'
        + '<p>Diese Seite gibt es leider nicht. Zurück zu den täglichen Rätseln?</p>'
        + '<a href="/">Zur Startseite</a></main></body></html>',
      );
    }
    return response.status(404).json({ error: 'Not found' });
  });
  app.use((error, request, response, _next) => {
    if (error?.type === 'entity.parse.failed' || error?.status === 400) {
      return response.status(400).json({ error: 'Ungültige Anfrage.' });
    }
    metrics.recordError({
      source: 'server',
      route: request?.path ?? '',
      code: error?.code || String(error?.status || 500),
      message: error?.message || 'Interner Serverfehler',
    });
    console.error('Unhandled server error:', error);
    return response.status(500).json({ error: 'Interner Serverfehler.' });
  });

  return app;
}
