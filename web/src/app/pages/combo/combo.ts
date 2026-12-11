import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatNumber } from '../../core/format';
import { ComboPage as ComboPageData } from '../../core/models';
import { responseStatusSetter } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';
import { JobCardComponent } from '../../shared/job-card/job-card';

/**
 * صفحة "تخصص في مدينة"، الشكل اللي بيجيب نية التوظيف الحقيقية من البحث:
 * «وظائف محاسبين في المنصورة». الاستعلام نفسه هو الـ H1، وعدد الوظائف
 * الحقيقي في العنوان وفي الصفحة.
 *
 * الصفحة دي بتترندر وقت البيلد من الـ sitemap، والتركيبات اللي مالهاش وظايف
 * مش بتتولّد من الأساس، الـ API بيرجّع 404 ليها، وهنا بتظهر حالة فاضية
 * صادقة (والرد بيبقى 404 فعلاً).
 */
@Component({
  selector: 'app-combo',
  imports: [RouterLink, JobCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <a routerLink="/jobs">الوظائف</a>
          @if (combo(); as data) {
            <span aria-hidden="true">/</span>
            <a [routerLink]="['/city', data.citySlug]">{{ data.city }}</a>
            <span aria-hidden="true">/</span>
            <span class="current">{{ data.specialty.name }}</span>
          }
        </nav>
        <h1>{{ heading() }}</h1>
        <p class="page-sub">{{ summary() }}</p>
      </div>
    </section>

    <section class="container section">
      @if (!combo()) {
        <div class="empty-state">
          <strong>لسه مفيش وظائف {{ specialtyLabel() }} في {{ cityLabel() }}</strong>
          <p>
            بنعرض إعلانات حقيقية بس، وأول ما ينزل إعلان في التركيبة دي هتلاقيها هنا. لحد ساعتها،
            شوف كل الوظائف المتاحة في المدينة أو في نفس التخصص.
          </p>
          <div class="empty-actions">
            <a class="btn btn-primary btn-sm" routerLink="/jobs">كل الوظائف</a>
            <a class="btn btn-soft btn-sm" routerLink="/cities">وظائف حسب المدينة</a>
          </div>
        </div>
      } @else {
        <div class="section-head">
          <div>
            <h2>أحدث الوظائف</h2>
            <p>{{ countLabel() }}</p>
          </div>
          <a class="head-action" [routerLink]="['/jobs']" [queryParams]="filterParams()">
            شوف الكل بالفلاتر ←
          </a>
        </div>

        <div class="job-list">
          @for (job of combo()!.jobs; track job.id) {
            <app-job-card [job]="job" />
          }
        </div>

        @if (combo()!.sameCity.length) {
          <section class="block">
            <h2>تخصصات تانية في {{ combo()!.city }}</h2>
            <div class="chips">
              @for (link of combo()!.sameCity; track link.path) {
                <a class="chip" [routerLink]="['/وظائف', link.specialtyPath, link.cityPath]">
                  {{ link.specialty.name }} ({{ formatNumber(link.jobsCount) }})
                </a>
              }
            </div>
          </section>
        }

        @if (combo()!.sameSpecialty.length) {
          <section class="block">
            <h2>{{ combo()!.specialty.name }} في مدن تانية</h2>
            <div class="chips">
              @for (link of combo()!.sameSpecialty; track link.path) {
                <a class="chip" [routerLink]="['/وظائف', link.specialtyPath, link.cityPath]">
                  {{ link.city }} ({{ formatNumber(link.jobsCount) }})
                </a>
              }
            </div>
          </section>
        }

        <section class="block prose">
          <h2>إزاي تلاقي وظيفة {{ combo()!.specialty.name }} في {{ combo()!.city }}</h2>
          <p>
            كل الإعلانات اللي فوق مجمّعة أوتوماتيك من مصادر وظائف مختلفة ومحدّثة يوميًا. الصفحة دي
            بتجمع وظايف {{ combo()!.specialty.name }} في {{ combo()!.city }} بس، عشان تشوف اللي
            يناسبك من غير ما تلف على الموقع كله.
          </p>
          <ul>
            <li>افتح الإعلان عشان تشوف الوصف كامل ورابط التقديم على المصدر الأصلي.</li>
            <li>لو محتاج توسّع البحث، شوف التخصصات التانية في نفس المدينة فوق.</li>
            <li>فعّل تنبيه وظائف عشان يوصلك كل جديد في التخصص ده.</li>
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

    .empty-actions {
      display: flex;
      gap: 8px;
      justify-content: center;
      flex-wrap: wrap;
      margin-top: var(--s3);
    }
  `,
})
export class ComboPage {
  private readonly seo = inject(SeoService);

  /** بيانات الصفحة من الـ resolver */
  readonly combo = input<ComboPageData | null>(null);
  /** أجزاء المسار العربي (من route params)، بتظهر في الحالة الفاضية كمان */
  readonly specialty = input<string>('');
  readonly city = input<string>('');

  protected readonly formatNumber = formatNumber;

  private readonly specialtyFallback = computed(() =>
    decode(this.specialty()).replace(/-/g, ' '),
  );
  private readonly cityFallback = computed(() => decode(this.city()).replace(/-/g, ' '));

  protected readonly specialtyLabel = computed(
    () => this.combo()?.specialty.name ?? this.specialtyFallback(),
  );
  protected readonly cityLabel = computed(() => this.combo()?.city ?? this.cityFallback());

  protected readonly heading = computed(() =>
    this.combo()
      ? `وظائف ${this.combo()!.specialty.name} في ${this.combo()!.city}`
      : `وظائف ${this.specialtyFallback()} في ${this.cityFallback()}`,
  );

  protected readonly summary = computed(() => {
    const data = this.combo();
    if (!data) return 'مفيش إعلانات في التركيبة دي دلوقتي، بنعرض الوظائف الحقيقية بس.';
    return `${formatNumber(data.jobsCount)} وظيفة متاحة في ${data.city}، محدّثة أوتوماتيك من مصادر متعددة.`;
  });

  protected readonly countLabel = computed(() => {
    const data = this.combo();
    return data ? `${formatNumber(data.jobsCount)} وظيفة` : '';
  });

  protected readonly filterParams = computed(() => ({
    city: this.combo()?.city ?? this.cityFallback(),
    category: this.combo()?.specialty.slug ?? '',
  }));

  constructor() {
    const setStatus = responseStatusSetter();

    effect(() => {
      const data = this.combo();
      const path = `/وظائف/${encodeURIComponent(this.specialty())}/${encodeURIComponent(
        this.city(),
      )}`;

      if (!data) {
        setStatus(404);
        this.seo.setPage({
          title: `مفيش وظائف ${this.specialtyFallback()} في ${this.cityFallback()}`,
          description: 'مفيش إعلانات مطابقة للتركيبة دي حاليًا.',
          path,
          noindex: true,
        });
        return;
      }

      // الصفحة بتتحسب للفهرسة لما يبقى فيها وظيفتين على الأقل. وظيفة واحدة
      // بتفضل صفحة حقيقية للناس بس noindex، عشان مبنبعتش لجوجل صفحات رقيقة.
      const thin = data.jobsCount < 2;

      this.seo.setPage({
        title: `${this.heading()} (${data.jobsCount} وظيفة)`,
        description:
          `${formatNumber(data.jobsCount)} وظيفة ${data.specialty.name} شاغرة في ${data.city}: ` +
          'إعلانات مجمّعة من مصادر متعددة، محدّثة يوميًا، مع روابط التقديم على المصدر الأصلي.',
        path,
        noindex: thin,
        jsonLd: this.buildItemList(data),
      });
    });
  }

  /**
   * ItemList لصفحة قائمة. الـ JobPosting الكامل بيتحط على صفحة الوظيفة نفسها
   * (ده اللي جوجل بيطلبه)، وهنا بنعرّف جوجل بالقايمة وروابطها.
   */
  private buildItemList(data: ComboPageData): Record<string, unknown> {
    const base = this.seo.siteUrl.replace(/\/$/, '');
    return {
      '@context': 'https://schema.org',
      '@type': 'ItemList',
      name: `وظائف ${data.specialty.name} في ${data.city}`,
      numberOfItems: data.jobsCount,
      itemListElement: data.jobs.slice(0, 20).map((job, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: job.title,
        url: `${base}/jobs/${job.slug}`,
      })),
    };
  }
}

function decode(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}
