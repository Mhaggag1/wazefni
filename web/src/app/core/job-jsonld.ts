import { countryCode } from './countries';
import { JobDetail } from './models';

/**
 * بناء JobPosting structured data حسب متطلبات جوجل لإعلانات الوظائف.
 * https://developers.google.com/search/docs/appearance/structured-data/job-posting
 *
 * قاعدة واحدة بنمشي عليها: أي حقل المصدر مش بيوفّره بنشيله، مش بنخترع قيمة.
 */

const EMPLOYMENT_SCHEMA: Record<string, string> = {
  'full-time': 'FULL_TIME',
  'part-time': 'PART_TIME',
  contract: 'CONTRACTOR',
  internship: 'INTERN',
  freelance: 'OTHER',
  temporary: 'TEMPORARY',
};

/**
 * مدة الصلاحية: بنحسبها من آخر مرة شوفنا فيها الإعلان في المصدر (lastSeenAt)
 * مش من تاريخ النشر. إعلان اتشال من المصدر بيقف يتشاف، فآخر ظهور هو أقرب
 * دليل عندنا إنه لسه موجود.
 */
const VALID_DAYS_AFTER_LAST_SEEN = 14;

/** لوحة الشركة على ATS بتاعها = مرجع هوية أمين للشركة. */
export function boardRootUrl(sourceUrl: string | null | undefined): string | null {
  const url = parseUrl(sourceUrl);
  if (!url) return null;
  const host = url.host.toLowerCase();
  const segments = url.pathname.split('/').filter(Boolean);
  if (segments.length === 0) return null;

  if (host === 'jobs.lever.co') return `https://jobs.lever.co/${segments[0]}`;
  if (host === 'job-boards.greenhouse.io' || host === 'boards.greenhouse.io') {
    return `https://${host}/${segments[0]}`;
  }
  if (host === 'jobs.ashbyhq.com') return `https://jobs.ashbyhq.com/${segments[0]}`;
  // Workable: apply.workable.com/<company>/j/<id> أو apply.workable.com/j/<id> (من غير شركة)
  if (host === 'apply.workable.com' && segments.length >= 2 && segments[0] !== 'j') {
    return `https://apply.workable.com/${segments[0]}`;
  }
  if (/^[a-z0-9-]+\.recruitee\.com$/.test(host)) return `https://${host}`;
  if (host === 'jobs.smartrecruiters.com') return `https://jobs.smartrecruiters.com/${segments[0]}`;
  return null;
}

/**
 * لو اللينك بيروح على لوحة الشركة على ATS مباشرة يبقى التقديم مباشر،
 * ولو بيروح على مجمّع (Jooble/Adzuna/Careerjet/RemoteOK) يبقى لأ.
 */
const AGGREGATOR_HOST = /(^|\.)(jooble\.org|adzuna\.[a-z.]+|careerjet\.[a-z.]+|remoteok\.com|remoteok\.io|jsearch|rapidapi\.com)$/i;

function parseUrl(value: string | null | undefined): URL | null {
  if (!value) return null;
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

/** هل التقديم بيروح على الشركة نفسها (ATS) مش على مجمّع؟ */
export function isDirectApply(sourceUrl: string | null | undefined): boolean {
  const url = parseUrl(sourceUrl);
  if (!url) return false;
  return !AGGREGATOR_HOST.test(url.host);
}

function isoDate(value: string | Date | null | undefined): string | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

/**
 * جوجل بيقرا الوصف كـ HTML، فبنستخدم الوصف المنقّى اللي عندنا،
 * ولو مفيش HTML بنحوّل النص لفقرة واحدة آمنة.
 */
function descriptionField(job: JobDetail): string {
  const html = job.descriptionHtml?.trim();
  if (html) return html;
  const text = (job.description ?? '').trim();
  if (!text) return '';
  return text
    .split(/\n{2,}/)
    .map((paragraph) => `<p>${escapeHtml(paragraph).replace(/\n/g, '<br>')}</p>`)
    .join('');
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export function buildJobPosting(job: JobDetail, siteUrl: string): Record<string, unknown> {
  const base = siteUrl.replace(/\/$/, '');
  const postedAt = isoDate(job.postedAt) ?? isoDate(job.lastSeenAt);
  const lastSeen = isoDate(job.lastSeenAt);
  const expiresAt =
    isoDate(job.expiresAt) ??
    (lastSeen
      ? new Date(new Date(lastSeen).getTime() + VALID_DAYS_AFTER_LAST_SEEN * 86_400_000).toISOString()
      : null);
  const code = countryCode(job.country);

  const jsonLd: Record<string, unknown> = {
    '@context': 'https://schema.org/',
    '@type': 'JobPosting',
    title: job.title,
    description: descriptionField(job),
    identifier: {
      '@type': 'PropertyValue',
      name: job.company.name,
      value: job.id,
    },
    datePosted: postedAt,
    validThrough: expiresAt,
    hiringOrganization: {
      '@type': 'Organization',
      name: job.company.name,
      ...(job.company.website || boardRootUrl(job.sourceUrl)
        ? { sameAs: job.company.website ?? boardRootUrl(job.sourceUrl) }
        : {}),
      ...(job.company.logoUrl ? { logo: job.company.logoUrl } : {}),
    },
    url: `${base}/jobs/${job.slug}`,
    ...(job.category ? { occupationalCategory: job.category.name } : {}),
    ...(job.company.industry ? { industry: job.company.industry } : {}),
    ...(EMPLOYMENT_SCHEMA[job.employmentType ?? ''] ? { employmentType: EMPLOYMENT_SCHEMA[job.employmentType ?? ''] } : {}),
    ...(isDirectApply(job.sourceUrl) ? { directApply: true } : {}),
  };

  if (job.isRemote) {
    jsonLd['jobLocationType'] = 'TELECOMMUTE';
    if (code) {
      jsonLd['applicantLocationRequirements'] = { '@type': 'Country', name: code };
    }
  } else {
    const address: Record<string, unknown> = { '@type': 'PostalAddress' };
    if (job.city) address['addressLocality'] = job.city;
    if (code) address['addressCountry'] = code;
    if (Object.keys(address).length > 1) {
      jsonLd['jobLocation'] = { '@type': 'Place', address };
    }
  }

  // وظيفة ريموت ومصرّح إنها من مكان معيّن: بنسيب العنوان كمان لو معروف.
  if (job.isRemote && !job.city && code) {
    jsonLd['jobLocation'] = {
      '@type': 'Place',
      address: { '@type': 'PostalAddress', addressCountry: code },
    };
  }

  if (job.salaryMin || job.salaryMax) {
    jsonLd['baseSalary'] = {
      '@type': 'MonetaryAmount',
      currency: job.currency ?? 'EGP',
      value: {
        '@type': 'QuantitativeValue',
        ...(job.salaryMin ? { minValue: job.salaryMin } : {}),
        ...(job.salaryMax ? { maxValue: job.salaryMax } : {}),
        unitText: job.salaryPeriod === 'year' ? 'YEAR' : 'MONTH',
      },
    };
  }

  return jsonLd;
}
