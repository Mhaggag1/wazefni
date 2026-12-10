import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { setResponseStatus } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <section class="container not-found">
      <span class="code">404</span>
      <h1>الصفحة مش موجودة</h1>
      <p>يمكن الرابط غلط أو الصفحة اتشالت. جرّب تبدأ من هنا:</p>
      <div class="actions">
        <a class="btn btn-primary" routerLink="/jobs">تصفح الوظائف</a>
        <a class="btn btn-ghost" routerLink="/">الصفحة الرئيسية</a>
      </div>
    </section>
  `,
  styles: `
    .not-found {
      text-align: center;
      padding-block: clamp(3.5rem, 9vw, 6.5rem);
    }

    .code {
      display: block;
      font-size: 0.75rem;
      font-weight: 600;
      letter-spacing: 0.28em;
      color: var(--faint);
      margin-bottom: var(--s3);
    }

    h1 {
      font-size: clamp(1.35rem, 3vw, 1.9rem);
      font-weight: 600;
      margin: 0 0 0.6rem;
    }

    p {
      color: var(--muted);
      font-size: 0.9375rem;
      margin: 0 auto var(--s5);
      max-width: 46ch;
    }

    .actions {
      display: flex;
      justify-content: center;
      gap: 8px;
      flex-wrap: wrap;
    }
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class NotFoundPage {
  private readonly seo = inject(SeoService);

  constructor() {
    setResponseStatus(404);
    this.seo.setPage({
      title: 'الصفحة غير موجودة',
      description: 'الصفحة المطلوبة غير موجودة على وظّفني.',
      noindex: true,
    });
  }
}
