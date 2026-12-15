import { z } from 'zod';

export const jobListQuerySchema = z.object({
  q: z.string().trim().max(120).optional(),
  // بحث مباشر برابط الإعلان الأصلي — بيستخدمه ناشر الريلز عشان يوصل لصفحة الوظيفة على الموقع.
  sourceUrl: z.string().trim().max(500).optional(),
  city: z.string().trim().max(80).optional(),
  category: z.string().trim().max(80).optional(),
  type: z.string().trim().max(40).optional(),
  seniority: z.string().trim().max(40).optional(),
  skill: z.string().trim().max(60).optional(),
  remote: z.enum(['true', 'false']).optional(),
  remoteRegion: z.enum(['worldwide', 'mena', 'gulf', 'emea', 'apac', 'americas']).optional(),
  salaryMin: z.coerce.number().int().min(0).max(10_000_000).optional(),
  postedWithin: z.coerce.number().int().min(1).max(90).optional(),
  sort: z.enum(['relevant', 'latest', 'salary']).default('relevant'),
  page: z.coerce.number().int().min(1).max(500).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});

export type JobListQuery = z.infer<typeof jobListQuerySchema>;

export interface Paginated<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
    totalPages: number;
    hasNext: boolean;
  };
}

export function paginateMeta(page: number, limit: number, total: number) {
  const totalPages = Math.max(1, Math.ceil(total / limit));
  return { page, limit, total, totalPages, hasNext: page < totalPages };
}
