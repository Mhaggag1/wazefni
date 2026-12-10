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
    <article class="job-row">
      <div class="job-main">
        <h3 class="job-title">
          <a [routerLink]="['/jobs', job().slug]"><bdi>{{ job().title }}</bdi></a>
        </h3>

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
              <span class="badge badge-accent">عن بُعد</span>
            }
            @if (job().category; as category) {
              <span class="badge">{{ category.name }}</span>
            }
          </p>
        }
      </div>

      <div class="job-side">
        <span class="job-salary" [class.muted]="!salary()">
          {{ salary() ?? 'المرتب غير معلن' }}
        </span>
        <span class="job-date">{{ posted() }}</span>
      </div>
    </article>
  `,
  styles: `
    .job-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--s5);
      padding: var(--s4) var(--s5);
      transition: background-color 0.12s ease;
    }

    .job-row:hover {
      background: var(--surface-2);
    }

    .job-main {
      min-width: 0;
    }

    .job-title {
      margin: 0;
      font-size: 0.9375rem;
      font-weight: 600;
      line-height: 1.55;
      letter-spacing: -0.005em;
    }

    .job-title a:hover {
      color: var(--brand);
      text-decoration: underline;
      text-underline-offset: 3px;
      text-decoration-color: var(--line-strong);
    }

    .job-line {
      margin: 3px 0 0;
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 5px;
      font-size: 0.8125rem;
      color: var(--muted);
    }

    .job-company {
      color: var(--ink-2);
      font-weight: 500;
    }

    .sep {
      color: var(--line-strong);
    }

    .job-tags {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
      margin: 8px 0 0;
    }

    .job-side {
      display: flex;
      flex-direction: column;
      align-items: flex-end;
      gap: 3px;
      flex: none;
      text-align: end;
    }

    .job-salary {
      font-size: 0.8125rem;
      font-weight: 600;
      color: var(--ink);
      white-space: nowrap;
    }

    .job-salary.muted {
      font-weight: 400;
      color: var(--faint);
    }

    .job-date {
      font-size: 0.75rem;
      color: var(--faint);
      white-space: nowrap;
    }

    @media (max-width: 620px) {
      .job-row {
        flex-direction: column;
        gap: 6px;
        padding: var(--s3) var(--s4);
      }

      .job-side {
        flex-direction: row;
        align-items: center;
        gap: 10px;
      }
    }
  `,
})
export class JobCardComponent {
  readonly job = input.required<JobCard>();

  protected readonly salary = computed(() => salaryLabel(this.job()));
  protected readonly employment = computed(() => employmentLabel(this.job().employmentType));
  protected readonly seniority = computed(() => seniorityLabel(this.job().seniority));
  protected readonly location = computed(() => locationLabel(this.job()));
  protected readonly posted = computed(() => relativeDate(this.job().postedAt));
}
