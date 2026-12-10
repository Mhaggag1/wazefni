import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatNumber } from '../../core/format';
import { CityCount } from '../../core/models';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-cities',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <span class="current">المدن</span>
        </nav>
        <h1>وظائف حسب المدينة</h1>
        <p class="page-sub">اختار مدينتك وشوف الوظائف المتاحة فيها.</p>
      </div>
    </section>

    <section class="container section">
      @if (cities().length === 0) {
        <div class="empty-state">
          <strong>مفيش مدن معروضة حاليًا</strong>
          <p>الوظائف بتتحدّث أوتوماتيك — ارجع قريب.</p>
        </div>
      } @else {
        <div class="city-grid">
          @for (city of cities(); track city.slug) {
            <a class="city-row" [routerLink]="['/city', city.slug]">
              <span class="city-name">{{ city.city }}</span>
              <span class="city-count">{{ formatNumber(city.jobsCount) }} وظيفة</span>
            </a>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .city-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr));
      gap: 1px;
      background: var(--line);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      overflow: hidden;
    }

    .city-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--s3);
      padding: var(--s3) var(--s4);
      background: var(--surface);
    }

    .city-row:hover {
      background: var(--surface-2);
    }

    .city-name {
      font-size: 0.9375rem;
      font-weight: 500;
      color: var(--ink);
    }

    .city-count {
      font-size: 0.75rem;
      color: var(--faint);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class CitiesPage {
  private readonly seo = inject(SeoService);

  readonly cities = input<CityCount[]>([]);
  protected readonly formatNumber = formatNumber;

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'وظائف حسب المدينة',
        description:
          'كل المدن اللي فيها وظائف متاحة على وظّفني — القاهرة، الإسكندرية، المنصورة، الرياض، جدة، دبي وغيرها.',
        path: '/cities',
      });
    });
  }
}
