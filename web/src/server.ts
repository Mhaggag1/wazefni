import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express from 'express';
import { join } from 'node:path';

const browserDistFolder = join(import.meta.dirname, '../browser');

/**
 * عنوان الـ API — في الإنتاج مرّره كـ env:
 * API_URL=https://api.example.com (أو نفس الدومين لو الـ API على سيرفر تاني)
 */
const apiBase = (process.env['API_URL'] ?? 'http://localhost:4000').replace(/\/$/, '');

const app = express();
const angularApp = new AngularNodeAppEngine();

app.use(express.json({ limit: '1mb' }));

/**
 * Proxy بسيط لـ /api/* — بيسمح إن الموقع والـ API يشتغلوا على نفس الدومين
 * من غير إعداد nginx. الـ API نفسه بيتحمّل من API_URL.
 */
app.use('/api', async (req, res) => {
  const target = `${apiBase}${req.originalUrl}`;
  const headers: Record<string, string> = {};
  for (const name of ['accept', 'content-type', 'x-admin-token']) {
    const value = req.headers[name];
    if (typeof value === 'string' && value) headers[name] = value;
  }

  try {
    const upstream = await fetch(target, {
      method: req.method,
      headers,
      body: req.method === 'GET' || req.method === 'HEAD' ? undefined : JSON.stringify(req.body ?? {}),
    });

    res.status(upstream.status);
    res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.send(await upstream.text());
  } catch (error) {
    console.error(`[web] api proxy failed for ${req.originalUrl}:`, (error as Error).message);
    res.status(502).json({ error: 'api_unavailable' });
  }
});

/**
 * robots.txt + sitemap.xml بيتم توليدهم من الـ API (فيهم بيانات ديناميكية)،
 * فبنمررهم هنا عشان يخدموا من نفس دومين الموقع — مهم جدًا للـ SEO.
 */
for (const path of ['/robots.txt', '/sitemap.xml'] as const) {
  app.get(path, async (_req, res) => {
    try {
      const upstream = await fetch(`${apiBase}${path}`);
      if (!upstream.ok) {
        throw new Error(`upstream responded ${upstream.status}`);
      }
      const body = await upstream.text();
      res.setHeader('Content-Type', upstream.headers.get('content-type') ?? 'text/plain; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=1800');
      res.send(body);
    } catch (error) {
      console.error(`[web] failed to proxy ${path}:`, (error as Error).message);
      res.status(502).type('text/plain').send('SEO endpoint temporarily unavailable');
    }
  });
}

/**
 * Serve static files from /browser
 */
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  }),
);

/**
 * Handle all other requests by rendering the Angular application.
 */
app.use((req, res, next) => {
  angularApp
    .handle(req)
    .then((response) =>
      response ? writeResponseToNodeResponse(response, res) : next(),
    )
    .catch(next);
});

/**
 * Start the server if this module is the main entry point, or it is ran via PM2.
 * The server listens on the port defined by the `PORT` environment variable, or defaults to 8080.
 */
if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = process.env['PORT'] || 8080;
  app.listen(port, (error) => {
    if (error) {
      throw error;
    }

    console.log(`Node Express server listening on http://localhost:${port}`);
  });
}

/**
 * Request handler used by the Angular CLI (for dev-server and during build) or Firebase Cloud Functions.
 */
export const reqHandler = createNodeRequestHandler(app);
