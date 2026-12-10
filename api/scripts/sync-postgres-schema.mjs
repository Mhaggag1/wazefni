/**
 * بيعمل نسخة Postgres من الـ schema للاستخدام في الإنتاج بس.
 *
 * ليه؟ Prisma مبيسمحش بتغيير provider من الـ env، والتطوير المحلي شغال على
 * SQLite. عشان كده المصدر الوحيد هو prisma/schema.prisma، والملف
 * prisma/schema.postgres.prisma بيتولّد منه وقت البيلد على السيرفر
 * (provider = postgresql) — فمفيش نسختين بيتفرقوا مع الوقت.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const prismaDir = join(here, '..', 'prisma');
const source = join(prismaDir, 'schema.prisma');
const target = join(prismaDir, 'schema.postgres.prisma');

const sqlite = readFileSync(source, 'utf8');
if (!/provider\s*=\s*"sqlite"/.test(sqlite)) {
  console.error('[sync-postgres-schema] مش لاقي provider = "sqlite" في schema.prisma');
  process.exit(1);
}

const postgres = sqlite
  .replace(/provider\s*=\s*"sqlite"/, 'provider = "postgresql"')
  .replace(
    '// Schema مصمم ليكون متوافق مع Postgres مستقبلًا.',
    '// ملف مولّد أوتوماتيك من schema.prisma — متعدّلوش بإيدك.',
  );

writeFileSync(target, postgres, 'utf8');
console.log(`[sync-postgres-schema] كتبت ${target}`);
