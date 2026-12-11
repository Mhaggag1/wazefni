import {
  ChangeDetectionStrategy,
  Component,
  afterNextRender,
  computed,
  inject,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { ConsentService } from '../../core/consent.service';

/**
 * بانر الموافقة — بيظهر مرة واحدة لحد ما المستخدم يختار.
 *
 * النص بيوصف اللي الموقع بيعمله فعلاً: تخزين محلي ضروري (اختيار الموافقة، الوظائف
 * المحفوظة، وقائمة "قدّمت عليها")، ومفيش أدوات تحليل. الإعلانات مش بتتحمّل قبل
 * الموافقة، ومطلوبة لزوار EEA/UK لتشغيل AdSense.
 */
@Component({
  selector: 'app-cookie-consent',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visible()) {
      <div class="cookie-bar" role="dialog" aria-label="إعدادات الكوكيز">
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
      background: var(--dark);
      color: var(--dark-muted);
      border-top: 1px solid var(--dark-line);
      box-shadow: 0 -12px 30px -20px rgba(0, 0, 0, 0.6);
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
      color: var(--accent);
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
      border-color: var(--dark-line);
      color: var(--dark-ink);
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
  private readonly checked = signal(false);

  protected readonly visible = computed(
    () => this.checked() && this.consent.choice() === 'pending',
  );

  constructor() {
    afterNextRender(() => {
      this.consent.load();
      this.checked.set(true);
    });
  }

  protected accept(): void {
    this.consent.accept();
  }

  protected reject(): void {
    this.consent.reject();
  }
}
