import cors from 'cors';
import express, { type NextFunction, type Request, type Response } from 'express';
import { env } from './env';
import { adminRouter } from './routes/admin';
import { alertsRouter } from './routes/alerts';
import { articlesRouter } from './routes/articles';
import { combosRouter } from './routes/combos';
import { engageRouter } from './routes/engage';
import { jobsRouter } from './routes/jobs';
import { metaRouter } from './routes/meta';
import { ogRouter } from './routes/og';
import { seoRouter } from './routes/seo';

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          callback(null, true);
          return;
        }
        callback(new Error(`Origin not allowed: ${origin}`));
      },
      methods: ['GET', 'POST'],
    }),
  );

  app.use(express.json({ limit: '1mb' }));
  // فورم التنبيهات بيتبعت من غير جافاسكريبت كمان، فبنقرا application/x-www-form-urlencoded
  app.use(express.urlencoded({ extended: false, limit: '64kb' }));

  // لوج بسيط للطلبات — يفيد جدًا في معرفة الواجهة بتطلب إيه
  app.use((req, res, next) => {
    const startedAt = Date.now();
    res.on('finish', () => {
      if (!req.path.startsWith('/api')) return;
      console.log(`${req.method} ${req.originalUrl} → ${res.statusCode} (${Date.now() - startedAt}ms)`);
    });
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, version: '0.1.0', uptime: Math.round(process.uptime()) });
  });

  app.use('/api/jobs', jobsRouter);
  app.use('/api/combos', combosRouter);
  app.use('/api/og', ogRouter);
  app.use('/api/articles', articlesRouter);
  app.use('/api', metaRouter);
  app.use('/api', engageRouter);
  app.use('/api', alertsRouter);
  app.use('/api/admin', adminRouter);

  // robots.txt + sitemap.xml على الجذر
  app.use('/', seoRouter);

  app.use((req, res) => {
    res.status(404).json({ error: 'not_found', path: req.originalUrl });
  });

  app.use((error: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('[api:error]', error.message);
    res.status(500).json({ error: 'internal_error' });
  });

  return app;
}
