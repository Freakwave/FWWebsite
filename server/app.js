import compression from 'compression';
import express from 'express';
import helmet from 'helmet';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createContactRouter } from './contact.js';

const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const projectRoot = path.resolve(serverDirectory, '..');
const distDirectory = path.join(projectRoot, 'dist');
const pageName = 'index.html';

export function createApp({ staticDirectory = distDirectory, contact } = {}) {
  const app = express();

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
  app.get('/healthz', (_request, response) => response.status(200).json({ status: 'ok' }));
  app.use('/api', createContactRouter(contact));
  app.use(express.static(staticDirectory, {
    index: false,
    maxAge: 0,
    setHeaders(response, filePath) {
      if (/-[a-z0-9_-]{8,}\.[a-z0-9]+$/i.test(path.basename(filePath))) {
        response.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      }
    },
  }));
  app.get('/', (_request, response, next) => {
    response.sendFile(path.join(staticDirectory, pageName), (error) => {
      if (error) next(error);
    });
  });
  app.use((_request, response) => response.status(404).json({ error: 'Not found' }));

  return app;
}
