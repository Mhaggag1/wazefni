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
        <h1>مقالات ودلائل مهنية</h1>
        <p>محتوى عملي عن الرواتب، السيرة الذاتية، والانترفيو — مكتوب عشان يساعدك تاخد قرار أفضل.</p>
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
        <div class="articles">
          @for (article of articles()!; track article.id) {
            <a class="article-card card" [routerLink]="['/articles', article.slug]">
              <div class="article-top">
                @if (article.category) {
                  <span class="badge badge-primary">{{ article.category }}</span>
                }
                <span class="article-date">{{ date(article.publishedAt) }}</span>
              </div>
              <h2>{{ article.title }}</h2>
              <p>{{ article.excerpt }}</p>
              <span class="read-more">اقرأ المقال ←</span>
            </a>
          }
        </div>
      }
    </section>
  `,
  styles: `
    .page-head {
      padding-block: 2.2rem 1.8rem;
      background: linear-gradient(180deg, #fbfcfa, var(--bg));
      border-bottom: 1px solid var(--border);
    }

    .page-head h1 {
      font-size: clamp(1.5rem, 3.2vw, 2.1rem);
      margin: 0 0 0.4rem;
    }

    .page-head p {
      margin: 0;
      color: var(--muted);
      max-width: 60ch;
    }

    .articles {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(min(100%, 320px), 1fr));
      gap: 1rem;
    }

    .article-card {
      display: flex;
      flex-direction: column;
      gap: 0.6rem;
      padding: 1.3rem;
      transition:
        transform 0.18s ease,
        box-shadow 0.18s ease;
    }

    .article-card:hover {
      transform: translateY(-2px);
      box-shadow: var(--shadow-md);
    }

    .article-top {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .article-date {
      font-size: 0.76rem;
      color: var(--muted);
    }

    .article-card h2 {
      font-size: 1.05rem;
      margin: 0;
      line-height: 1.5;
    }

    .article-card p {
      margin: 0;
      font-size: 0.87rem;
      color: var(--muted);
      display: -webkit-box;
      -webkit-line-clamp: 3;
      -webkit-box-orient: vertical;
      overflow: hidden;
    }

    .read-more {
      margin-top: auto;
      font-size: 0.82rem;
      font-weight: 800;
      color: var(--primary-strong);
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
