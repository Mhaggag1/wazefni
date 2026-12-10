import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { marked } from 'marked';
import { environment } from '../../../environments/environment';
import { absoluteDate } from '../../core/format';
import { Article } from '../../core/models';
import { responseStatusSetter } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';
import { AdSlotComponent } from '../../shared/ad-slot/ad-slot';

@Component({
  selector: 'app-article-detail',
  imports: [RouterLink, AdSlotComponent],
  templateUrl: './article-detail.html',
  styleUrl: './article-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ArticleDetailPage {
  private readonly seo = inject(SeoService);
  private readonly sanitizer = inject(DomSanitizer);

  readonly article = input<Article | null>(null);

  /**
   * المحتوى من قاعدة بياناتنا (محتوى أصلي مكتوب بواسطة الفريق)،
   * فبنثق فيه. لو هتسمح بمحتوى من مستخدمين لازم sanitize حقيقي.
   */
  protected readonly html = computed<SafeHtml>(() => {
    const body = this.article()?.body ?? '';
    const rendered = marked.parse(body, { async: false, gfm: true }) as string;
    return this.sanitizer.bypassSecurityTrustHtml(rendered);
  });

  protected readonly readingMinutes = computed(() => {
    const words = (this.article()?.body ?? '').split(/\s+/).filter(Boolean).length;
    return Math.max(1, Math.round(words / 180));
  });

  protected readonly published = computed(() => absoluteDate(this.article()?.publishedAt));

  constructor() {
    const setStatus = responseStatusSetter();

    effect(() => {
      const article = this.article();

      if (!article) {
        setStatus(404);
        this.seo.setPage({
          title: 'المقال غير موجود',
          description: 'المقال غير متاح أو تم حذفه.',
          noindex: true,
        });
        return;
      }

      this.seo.setPage({
        title: article.title,
        description: article.excerpt,
        path: `/articles/${article.slug}`,
        type: 'article',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'Article',
          headline: article.title,
          description: article.excerpt,
          datePublished: article.publishedAt,
          inLanguage: 'ar',
          author: { '@type': 'Organization', name: 'وظّفني' },
          publisher: { '@type': 'Organization', name: 'وظّفني' },
          mainEntityOfPage: `${environment.siteUrl}/articles/${article.slug}`,
        },
      });
    });
  }
}
