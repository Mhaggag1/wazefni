/**
 * نقطة دخول Netlify Server: بتشغّل تطبيق الـ API (Express) كسيرفر Node.
 *
 * Netlify بتلاقي الملف ده لوحدها (netlify/server/index.mjs) وبتشغّله، وبتوجّه
 * عليه اللي جاي على /api و /sitemap.xml و /robots.txt. فمفيش دالة مكتوبة بإيد
 * ولا سيرفر منفصل، والـ API بيعيش جنب الموقع في نفس الموقع.
 *
 * بيحتاج api/dist مبنية قبل النشر (netlify.toml بيعملها في البيلد).
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { createApp } = require('../../api/dist/app.js');

const app = createApp();
const port = Number(process.env.PORT ?? 3000);

const server = app.listen(port, () => {
  console.log(`[api] listening on ${port}`);
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => server.close(() => process.exit(0)));
}
