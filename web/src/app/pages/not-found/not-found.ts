import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { setResponseStatus } from '../../core/response-status';
import { SeoService } from '../../core/seo.service';

@Component({
  selector: 'app-not-found',
  imports: [RouterLink],
  template: `
    <section class="container not-found">
      <span class="code" aria-hidden="true">404</span>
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
      padding-block: clamp(3rem, 8vw, 6rem);
    }

    .code {
      display: block;
      font-size: clamp(4rem, 12vw, 7rem);
      font-weight: 800;
      line-height: 1;
      color: var(--primary-soft);
      letter-spacing: -0.04em;
    }

    h1 {
      font-size: clamp(1.4rem, 3vw, 2rem);
      margin: 0.5rem 0;
    }

    p {
      color: var(--muted);
      margin-bottom: 1.5rem;
    }

    .actions {
      display: flex;
      justify-content: center;
      gap: 0.6rem;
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
