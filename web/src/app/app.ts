import { Component, ElementRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
  NavigationEnd,
  Router,
  RouterLink,
  RouterLinkActive,
  RouterOutlet,
} from '@angular/router';
import { filter } from 'rxjs';
import { ConsentService } from './core/consent.service';
import { CookieConsentComponent } from './shared/cookie-consent/cookie-consent';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, RouterLink, RouterLinkActive, CookieConsentComponent],
  templateUrl: './app.html',
  styleUrl: './app.scss',
})
export class App {
  private readonly router = inject(Router);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly consent = inject(ConsentService);

  protected readonly menuOpen = signal(false);
  protected readonly year = new Date().getFullYear();

  constructor() {
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => {
        this.menuOpen.set(false);
        // لما بانر الكوكيز ظاهر، السكرول بيحصل جوه app-root مش في النافذة،
        // فبنرجّع الصفحة الجديدة لأولها بنفسنا (Angular بيرجّع النافذة بس).
        // وقت الـ prerender الـ host مفيش فيه scrollTo (DOM من غير متصفح)،
        // فبننده عليها بس لو موجودة بدل ما البيلد يرمي TypeError لكل مسار.
        const host = this.host.nativeElement;
        if (typeof host?.scrollTo === 'function') host.scrollTo({ top: 0 });
      });
  }

  protected toggleMenu(): void {
    this.menuOpen.update((open) => !open);
  }

  protected openCookieSettings(): void {
    this.consent.reopen();
  }
}
