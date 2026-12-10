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
        <span class="job-logo" aria-hidden="true">{{ initial() }}</span>
        <div class="job-heading">
          <h3 class="job-title">
            <a [routerLink]="['/jobs', job().slug]">{{ job().title }}</a>
          </h3>
          <p class="job-company">{{ job().company.name }}</p>
        </div>
      </div>

      <div class="job-badges">
        @if (job().isRemote) {
          <span class="badge badge-accent">عن بُعد</span>
        }
        @if (employment()) {
          <span class="badge">{{ employment() }}</span>
        }
        @if (seniority()) {
          <span class="badge badge-outline">{{ seniority() }}</span>
        }
        @if (job().category; as category) {
          <span class="badge badge-outline">{{ category.icon }} {{ category.name }}</span>
        }
      </div>

      <p class="job-meta">
        <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true">
          <path
            fill="currentColor"
            d="M12 2a7 7 0 0 0-7 7c0 5.25 7 13 7 13s7-7.75 7-13a7 7 0 0 0-7-7Zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5Z"
          />
        </svg>
        {{ location() }}
      </p>

      <div class="job-footer">
        <span class="job-salary" [class.muted]="!salary()">
          {{ salary() ?? 'المرتب غير معلن' }}
        </span>
        <span class="job-date">{{ posted() }}</span>
      </div>
    </article>
  `,
  styles: `
    .job-card {
      display: flex;
      flex-direction: column;
      gap: 0.75rem;
      height: 100%;
      padding: 1.15rem 1.2rem;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius);
      box-shadow: var(--shadow-sm);
      transition:
        transform 0.18s ease,
        box-shadow 0.18s ease,
        border-color 0.18s ease;
    }

    .job-card:hover {
      transform: translateY(-2px);
      border-color: color-mix(in srgb, var(--primary) 35%, var(--border));
      box-shadow: var(--shadow-md);
    }

    .job-top {
      display: flex;
      align-items: flex-start;
      gap: 0.8rem;
    }

    .job-logo {
      display: grid;
      flex: none;
      place-items: center;
      width: 2.6rem;
      height: 2.6rem;
      border-radius: 10px;
      background: var(--primary-soft);
      color: var(--primary-strong);
      font-weight: 800;
      font-size: 1.15rem;
    }

    .job-heading {
      min-width: 0;
    }

    .job-title {
      margin: 0;
      font-size: 1.02rem;
      line-height: 1.5;
    }

    .job-title a:hover {
      color: var(--primary-strong);
    }

    .job-company {
      margin: 0.15rem 0 0;
      font-size: 0.85rem;
      color: var(--muted);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    .job-badges {
      display: flex;
      flex-wrap: wrap;
      gap: 0.35rem;
    }

    .job-meta {
      display: flex;
      align-items: center;
      gap: 0.35rem;
      margin: 0;
      font-size: 0.85rem;
      color: var(--muted);
    }

    .job-footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      margin-top: auto;
      padding-top: 0.7rem;
      border-top: 1px dashed var(--border);
      font-size: 0.82rem;
    }

    .job-salary {
      font-weight: 800;
      color: var(--primary-strong);
    }

    .job-salary.muted {
      font-weight: 600;
      color: var(--muted);
    }

    .job-date {
      color: var(--muted);
    }
  `,
})
export class JobCardComponent {
  readonly job = input.required<JobCard>();

  protected readonly initial = computed(() => this.job().company.name.trim().charAt(0) || 'و');
  protected readonly salary = computed(() => salaryLabel(this.job()));
  protected readonly employment = computed(() => employmentLabel(this.job().employmentType));
  protected readonly seniority = computed(() => seniorityLabel(this.job().seniority));
  protected readonly location = computed(() => locationLabel(this.job()));
  protected readonly posted = computed(() => relativeDate(this.job().postedAt));
}
