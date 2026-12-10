import { decodeEntities, stripHtml } from '../../../lib/html';
import { atsBoards, type AtsBoard, type AtsProvider } from '../ats-boards';
import type { JobSource, RawJob } from '../types';

/**
 * مصادر الـ ATS: Greenhouse و Lever و Workable و Ashby.
 *
 * كل واحدة ليها public job board API بتاعة الشركة نفسها — مفيش scraping،
 * ومفيش أي مصدر بيرفض القراءة الآلية.
 */

const TIMEOUT_MS = 20_000;

async function getJson<T>(url: string): Promise<T> {
  const response = await fetch(url, {
    headers: { 'user-agent': 'wazefni-ingest/1.0 (+job aggregator; contact via site)' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status} — ${url}`);
  return (await response.json()) as T;
}

const EMPLOYMENT_MAP: Record<string, string> = {
  'full-time': 'full-time',
  fulltime: 'full-time',
  'full time': 'full-time',
  'part-time': 'part-time',
  parttime: 'part-time',
  'part time': 'part-time',
  contract: 'contract',
  contractor: 'contract',
  temporary: 'contract',
  internship: 'internship',
  intern: 'internship',
  freelance: 'freelance',
};

function mapEmployment(value?: string | null): string | null {
  if (!value) return null;
  const key = value.trim().toLowerCase();
  return EMPLOYMENT_MAP[key] ?? EMPLOYMENT_MAP[key.replace(/[\s_-]/g, '')] ?? null;
}

/** "Dubai, United Arab Emirates" → { city: 'Dubai', country: 'United Arab Emirates' } */
function splitLocation(value?: string | null): { city: string | null; country: string | null } {
  const parts = (value ?? '')
    .split(/[,;]/)
    .map((part) => part.trim())
    .filter(Boolean);
  if (!parts.length) return { city: null, country: null };
  if (parts.length === 1) return { city: null, country: parts[0] };
  return { city: parts[0], country: parts[parts.length - 1] };
}

const REMOTE_HINT = /(remote|anywhere|distributed|work from home|wfh)/i;

function looksRemote(...values: Array<string | null | undefined>): boolean {
  return values.some((value) => Boolean(value && REMOTE_HINT.test(value)));
}

function toText(html?: string | null): string {
  if (!html) return '';
  return stripHtml(decodeEntities(html)).replace(/\n{3,}/g, '\n\n').trim();
}

function toDate(value?: string | number | null): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/* ------------------------------- Greenhouse ------------------------------- */

interface GreenhouseJob {
  id: number;
  title: string;
  updated_at?: string;
  absolute_url: string;
  content?: string;
  location?: { name?: string };
}

async function fetchGreenhouse(board: AtsBoard): Promise<RawJob[]> {
  const data = await getJson<{ jobs?: GreenhouseJob[] }>(
    `https://boards-api.greenhouse.io/v1/boards/${board.token}/jobs?content=true`,
  );
  return (data.jobs ?? []).map((job) => {
    const place = splitLocation(job.location?.name);
    const description = toText(job.content);
    return {
      externalId: `greenhouse:${board.token}:${job.id}`,
      title: job.title,
      company: board.company,
      description,
      descriptionHtml: job.content ? decodeEntities(job.content) : null,
      url: job.absolute_url,
      city: place.city,
      country: place.country,
      isRemote: looksRemote(job.location?.name),
      employmentType: null,
      postedAt: toDate(job.updated_at),
    };
  });
}

/* --------------------------------- Lever --------------------------------- */

interface LeverJob {
  id: string;
  text: string;
  hostedUrl: string;
  createdAt?: number;
  description?: string;
  additional?: string;
  descriptionPlain?: string;
  additionalPlain?: string;
  lists?: Array<{ text?: string; content?: string }>;
  categories?: { location?: string; commitment?: string; allLocations?: string[] };
}

async function fetchLever(board: AtsBoard): Promise<RawJob[]> {
  const data = await getJson<LeverJob[]>(
    `https://api.lever.co/v0/postings/${board.token}?mode=json`,
  );
  return data.map((job) => {
    const place = splitLocation(job.categories?.location);
    const lists = (job.lists ?? [])
      .map((list) => [list.text, toText(list.content)].filter(Boolean).join('\n'))
      .filter(Boolean);
    const description = [job.descriptionPlain, ...lists, job.additionalPlain]
      .filter(Boolean)
      .join('\n\n')
      .trim();

    // Lever بيرجّع HTML في description و lists[].content — بنجمّعه للعرض
    const htmlParts = [
      job.description,
      ...(job.lists ?? []).map((list) =>
        [list.text ? `<h3>${list.text}</h3>` : '', list.content ?? ''].filter(Boolean).join(''),
      ),
      job.additional,
    ].filter(Boolean);

    return {
      externalId: `lever:${board.token}:${job.id}`,
      title: job.text,
      company: board.company,
      description,
      descriptionHtml: htmlParts.length ? htmlParts.join('\n') : null,
      url: job.hostedUrl,
      city: place.city,
      country: place.country,
      isRemote: looksRemote(job.categories?.location, ...(job.categories?.allLocations ?? [])),
      employmentType: mapEmployment(job.categories?.commitment),
      postedAt: job.createdAt ? new Date(job.createdAt) : null,
    };
  });
}

/* --------------------------------- Ashby --------------------------------- */

interface AshbyJob {
  id: string;
  title: string;
  location?: string;
  employmentType?: string;
  descriptionHtml?: string;
  descriptionPlain?: string;
  isRemote?: boolean | null;
  publishedAt?: string;
  jobUrl?: string;
  applyUrl?: string;
}

async function fetchAshby(board: AtsBoard): Promise<RawJob[]> {
  const data = await getJson<{ jobs?: AshbyJob[] }>(
    `https://api.ashbyhq.com/posting-api/job-board/${board.token}`,
  );
  return (data.jobs ?? []).map((job) => {
    const place = splitLocation(job.location);
    return {
      externalId: `ashby:${board.token}:${job.id}`,
      title: job.title,
      company: board.company,
      description: job.descriptionPlain?.trim() || toText(job.descriptionHtml),
      descriptionHtml: job.descriptionHtml ?? null,
      url: job.jobUrl || job.applyUrl || '',
      city: place.city,
      country: place.country,
      isRemote: job.isRemote ?? looksRemote(job.location),
      employmentType: mapEmployment(job.employmentType),
      postedAt: toDate(job.publishedAt),
    };
  });
}

/* -------------------------------- Workable -------------------------------- */

interface WorkableJob {
  title: string;
  shortcode: string;
  employment_type?: string;
  telecommuting?: boolean;
  url?: string;
  shortlink?: string;
  created_at?: string;
  country?: string;
  city?: string;
  description?: string;
}

async function fetchWorkable(board: AtsBoard): Promise<RawJob[]> {
  const data = await getJson<{ jobs?: WorkableJob[] }>(
    `https://apply.workable.com/api/v1/widget/accounts/${board.token}?details=true`,
  );
  return (data.jobs ?? [])
    .filter((job) => job.title && job.shortcode)
    .map((job) => ({
      externalId: `workable:${board.token}:${job.shortcode}`,
      title: job.title,
      company: board.company,
      description: toText(job.description),
      descriptionHtml: job.description ?? null,
      url: job.url || job.shortlink || `https://apply.workable.com/${board.token}/j/${job.shortcode}/`,
      city: job.city || null,
      country: job.country || null,
      isRemote: Boolean(job.telecommuting),
      employmentType: mapEmployment(job.employment_type),
      postedAt: toDate(job.created_at),
    }))
    .filter((job) => job.url);
}

/* ------------------------------ المصادر الأربعة ------------------------------ */

function buildSource(
  provider: AtsProvider,
  name: string,
  fetcher: (board: AtsBoard) => Promise<RawJob[]>,
): JobSource {
  return {
    key: provider,
    name,
    type: 'api',
    isConfigured: () => atsBoards(provider).length > 0,
    async fetchJobs() {
      const boards = atsBoards(provider);
      const jobs: RawJob[] = [];
      const seen = new Set<string>();

      for (const board of boards) {
        try {
          const boardJobs = await fetcher(board);
          console.log(`[ingest:${provider}] ${board.token}: ${boardJobs.length} jobs`);
          for (const job of boardJobs) {
            if (!job.url || seen.has(job.externalId)) continue;
            seen.add(job.externalId);
            jobs.push(job);
          }
        } catch (error) {
          // board واحد بيفشل ميقفش الباقي
          console.warn(`[ingest:${provider}] ${board.token} failed:`, (error as Error).message);
        }
      }

      return jobs;
    },
  };
}

export const greenhouseSource = buildSource('greenhouse', 'Greenhouse', fetchGreenhouse);
export const leverSource = buildSource('lever', 'Lever', fetchLever);
export const ashbySource = buildSource('ashby', 'Ashby', fetchAshby);
export const workableSource = buildSource('workable', 'Workable', fetchWorkable);
