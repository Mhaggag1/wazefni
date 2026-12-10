import { ChangeDetectionStrategy, Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  absoluteDate,
  employmentLabel,
  formatNumber,
  locationLabel,
  relativeDate,
  salaryLabel,
  seniorityLabel,
} from '../../core/format';
import { JobCard, JobDetail } from '../../core/models';
import { SavedJobsService } from '../../core/saved-jobs.service';
import { responseStatusSetter } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';
import { AdSlotComponent } from '../../shared/ad-slot/ad-slot';
import { JobCardComponent } from '../../shared/job-card/job-card';
import { environment } from '../../../environments/environment';

const EMPLOYMENT_SCHEMA: Record<string, string> = {
  'full-time': 'FULL_TIME',
  'part-time': 'PART_TIME',
  contract: 'CONTRACTOR',
  internship: 'INTERN',
  freelance: 'OTHER',
};

@Component({
  selector: 'app-job-detail',
  imports: [RouterLink, JobCardComponent, AdSlotComponent],
  templateUrl: './job-detail.html',
  styleUrl: './job-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class JobDetailPage {
  private readonly seo = inject(SeoService);
  private readonly store = inject(SavedJobsService);

  readonly job = input<JobDetail | null>(null);

  protected readonly saved = signal(false);
  protected readonly applied = signal(false);

  private readonly card = computed<JobCard | null>(() => {
    const job = this.job();
    if (!job) return null;
    return {
      id: job.id,
      slug: job.slug,
      title: job.title,
      city: job.city,
      country: job.country,
      isRemote: job.isRemote,
      remoteRegion: job.remoteRegion,
      employmentType: job.employmentType,
      seniority: job.seniority,
      salaryMin: job.salaryMin,
      salaryMax: job.salaryMax,
      currency: job.currency,
      salaryPeriod: job.salaryPeriod,
      postedAt: job.postedAt,
      score: 0,
      company: { name: job.company.name, slug: job.company.slug, logoUrl: job.company.logoUrl },
      category: job.category,
      source: job.source,
      skillsCount: job.skills.length,
    };
  });

  protected toggleSave(): void {
    const card = this.card();
    if (!card) return;
    this.store.toggle(card);
    this.saved.set(this.store.isSaved(card.slug));
  }

  protected toggleApplied(): void {
    const card = this.card();
    if (!card) return;
    if (this.store.isApplied(card.slug)) this.store.unmarkApplied(card.slug);
    else this.store.markApplied(card.slug);
    this.applied.set(this.store.isApplied(card.slug));
  }

  protected readonly formatNumber = formatNumber;
  protected readonly absoluteDate = absoluteDate;

  /** وصف HTML جاهز من المصدر (منقّى على السيرفر)، بنعرضه بدل النص العادي لو موجود */
  protected readonly descriptionHtml = computed(() => {
    const html = this.job()?.descriptionHtml?.trim() ?? '';
    return html.length > 40 ? html : null;
  });

  protected readonly paragraphs = computed(() => {
    const text = this.job()?.description ?? '';
    return text
      .split(/\n{2,}/)
      .map((part) => part.trim())
      .filter(Boolean)
      .slice(0, 40);
  });

  protected readonly salary = computed(() => {
    const job = this.job();
    return job ? salaryLabel(job) : null;
  });

  protected readonly employment = computed(() => {
    const job = this.job();
    return job ? employmentLabel(job.employmentType) : null;
  });

  protected readonly seniority = computed(() => {
    const job = this.job();
    return job ? seniorityLabel(job.seniority) : null;
  });

  protected readonly location = computed(() => {
    const job = this.job();
    return job ? locationLabel(job) : '';
  });

  protected readonly posted = computed(() => {
    const job = this.job();
    return job ? relativeDate(job.postedAt) : '';
  });

  protected readonly initial = computed(() => this.job()?.company.name.trim().charAt(0) ?? 'و');

  constructor() {
    const setStatus = responseStatusSetter();

    effect(() => {
      const card = this.card();
      if (!card) return;
      this.saved.set(this.store.isSaved(card.slug));
      this.applied.set(this.store.isApplied(card.slug));
    });

    effect(() => {
      const job = this.job();

      if (!job) {
        setStatus(404);
        this.seo.setPage({
          title: 'الوظيفة غير موجودة',
          description: 'الإعلان غير متاح أو تم حذفه.',
          noindex: true,
        });
        return;
      }

      this.seo.setPage({
        title: `${job.title} — ${job.company.name}`,
        description: (job.description || `${job.title} في ${job.company.name}`).slice(0, 155),
        path: `/jobs/${job.slug}`,
        type: 'job',
        jsonLd: this.buildJsonLd(job),
      });
    });
  }

  private buildJsonLd(job: JobDetail): Record<string, unknown> {
    const postedAt = job.postedAt ? new Date(job.postedAt) : new Date();
    const validThrough = new Date(postedAt.getTime() + 30 * 86_400_000);

    const jsonLd: Record<string, unknown> = {
      '@context': 'https://schema.org',
      '@type': 'JobPosting',
      title: job.title,
      description: job.description,
      datePosted: postedAt.toISOString(),
      validThrough: validThrough.toISOString(),
      employmentType: EMPLOYMENT_SCHEMA[job.employmentType ?? ''] ?? 'FULL_TIME',
      hiringOrganization: {
        '@type': 'Organization',
        name: job.company.name,
        ...(job.company.logoUrl ? { logo: job.company.logoUrl } : {}),
      },
      directApply: false,
      url: `${environment.siteUrl}/jobs/${job.slug}`,
    };

    if (job.city || job.country) {
      jsonLd['jobLocation'] = {
        '@type': 'Place',
        address: {
          '@type': 'PostalAddress',
          addressLocality: job.city ?? undefined,
          addressCountry: job.country ?? undefined,
        },
      };
    }

    if (job.isRemote) {
      jsonLd['jobLocationType'] = 'TELECOMMUTE';
      jsonLd['applicantLocationRequirements'] = { '@type': 'Country', name: job.country ?? 'مصر' };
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
}
