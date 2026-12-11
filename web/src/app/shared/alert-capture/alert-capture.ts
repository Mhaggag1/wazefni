import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { environment } from '../../../environments/environment';
import { ApiService } from '../../core/api.service';

type State = 'idle' | 'sending' | 'done' | 'error';

/**
 * فورم تسجيل تنبيه وظائف بالإيميل.
 *
 * بيظهر في صفحات البحث وصفحة الوظيفة، وبياخد الفلتر اللي الزائر واقف عليه
 * كسياق للتنبيه. الفورم حقيقي: ليه action و method، فبيشتغل حتى من غير
 * جافاسكريبت (الـ API بيرد بصفحة HTML في الحالة دي).
 *
 * القاعدة: مفيش مربع "موافق" متعَلّم قبل كده، ومفيش إرسال قبل التأكيد من الإيميل.
 */
@Component({
  selector: 'app-alert-capture',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (enabled()) {
      <form
        class="alert-capture"
        [class.compact]="compact()"
        [action]="actionUrl"
        method="post"
        (submit)="submit($event)"
      >
        @if (state() === 'done') {
          <div class="done" role="status">
            <strong>شوف إيميلك</strong>
            <p>
              بعتنالك رسالة تأكيد على <bdi dir="ltr">{{ email() }}</bdi>. افتحها واضغط على
              «أكّد التنبيه».
            </p>
            <p class="note">مش هنبعتلك أي تنبيه قبل ما تأكّد.</p>
          </div>
        } @else {
          <div class="head">
            <h2>{{ heading() }}</h2>
            <p class="sub">
              سجّل إيميلك وهنبعتلك رسالة تأكيد. مش هنبعتلك أي تنبيه قبل ما تأكّد.
            </p>
          </div>

          <div class="row">
            <input
              class="input"
              type="email"
              name="email"
              required
              maxlength="160"
              dir="ltr"
              autocomplete="email"
              aria-label="الإيميل"
              placeholder="name@example.com"
              [value]="email()"
              (input)="email.set($any($event.target).value)"
            />
            <button class="btn btn-primary" type="submit" [disabled]="state() === 'sending'">
              {{ state() === 'sending' ? 'جاري التسجيل...' : 'فعّل التنبيه' }}
            </button>
          </div>

          <!-- السياق اللي الزائر واقف عليه — بيتبعت مع الفورم حتى من غير جافاسكريبت -->
          <input type="hidden" name="q" [value]="q()" />
          <input type="hidden" name="city" [value]="city()" />
          <input type="hidden" name="category" [value]="category()" />
          @if (remote()) {
            <input type="hidden" name="remote" value="on" />
          }

          <p class="filter-line">
            @if (filterLabel()) {
              هنبلغك عن: <strong>{{ filterLabel() }}</strong>
            } @else {
              هنبلغك عن كل الوظائف الجديدة.
            }
          </p>

          @if (state() === 'error') {
            <p class="err" role="alert">{{ message() }}</p>
          }

          <p class="note">
            رسايل تنبيهات الوظائف بس. تقدر تلغي الاشتراك من أي رسالة، أو من
            <a routerLink="/privacy">سياسة الخصوصية</a>.
          </p>
        }
      </form>
    }
  `,
  styles: `
    .alert-capture {
      border: 1px solid var(--line);
      border-radius: var(--radius);
      background: var(--surface);
      padding: var(--s5);
      display: grid;
      gap: var(--s3);
    }

    .alert-capture.compact {
      padding: var(--s4);
      gap: var(--s2);
    }

    h2 {
      font-size: 1rem;
      margin: 0 0 4px;
      font-family: var(--font-display);
    }

    .compact h2 {
      font-size: 0.9375rem;
    }

    .sub {
      margin: 0;
      font-size: 0.8125rem;
      line-height: 1.8;
      color: var(--muted);
    }

    .row {
      display: flex;
      gap: var(--s2);
      flex-wrap: wrap;
    }

    .row .input {
      flex: 1 1 200px;
      min-width: 0;
    }

    .row .btn {
      flex: 0 0 auto;
    }

    .filter-line {
      margin: 0;
      font-size: 0.8125rem;
      color: var(--ink-2);
    }

    .filter-line strong {
      font-weight: 700;
    }

    .note {
      margin: 0;
      font-size: 0.75rem;
      line-height: 1.8;
      color: var(--faint);
    }

    .note a {
      text-decoration: underline;
    }

    .err {
      margin: 0;
      font-size: 0.8125rem;
      color: #a4232b;
    }

    .done {
      display: grid;
      gap: 6px;
    }

    .done p {
      margin: 0;
      font-size: 0.875rem;
      line-height: 1.8;
    }

    @media (max-width: 520px) {
      .row .btn {
        width: 100%;
      }
    }
  `,
})
export class AlertCaptureComponent {
  private readonly api = inject(ApiService);

  /** الفلتر اللي الزائر واقف عليه — بيتحوّل لتنبيه */
  readonly q = input('');
  readonly city = input('');
  readonly category = input('');
  readonly remote = input(false);
  readonly heading = input('نبلغك أول ما ينزل حاجة زي دي؟');
  readonly compact = input(false);

  protected readonly actionUrl = this.api.alertsActionUrl();
  protected readonly enabled = signal(environment.alertsEnabled);
  protected readonly state = signal<State>('idle');
  protected readonly email = signal('');
  protected readonly message = signal('');

  protected readonly filterLabel = computed(() => {
    const parts: string[] = [];
    if (this.q().trim()) parts.push(`«${this.q().trim()}»`);
    if (this.city().trim()) parts.push(this.city().trim());
    if (this.remote()) parts.push('عن بُعد');
    return parts.join(' — ');
  });

  constructor() {
    // الـ API هو المصدر الحقيقي للحالة، وبنصحّح بيه اللي اتكتب في HTML وقت البيلد
    this.api.getAlertsStatus().subscribe({
      next: (status) => this.enabled.set(status.enabled),
      error: () => {},
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();
    const email = this.email().trim();
    if (!email.includes('@')) {
      this.state.set('error');
      this.message.set('اكتب إيميل صحيح.');
      return;
    }

    this.state.set('sending');
    this.api
      .createAlert({
        email,
        q: this.q(),
        city: this.city(),
        category: this.category(),
        remote: this.remote(),
      })
      .subscribe({
        next: () => {
          this.state.set('done');
          this.message.set('');
        },
        error: (error: { status?: number }) => {
          this.state.set('error');
          this.message.set(this.errorMessage(error?.status));
        },
      });
  }

  private errorMessage(status?: number): string {
    if (status === 503) return 'تنبيهات الإيميل مش مفعّلة دلوقتي. بنشتغل عليها.';
    if (status === 409) return 'الإيميل ده عليه تنبيهات كتير بالفعل.';
    if (status === 429) return 'جرّبت كذا مرة في وقت قصير. استنى شوية وجرّب تاني.';
    return 'حصلت مشكلة في التسجيل. جرّب تاني بعد شوية.';
  }
}
