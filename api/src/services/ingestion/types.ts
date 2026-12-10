/** عقد موحّد: كل مصدر بيرجّع نفس الشكل مهما كان مصدره */
export interface RawJob {
  externalId: string;
  title: string;
  company: string;
  description: string;
  descriptionHtml?: string | null;
  url: string;
  city?: string | null;
  country?: string | null;
  isRemote?: boolean | null;
  /** نطاق الريموت لو الوظيفة عن بُعد (worldwide | mena | gulf | emea) */
  remoteRegion?: string | null;
  employmentType?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  salaryRaw?: string | null;
  currency?: string | null;
  salaryPeriod?: 'month' | 'year' | null;
  postedAt?: Date | null;
}

export type SourceType = 'api' | 'feed' | 'scrape';

export interface JobSource {
  key: string;
  name: string;
  type: SourceType;
  /** هل المصدر متاح فعلًا (المفاتيح موجودة)؟ */
  isConfigured(): boolean;
  fetchJobs(): Promise<RawJob[]>;
}
