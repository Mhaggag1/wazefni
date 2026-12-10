import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';

type State = 'idle' | 'sending' | 'done' | 'error';

@Component({
  selector: 'app-post-job',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="page-head">
      <div class="container">
        <nav class="breadcrumbs" aria-label="مسار التنقل">
          <a routerLink="/">الرئيسية</a>
          <span aria-hidden="true">/</span>
          <span class="current">انشر وظيفة</span>
        </nav>
        <h1>انشر وظيفة على وظّفني</h1>
        <p class="page-sub">
          ابعتلنا تفاصيل الوظيفة، هنراجعها، وننشرها على الموقع مع رابط التقديم بتاعكم.
        </p>
      </div>
    </section>

    <section class="container section">
      <div class="post-layout">
        <form class="panel panel-pad form" (submit)="submit($event)">
          @if (state() === 'done') {
            <div class="alert alert-success">
              وصلنا طلبك. هنراجع التفاصيل ونرد عليك على الإيميل اللي كتبته.
            </div>
          }
          @if (state() === 'error') {
            <div class="alert alert-danger">{{ errorMessage() }}</div>
          }

          <div class="grid-2">
            <div class="field">
              <label class="field-label" for="company-name">اسم الشركة</label>
              <input id="company-name" class="input" dir="auto" required [value]="companyName()"
                (input)="companyName.set($any($event.target).value)" />
            </div>
            <div class="field">
              <label class="field-label" for="contact-name">اسم المسؤول</label>
              <input id="contact-name" class="input" dir="auto" required [value]="contactName()"
                (input)="contactName.set($any($event.target).value)" />
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label" for="contact-email">إيميل التواصل</label>
              <input id="contact-email" class="input" type="email" dir="ltr" required [value]="email()"
                (input)="email.set($any($event.target).value)" placeholder="hr@company.com" />
            </div>
            <div class="field">
              <label class="field-label" for="contact-phone">رقم الموبايل (اختياري)</label>
              <input id="contact-phone" class="input" dir="ltr" [value]="phone()"
                (input)="phone.set($any($event.target).value)" />
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="job-title">المسمى الوظيفي</label>
            <input id="job-title" class="input" dir="auto" required [value]="title()"
              (input)="title.set($any($event.target).value)" />
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label" for="job-city">المدينة</label>
              <input id="job-city" class="input" dir="auto" [value]="city()"
                (input)="city.set($any($event.target).value)" />
            </div>
            <div class="field">
              <label class="field-label" for="job-type">نوع الدوام</label>
              <select id="job-type" class="select" [value]="employmentType()"
                (change)="employmentType.set($any($event.target).value)">
                <option value="full-time">دوام كامل</option>
                <option value="part-time">دوام جزئي</option>
                <option value="contract">عقد مؤقت</option>
                <option value="internship">تدريب</option>
                <option value="freelance">عمل حر</option>
              </select>
            </div>
          </div>

          <div class="grid-2">
            <div class="field">
              <label class="field-label" for="job-salary-min">أقل مرتب (اختياري)</label>
              <input id="job-salary-min" class="input" type="number" min="0" dir="ltr" [value]="salaryMin()"
                (input)="salaryMin.set($any($event.target).value)" />
            </div>
            <div class="field">
              <label class="field-label" for="job-salary-max">أعلى مرتب (اختياري)</label>
              <input id="job-salary-max" class="input" type="number" min="0" dir="ltr" [value]="salaryMax()"
                (input)="salaryMax.set($any($event.target).value)" />
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="job-description">وصف الوظيفة</label>
            <textarea id="job-description" class="input textarea" rows="8" dir="auto" required
              [value]="description()" (input)="description.set($any($event.target).value)"
              placeholder="المهام، المتطلبات، المزايا..."></textarea>
          </div>

          <div class="field">
            <label class="field-label" for="job-url">رابط التقديم (اختياري)</label>
            <input id="job-url" class="input" type="url" dir="ltr" [value]="url()"
              (input)="url.set($any($event.target).value)" placeholder="https://" />
          </div>

          <label class="checkbox">
            <input type="checkbox" [checked]="remote()" (change)="remote.set(!remote())" />
            <span>الوظيفة عن بُعد</span>
          </label>

          <button class="btn btn-primary" type="submit" [disabled]="state() === 'sending'">
            {{ state() === 'sending' ? 'جاري الإرسال...' : 'ابعت الوظيفة' }}
          </button>
        </form>

        <aside class="side">
          <h2>قبل ما تبعت</h2>
          <ul class="tips">
            <li>اكتب وصف واضح: المهام، المتطلبات، والمزايا.</li>
            <li>لو المرتب معلن، الإعلان بياخد أولوية أعلى في الترتيب.</li>
            <li>لو عندك رابط تقديم رسمي، حطه عشان المتقدمين يروحوا له مباشرة.</li>
            <li>الإعلانات اللي فيها بيانات ناقصة بنرجّعها للشركة قبل النشر.</li>
          </ul>
          <p class="note">
            النشر حاليًا بيتم بعد مراجعة يدوية لكل طلب، عشان نمنع الإعلانات الوهمية.
          </p>
        </aside>
      </div>
    </section>
  `,
  styles: `
    .post-layout {
      display: grid;
      grid-template-columns: minmax(0, 1.5fr) minmax(0, 1fr);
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

    .textarea {
      resize: vertical;
      min-height: 140px;
      line-height: 1.8;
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

    .side h2 {
      font-size: 1rem;
      margin: 0 0 var(--s3);
    }

    .tips {
      margin: 0 0 var(--s3);
      padding-inline-start: 1.1rem;
      display: grid;
      gap: var(--s2);
      font-size: 0.875rem;
      line-height: 1.8;
      color: var(--muted);
    }

    .note {
      margin: 0;
      font-size: 0.75rem;
      line-height: 1.8;
      color: var(--faint);
    }

    @media (max-width: 860px) {
      .post-layout {
        grid-template-columns: 1fr;
      }

      .grid-2 {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PostJobPage {
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  protected readonly companyName = signal('');
  protected readonly contactName = signal('');
  protected readonly email = signal('');
  protected readonly phone = signal('');
  protected readonly title = signal('');
  protected readonly city = signal('');
  protected readonly employmentType = signal('full-time');
  protected readonly salaryMin = signal('');
  protected readonly salaryMax = signal('');
  protected readonly description = signal('');
  protected readonly url = signal('');
  protected readonly remote = signal(false);

  protected readonly state = signal<State>('idle');
  protected readonly errorMessage = signal('');

  constructor() {
    effect(() => {
      this.seo.setPage({
        title: 'انشر وظيفة',
        description: 'انشر إعلان وظيفة على وظّفني ووصّل لأكبر عدد من المتقدمين في مصر والخليج.',
        path: '/post-a-job',
      });
    });
  }

  protected submit(event: Event): void {
    event.preventDefault();

    if (!this.email().includes('@') || this.description().trim().length < 40) {
      this.state.set('error');
      this.errorMessage.set('راجع الإيميل والوصف — الوصف لازم يكون ٤٠ حرف على الأقل.');
      return;
    }

    this.state.set('sending');
    this.api
      .createSubmission({
        companyName: this.companyName().trim(),
        contactName: this.contactName().trim(),
        email: this.email().trim(),
        phone: this.phone().trim(),
        title: this.title().trim(),
        city: this.city().trim(),
        employmentType: this.employmentType(),
        remote: this.remote(),
        salaryMin: this.salaryMin() ? Number(this.salaryMin()) : undefined,
        salaryMax: this.salaryMax() ? Number(this.salaryMax()) : undefined,
        description: this.description().trim(),
        url: this.url().trim(),
      })
      .subscribe({
        next: () => this.state.set('done'),
        error: () => {
          this.state.set('error');
          this.errorMessage.set('حصلت مشكلة في الإرسال. جرّب تاني أو كلّمنا من صفحة تواصل معنا.');
        },
      });
  }
}
