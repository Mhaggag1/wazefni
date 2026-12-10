/**
 * بيتأكد إن api/.env موجود قبل أي أمر محتاج DATABASE_URL.
 * - لو .env موجود: مبيعملش حاجة (آمن للتشغيل المتكرر).
 * - لو مش موجود: بينسخه من .env.example وبيولّد ADMIN_TOKEN عشوائي
 *   بدل القيمة التجريبية، عشان محدش ينشر بالتوكن الافتراضي بالغلط.
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const apiDir = dirname(dirname(fileURLToPath(import.meta.url)));
const envPath = join(apiDir, '.env');
const examplePath = join(apiDir, '.env.example');

if (existsSync(envPath)) {
  process.exit(0);
}

if (!existsSync(examplePath)) {
  console.warn('[env] .env.example مش موجود — تخطيت إنشاء .env');
  process.exit(0);
}

copyFileSync(examplePath, envPath);

const generatedToken = randomBytes(24).toString('hex');
const contents = readFileSync(envPath, 'utf8').replace(
  /^ADMIN_TOKEN=.*$/m,
  `ADMIN_TOKEN="${generatedToken}"`,
);
writeFileSync(envPath, contents);

console.log('[env] اتعمل api/.env من .env.example (وADMIN_TOKEN اتولّد عشوائي)');
console.log('[env] ضيف مفاتيح المصادر فيه لما يبقى معاك — الملف متجاهل في git.');
