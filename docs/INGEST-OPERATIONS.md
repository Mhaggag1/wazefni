# تشغيل السحب — الحالة، الإعداد لمرة واحدة، والتشخيص

## إزاي السحب المفروض يشتغل

```
Netlify Scheduled Function (كل ١٥ دقيقة)
  netlify/functions/ingest-scheduled.mjs
        │  POST /api/admin/ingest  {"mode":"batch"}  + x-admin-token
        ▼
الـ API (نفس السايت، عن طريق netlify/server/index.mjs → api/dist/app.js)
        │  runIngestionBatch(): قفل في الداتابيز + دفعة ٤٠٠ وظيفة / ٢٠ ثانية
        ▼
Neon Postgres  →  /api/jobs بيقرأ من نفس الداتابيز، فالوظايف الجديدة بتظهر فورًا
```

شبكة الأمان: `.github/workflows/ingest.yml` بينادي نفس المسار كل ٦ ساعات.

## الإعداد لمرة واحدة (٣ خطوات، كلها من برّه الكود)

### ١. جداول حالة السحب في داتابيز الإنتاج

الكود على `main` بيستخدم جداول مش موجودة في Neon حاليًا. من غيرها
`POST /api/admin/ingest` بالوضع `batch` بيرجع `P2021` (الجدول مش موجود)،
والسحب ما بيبدأش أصلًا.

**متعملش `npm run db:pg:push` على الإنتاج دلوقتي.** الفرق الكامل بين السكيما
والداتابيز فيه كمان تغيير على `JobAlert` (بيشيل عمود `confirmed` ويضيف أعمدة
`NOT NULL` من غير default) — ده جزء من ميزة تنبيهات الإيميل، ومش محتاجه السحب،
ومحتاج قرار منفصل. `db push` هيرفض التغيير ده من غير `--accept-data-loss`،
فالأمر هيفشل من غير ما يعمل حاجة — بس الأفضل نبعد عنه.

المطلوب للسحب ٣ جداول بس، والملف `docs/sql/ingest-tables.sql` فيه الـ DDL
(٣ `CREATE TABLE` + ١ `CREATE INDEX`، مفيش `DROP` ولا `ALTER` على أي جدول موجود):

```bash
psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f docs/sql/ingest-tables.sql
```

الملف مولّد بـ `prisma migrate diff --from-url <Neon> --to-schema-datamodel
prisma/schema.postgres.prisma --script` وبعدين اتشال منه كل حاجة بتلمس جداول
موجودة، فالـ DDL هو نفسه اللي Prisma كان هيكتبه.

`AlertDelivery` وجداول تنبيهات الإيميل تتحل بعدين في تغيير منفصل.

### ٢. نشر السايت من `main`

النشر الحالي على Netlify من ١١ ديسمبر ٠٩:٢٣ UTC، والسايت مش مربوط بالريبو،
فالنشر بيحصل برفع يدوي. لازم نشر جديد من `main` بعد ما الـ PR ده يتدمج،
عشان الفنكشن المجدولة (والمسارات الجديدة) تتنشر.

قبل النشر، اتأكد إن متغيّرات البيئة دي متظبّطة في Netlify
(Site settings → Environment variables):

| المتغيّر | لازم يكون |
| --- | --- |
| `DATABASE_URL` | Neon (موجود) |
| `ADMIN_TOKEN` | موجود (الفنكشن بتبعت بيه) |
| `JOOBLE_EG_KEY` … `JOOBLE_BH_KEY` | موجودة (مصر/السعودية/الإمارات/الكويت/قطر/البحرين) |
| `INGEST_API_URL` | مش لازم — الفنكشن بتستخدم `URL` بتاع السايت |

### ٣. أسرار GitHub (لشبكة الأمان بس)

Settings → Secrets and variables → Actions:

- `INGEST_URL` = `https://wazefni.netlify.app`
- `ADMIN_TOKEN` = نفس قيمة السايت

من غيرهم الـ workflow بيفشل فورًا في أول خطوة (وده اللي كان بيحصل من ١١ ديسمبر).

## التأكد إن السحب شغال

```bash
# المفروض يرجّع 200 وملخص دفعة (processed, created, cursor)
curl -sS -X POST https://wazefni.netlify.app/api/admin/ingest \
  -H "x-admin-token: $ADMIN_TOKEN" -H 'content-type: application/json' \
  -d '{"mode":"batch"}' | jq '.data | {processed, created: ([.results[].created] | add), cursor, cycleCompleted}'
```

```sql
-- آخر مرة كل مصدر اتشغّل فيها ونتيجته
select key, "lastRunAt", "lastStatus", left(coalesce("lastError",''),120) from "Source" order by "lastRunAt" desc nulls last;

-- سجل التشغيلات
select "startedAt", "durationMs", ok, created, errors, left(coalesce(error,''),120) from "IngestRun" order by "startedAt" desc limit 10;
```

أو من غير توكن: `GET /api/jobs` لازم يكون فيه `postedAt` أحدث من ٢٤ ساعة.

## لو السحب وقف تاني — التشخيص بالترتيب

1. **الفنكشن موجودة في النشر؟** Netlify → Deploys → آخر نشر → Functions:
   لازم تلاقي `ingest-scheduled` ومعاها `schedule`. لو مش موجودة، النشر قديم.
2. **الـ workflow بيفشل ليه؟** GitHub → Actions → ingest → آخر تشغيل.
   `لازم تسجّل INGEST_URL و ADMIN_TOKEN` = الأسرار ناقصة.
   401 = التوكن مش مطابق. 404 = الـ API مش منشور على الدومين ده.
3. **الداتابيز فيها الوظايف؟** لو `/api/jobs` قديم بس `IngestRun` فيها تشغيلات
   جديدة، المشكلة في الواجهة/الكاش مش في السحب.
4. **مفتاح Jooble؟** لو `Source.lastStatus = 'error'` لـ jooble، اقرأ
   `lastError`. مفتاح Jooble مربوط بالدومين اللي اتصدر منه، ومحتاج يتجدد من
   jooble.org لو رجّع 401/403.

## ملاحظات تشغيلية

- الدفعة الواحدة بتاخد أقصى ٤٠٠ وظيفة (`INGEST_BATCH_JOBS`) في حدود ٢٠ ثانية
  (`INGEST_BATCH_MS`). الدورة الكاملة = كل اللي المصادر بترجعه ÷ ٤٠٠.
- `JOB_TTL_DAYS` (١٤ يوم) بيخفي الإعلان اللي `lastSeenAt` بتاعه أقدم من كده،
  و`pruneStaleJobs` بيمسح بعد ٤٥ يوم. يعني السحب لازم يلف دورة كاملة أسرع من
  ١٤ يوم وإلا الوظايف بتختفي قبل ما السحب يرجع يشوفها — وده سبب إن الجدول
  كل ١٥ دقيقة مش مرة في اليوم.

## مصدر SmartRecruiters (١٥ ديسمبر ٢٠٢٦)

إعلانات الشركات نفسها على الـ Posting API العام بتاعهم: مفيش مفتاح، مفيش scraping،
والرابط بيروح على صفحة الإعلان الحقيقية. الـ API بيشتغل شركة شركة (مفيش بحث عام
بيفلتر بالموقع)، فالقائمة إعداد مش كود:

| المتغيّر | المعنى |
| --- | --- |
| `SMART_RECRUITERS_COMPANIES` | `"token:الاسم,token2:الاسم2"` — فاضي = القائمة الافتراضية في الكود |
| `SMART_RECRUITERS_COUNTRIES` | أكواد الدول، الافتراضي `eg,sa,ae,kw,qa` |
| `SMART_RECRUITERS_MAX_AGE_DAYS` | أقدم إعلان بيتفحص بالتفاصيل (٤٥ يوم) |
| `SMART_RECRUITERS_MAX_DETAILS` | سقف طلبات التفاصيل في التشغيل (٢٥٠، الأحدث الأول) |

سحب مصدر واحد بس: `npm run ingest -- --source=smartrecruiters`.
الإعلان بيتقبل بس لو `active: true` في نداء التفاصيل.
