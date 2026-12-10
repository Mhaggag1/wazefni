import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  PLATFORM_ID,
  afterNextRender,
  effect,
  inject,
  input,
  signal,
  viewChild,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { ConsentService } from '../../core/consent.service';
import { environment } from '../../../environments/environment';

type AdPlacement = keyof typeof environment.adsense.slots;

/**
 * وحدة إعلان AdSense.
 * - مفيش أي سكربت خارجي بيتحمّل غير لو فيه client + slot + موافقة كوكيز.
 * - بتبني الـ <ins> بعد الـ hydration (afterNextRender) عشان مفيش SSR/hydration mismatch.
 */
@Component({
  selector: 'app-ad-slot',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<div class="ad-slot" #root></div>`,
  styles: `
    .ad-slot {
      display: none;
    }

    .ad-slot.filled {
      display: block;
      margin-block: 1.4rem;
      min-height: 110px;
      overflow: hidden;
    }
  `,
})
export class AdSlotComponent {
  readonly placement = input.required<AdPlacement>();

  private readonly root = viewChild.required<ElementRef<HTMLDivElement>>('root');
  private readonly consent = inject(ConsentService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly client = environment.adsense.client;

  private readonly hydrated = signal(false);
  private mounted = false;

  constructor() {
    afterNextRender(() => {
      this.consent.load();
      this.hydrated.set(true);
    });

    effect(() => {
      if (!this.hydrated() || !isPlatformBrowser(this.platformId)) return;

      if (this.consent.choice() !== 'accepted') {
        if (this.mounted) this.unmount();
        return;
      }

      if (this.mounted) return;

      const slotId = environment.adsense.slots[this.placement()];
      if (!this.client || !slotId) return;

      this.mounted = true;
      this.mount(slotId);
    });
  }

  /** سحب الموافقة: بنشيل الوحدة من الصفحة (السكربت المحمّل بالفعل مبيتضمنش طلبات جديدة) */
  private unmount(): void {
    const host = this.root().nativeElement;
    host.replaceChildren();
    host.classList.remove('filled');
    this.mounted = false;
  }

  private mount(slotId: string): void {
    const host = this.root().nativeElement;

    const label = document.createElement('span');
    label.className = 'ad-label';
    label.textContent = 'إعلان';

    const ins = document.createElement('ins');
    ins.className = 'adsbygoogle';
    ins.style.display = 'block';
    ins.setAttribute('data-ad-client', this.client);
    ins.setAttribute('data-ad-slot', slotId);
    ins.setAttribute('data-ad-format', 'auto');
    ins.setAttribute('data-full-width-responsive', 'true');

    host.append(label, ins);
    host.classList.add('filled');

    this.ensureScript();

    const adsWindow = window as unknown as { adsbygoogle?: unknown[] };
    adsWindow.adsbygoogle = adsWindow.adsbygoogle ?? [];
    adsWindow.adsbygoogle.push({});
  }

  private ensureScript(): void {
    const id = 'adsbygoogle-js';
    if (document.getElementById(id)) return;

    const script = document.createElement('script');
    script.id = id;
    script.async = true;
    script.src = `https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=${this.client}`;
    script.crossOrigin = 'anonymous';
    document.head.appendChild(script);
  }
}
