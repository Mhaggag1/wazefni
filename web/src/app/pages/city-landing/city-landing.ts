import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatNumber } from '../../core/format';
import { CityPage } from '../../core/models';
import { responseStatusSetter } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';
import { JobCardComponent } from '../../shared/job-card/job-card';

@Component({
  selector: 'app-city-landing',
  imports: [RouterLink, JobCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <a routerLink="/cities">المدن</a>
          <span aria-hidden="true">/</span>
          <span class="current">وظائف {{ city()?.city }}</span>
        </nav>
        <h1>وظائف {{ city()?.city }}</h1>
        <p class="page-sub">{{ summary() }}</p>
      </div>
    </section>

    <section class="container section">
      @if (!city()) {
        <div class="empty-state">
          <strong>مفيش وظائف في المدينة دي حاليًا</strong>
          <p>جرّب تشوف كل الوظائف أو تختار مدينة قريبة.</p>
          <a class="btn btn-primary btn-sm" routerLink="/jobs">كل الوظائف</a>
        </div>
      } @else {
        <div class="section-head">
          <div>
            <h2>أحدث وظائف {{ city()!.city }}</h2>
            <p>{{ countLabel() }}</p>
          </div>
          <a class="head-action" routerLink="/jobs" [queryParams]="{ city: city()!.city }">
            شوف الكل في {{ city()!.city }} ←
          </a>
        </div>

        <div class="job-list">
          @for (job of city()!.jobs; track job.id) {
            <app-job-card [job]="job" />
          }
        </div>

        @if (city()!.specialties.length) {
          <section class="block">
            <h2>وظائف {{ city()!.city }} حسب التخصص</h2>
            <div class="chips">
              @for (entry of city()!.specialties; track entry.path) {
                <a class="chip" [routerLink]="['/وظائف', entry.specialtyPath, entry.cityPath]">
                  {{ entry.specialty.name }} ({{ formatNumber(entry.jobsCount) }})
                </a>
              }
            </div>
          </section>
        }

        @if (city()!.siblings.length) {
          <section class="block">
            <h2>وظائف في مدن تانية</h2>
            <div class="chips">
              @for (sibling of city()!.siblings; track sibling.slug) {
                <a class="chip" [routerLink]="['/city', sibling.slug]">
                  {{ sibling.city }} ({{ formatNumber(sibling.jobsCount) }})
                </a>
              }
            </div>
          </section>
        }

        <section class="block prose">
          <h2>إزاي تلاقي وظيفة في {{ city()!.city }}</h2>
          <p>
            كل الإعلانات اللي فوق مجمّعة أوتوماتيك من مصادر وظائف مختلفة، ومحدّثة يوميًا. استخدم
            الفلاتر (المجال، نوع الدوام، المرتب) عشان توصل للي يناسبك أسرع، وافتح الإعلان عشان تشوف
            الوصف كامل ورابط التقديم على المصدر الأصلي.
          </p>
          <ul>
            <li>حدّد المجال الأول، بعدين نوع الدوام، وبعدين المرتب.</li>
            <li>قدّم بدري — الإعلانات الأحدث بتتقفل أسرع.</li>
            <li>اقرأ الوصف كامل قبل التقديم، خصوصًا متطلبات الخبرة.</li>
          </ul>
        </section>
      }
    </section>
  `,
  styles: `
    .block {
      margin-top: var(--s7);
      padding-top: var(--s5);
      border-top: 1px solid var(--line);
    }

    .block h2 {
      font-size: 1.1rem;
      margin: 0 0 var(--s3);
    }

    .chips {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }

    .prose {
      max-width: 70ch;
    }
  `,
})
export class CityLandingPage {
  private readonly seo = inject(SeoService);

  readonly city = input<CityPage | null>(null);

  protected readonly formatNumber = formatNumber;

  protected readonly summary = computed(() => {
    const data = this.city();
    if (!data) return 'مفيش إعلانات مرتبطة بالمدينة دي دلوقتي.';
    const parts = [`${formatNumber(data.jobsCount)} وظيفة متاحة`];
    if (data.remoteCount) parts.push(`${formatNumber(data.remoteCount)} منها عن بُعد`);
    if (data.country) parts.push(data.country);
    return `${parts.join(' — ')}. محدّثة أوتوماتيك من مصادر متعددة.`;
  });

  protected readonly countLabel = computed(() => {
    const data = this.city();
    return data ? `${formatNumber(data.jobsCount)} وظيفة` : '';
  });

  constructor() {
    const setStatus = responseStatusSetter();

    effect(() => {
      const data = this.city();
      if (!data) {
        setStatus(404);
        this.seo.setPage({
          title: 'مدينة غير موجودة',
          description: 'مفيش وظائف مرتبطة بالمدينة دي.',
          noindex: true,
        });
        return;
      }

      this.seo.setPage({
        title: `وظائف ${data.city}`,
        description: `وظائف شاغرة في ${data.city}: ${formatNumber(data.jobsCount)} إعلان مجمّع من مصادر متعددة، محدّثة يوميًا، مع فلترة بالمجال والمرتب ونوع الدوام.`,
        path: `/city/${data.slug}`,
      });
    });
  }
}
