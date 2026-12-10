import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatNumber } from '../../core/format';
import { JobListResponse } from '../../core/models';
import { NicheRouteData } from '../../core/resolvers';
import { SeoService } from '../../core/seo.service';
import { JobCardComponent } from '../../shared/job-card/job-card';

export interface NicheData {
  slug: string;
  title: string;
  heading: string;
  description: string;
}

@Component({
  selector: 'app-niche',
  imports: [RouterLink, JobCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <a routerLink="/jobs">الوظائف</a>
          <span aria-hidden="true">/</span>
          <span class="current">{{ def().heading }}</span>
        </nav>
        <h1>{{ def().heading }}</h1>
        <p class="page-sub">{{ def().description }}</p>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <div>
          <h2>الإعلانات المتاحة</h2>
          <p>{{ countLabel() }}</p>
        </div>
        <a class="head-action" routerLink="/jobs">كل الوظائف ←</a>
      </div>

      @if (list() === null) {
        <div class="alert alert-danger">تعذّر تحميل الوظائف. جرّب تحديث الصفحة.</div>
      } @else if (list()!.data.length === 0) {
        <div class="empty-state">
          <strong>مفيش إعلانات في القسم ده دلوقتي</strong>
          <p>القسم ده بيتحدّث أوتوماتيك — ارجع قريب أو شوف كل الوظائف.</p>
          <a class="btn btn-primary btn-sm" routerLink="/jobs">كل الوظائف</a>
        </div>
      } @else {
        <div class="job-list">
          @for (job of list()!.data; track job.id) {
            <app-job-card [job]="job" />
          }
        </div>
      }

      <section class="related">
        <h2>أقسام تانية</h2>
        <div class="chips">
          @for (other of others(); track other.slug) {
            <a class="chip" [routerLink]="['/niche', other.slug]">{{ other.title }}</a>
          }
          <a class="chip" routerLink="/cities">وظائف حسب المدينة</a>
          <a class="chip" routerLink="/companies">وظائف حسب الشركة</a>
        </div>
      </section>
    </section>
  `,
  styles: `
    .related {
      margin-top: var(--s7);
      padding-top: var(--s5);
      border-top: 1px solid var(--line);
    }

    .related h2 {
      font-size: 1rem;
      margin: 0 0 var(--s3);
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
  `,
})
export class NichePage {
  private readonly seo = inject(SeoService);

  readonly data = input.required<NicheRouteData>();

  protected readonly def = computed(() => this.data().page);
  protected readonly list = computed<JobListResponse | null>(() => this.data().list);

  protected readonly others = computed(() =>
    this.data().allNiches.filter((niche) => niche.slug !== this.data().page.slug),
  );

  protected readonly countLabel = computed(() => {
    const data = this.list();
    if (!data) return 'جاري التحميل...';
    return `${formatNumber(data.meta.total)} وظيفة`;
  });

  constructor() {
    effect(() => {
      const page = this.data().page;
      this.seo.setPage({
        title: page.title,
        description: page.description,
        path: `/niche/${page.slug}`,
      });
    });
  }
}
