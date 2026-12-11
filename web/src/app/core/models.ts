export interface CompanyRef {
  name: string;
  slug: string;
  logoUrl: string | null;
}

export interface Company extends CompanyRef {
  id: string;
  website: string | null;
  industry: string | null;
  size: string | null;
}

export interface CategoryRef {
  name: string;
  slug: string;
  icon: string | null;
}

export interface Category extends CategoryRef {
  id: string;
  order: number;
  jobsCount: number;
}

export interface SourceRef {
  key: string;
  name: string;
}

export interface Skill {
  id: string;
  name: string;
  slug: string;
}

export interface JobCard {
  id: string;
  slug: string;
  title: string;
  city: string | null;
  country: string | null;
  isRemote: boolean;
  remoteRegion: string | null;
  employmentType: string | null;
  seniority: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
  postedAt: string | null;
  score: number;
  company: CompanyRef;
  category: CategoryRef | null;
  source: SourceRef;
  skillsCount: number;
}

export interface JobDetail {
  id: string;
  slug: string;
  title: string;
  description: string;
  descriptionHtml: string | null;
  company: Company;
  category: CategoryRef | null;
  skills: Skill[];
  city: string | null;
  country: string | null;
  isRemote: boolean;
  remoteRegion: string | null;
  employmentType: string | null;
  seniority: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
  source: SourceRef;
  sourceUrl: string;
  postedAt: string | null;
  lastSeenAt: string;
  expiresAt: string | null;
  views: number;
  duplicateOf: number;
  companyOpenJobs: number;
  similar: JobCard[];
}

export interface PageMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
}

export interface JobListResponse {
  data: JobCard[];
  meta: PageMeta;
}

export interface CityCount {
  city: string;
  slug: string;
  jobsCount: number;
}

export interface CitySibling {
  city: string;
  slug: string;
  country: string | null;
  jobsCount: number;
}

export interface ComboLink {
  specialty: CategoryRef;
  /** جزء المسار العربي للتخصص (من غير ترميز) */
  specialtyPath: string;
  /** جزء المسار العربي للمدينة (من غير ترميز) */
  cityPath: string;
  /** المسار الكامل مُرمّز، مثال: /وظائف/%D9%85%D8%AD.../%D8%A7%D9%84... */
  path: string;
  city: string;
  jobsCount: number;
}

export interface CitySpecialty {
  specialty: CategoryRef;
  specialtyPath: string;
  cityPath: string;
  path: string;
  jobsCount: number;
}

export interface CityPage {
  city: string;
  slug: string;
  country: string | null;
  jobsCount: number;
  remoteCount: number;
  jobs: JobCard[];
  siblings: CitySibling[];
  specialties: CitySpecialty[];
}

/** صفحة تخصص×مدينة */
export interface ComboPage {
  specialty: CategoryRef;
  city: string;
  citySlug: string;
  jobsCount: number;
  jobs: JobCard[];
  sameCity: ComboLink[];
  sameSpecialty: ComboLink[];
}

export interface CompanySummary {
  name: string;
  slug: string;
  industry: string | null;
  logoUrl: string | null;
  jobsCount: number;
}

export interface CompanyPage extends CompanySummary {
  id: string;
  size: string | null;
  website: string | null;
  lastPostedAt: string | null;
  jobs: JobCard[];
}

export interface SkillCount extends Skill {
  jobsCount: number;
}

export interface SourceStatus {
  key: string;
  name: string;
  lastRunAt: string | null;
  lastStatus: string | null;
}

export interface Stats {
  jobs: number;
  companies: number;
  remote: number;
  withSalary: number;
  newToday: number;
  categories: number;
  sources: SourceStatus[];
  remoteRegions?: Record<string, number>;
}

export interface ArticleSummary {
  id: string;
  slug: string;
  title: string;
  excerpt: string;
  category: string | null;
  publishedAt: string;
}

export interface Article extends ArticleSummary {
  body: string;
}

export interface HomeData {
  stats: Stats;
  latest: JobListResponse;
  categories: Category[];
  articles: ArticleSummary[];
}

export interface AdminSourceRow {
  key: string;
  name: string;
  enabled: boolean;
  jobs: number;
  lastRunAt: string | null;
  lastStatus: string | null;
  lastError: string | null;
}

export interface AdminIngestSource {
  source: string;
  status: string;
  fetched: number;
  created: number;
  updated: number;
  duplicates: number;
  skipped: number;
  errors: number;
  durationMs: number;
  message: string | null;
}

export interface AdminIngestRun {
  id: string;
  startedAt: string;
  finishedAt: string | null;
  durationMs: number | null;
  ok: boolean;
  created: number;
  updated: number;
  duplicates: number;
  errors: number;
  trigger: string;
  error: string | null;
  sources: AdminIngestSource[] | null;
}

export interface AdminStats {
  generatedAt: string;
  jobs: { total: number; newToday: number; expired: number; stale: number };
  companies: { total: number };
  sources: AdminSourceRow[];
  alerts: { pending: number; confirmed: number; unsubscribed: number; sentToday: number };
  ingest: { lastRun: AdminIngestRun | null };
}
