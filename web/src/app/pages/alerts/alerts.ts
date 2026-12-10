import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { Category, CityCount } from '../../core/models';
import { SeoService } from '../../core/seo.service';

type State = 'idle' | 'sending' | 'done' | 'error';

@Component({
  selector: 'app-alerts',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <span class="current">تنبيهات الوظائف</span>
        </nav>
        <h1>تنبيهات الوظائف</h1>
        <p class="page-sub">
          سجّل إيميلك وحدّد نوع الوظيفة اللي بتدوّر عليها، وهنبلغك أول ما إعلان مناسب ينزل.
        </p>
      </div>
    </section>

    <section class="container section">
      <div class="alerts-layout">
        <form class="panel panel-pad form" (submit)="submit($event)">
          @if (state() === 'done') {
            <div class="alert alert-success">
              تمام، سجّلنا طلبك. هنبلغك على <strong>{{ email() }}</strong> أول ما ينزل إعلان مطابق.
            </div>
          }
          @if (state() === 'error') {
            <div class="alert alert-danger">{{ errorMessage() }}</div>
          }

          <div class="field">
            <label class="field-label" for="alert-email">الإيميل</label>
            <input
              id="alert-email"
              class="input"
              type="email"
              name="email"
              dir="ltr"
              required
              [value]="email()"
              (input)="email.set($any($event.target).value)"
              placeholder="name@example.com"
            />
          </div>

          <div class="field">
            <label class="field-label" for="alert-q">المسمى الوظيفي أو كلمة البحث</label>
            <input
              id="alert-q"
              class="input"
              type="text"
              name="q"
              dir="auto"
              [value]="q()"
              (input)="q.set($any($event.target).value)"
              placeholder="مثال: محاسب، Angular، تسويق"
            />
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label" for="alert-city">المدينة</label>
              <select
                id="alert-city"
                class="select"
                [value]="city()"
                (change)="city.set($any($event.target).value)"
              >
                <option value="">كل المدن</option>
                @for (item of cities(); track item.slug) {
                  <option [value]="item.city">{{ item.city }}</option>
                }
              </select>
            </div>

            <div class="field">
              <label class="field-label" for="alert-category">المجال</label>
              <select
                id="alert-category"
                class="select"
                [value]="category()"
                (change)="category.set($any($event.target).value)"
              >
                <option value="">كل المجالات</option>
                @for (item of categories(); track item.slug) {
                  <option [value]="item.slug">{{ item.name }}</option>
                }
              </select>
            </div>
          </div>

          <label class="checkbox">
            <input type="checkbox" [checked]="remote()" (change)="remote.set(!remote())" />
            <span>وظائف عن بُعد فقط</span>
          </label>

          <button class="btn btn-primary" type="submit" [disabled]="state() === 'sending'">
            {{ state() === 'sending' ? 'جاري التسجيل...' : 'فعّل التنبيه' }}
          </button>

          <p class="note">
            بنستخدم إيميلك للتنبيهات بس. تقدر تطلب إلغاء الاشتراك في أي وقت من
            <a routerLink="/privacy">سياسة الخصوصية</a>.
          </p>
        </form>

        <aside class="side">
          <h2>إزاي بيشتغل؟</h2>
          <ol class="steps">
            <li>بتكتب إيميلك وتحدّد اللي بتدوّر عليه.</li>
            <li>بنطابق الإعلانات الجديدة مع طلبك أول ما تنزل من المصادر.</li>
            <li>بتوصلك رسالة فيها الوظائف المطابقة ورابط التقديم.</li>
          </ol>
          <p class="note">
            الإرسال بيبدأ بعد ما نفعّل الخدمة — التسجيل دلوقتي بيحفظ طلبك في قائمة الانتظار.
          </p>
        </aside>
      </div>
    </section>
  `,
  styles: `
    .alerts-layout {
      display: grid;
      grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
      gap: var(--s6);
      align-items: start;
    }

    .form {
      display: grid;
      gap: var(--s4);
    }

    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: var(--s4);
    }

    .checkbox {
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 0.8125rem;
      color: var(--ink-2);
    }

    .checkbox input {
      width: 15px;
      height: 15px;
      accent-color: var(--brand);
    }

    .note {
      margin: 0;
      font-size: 0.75rem;
      line-height: 1.8;
      color: var(--faint);
    }

    .side h2 {
      font-size: 1rem;
      margin: 0 0 var(--s3);
    }

    .steps {
      margin: 0 0 var(--s3);
      padding-inline-start: 1.1rem;
      display: grid;
      gap: var(--s2);
      font-size: 0.875rem;
      line-height: 1.8;
      color: var(--muted);
    }

    @media (max-width: 860px) {
      .alerts-layout {
        grid-template-columns: 1fr;
      }

      .grid-2 {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class AlertsPage {
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  protected readonly cities = signal<CityCount[]>([]);
  protected readonly categories = signal<Category[]>([]);

  protected readonly email = signal('');
  protected readonly q = signal('');
  protected readonly city = signal('');
  protected readonly category = signal('');
  protected readonly remote = signal(false);

  protected readonly state = signal<State>('idle');
  protected readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'تنبيهات الوظائف',
        description:
          'سجّل إيميلك وهنبلغك أول ما ينزل إعلان وظيفة مطابق للي بتدوّر عليه — مجانًا.',
        path: '/alerts',
      });
    });

    this.api.getCities().subscribe({ next: (rows) => this.cities.set(rows), error: () => {} });
    this.api.getCategories().subscribe({ next: (rows) => this.categories.set(rows), error: () => {} });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.email().includes('@')) {
      this.state.set('error');
      this.errorMessage.set('اكتب إيميل صحيح.');
      return;
    }

    this.state.set('sending');
    this.api
      .createAlert({
        email: this.email().trim(),
        q: this.q().trim(),
        city: this.city(),
        category: this.category(),
        remote: this.remote(),
      })
      .subscribe({
        next: () => this.state.set('done'),
        error: () => {
          this.state.set('error');
          this.errorMessage.set('حصلت مشكلة في التسجيل. جرّب تاني بعد شوية.');
        },
      });
  }
}
