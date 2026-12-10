import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { absoluteDate } from '../../core/format';
import { ArticleSummary } from '../../core/models';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-articles',
  imports: [RouterLink],
  template: `
    <section class="page-head">
      <div class="container">
        <p class="eyebrow">محتوى وظّفني</p>
        <h1>مقالات ودلائل مهنية</h1>
        <p class="page-sub">
          محتوى عملي عن الرواتب والسيرة الذاتية والانترفيو — مكتوب عشان يساعدك تاخد قرار أفضل.
        </p>
      </div>
    </section>

    <section class="container section">
      @if (articles() === null) {
        <div class="alert alert-danger">تعذّر تحميل المقالات. جرّب تحديث الصفحة.</div>
      } @else if (articles()!.length === 0) {
        <div class="empty-state">
          <strong>مفيش مقالات لسه</strong>
          <p>بنكتب محتوى جديد باستمرار — ارجع قريب.</p>
        </div>
      } @else {
        <div class="articles-list">
          @for (article of articles()!; track article.id) {
            <a class="article-row" [routerLink]="['/articles', article.slug]">
              <div class="article-text">
                <div class="article-top">
                  @if (article.category) {
                    <span class="badge">{{ article.category }}</span>
                  }
                  <span class="article-date">{{ date(article.publishedAt) }}</span>
                </div>
                <h2>{{ article.title }}</h2>
                <p>{{ article.excerpt }}</p>
              </div>
              <span class="read-more" aria-hidden="true">اقرأ</span>
            </a>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .articles-list {
      display: grid;
      border-top: 1px solid var(--line);
    }

    .article-row {
      display: flex;
      align-items: flex-start;
      justify-content: space-between;
      gap: var(--s5);
      padding-block: var(--s4);
      border-bottom: 1px solid var(--line);
      transition: background-color 0.15s ease;
    }

    .article-row:hover {
      background: var(--surface);
    }

    .article-row:hover h2 {
      color: var(--brand);
    }

    .article-text {
      min-width: 0;
      max-width: 68ch;
    }

    .article-top {
      display: flex;
      align-items: center;
      gap: var(--s2);
      margin-bottom: 6px;
    }

    .article-date {
      font-size: 0.6875rem;
      color: var(--faint);
      font-variant-numeric: tabular-nums;
    }

    .article-row h2 {
      font-size: 1.0625rem;
      font-weight: 600;
      line-height: 1.5;
      margin: 0 0 6px;
      transition: color 0.15s ease;
    }

    .article-row p {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.8;
      color: var(--muted);
      display: -webkit-box;
      -webkit-line-clamp: 2;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .read-more {
      flex: none;
      margin-top: 26px;
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--brand);
      padding-inline-start: var(--s3);
      border-inline-start: 1px solid var(--line);
      white-space: nowrap;
    }

    @media (max-width: 620px) {
      .read-more {
        display: none;
      }
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArticlesPage {
  private readonly seo = inject(SeoService);

  readonly articles = input<ArticleSummary[] | null>(null);

  protected readonly count = computed(() => this.articles()?.length ?? 0);

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'مقالات ودلائل مهنية',
        description:
          'دلائل عملية عن الرواتب في مصر والخليج، كتابة السيرة الذاتية، وأسئلة الانترفيو — محتوى أصلي من وظّفني.',
        path: '/articles',
      });
    });
  }

  protected date(value: string): string {
    return absoluteDate(value);
  }
}
