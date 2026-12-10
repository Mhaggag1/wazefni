import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { absoluteDate, formatNumber } from '../../core/format';
import { CompanyPage } from '../../core/models';
import { responseStatusSetter } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';
import { JobCardComponent } from '../../shared/job-card/job-card';

@Component({
  selector: 'app-company-detail',
  imports: [RouterLink, JobCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (company(); as data) {
      <section class="page-head">
        <div class="container">
          <nav class="breadcrumbs" aria-label="مسار التنقل">
            <a routerLink="/">الرئيسية</a>
            <span aria-hidden="true">/</span>
            <a routerLink="/companies">الشركات</a>
            <span aria-hidden="true">/</span>
            <span class="current"><bdi>{{ data.name }}</bdi></span>
          </nav>
          <h1><bdi>{{ data.name }}</bdi></h1>
          <p class="page-sub">{{ summary() }}</p>
        </div>
      </section>

      <section class="container section">
        <dl class="facts">
          <div>
            <dt>وظائف متاحة</dt>
            <dd>{{ formatNumber(data.jobsCount) }}</dd>
          </div>
          @if (data.industry) {
            <div>
              <dt>المجال</dt>
              <dd><bdi>{{ data.industry }}</bdi></dd>
            </div>
          }
          @if (data.size) {
            <div>
              <dt>حجم الشركة</dt>
              <dd><bdi>{{ data.size }}</bdi></dd>
            </div>
          }
          @if (data.lastPostedAt) {
            <div>
              <dt>آخر إعلان</dt>
              <dd>{{ absoluteDate(data.lastPostedAt) }}</dd>
            </div>
          }
        </dl>

        <div class="section-head">
          <div>
            <h2>وظائف {{ data.name }}</h2>
            <p>{{ formatNumber(data.jobsCount) }} إعلان متاح</p>
          </div>
          @if (data.website) {
            <a class="head-action" [href]="data.website" target="_blank" rel="noopener nofollow">
              موقع الشركة ←
            </a>
          }
        </div>

        @if (data.jobs.length) {
          <div class="job-list">
            @for (job of data.jobs; track job.id) {
              <app-job-card [job]="job" />
            }
          </div>
        } @else {
          <div class="empty-state">
            <strong>مفيش وظائف متاحة للشركة دي دلوقتي</strong>
            <p>شوف شركات تانية أو تصفح كل الوظائف.</p>
            <a class="btn btn-primary btn-sm" routerLink="/jobs">كل الوظائف</a>
          </div>
        }
      </section>
    } @else {
      <div class="container section">
        <div class="empty-state">
          <strong>الشركة غير موجودة</strong>
          <p>يمكن الرابط غلط أو الشركة اتشالت من المصادر.</p>
          <a class="btn btn-primary btn-sm" routerLink="/companies">كل الشركات</a>
        </div>
      </div>
    }
  `,
  styles: `
    .facts {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
      gap: var(--s4);
      margin: 0 0 var(--s6);
      padding-bottom: var(--s4);
      border-bottom: 1px solid var(--line);
    }

    .facts dt {
      font-size: 0.6875rem;
      color: var(--faint);
      margin-bottom: 2px;
    }

    .facts dd {
      margin: 0;
      font-size: 0.875rem;
      font-weight: 500;
      color: var(--ink);
    }
  `,
})
export class CompanyDetailPage {
  private readonly seo = inject(SeoService);

  readonly company = input<CompanyPage | null>(null);
  protected readonly formatNumber = formatNumber;
  protected readonly absoluteDate = absoluteDate;

  protected readonly summary = computed(() => {
    const data = this.company();
    if (!data) return '';
    return `${formatNumber(data.jobsCount)} وظيفة متاحة للشركة دي، محدّثة أوتوماتيك من المصادر.`;
  });

  constructor() {
    const setStatus = responseStatusSetter();

    effect(() => {
      const data = this.company();
      if (!data) {
        setStatus(404);
        this.seo.setPage({ title: 'شركة غير موجودة', description: 'الشركة غير متاحة.', noindex: true });
        return;
      }

      this.seo.setPage({
        title: `وظائف ${data.name}`,
        description: `كل الوظائف المتاحة في ${data.name}: ${formatNumber(data.jobsCount)} إعلان، مع تفاصيل المرتب والمكان ونوع الدوام.`,
        path: `/company/${data.slug}`,
      });
    });
  }
}
