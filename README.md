# وظّفني — Wazefni

منصة تجميع إعلانات وظائف (Job Aggregator) مع أتمتة كاملة:
**سحب من مصادر متعددة → تطبيع → كشف تكرار → ترتيب → نشر → مونيتايزيشن.**

- **الواجهة:** Angular 22 + SSR (مهم للـ SEO)
- **الخادم:** Node.js + Express 5 + TypeScript
- **قاعدة البيانات:** Prisma + SQLite (تطوير) / Postgres (إنتاج)
- **الأتمتة:** سحب مجدول على Netlify + node-cron (للتشغيل على سيرفر دائم) + طبقة مصادر قابلة للتوسع (Adzuna / Jooble / JSearch / ATS / RemoteOK)

---

## التشغيل في ٣ خطوات

```bash
# 1) تثبيت كل حاجة + تجهيز قاعدة البيانات + بيانات تجريبية
npm run setup

# 2) الخادم (Terminal 1)
npm run dev:api

# 3) الواجهة (Terminal 2)
npm run dev:web
```

- الواجهة: http://localhost:4200
- الـ API: http://localhost:4000/api/health

`npm run setup` بيعمل `api/.env` أوتوماتيك من `api/.env.example` لو مش موجود، وبيولّد `ADMIN_TOKEN` عشوائي — مفاتيح المصادر بتتضاف فيه بعدين.

> البيانات التجريبية بتشتغل من غير أي مفاتيح API — تقدر تبني وتصمّم على طول.

---

## تنبيهات الوظائف بالإيميل

التنبيه بيتمشي كده: تسجيل → رسالة تأكيد → تأكيد → ملخص يومي بالوظائف الجديدة.

- التسجيل مش تنبيه فعّال قبل ما صاحبه يأكّد من الإيميل (double opt-in)، والتوكن اللي في الرابط هو الإثبات.
- الفورم موجود في صفحات البحث وصفحة الوظيفة، وبياخد الفلتر اللي الزائر واقف عليه كسياق للتنبيه.
- الفورم حقيقي (`action` + `method`)، فبيشتغل حتى من غير جافاسكريبت: الـ API بيرد بصفحة HTML.
- كل رسالة فيها رابط إلغاء اشتراك شغّال، وملخصات بتتبعت بـ `List-Unsubscribe` وone-click unsubscribe.
- **مفيش إرسال من غير مزوّد متظبّط.** لو `MAIL_PROVIDER=none` الـ API بيرجّع 503 وبيقول "مش مفعّلة"، ومش بيحتفظ بالإيميل.

### تشغيل الإرسال

1. اعمل حساب عند مزوّد إرسال **باسم الموقع** (مش حساب شخصي): Resend أو Brevo.
2. أكّد الدومين عند المزوّد (سجلات SPF/DKIM/DMARC) — من غير دومين متأكد الرسايل بتتحط في السبام.
3. في env الـ API:
   ```
   MAIL_PROVIDER="resend"           # أو brevo
   MAIL_API_KEY="..."
   MAIL_FROM="وظّفني <alerts@your-domain.com>"
   API_PUBLIC_URL="https://your-domain.com"   # أصل روابط التأكيد وإلغاء الاشتراك
   ```
4. حوّل `alertsEnabled` في `web/src/environments/environment.production.ts` لـ `true` — كده الفورم بيظهر في HTML المترندر كمان (للي من غير جافاسكريبت).

أوامر مساعدة:

| الأمر | الوظيفة |
|---|---|
| `npm --prefix api run alerts:send` | يبعت الملخص اليومي دلوقتي |
| `npm --prefix api run alerts:send -- --dry-run` | يعرض مين هيتابعله إيه من غير إرسال |
| `POST /api/admin/alerts/send` | نفس الحاجة من الـ API (بالتوكن) |

الملخص اليومي بيشتغل من الـ scheduler جوّه الـ API (`ALERT_DIGEST_CRON`، افتراضيًا ٧ الصبح بتوقيت القاهرة). ولو الـ API بينام على خطة مجانية زي Render، الـ cron الداخلي مش هيضرب في معاده — ساعتها اعمل workflow يومي زي `ingest.yml` بينده `POST /api/admin/alerts/send` بالتوكن (ملحوظة: إضافة ملف workflow محتاجة توكن معاه scope الـ `workflow`).

## لوحة التحكم

`/admin` — صفحة قراءة بس: إجمالي الوظائف، الوظائف حسب المصدر، الجديد النهاردة، المنتهي، الشركات، وآخر تشغيل سحب بمدته ونتيجته لكل مصدر.

- البيانات بتيجي من `GET /api/admin/stats` بالهيدر `x-admin-token`، والصفحة نفسها مش فيها ولا بتخزّن التوكن (بيتبعت من الذاكرة بس، ومفيش URL ولا localStorage).
- الصفحة مش بتترندر وقت البيلد (مفيش HTML ثابت ليها)، ومستثناة من الفهرسة (`noindex` + `Disallow: /admin`).
- المحمي فعليًا هو الـ API: من غير توكن صحيح مفيش بيانات بترجع.

## الأوامر

| الأمر | الوظيفة |
|---|---|
| `npm run setup` | تثبيت + `db push` + seed + سحب بيانات تجريبية |
| `npm run dev:api` | تشغيل الـ API مع hot reload |
| `npm run dev:web` | تشغيل Angular |
| `npm run ingest` | سحب يدوي من كل المصادر المتاحة |
| `npm run ingest -- --source=jooble` | سحب من مصدر واحد |
| `npm run ingest -- --batch` | دفعة محدودة (نفس اللي بيشتغل مجدول): سقف وقت وسقف عدد، وبتحفظ مكانها |
| `npm run jsearch:plan` | يعرض استعلامات JSearch اللي هتتبعت (dry run، من غير طلبات) |
| `npm run smoke` | فحص سريع لكل endpoints الـ API (الخادم لازم يكون شغال) |
| `npm --prefix api run db:studio` | Prisma Studio (تصفح الداتا) |
| `npm run build` | build للـ API والواجهة |

---

## البنية

```
wazefni/
├── api/
│   ├── prisma/
│   │   ├── schema.prisma      # البيانات: Job, Company, Category, Skill, Article, Source
│   │   ├── articles.ts        # ١٠ مقالات أصلية (محتوى الموقع + AdSense)
│   │   └── seed.ts            # تصنيفات + مهارات + مقالات + وظائف تجريبية
│   └── src/
│       ├── index.ts           # تشغيل السيرفر + Scheduler
│       ├── app.ts             # Express + CORS + routes
│       ├── scheduler.ts       # cron كل ٣ ساعات
│       ├── routes/
│       │   ├── jobs.ts        # بحث/فلترة/ترتيب + تفاصيل + مشابه
│       │   ├── meta.ts        # categories, cities, skills, stats
│       │   ├── articles.ts    # المحتوى الأصلي (AdSense)
│       │   ├── admin.ts       # تشغيل السحب يدويًا (محمي بتوكن)
│       │   └── seo.ts         # sitemap.xml + robots.txt
│       └── services/ingestion/
│           ├── index.ts       # تشغيل المصادر + الحفظ + منع التكرار + التنظيف
│           ├── normalize.ts   # تطبيع أي شكل بيانات لشكل موحّد
│           ├── score.ts       # معادلة الترتيب
│           ├── taxonomy.ts    # التصنيفات + استخراج المهارات + seniority
│           └── sources/       # demo, adzuna, jooble, jsearch
└── web/                       # Angular SSR
```

---

## الواجهة

| المسار | الصفحة |
|---|---|
| `/` | الرئيسية: بحث + تصنيفات + أحدث الوظائف |
| `/jobs` | كل الوظائف + فلاتر (مجال، مدينة، نوع دوام، مرتب، تاريخ، عن بُعد) + ترتيب + Pagination |
| `/category/:slug` | وظائف مجال معيّن |
| `/jobs/:slug` | تفاصيل الوظيفة + مهارات + وظائف مشابهة + JobPosting JSON-LD |
| `/articles` \| `/articles/:slug` | محتوى أصلي (Markdown → HTML) |
| `/about` `/privacy` `/terms` `/contact` | صفحات ثابتة مطلوبة لـ AdSense |

- العمارة: Signals + `OnPush`، وكل صفحة بتستخدم **resolver** عشان الـ SSR يرجّع HTML فيه البيانات (مهم للفهرسة).
- SEO: عنوان + description + canonical + Open Graph + JSON-LD لكل صفحة.
- الصفحات غير الموجودة بترجّع **HTTP 404** فعليًا من الـ SSR (مش 200).
- الإعلانات: مكوّن `<app-ad-slot>` في الوظائف/تفاصيل الوظيفة/المقالات + بانر موافقة كوكيز. **مفيش أي سكربت AdSense بيتحمّل** غير بعد الموافقة وتحديد الـ IDs في `environment.ts`. التفاصيل في [`docs/MONETIZATION.md`](docs/MONETIZATION.md).

---

## الـ API

| Method | Endpoint | الوصف |
|---|---|---|
| GET | `/api/health` | حالة الخادم |
| GET | `/api/jobs` | قائمة وظائف: `q, city, category, type, skill, remote, salaryMin, postedWithin, sort, page, limit` |
| GET | `/api/jobs/:slug` | تفاصيل + مهارات + وظائف مشابهة |
| GET | `/api/categories` | التصنيفات + عدد الوظائف |
| GET | `/api/cities` | أكتر المدن |
| GET | `/api/skills` | أكتر المهارات طلبًا |
| GET | `/api/stats` | أرقام الصفحة الرئيسية |
| GET | `/api/articles` \| `/api/articles/:slug` | المحتوى الأصلي |
| GET | `/api/admin/sources` | حالة المصادر (محتاج `x-admin-token`) |
| POST | `/api/admin/ingest` | تشغيل السحب (محتاج `x-admin-token`) |
| GET | `/sitemap.xml` | Sitemap ديناميكي |
| GET | `/robots.txt` | Robots |

### ترتيب النتائج

- `sort=relevant` (الافتراضي): `score` تنازلي — المعادلة في `score.ts`:
  `freshness×0.4 + مرتب_معلن×0.25 + اكتمال_البيانات×0.2 + ثقة_المصدر×0.15`
- `sort=latest`: الأحدث أولًا
- `sort=salary`: الأعلى مرتبًا أولًا

### كشف التكرار

```ts
fingerprint = sha1(normalizeText(title) + "|" + normalizeText(company) + "|" + normalizeText(city))
```

`normalizeText` بيوحّد الحروف العربية (أ/إ/آ → ا، ى → ي، ة → ه) ويشيل التشكيل — فنفس الوظيفة المكتوبة بأشكال مختلفة بتتطابق. لو نفس الوظيفة جت من مصدر تاني، بنحدّث `duplicateOf` بدل ما نعمل صف جديد.

### المصادر والمفاتيح

| المصدر | متغير البيئة | التغطية |
|---|---|---|
| Demo | — | ١٥ وظيفة تجريبية (شغال دايمًا) |
| Jooble | `JOOBLE_API_KEY` + مفاتيح إقليمية | مصر والخليج |
| JSearch | `RAPIDAPI_KEY` | مصر والخليج (بيانات مرتبات) — مصفوفة أدوار × دول |
| Adzuna | `ADZUNA_APP_ID` / `ADZUNA_APP_KEY` | عالمي (مش مصر) |

**مهم بخصوص Jooble:** المفتاح مربوط بالدومين اللي طلبته منه. مفتاح `jooble.org` العالمي بيجيب نتائج محدودة جدًا للخليج، ولمصر/الخليج لازم مفاتيح من المواقع الإقليمية:

- مصر: `https://eg.jooble.org/api/about`
- السعودية: `https://sa.jooble.org/api/about`
- الإمارات: `https://ae.jooble.org/api/about`
- الكويت / قطر / البحرين: `kw` / `qa` / `bh` على نفس النمط

وحطها في `.env`: `JOOBLE_EG_KEY` و`JOOBLE_SA_KEY` و`JOOBLE_AE_KEY` ... إلخ. الكود بيلف على كل مفتاح متاح على دومينه الصح، وبيتجاهل أي مفتاح فاضي.

---

### مصفوفة JSearch (دور × دولة)

JSearch بياخد استعلام واحد في الطلب، فبدل ما تسحب مصر بس، المصفوفة بتلف على **أدوار × دول**:

```
api/config/jsearch.json
├─ roles:     software developer | accountant | sales representative
└─ countries: eg | sa | ae | kw | qa
```

- تعديل المصفوفة من غير كود: عدّل الملف (أو استخدم `JSEARCH_ROLES` / `JSEARCH_COUNTRIES` في `.env`).
- كل تشغيل بياخد **شريحة** بحد أقصى `JSEARCH_MAX_REQUESTS_PER_RUN` طلب، وبيلف على المصفوفة
  (rotation) فالاستعلامات كلها بتتغطى مع الوقت، وكل شريحة فيها الخمس دول.
- الكوتة محسوبة: `JSEARCH_DAILY_BUDGET` و`JSEARCH_MONTHLY_BUDGET` بعدد الطلبات، وبتتسجّل في
  `api/.cache/jsearch-usage.json` فإعادة تشغيل السيرفر مش بتضيّع الحساب. لو الكوتة خلصت،
  السحب بيتخطى بهدوء وبيتسجل السبب.
- فاصل `JSEARCH_MIN_INTERVAL_MS` بين كل طلب والتاني (افتراضيًا ١٢٠٠ms).
- لو رجع **429** (تعدّينا الحد) أو **403** (مفتاح/باقة)، السحب بيوقف فورًا وبيسجّل الخطأ في
  `Source.lastError` بدل ما يفضل يضرب السيرفر.

قبل ما تشغّل بالمفتاح، شوف اللي هيتبعت بالظبط:

```bash
npm run jsearch:plan            # شريحة التشغيل الجاي
npm run jsearch:plan -- --all   # المصفوفة كاملة
```

`npm run jsearch:plan` مش بيستهلك أي طلب من الكوتة.

---

## صفحات SEO

الموقع بيطلع HTML ثابت وقت البيلد، وقايمة الصفحات بتيجي من `/sitemap.xml` بتاع الـ API.

### تخصص × مدينة

`/وظائف/محاسبة-ومالية/المنصورة` — الصفحة دي بتستهدف استعلام التوظيف الحقيقي
(«وظائف محاسبين في المنصورة»): الـ URL عربي، والاستعلام نفسه هو الـ H1، وعدد
الوظائف الحقيقي في العنوان وفي الصفحة.

- الفهرس بيتحسب من الداتا (`GET /api/combos`)، والتركيبات اللي مالهاش وظايف
  مالهاش صفحة خالص — مش صفحات فاضية.
- التركيبة اللي فيها وظيفة واحدة بتشتغل بس بتطلع `noindex` لحد ما توصل وظيفتين،
  عشان مبنبعتش لجوجل صفحات رقيقة.
- المدينة بتتطابق مع أسماء المدن في الداتا (مش مع slug)، فسطر واحد في الكود
  بيغطي كل تصنيف جديد.

### صور المشاركة

`GET /api/og/job/:slug.png` بيرسم كارت ١٢٠٠×٦٣٠ فيه المسمى والشركة والمكان
ونوع الدوام والمرتب. الرسم وقت الطلب مش وقت البيلد: البيلد بيعمل HTML ثابت
لآلاف الصفحات، وتوليد صورة لكل واحدة فيهم بيطوّل البيلد، وأي وظيفة جديدة تنزل
بعد آخر نشر بتفضل من غير كارت. الرسم ~٢٠ms وبيتكاش في الذاكرة، والخطوط في
`api/assets/fonts` (Noto Sans + Noto Sans Arabic، رخصة OFL).

---

## إضافة مصدر جديد (أقل من ٣٠ سطر)

1. اعمل ملف في `api/src/services/ingestion/sources/`.
2. صدّر object من نوع `JobSource`:

```ts
export const mySource: JobSource = {
  key: 'mysource',
  name: 'My Source',
  type: 'api',                       // api | feed | scrape | demo
  isConfigured: () => Boolean(process.env.MY_KEY),
  async fetchJobs() {
    return [{ externalId, title, company, description, url, city, salaryMin, salaryMax }];
  },
};
```

3. ضيفه في `ALL_SOURCES` داخل `services/ingestion/index.ts`.

كفاية — التطبيع والتكرار والترتيب والحفظ بيتعملوا أوتوماتيك.

> **مهم:** استخدم APIs/Feeds رسمية الأول. السكرابينج آخر حل، ومحتاج مراجعة `robots.txt` وشروط استخدام الموقع.

---

## من SQLite لـ Postgres (وقت الإنتاج)

1. في `prisma/schema.prisma` غيّر `provider = "sqlite"` → `provider = "postgresql"`.
2. غيّر `DATABASE_URL` في `.env` لرابط Postgres.
3. `npm --prefix api run db:push` (أو `db:migrate deploy`).
4. `npm --prefix api run seed`.

الـ schema مكتوب عشان النقل يبقى سلس (مفيش enums ولا arrays ولا feature خاصة بـ SQLite).

---

## الـ Scheduler

- بيعمل تشغيل أول بعد ١.٥ ثانية من الإقلاع.
- بعد كده حسب `INGESTION_CRON` (افتراضيًا كل ٣ ساعات).
- بيتأكد إن مفيش تشغيلين متزامنين.
- أي مصدر بيفشل، بيسجّل الخطأ في `Source.lastError` ويكمّل الباقي.
- بيمسح الوظائف اللي مش ظهرت من ٤٥ يوم (ما عدا demo).

عشان توقفه محليًا: `CRON_ENABLED=false`.

### السحب المجدول في الإنتاج (Netlify)

الـ cron اللي جوه عملية Node مش بيشتغل لو الـ API على فنكشن سيرفرلس، فالسحب في
الإنتاج بيشتغل من فنكشن مجدولة على Netlify: `netlify/functions/ingest-scheduled.mjs`.

- **الجدول:** كل يوم ٠١:٠٠ UTC = ٠٣:٠٠ بتوقيت القاهرة (مكتوب جوه الفنكشن).
- **اللي بتعمله:** طلب واحد لـ `POST /api/admin/ingest` بالوضع `batch`. السحب نفسه
  بيحصل في الـ API، والفنكشن بتراقب النتيجة وبتسجّلها في اللوجز.
- **دفعة محدودة:** كل تشغيل بياخد على قد `INGEST_BATCH_MS` (افتراضي ٢٠ ثانية) و
  `INGEST_BATCH_JOBS` (افتراضي ٤٠٠ وظيفة)، وبيسجّل مكانه في جدول `IngestState`،
  والتشغيل اللي بعده بيكمّل من نفس النقطة لحد ما الدورة تخلص.
  سقف الوقت لازم يفضل تحت ٣٠ ثانية (سقف فنكشن Netlify المجدولة).
- **آمن مع التشغيل اليدوي:** فيه قفل في جدول `IngestLease`؛ لو فيه سحب شغال،
  التشغيل التاني بيرجع 409 من غير ما يلمس حاجة.
- **متابعة الحالة:** `GET /api/admin/ingest/state` بالتوكن — بيقول وصلنا لفين،
  وفيه سحب شغال دلوقتي ولا لأ.

متغيرات البيئة المطلوبة في Netlify: `INGEST_API_URL` (رابط الـ API) و`ADMIN_TOKEN`.

> بعد أي تغيير في `prisma/schema.prisma` (زي جدولي `IngestState` و`IngestLease`)
> لازم `npm --prefix api run db:pg:push` على داتابيز الإنتاج قبل ما الكود الجديد يشتغل.

---

## صلاحية الإعلانات (`JOB_TTL_DAYS`)

الإعلان بيختفي لو عدّت عليه المدة دي من **آخر مرة شوفناه فيها في المصدر**
(`lastSeenAt`) — مش من تاريخ النشر، لأن إعلان بيتقفل في المصدر بيقف يظهر لنا.

- الافتراضي ١٤ يوم، وبيتغيّر من `JOB_TTL_DAYS`.
- بيختفي من `/api/jobs` وصفحات المدن والشركات والتصنيفات، وصفحة `/jobs/:slug`
  بترجع 404، وبيتشال من `/sitemap.xml`.
- `validThrough` في الـ `JobPosting` بيحسب بنفس الرقم ونفس القاعدة
  (`web/src/app/core/job-jsonld.ts`).
- الصفوف نفسها بتفضل في الداتابيز لحد التنضيف (٤٥ يوم من غير ظهور)، عشان لو
  الإعلان رجع تاني نلاقيه.

---

## النشر (Production)

```bash
# 1) build للاتنين
npm run build

# 2) الـ API
npm --prefix api start           # افتراضيًا PORT=4000

# 3) الواجهة (SSR) — افتراضيًا على 8080
#    (PowerShell)
$env:PORT=8080
$env:API_URL="https://api.example.com"   # أو نفس الدومين لو ورا reverse proxy
node web/dist/web/server/server.mjs
```

قبل النشر، راجع ٣ حاجات:

1. **`web/angular.json` → `security.allowedHosts`**: ضيف دومينك (مثلًا `wazefni.com` و`www.wazefni.com`)، وإلا كل الطلبات هتترفض بحماية Host header.
2. **`web/src/environments/environment.production.ts`**: عدّل `siteUrl` للدومين الحقيقي (`apiUrl` نسبي `/api` وبيتوجّه عن طريق reverse proxy).
3. **`.env` في الـ API**: `SITE_URL` و`CORS_ORIGINS` على الدومين الحقيقي.

السيرفر بيمرّر `/api/*` و`/robots.txt` و`/sitemap.xml` للـ API (شوف `web/src/server.ts`)، يعني الموقع والـ API بيشتغلوا على نفس الدومين من غير nginx. بس لازم `API_URL` يكون مضبوط. لو الـ API على دومين منفصل، ممكن تشيل الـ proxy وتخلّي `apiUrl` في `environment.production.ts` عنوان الـ API الكامل.

---

## قبل النشر — Checklist

- [ ] `.env` سرّي ومش متعمول commit
- [ ] `ADMIN_TOKEN` طويل وعشوائي (32+ حرف)
- [ ] `SITE_URL` و`CORS_ORIGINS` على الدومين الحقيقي
- [ ] دومينك مضاف في `web/angular.json` → `security.allowedHosts`
- [ ] `web/src/environments/environment.production.ts` معدّل (siteUrl + apiUrl)
- [ ] HTTPS
- [ ] Rate limiting على `/api/*` و`/api/admin/*`
- [ ] Postgres مُدار (Neon / Supabase / Railway) + باك أب
- [ ] مراقبة الأخطاء (Sentry) + uptime monitoring
- [ ] مزامنة الـ sitemap مع Google Search Console

---

## المستندات

- [`docs/ROADMAP.md`](docs/ROADMAP.md) — خطة ٨ أسابيع + مؤشرات النجاح
- [`docs/MONETIZATION.md`](docs/MONETIZATION.md) — AdSense، SEO، والقانوني
