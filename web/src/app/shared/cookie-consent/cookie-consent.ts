import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  computed,
  effect,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsentService } from '../../core/consent.service';

/**
 * بانر الموافقة — بيظهر مرة واحدة لحد ما المستخدم يختار.
 *
 * النص بيوصف اللي الموقع بيعمله فعلاً: تخزين محلي ضروري (اختيار الموافقة، الوظائف
 * المحفوظة، وقائمة "قدّمت عليها")، ومفيش أدوات تحليل. الإعلانات مش بتتحمّل قبل
 * الموافقة، ومطلوبة لزوار EEA/UK لتشغيل AdSense.
 *
 * البانر ثابت في آخر الشاشة، فبياخد مساحته بنفسه: بيقيس طوله ويحطّه في متغيّر CSS
 * على الجذر، و app-root بيقصّر بيه وبيبقى هو اللي بيتسكرول. يعني المحتوى كله
 * بيتحرّك في إطار فوق البانر، ومفيش أي عنصر — لا آخر صف في جدول ولا فوتر — بيقعد
 * تحت البانر في أي موضع سكرول.
 */
@Component({
  selector: 'app-cookie-consent',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <div #bar class="cookie-bar" role="dialog" aria-label="إعدادات الكوكيز">
        <div class="container cookie-inner">
          <p>
            مفيش كوكيز تحليلية على الموقع. اللي بنخزّنه على جهازك حاجات ضرورية بس: اختيارك هنا،
            والوظائف اللي حفظتها، وقائمة الوظائف اللي علّمت إنك قدّمت عليها. الإعلانات مش بتتحمّل
            قبل ما توافق — لو وافقت، إعلانات Google AdSense هي اللي بتظهر وبتقدر تحط كوكيز
            الإعلانات بتاعتها. التفاصيل في
            <a routerLink="/privacy">سياسة الخصوصية</a>.
          </p>
          <div class="cookie-actions">
            <button class="btn btn-primary btn-sm" type="button" (click)="accept()">موافق</button>
            <button class="btn btn-ghost btn-sm" type="button" (click)="reject()">
              رفض الإعلانات
            </button>
          </div>
        </div>
      </div>
    }
  `,
  styles: `
    .cookie-bar {
      position: fixed;
      inset-inline: 0;
      bottom: 0;
      z-index: 90;
      background: var(--surface);
      color: var(--ink-2);
      border-top: 1px solid var(--line-strong);
      box-shadow: 0 -12px 30px -20px rgba(0, 30, 0, 0.35);
    }

    .cookie-inner {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 1.25rem;
      flex-wrap: wrap;
      padding-block: 0.9rem;
    }

    p {
      margin: 0;
      font-size: 0.84rem;
      line-height: 1.75;
      max-width: 75ch;
    }

    a {
      color: var(--brand-ink);
      text-decoration: underline;
      text-underline-offset: 3px;
    }

    .cookie-actions {
      display: flex;
      align-items: center;
      gap: 0.5rem;
      flex-wrap: wrap;
    }

    .cookie-actions .btn-ghost {
      background: transparent;
      border-color: var(--line-strong);
      color: var(--ink);
    }

    @media (max-width: 620px) {
      .cookie-inner {
        flex-direction: column;
        align-items: stretch;
      }

      .cookie-actions .btn {
        flex: 1;
      }
    }
  `,
})
export class CookieConsentComponent {
  private readonly consent = inject(ConsentService);
  private readonly document = inject(DOCUMENT);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly checked = signal(false);
  private readonly bar = viewChild<ElementRef<HTMLElement>>('bar');
  private resizeObserver?: ResizeObserver;

  protected readonly visible = computed(
    () => this.checked() && this.consent.choice() === 'pending',
  );

  constructor() {
    afterNextRender(() => {
      this.consent.load();
      this.checked.set(true);
    });

    // كل ما البانر يظهر/يختفي أو يتغيّر طوله (لما النص يلف على الموبايل)
    // بنحدّث المساحة المحجوزة. على السيرفر مفيش DOM — بنتخطى.
    effect(() => {
      if (!isPlatformBrowser(this.platformId)) return;
      const element = this.bar()?.nativeElement;

      this.resizeObserver?.disconnect();
      this.resizeObserver = undefined;

      if (!element) {
        this.releaseSpace();
        return;
      }

      this.reserveSpace(element);
      if (typeof ResizeObserver !== 'undefined') {
        this.resizeObserver = new ResizeObserver(() => this.reserveSpace(element));
        this.resizeObserver.observe(element);
      }
    });

    inject(DestroyRef).onDestroy(() => {
      this.resizeObserver?.disconnect();
      if (isPlatformBrowser(this.platformId)) this.releaseSpace();
    });
  }

  private reserveSpace(element: HTMLElement): void {
    const height = Math.ceil(element.getBoundingClientRect().height);
    // لو المستخدم كان نازل في الصفحة قبل ما البانر يظهر، بننقل موضع السكرول
    // للإطار الجديد عشان الصفحة ما تنطّش لفوق.
    const offset = this.document.defaultView?.scrollY ?? 0;
    this.document.documentElement.style.setProperty('--consent-bar-height', `${height}px`);
    this.document.body.classList.add('has-consent-bar');
    const shell = this.shell();
    if (shell) {
      shell.classList.add('has-consent-bar');
      if (offset > 0) shell.scrollTop = offset;
    }
  }

  private releaseSpace(): void {
    const shell = this.shell();
    // وبالعكس: لما البانر يختفي بنرجّع موضع السكرول للنافذة.
    const offset = shell?.scrollTop ?? 0;
    this.document.documentElement.style.removeProperty('--consent-bar-height');
    this.document.body.classList.remove('has-consent-bar');
    shell?.classList.remove('has-consent-bar');
    if (offset > 0) {
      this.document.defaultView?.requestAnimationFrame(() =>
        this.document.defaultView?.scrollTo({ top: offset }),
      );
    }
  }

  private shell(): HTMLElement | null {
    return this.document.querySelector<HTMLElement>('app-root');
  }

  protected accept(): void {
    this.consent.accept();
  }

  protected reject(): void {
    this.consent.reject();
  }
}
