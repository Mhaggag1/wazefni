const EMPLOYMENT_LABELS: Record<string, string> = {
  'full-time': 'دوام كامل',
  'part-time': 'دوام جزئي',
  contract: 'عقد مؤقت',
  internship: 'تدريب',
  freelance: 'عمل حر',
};

const SENIORITY_LABELS: Record<string, string> = {
  junior: 'مبتدئ',
  mid: 'متوسط',
  senior: 'خبير',
  lead: 'قيادي',
};

const CURRENCY_LABELS: Record<string, string> = {
  EGP: 'ج.م',
  SAR: 'ر.س',
  AED: 'د.إ',
  USD: '$',
  EUR: '€',
  GBP: '£',
  KWD: 'د.ك',
  QAR: 'ر.ق',
};

export function employmentLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return EMPLOYMENT_LABELS[value] ?? value;
}

export function seniorityLabel(value: string | null | undefined): string | null {
  if (!value) return null;
  return SENIORITY_LABELS[value] ?? value;
}

export function currencySymbol(code: string | null | undefined): string {
  if (!code) return '';
  return CURRENCY_LABELS[code.toUpperCase()] ?? code.toUpperCase();
}

export function formatNumber(value: number): string {
  return new Intl.NumberFormat('ar-EG', { maximumFractionDigits: 0 }).format(value);
}

export interface SalaryLike {
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  salaryPeriod: string | null;
}

export function salaryLabel(job: SalaryLike): string | null {
  const { salaryMin, salaryMax } = job;
  if (!salaryMin && !salaryMax) return null;

  const symbol = currencySymbol(job.currency);
  const suffix =
    job.salaryPeriod === 'year' ? 'سنويًا' : job.salaryPeriod === 'month' ? 'شهريًا' : '';
  const min = salaryMin ? formatNumber(salaryMin) : null;
  const max = salaryMax ? formatNumber(salaryMax) : null;

  const range = min && max ? `${min} – ${max}` : (min ?? max)!;
  return `${range} ${symbol} ${suffix}`.replace(/\s+/g, ' ').trim();
}

export function relativeDate(iso: string | null | undefined): string {
  if (!iso) return 'تاريخ غير محدد';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'تاريخ غير محدد';

  const diffMs = date.getTime() - Date.now();
  const diffDays = Math.round(diffMs / 86_400_000);

  const formatter = new Intl.RelativeTimeFormat('ar-EG', { numeric: 'auto' });

  if (Math.abs(diffDays) < 1) {
    const diffHours = Math.round(diffMs / 3_600_000);
    if (Math.abs(diffHours) < 1) return 'منذ لحظات';
    return formatter.format(diffHours, 'hour');
  }
  if (Math.abs(diffDays) < 30) return formatter.format(diffDays, 'day');
  return formatter.format(Math.round(diffDays / 30), 'month');
}

export function absoluteDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-EG', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(date);
}

export function locationLabel(job: { city: string | null; country: string | null; isRemote: boolean }): string {
  const parts: string[] = [];
  if (job.isRemote) parts.push('عن بُعد');
  if (job.city) parts.push(job.city);
  else if (!job.isRemote && job.country) parts.push(job.country);
  if (job.city && job.country && job.country !== 'مصر') parts.push(job.country);
  return parts.join(' · ') || 'غير محدد';
}
