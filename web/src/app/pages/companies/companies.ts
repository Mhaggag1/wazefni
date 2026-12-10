import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatNumber } from '../../core/format';
import { CompanySummary } from '../../core/models';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-companies',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <span class="current">الشركات</span>
        </nav>
        <h1>وظائف حسب الشركة</h1>
        <p class="page-sub">الشركات اللي عندها إعلانات متاحة دلوقتي على وظّفني.</p>
      </div>
    </section>

    <section class="container section">
      @if (companies().length === 0) {
        <div class="empty-state">
          <strong>مفيش شركات معروضة حاليًا</strong>
          <p>الإعلانات بتتحدّث أوتوماتيك — ارجع قريب.</p>
        </div>
      } @else {
        <div class="company-list">
          @for (company of companies(); track company.slug) {
            <a class="company-row" [routerLink]="['/company', company.slug]">
              <span class="company-main">
                <strong><bdi>{{ company.name }}</bdi></strong>
                @if (company.industry) {
                  <span class="company-industry"><bdi>{{ company.industry }}</bdi></span>
                }
              </span>
              <span class="company-count">{{ formatNumber(company.jobsCount) }} وظيفة</span>
            </a>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .company-list {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--surface);
      overflow: hidden;
    }

    .company-row {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--s4);
      padding: var(--s4) var(--s5);
      border-bottom: 1px solid var(--line);
    }

    .company-row:last-child {
      border-bottom: 0;
    }

    .company-row:hover {
      background: var(--surface-2);
    }

    .company-main {
      display: flex;
      flex-direction: column;
      gap: 2px;
      min-width: 0;
    }

    .company-main strong {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
    }

    .company-industry {
      font-size: 0.75rem;
      color: var(--muted);
    }

    .company-count {
      flex: none;
      font-size: 0.75rem;
      color: var(--faint);
      font-variant-numeric: tabular-nums;
    }
  `,
})
export class CompaniesPage {
  private readonly seo = inject(SeoService);

  readonly companies = input<CompanySummary[]>([]);
  protected readonly formatNumber = formatNumber;

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'وظائف حسب الشركة',
        description: 'تصفح الشركات اللي بتوظّف دلوقتي، وشوف كل وظائفها في مكان واحد.',
        path: '/companies',
      });
    });
  }
}
