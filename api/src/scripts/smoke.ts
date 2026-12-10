/**
 * Smoke test سريع للـ API — بيتأكد إن كل الـ endpoints الأساسية بترجّع بيانات.
 * الاستخدام: الخادم لازم يكون شغال، وبعدها `npm run smoke` (أو `npm run smoke -- http://localhost:4000`).
 */
const base = (process.argv[2] ?? process.env.API_URL ?? 'http://localhost:4000').replace(/\/$/, '');

interface Check {
  name: string;
  path: string;
  expect: (body: unknown, response: Response) => string | null;
}

function pick(body: unknown): Record<string, unknown> {
  return (body ?? {}) as Record<string, unknown>;
}

const checks: Check[] = [
  {
    name: 'health',
    path: '/api/health',
    expect: (body) => (pick(body).ok === true ? null : 'expected ok=true'),
  },
  {
    name: 'jobs list',
    path: '/api/jobs?limit=3',
    expect: (body) => {
      // قاعدة فاضية حالة مشروعة — المهم إن الشكل صح مش إن فيه وظائف
      const data = pick(body).data;
      return Array.isArray(data) ? null : 'expected data[]';
    },
  },
  {
    name: 'jobs filters',
    path: '/api/jobs?remote=true&sort=latest&limit=1',
    expect: (body) => (Array.isArray(pick(body).data) ? null : 'expected data[]'),
  },
  {
    name: 'job detail',
    path: '/api/jobs/{first-slug}',
    expect: (body) => {
      const data = pick(pick(body).data);
      return typeof data.title === 'string' && Array.isArray(data.skills) ? null : 'expected job detail';
    },
  },
  {
    name: 'categories',
    path: '/api/categories',
    expect: (body) => (Array.isArray(pick(body).data) ? null : 'expected data[]'),
  },
  {
    name: 'cities',
    path: '/api/cities',
    expect: (body) => (Array.isArray(pick(body).data) ? null : 'expected data[]'),
  },
  {
    name: 'skills',
    path: '/api/skills',
    expect: (body) => (Array.isArray(pick(body).data) ? null : 'expected data[]'),
  },
  {
    name: 'stats',
    path: '/api/stats',
    expect: (body) => {
      const data = pick(pick(body).data);
      return typeof data.jobs === 'number' ? null : 'expected stats.jobs';
    },
  },
  {
    name: 'articles',
    path: '/api/articles',
    expect: (body) => (Array.isArray(pick(body).data) ? null : 'expected data[]'),
  },
  {
    name: 'sitemap',
    path: '/sitemap.xml',
    expect: (_body, response) =>
      response.headers.get('content-type')?.includes('xml') ? null : 'expected xml content-type',
  },
  {
    name: 'robots',
    path: '/robots.txt',
    expect: (_body, response) =>
      response.headers.get('content-type')?.includes('text/plain') ? null : 'expected text/plain',
  },
];

async function firstJobSlug(): Promise<string | null> {
  const response = await fetch(`${base}/api/jobs?limit=1`);
  if (!response.ok) return null;
  const body = (await response.json()) as { data?: Array<{ slug?: string }> };
  return body.data?.[0]?.slug ?? null;
}

async function main(): Promise<void> {
  console.log(`[smoke] target: ${base}\n`);

  const slug = await firstJobSlug();
  const active = slug ? checks : checks.filter((check) => !check.path.includes('{first-slug}'));
  if (!slug) {
    console.log('[smoke] ملاحظة: مفيش وظائف في القاعدة — اتخطينا اختبار تفاصيل الوظيفة.\n');
  }

  let failures = 0;

  for (const check of active) {
    const path = check.path.replace('{first-slug}', encodeURIComponent(slug ?? ''));
    try {
      const response = await fetch(`${base}${path}`);
      const contentType = response.headers.get('content-type') ?? '';
      const body = contentType.includes('json') ? await response.json() : await response.text();
      const problem = !response.ok ? `HTTP ${response.status}` : check.expect(body, response);

      if (problem) {
        failures += 1;
        console.log(`✗ ${check.name.padEnd(14)} ${path} — ${problem}`);
      } else {
        console.log(`✓ ${check.name.padEnd(14)} ${path}`);
      }
    } catch (error) {
      failures += 1;
      console.log(`✗ ${check.name.padEnd(14)} ${path} — ${(error as Error).message}`);
    }
  }

  console.log('');
  if (failures > 0) {
    console.error(`[smoke] ${failures} من ${active.length} فشلوا.`);
    process.exitCode = 1;
  } else {
    console.log(`[smoke] كل الـ ${active.length} endpoints شغالين ✓`);
  }
}

void main();
