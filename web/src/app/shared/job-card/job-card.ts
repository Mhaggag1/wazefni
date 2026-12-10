import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  employmentLabel,
  locationLabel,
  relativeDate,
  salaryLabel,
  seniorityLabel,
} from '../../core/format';
import { JobCard } from '../../core/models';

@Component({
  selector: 'app-job-card',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="job-card">
      <div class="job-top">
        <h3 class="job-title">
          <a [routerLink]="['/jobs', job().slug]"><bdi>{{ job().title }}</bdi></a>
        </h3>
        @if (salary(); as rate) {
          <span class="job-rate">{{ rate }}</span>
        }
      </div>

      <p class="job-line">
        <span class="job-company"><bdi>{{ job().company.name }}</bdi></span>
        <span class="sep" aria-hidden="true">·</span>
        <span>{{ location() }}</span>
        @if (employment()) {
          <span class="sep" aria-hidden="true">·</span>
          <span>{{ employment() }}</span>
        }
        @if (seniority()) {
          <span class="sep" aria-hidden="true">·</span>
          <span>{{ seniority() }}</span>
        }
      </p>

      @if (job().isRemote || job().category) {
        <p class="job-tags">
          @if (job().isRemote) {
            <span class="badge badge-primary">{{ remoteLabel() }}</span>
          }
          @if (job().category; as category) {
            <span class="badge">{{ category.name }}</span>
          }
        </p>
      }

      <div class="job-foot">
        <span class="job-date">{{ posted() }}</span>
        <a class="job-more" [routerLink]="['/jobs', job().slug]">التفاصيل ←</a>
      </div>
    </article>
  `,
  styles: `
    .job-card {
      display: flex;
      flex-direction: column;
      gap: 8px;
      padding: var(--s4) var(--s5);
      background: var(--surface);
      border: 1px solid var(--line);
      border-radius: var(--radius);
      box-shadow: var(--shadow-xs);
      transition:
        border-color 0.15s ease,
        box-shadow 0.15s ease,
        transform 0.15s ease;
    }

    .job-card:hover {
      border-color: var(--brand);
      box-shadow: var(--shadow-sm);
    }

    .job-top {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--s4);
    }

    .job-title {
      margin: 0;
      font-size: 1.0625rem;
      font-weight: 700;
      line-height: 1.45;
      min-width: 0;
    }

    .job-title a {
      color: var(--ink);
    }

    .job-title a:hover {
      color: var(--brand-ink);
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .job-rate {
      flex: none;
      font-size: 0.875rem;
      font-weight: 700;
      color: var(--brand-ink);
      background: var(--brand-soft);
      border-radius: var(--radius-pill);
      padding: 2px 10px;
      white-space: nowrap;
    }

    .job-rate.muted {
      background: var(--surface-2);
      color: var(--faint);
      font-weight: 500;
    }

    .job-line {
      margin: 0;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 6px;
      font-size: 0.8125rem;
      color: var(--muted);
    }

    .job-company {
      color: var(--ink-2);
      font-weight: 600;
    }

    .sep {
      color: var(--line-strong);
    }

    .job-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 0;
    }

    .job-foot {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--s3);
      margin-top: 2px;
      padding-top: 10px;
      border-top: 1px solid var(--line);
    }

    .job-date {
      font-size: 0.75rem;
      color: var(--faint);
    }

    .job-more {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--brand-ink);
      white-space: nowrap;
    }

    .job-more:hover {
      text-decoration: underline;
      text-underline-offset: 3px;
    }
  `,
})
export class JobCardComponent {
  readonly job = input.required<JobCard>();

  /** "عن بُعد" أو "عن بُعد · عالمي" لو الوظيفة مفتوحة لنطاق معروف */
  protected readonly remoteLabel = computed(() => {
    const region = this.job().remoteRegion;
    const labels: Record<string, string> = {
      worldwide: 'عن بُعد · عالمي',
      mena: 'عن بُعد · الشرق الأوسط',
      gulf: 'عن بُعد · الخليج',
      emea: 'عن بُعد · EMEA',
      apac: 'عن بُعد · آسيا والمحيط الهادئ',
      americas: 'عن بُعد · الأمريكتين',
    };
    return (region && labels[region]) || 'عن بُعد';
  });

  protected readonly salary = computed(() => salaryLabel(this.job()));
  protected readonly employment = computed(() => employmentLabel(this.job().employmentType));
  protected readonly seniority = computed(() => seniorityLabel(this.job().seniority));
  protected readonly location = computed(() => locationLabel(this.job()));
  protected readonly posted = computed(() => relativeDate(this.job().postedAt));
}
