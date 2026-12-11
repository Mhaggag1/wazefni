import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { SeoService } from '../../core/seo.service';
import { WHATSAPP_DISPLAY, WHATSAPP_LINK } from '../../core/site-info';

type State = 'idle' | 'sending' | 'done' | 'error';

interface Plan {
  name: string;
  price: string;
  period: string;
  features: string[];
  featured?: boolean;
}

/**
 * الأسعار — PLACEHOLDER للمراجعة من صاحب الموقع.
 *
 * TODO(المالك): عدّل الأرقام/المدة/المميزات من هنا بس، والصفحة هتتحدّث لوحدها.
 * القيم دي مقترحة للسوق المصري ومحتاجة تأكيد قبل ما تعتبر نهائية.
 */
const POSTING_PLANS: Plan[] = [
  {
    name: 'إعلان واحد',
    price: '٧٥٠ ج.م',
    period: 'لمدة ٣٠ يوم',
    features: [
      'صفحة إعلان كاملة بوصف منسّق',
      'رابط تقديم مباشر لموقعكم',
      'ظهور في البحث والتصنيفات',
      'مراجعة يدوية قبل النشر',
    ],
  },
  {
    name: 'باقة ٥ إعلانات',
    price: '٣٬٠٠٠ ج.م',
    period: '٦٠٠ ج.م للإعلان',
    featured: true,
    features: [
      'كل مميزات الإعلان الواحد',
      '٥ إعلانات تستخدمهم في ٦٠ يوم',
      'أولوية أعلى في ترتيب النتائج',
    ],
  },
  {
    name: 'إعلان مميز',
    price: '١٬٥٠٠ ج.م',
    period: 'تثبيت ١٤ يوم',
    features: [
      'تثبيت الإعلان في أول نتائج التصنيف',
      'شارة "مميز" على الإعلان',
      'ظهور في تنبيهات الوظائف',
    ],
  },
];

/** سطر واضح إن الأرقام مبدئية لحد ما المالك يأكدها */
const PRICING_NOTE =
  'الأسعار دي مبدئية والسعر النهائي بنأكده معاك قبل النشر. لو عندك عدد إعلانات مختلف أو محتاج باقة مخصّصة، كلّمنا على واتساب.';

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
          ابعتلنا تفاصيل الوظيفة، هنراجعها، وننشرها على الموقع مع رابط التقديم بتاعكم. الأسعار تحت،
          وأي استفسار على واتساب.
        </p>
      </div>
    </section>

    <section class="container section">
      <div class="section-head">
        <div>
          <h2>الأسعار</h2>
          <p>بتدفع مقابل الإعلان بس — مفيش اشتراك شهري إجباري.</p>
        </div>
        <a class="head-action" [href]="whatsappLink" target="_blank" rel="noopener noreferrer">
          كلّمنا على واتساب ←
        </a>
      </div>

      <div class="plan-grid">
        @for (plan of plans; track plan.name) {
          <article class="panel plan" [class.plan-featured]="plan.featured">
            <span class="eyebrow">{{ plan.featured ? 'الأكثر توفيرًا' : '' }}</span>
            <h3>{{ plan.name }}</h3>
            <p class="plan-price">
              {{ plan.price }}
              <span>{{ plan.period }}</span>
            </p>
            <ul class="plan-features">
              @for (feature of plan.features; track feature) {
                <li>{{ feature }}</li>
              }
            </ul>
          </article>
        }
      </div>

      <p class="plan-note">{{ pricingNote }}</p>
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

          <p class="aside-contact">
            عندك سؤال قبل ما تبعت؟
            <a [href]="whatsappLink" target="_blank" rel="noopener noreferrer">
              كلّمنا على واتساب {{ whatsappDisplay }}
            </a>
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

    .aside-contact {
      margin: var(--s4) 0 0;
      font-size: 0.8125rem;
      line-height: 1.8;
      color: var(--muted);
    }

    .aside-contact a {
      color: var(--brand-ink);
      font-weight: 600;
    }

    .plan-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: var(--s4);
    }

    .plan {
      padding: var(--s5);
      display: grid;
      gap: var(--s2);
      align-content: start;
    }

    .plan-featured {
      border-color: var(--brand);
      box-shadow: var(--shadow-sm);
    }

    .plan .eyebrow {
      margin-bottom: 0;
      justify-self: start;
    }

    /* الكروت اللي مش مميزة بتحتفظ بنفس المسافة عشان العناوين تفضل على خط واحد */
    .plan .eyebrow:empty {
      visibility: hidden;
    }

    .plan h3 {
      margin: 0;
      font-family: var(--font-display);
      font-size: 1rem;
    }

    .plan-price {
      margin: 0;
      display: flex;
      align-items: baseline;
      flex-wrap: wrap;
      gap: var(--s2);
      font-family: var(--font-display);
      font-size: 1.3rem;
      font-weight: 700;
      color: var(--ink);
    }

    .plan-price span {
      font-family: var(--font);
      font-size: 0.75rem;
      font-weight: 500;
      color: var(--muted);
    }

    .plan-features {
      margin: var(--s2) 0 0;
      padding-inline-start: 1.1rem;
      display: grid;
      gap: 6px;
      font-size: 0.8125rem;
      line-height: 1.8;
      color: var(--muted);
    }

    .plan-features li::marker {
      color: var(--brand);
    }

    .plan-note {
      margin: var(--s4) 0 0;
      font-size: 0.8125rem;
      line-height: 1.8;
      color: var(--muted);
    }

    @media (max-width: 860px) {
      .post-layout {
        grid-template-columns: 1fr;
      }

      .grid-2 {
        grid-template-columns: 1fr;
      }

      .plan-grid {
        grid-template-columns: 1fr;
      }
    }
  `,
})
export class PostJobPage {
  private readonly api = inject(ApiService);
  private readonly seo = inject(SeoService);

  protected readonly plans = POSTING_PLANS;
  protected readonly pricingNote = PRICING_NOTE;
  protected readonly whatsappLink = WHATSAPP_LINK;
  protected readonly whatsappDisplay = WHATSAPP_DISPLAY;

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
        description:
          'انشر إعلان وظيفة على وظّفني: أسعار واضحة، مراجعة قبل النشر، ووصول لباحثين عن عمل في مصر والخليج.',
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
