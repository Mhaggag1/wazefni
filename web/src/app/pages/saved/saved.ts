import { ChangeDetectionStrategy, Component, computed, effect, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { formatNumber, locationLabel, relativeDate, salaryLabel } from '../../core/format';
import { JobCard } from '../../core/models';
import { SavedJobsService } from '../../core/saved-jobs.service';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-saved',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <span class="current">المحفوظات</span>
        </nav>
        <h1>وظائف محفوظة وقدّمت عليها</h1>
        <p class="page-sub">
          المحفوظات بتتسجّل على المتصفح ده بس — من غير تسجيل دخول، ومش بتتزامن بين الأجهزة.
        </p>
      </div>
    </section>

    <section class="container section">
      <div class="saved-layout">
        <div>
          <div class="section-head">
            <div>
              <h2>محفوظة</h2>
              <p>{{ formatNumber(saved().length) }} وظيفة</p>
            </div>
            <a class="head-action" routerLink="/jobs">تصفح وظائف تانية ←</a>
          </div>

          @if (saved().length === 0) {
            <div class="empty-state">
              <strong>مفيش وظائف محفوظة</strong>
              <p>افتح أي وظيفة واضغط "احفظ الوظيفة" وهتلاقيها هنا.</p>
              <a class="btn btn-primary btn-sm" routerLink="/jobs">تصفح الوظائف</a>
            </div>
          } @else {
            <div class="job-list">
              @for (job of saved(); track job.id) {
                <article class="saved-row">
                  <div class="saved-main">
                    <a class="saved-title" [routerLink]="['/jobs', job.slug]">
                      <bdi>{{ job.title }}</bdi>
                    </a>
                    <p class="saved-line">
                      <span><bdi>{{ job.company.name }}</bdi></span>
                      <span aria-hidden="true">·</span>
                      <span>{{ location(job) }}</span>
                      <span aria-hidden="true">·</span>
                      <span>{{ salary(job) ?? 'المرتب غير معلن' }}</span>
                    </p>
                    <p class="saved-meta">
                      {{ posted(job) }}
                      @if (isApplied(job.slug)) {
                        <span class="badge badge-primary">قدّمت عليها</span>
                      }
                    </p>
                  </div>
                  <div class="saved-actions">
                    <a class="btn btn-soft btn-sm" [routerLink]="['/jobs', job.slug]">افتح</a>
                    <button class="btn-link" type="button" (click)="remove(job.slug)">شيل</button>
                  </div>
                </article>
              }
            </div>
          }
        </div>

        <aside class="side">
          <div class="panel panel-pad">
            <h2>قدّمت على إيه</h2>
            <p class="note">
              {{ formatNumber(applied().length) }} وظيفة مسجّلة إنك قدّمت عليها على الجهاز ده.
            </p>
            @if (applied().length === 0) {
              <p class="note">لسه مفيش وظائف متسجّلة. من صفحة الوظيفة اضغط "قدّمت عليها".</p>
            } @else {
              <ul class="applied-list">
                @for (slug of applied(); track slug) {
                  <li>
                    <a [routerLink]="['/jobs', slug]"><bdi>{{ slug }}</bdi></a>
                    <button class="btn-link" type="button" (click)="unmarkApplied(slug)">شيل</button>
                  </li>
                }
              </ul>
            }
          </div>
        </aside>
      </div>
    </section>
  `,
  styles: `
    .saved-layout {
      display: grid;
      grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
      gap: var(--s6);
      align-items: start;
    }

    .saved-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--s4);
      padding: var(--s4) var(--s5);
      border-bottom: 1px solid var(--line);
    }

    .saved-row:last-child {
      border-bottom: 0;
    }

    .saved-main {
      min-width: 0;
    }

    .saved-title {
      font-size: 0.9375rem;
      font-weight: 600;
      color: var(--ink);
    }

    .saved-title:hover {
      color: var(--brand);
    }

    .saved-line {
      margin: 4px 0 0;
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
      font-size: 0.8125rem;
      color: var(--muted);
    }

    .saved-meta {
      margin: 6px 0 0;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.75rem;
      color: var(--faint);
    }

    .saved-actions {
      display: flex;
      align-items: center;
      gap: var(--s3);
      flex: none;
    }

    .side h2 {
      font-size: 0.9375rem;
      margin: 0 0 var(--s2);
    }

    .note {
      margin: 0 0 var(--s2);
      font-size: 0.75rem;
      line-height: 1.8;
      color: var(--faint);
    }

    .applied-list {
      list-style: none;
      margin: var(--s2) 0 0;
      padding: 0;
      display: grid;
      gap: 6px;
      font-size: 0.8125rem;
    }

    .applied-list li {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: var(--s2);
    }

    .applied-list a {
      color: var(--ink-2);
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
    }

    @media (max-width: 860px) {
      .saved-layout {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class SavedPage {
  private readonly seo = inject(SeoService);
  private readonly store = inject(SavedJobsService);

  protected readonly saved = this.store.saved;
  protected readonly applied = this.store.applied;

  protected readonly formatNumber = formatNumber;

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'وظائف محفوظة',
        description: 'الوظائف اللي حفظتها والوظائف اللي قدّمت عليها، محفوظة على المتصفح ده.',
        path: '/saved',
        noindex: true,
      });
    });
  }

  protected location(job: JobCard): string {
    return locationLabel(job);
  }

  protected salary(job: JobCard): string | null {
    return salaryLabel(job);
  }

  protected posted(job: JobCard): string {
    return relativeDate(job.postedAt);
  }

  protected isApplied(slug: string): boolean {
    return this.store.isApplied(slug);
  }

  protected remove(slug: string): void {
    this.store.remove(slug);
  }

  protected unmarkApplied(slug: string): void {
    this.store.unmarkApplied(slug);
  }
}
