import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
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
import { JobDetail } from '../../core/models';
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

  readonly job = input<JobDetail | null>(null);

  protected readonly formatNumber = formatNumber;
  protected readonly absoluteDate = absoluteDate;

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
